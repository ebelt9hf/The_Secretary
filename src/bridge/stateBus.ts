import { useCallback, useSyncExternalStore } from 'react';
import type { DomainEventKey } from '../services/eventBus';

/**
 * Subscribe to a topic on the global Secretary StateBus and/or typed EventBus.
 * Returns a cleanup unsubscribe function.
 */
export function subscribeStateBus(topic: string, listener: () => void): () => void {
  const unsubs: Array<() => void> = [];
  if (typeof window !== 'undefined') {
    if (window.StateBus && typeof window.StateBus.on === 'function') {
      unsubs.push(window.StateBus.on(topic, () => listener()));
    }
    const eventBus = window.__secretaryEventBus;
    if (eventBus && typeof eventBus.on === 'function') {
      unsubs.push(eventBus.on(topic as DomainEventKey, () => listener()));
    }
  }
  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

/**
 * Emit an event on the global Secretary StateBus and typed EventBus if available.
 */
export function emitStateBus(topic: string, payload?: unknown): void {
  if (typeof window === 'undefined') return;
  if (window.StateBus && typeof window.StateBus.emit === 'function') {
    window.StateBus.emit(topic, payload);
  }
  const eventBus = window.__secretaryEventBus;
  if (eventBus && typeof eventBus.emit === 'function') {
    eventBus.emit(topic as DomainEventKey, payload as never);
  }
}

/**
 * Subscribe a React component to a StateBus topic using useSyncExternalStore.
 * The getSnapshot callback should return a referentially stable value (e.g. primitive).
 */
export function useStateBus<T>(topic: string, getSnapshot: () => T): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeStateBus(topic, onStoreChange),
    [topic],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
