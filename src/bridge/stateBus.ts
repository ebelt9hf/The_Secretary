import { useCallback, useSyncExternalStore } from 'react';

/**
 * Subscribe to a topic on the global Secretary StateBus.
 * Returns a cleanup unsubscribe function.
 */
export function subscribeStateBus(topic: string, listener: () => void): () => void {
  if (typeof window === 'undefined' || !window.StateBus || typeof window.StateBus.on !== 'function') {
    return () => {};
  }
  return window.StateBus.on(topic, () => {
    listener();
  });
}

/**
 * Emit an event on the global Secretary StateBus if available.
 */
export function emitStateBus(topic: string, payload?: unknown): void {
  if (typeof window !== 'undefined' && window.StateBus && typeof window.StateBus.emit === 'function') {
    window.StateBus.emit(topic, payload);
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
