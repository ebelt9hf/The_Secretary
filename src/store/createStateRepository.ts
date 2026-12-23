import { useSyncExternalStore } from 'react';
import type { StateRepository } from '../types/secretary';

export interface ReactiveRepository<Values extends Record<string, any>>
  extends StateRepository<Values> {
  useValue: <K extends keyof Values>(key: K) => Values[K];
  ensureGlobals: () => void;
}

/**
 * Creates a reactive key-value state repository backed by `useSyncExternalStore`.
 * When `withGlobals` is true, also defines configurable getters/setters on `globalThis`
 * so legacy bare/window global reads and writes stay synchronized with the store.
 */
export function createStateRepository<Values extends Record<string, any>>(
  values: Values,
  { withGlobals = true }: { withGlobals?: boolean } = {},
): ReactiveRepository<Values> {
  const listeners = new Set<() => void>();
  let version = 0;

  function touch(): void {
    version += 1;
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (e) {
        console.error('[StateRepository] Error in listener:', e);
      }
    }
  }

  function get<K extends keyof Values>(key: K): Values[K] {
    return values[key];
  }

  function set<K extends keyof Values>(key: K, value: Values[K]): void {
    values[key] = value;
    touch();
  }

  const getters: Record<string, () => unknown> = {};
  const setters: Record<string, (value: unknown) => void> = {};

  if (withGlobals) {
    for (const key of Object.keys(values)) {
      getters[key] = () => values[key];
      setters[key] = (value: unknown) => set(key as keyof Values, value as Values[keyof Values]);
    }
  }

  function ensureGlobals(): void {
    if (!withGlobals) return;
    for (const key of Object.keys(values)) {
      const desc = Object.getOwnPropertyDescriptor(globalThis, key);
      if (desc && desc.get === getters[key]) {
        continue;
      }
      if (desc && 'value' in desc && desc.value !== undefined) {
        values[key as keyof Values] = desc.value;
      }
      Object.defineProperty(globalThis, key, {
        configurable: true,
        enumerable: true,
        get: getters[key],
        set: setters[key],
      });
    }
  }

  ensureGlobals();

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const getVersion = (): number => version;

  const useValue = <K extends keyof Values>(key: K): Values[K] => {
    useSyncExternalStore<unknown>(subscribe, () => {
      const value = get(key);
      return value !== null && typeof value === 'object' ? getVersion() : value;
    });
    return get(key);
  };

  return {
    get,
    set,
    subscribe,
    touch,
    getVersion,
    useValue,
    ensureGlobals,
  };
}
