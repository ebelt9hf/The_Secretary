import { useSyncExternalStore } from 'react';
import { perNote, useNoteSession } from '../services/noteSessions';

export interface ExternalStore<T extends object> {
  getState: () => T;
  setState: (updater: T | ((prev: T) => T)) => void;
  patchState: (partial: Partial<T>) => void;
  subscribe: (listener: () => void) => () => void;
  useStore: () => T;
  useSelector: <S>(selector: (state: T) => S) => S;
}

/**
 * Shared external store factory backed by `useSyncExternalStore`.
 * Eliminates duplicated `listeners` / `emit` / `subscribe` boilerplate across `src/store/`.
 */
export function createExternalStore<T extends object>(initialState: T): ExternalStore<T> {
  let state: T = initialState;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const getState = (): T => state;

  const setState = (updater: T | ((prev: T) => T)): void => {
    const next = typeof updater === 'function' ? (updater as (prev: T) => T)(state) : updater;
    if (Object.is(next, state)) return;
    state = next;
    emit();
  };

  const patchState = (partial: Partial<T>): void => {
    setState((prev) => ({ ...prev, ...partial }));
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const useStore = (): T => useSyncExternalStore(subscribe, getState, getState);

  const useSelector = <S,>(selector: (s: T) => S): S =>
    useSyncExternalStore(
      subscribe,
      () => selector(state),
      () => selector(state),
    );

  return {
    getState,
    setState,
    patchState,
    subscribe,
    useStore,
    useSelector,
  };
}

/** The same for what belongs to an open note: each one has a state of its own (see noteSessions.ts). */
export function createNoteStore<T extends object>(createInitialState: () => T): ExternalStore<T> {
  const states = perNote(createInitialState);
  const listeners = new Set<() => void>();

  const getState = (): T => states.get();

  const setState = (updater: T | ((prev: T) => T)): void => {
    const prev = getState();
    const next = typeof updater === 'function' ? (updater as (prev: T) => T)(prev) : updater;
    if (Object.is(next, prev)) return;
    states.set(next);
    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const useSelector = <S,>(selector: (state: T) => S): S => {
    const session = useNoteSession();
    const read = (): S => selector(states.get(session));
    return useSyncExternalStore(subscribe, read, read);
  };

  return {
    getState,
    setState,
    patchState: (partial) => setState((prev) => ({ ...prev, ...partial })),
    subscribe,
    useStore: () => useSelector((state) => state),
    useSelector,
  };
}
