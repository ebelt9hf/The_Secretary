export interface DomainEventMap {
  'notes:changed': { reason?: string; noteId?: string; source?: string };
  'todos:changed': { reason?: string; todoId?: string; source?: string };
  'planner:changed': { reason?: string; eventId?: string; source?: string };
  'collab:changed': { reason?: string; collaboratorId?: string; source?: string };
  'settings:changed': { key: string; value?: unknown };
  'i18n:change': { lang: string };
  'notegraph:rebuilt': { noteGraphIndex: unknown };
  'planner:autobalanced': Record<string, unknown>;
  'sync:status': { status: unknown; source?: string };
  'sync:conflict': { conflict: unknown };
  'app:toast': {
    message: string;
    type?: 'info' | 'success' | 'warning' | 'error';
    duration?: number;
    isHtml?: boolean;
  };
  'app:confirm-request': {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    resolve?: (confirmed: boolean) => void;
  };
  'app:lifecycle': {
    action: 'workspace-wiped' | 'workspace-opened' | 'workspace-closed';
    source?: string;
  };
  'planner:open-event-modal': {
    proposalId?: string;
    prefill?: Record<string, unknown>;
  };
}

export type DomainEventKey = keyof DomainEventMap;
export type DomainEventHandler<K extends DomainEventKey> = (payload: DomainEventMap[K]) => void;

export interface EventBus {
  on: <K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>) => () => void;
  once: <K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>) => () => void;
  off: <K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>) => void;
  emit: <K extends DomainEventKey>(event: K, payload: DomainEventMap[K]) => void;
  clear: <K extends DomainEventKey>(event?: K) => void;
  listenerCount: <K extends DomainEventKey>(event: K) => number;
}

/**
 * Creates an isolated, strictly typed in-memory domain event bus.
 * Listener errors are caught and logged via `console.error` so one failing
 * subscriber never interrupts subsequent subscribers.
 */
export function createEventBus(): EventBus {
  const listeners = new Map<DomainEventKey, Set<DomainEventHandler<DomainEventKey>>>();
  const onceWrappers = new Map<
    DomainEventKey,
    WeakMap<DomainEventHandler<DomainEventKey>, Set<DomainEventHandler<DomainEventKey>>>
  >();

  function getOrCreateSet<K extends DomainEventKey>(event: K): Set<DomainEventHandler<DomainEventKey>> {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    return set;
  }

  function on<K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>): () => void {
    if (typeof handler !== 'function') {
      return () => {};
    }
    const set = getOrCreateSet(event);
    const fn = handler as DomainEventHandler<DomainEventKey>;
    set.add(fn);
    return () => {
      off(event, handler);
    };
  }

  function off<K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>): void {
    if (typeof handler !== 'function') return;
    const set = listeners.get(event);
    if (!set) return;

    const fn = handler as DomainEventHandler<DomainEventKey>;
    set.delete(fn);

    const wrappersByHandler = onceWrappers.get(event);
    const wrappers = wrappersByHandler?.get(fn);
    if (wrappers) {
      for (const wrapper of wrappers) {
        set.delete(wrapper);
      }
      wrappersByHandler?.delete(fn);
    }

    if (set.size === 0) {
      listeners.delete(event);
    }
  }

  function once<K extends DomainEventKey>(event: K, handler: DomainEventHandler<K>): () => void {
    if (typeof handler !== 'function') {
      return () => {};
    }
    const fn = handler as DomainEventHandler<DomainEventKey>;
    const wrapper: DomainEventHandler<K> = (payload) => {
      off(event, wrapper);
      const wrappersByHandler = onceWrappers.get(event);
      const wrappers = wrappersByHandler?.get(fn);
      if (wrappers) {
        wrappers.delete(wrapper as DomainEventHandler<DomainEventKey>);
        if (wrappers.size === 0) {
          wrappersByHandler?.delete(fn);
        }
      }
      handler(payload);
    };

    let wrappersByHandler = onceWrappers.get(event);
    if (!wrappersByHandler) {
      wrappersByHandler = new WeakMap();
      onceWrappers.set(event, wrappersByHandler);
    }
    let wrappers = wrappersByHandler.get(fn);
    if (!wrappers) {
      wrappers = new Set();
      wrappersByHandler.set(fn, wrappers);
    }
    wrappers.add(wrapper as DomainEventHandler<DomainEventKey>);

    return on(event, wrapper);
  }

  function emit<K extends DomainEventKey>(event: K, payload: DomainEventMap[K]): void {
    const set = listeners.get(event);
    if (!set || set.size === 0) return;

    const snapshot = Array.from(set);
    for (const handler of snapshot) {
      try {
        (handler as DomainEventHandler<K>)(payload);
      } catch (err) {
        console.error(`[eventBus] Error in listener for "${String(event)}":`, err);
      }
    }
  }

  function clear<K extends DomainEventKey>(event?: K): void {
    if (event !== undefined) {
      listeners.delete(event);
      onceWrappers.delete(event);
      return;
    }
    listeners.clear();
    onceWrappers.clear();
  }

  function listenerCount<K extends DomainEventKey>(event: K): number {
    return listeners.get(event)?.size ?? 0;
  }

  return { on, once, off, emit, clear, listenerCount };
}

export const eventBus: EventBus = createEventBus();

/**
 * Attaches the shared domain `eventBus` to `window.__secretaryEventBus`
 * so classic scripts can emit domain events without UI module coupling.
 */
export function installGlobalEventBus(): EventBus {
  if (typeof window !== 'undefined') {
    window.__secretaryEventBus = eventBus;
  }
  return eventBus;
}

installGlobalEventBus();
