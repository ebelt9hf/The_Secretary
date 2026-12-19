import { useSyncExternalStore } from 'react';
import type { DomainValues } from '../../types/secretary';

/** Typed access to one of the repositories that js/app-state.js shares with the classic scripts. */
export function createDomainStore<D extends keyof DomainValues>(domain: D) {
  type Values = DomainValues[D];
  const repository = () => window.SecretaryState[domain];

  return {
    get: <K extends keyof Values>(key: K): Values[K] => repository().get(key),
    set: <K extends keyof Values>(key: K, value: Values[K]): void => repository().set(key, value),
    /** Announces that a value was changed in place. */
    touch: (): void => repository().touch(),
    subscribe: (listener: () => void): (() => void) => repository().subscribe(listener),
    /** Re-renders on every change, including announced in-place changes that keep the same object. */
    useValue: <K extends keyof Values>(key: K): Values[K] => {
      const { subscribe, getVersion, get } = repository();
      useSyncExternalStore(subscribe, getVersion);
      return get(key);
    },
  };
}
