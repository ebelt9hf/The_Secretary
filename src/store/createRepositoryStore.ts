import { useSyncExternalStore } from 'react';
import type { StateRepository } from '../types/secretary';

/** Typed access to one of the repositories that js/app-state.js shares with the classic scripts. */
export function createRepositoryStore<Values>(repository: () => StateRepository<Values>) {
  return {
    get: <K extends keyof Values>(key: K): Values[K] => repository().get(key),
    set: <K extends keyof Values>(key: K, value: Values[K]): void => repository().set(key, value),
    /** Announces that a value was changed in place. */
    touch: (): void => repository().touch(),
    subscribe: (listener: () => void): (() => void) => repository().subscribe(listener),
    /**
     * Re-renders when the value changes. Objects can also change in place and stay the same object,
     * so for those every change announced by the repository counts.
     */
    useValue: <K extends keyof Values>(key: K): Values[K] => {
      const { subscribe, getVersion, get } = repository();
      useSyncExternalStore<unknown>(subscribe, () => {
        const value = get(key);
        return typeof value === 'object' ? getVersion() : value;
      });
      return get(key);
    },
  };
}
