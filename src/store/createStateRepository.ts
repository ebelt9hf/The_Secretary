import { useSyncExternalStore } from 'react';
import { perNote, useNoteSession, type NoteSession } from '../services/noteSessions';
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
 * Each open note has its own value for `perNoteKeys` (see noteSessions.ts).
 */
export function createStateRepository<Values extends Record<string, any>>(
  values: Values,
  { withGlobals = true, perNoteKeys = [] }: { withGlobals?: boolean; perNoteKeys?: ReadonlyArray<keyof Values> } = {},
): ReactiveRepository<Values> {
  const ofNote = new Set<keyof Values>(perNoteKeys);
  const initial = perNoteKeys.map((key) => [key, values[key]] as const);
  const noteValues = perNote(
    () => Object.fromEntries(initial.map(([key, value]) => [key, structuredClone(value)])) as Partial<Values>,
  );
  const valuesFor = (key: keyof Values, session?: NoteSession): Values =>
    (ofNote.has(key) ? noteValues.get(session) : values) as Values;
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
    return valuesFor(key)[key];
  }

  function set<K extends keyof Values>(key: K, value: Values[K]): void {
    valuesFor(key)[key] = value;
    touch();
  }

  const getters: Record<string, () => unknown> = {};
  const setters: Record<string, (value: unknown) => void> = {};

  if (withGlobals) {
    for (const key of Object.keys(values)) {
      getters[key] = () => get(key as keyof Values);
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
        valuesFor(key)[key as keyof Values] = desc.value;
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
    const session = useNoteSession();
    const read = (): Values[K] => valuesFor(key, session)[key];
    useSyncExternalStore<unknown>(subscribe, () => {
      const value = read();
      return value !== null && typeof value === 'object' ? getVersion() : value;
    });
    return read();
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
