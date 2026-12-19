import { useLayoutEffect, useState } from 'react';

/**
 * Resolves a view-state loader that may answer synchronously (cached) or with a promise.
 * Keeps showing the previous value while a newer one loads, so refreshes do not flicker.
 */
export function useLoadedState<T>(load: () => T | null | Promise<T>): T | null {
  const [value, setValue] = useState<T | null>(null);

  useLayoutEffect(() => {
    let isCurrent = true;
    const result = load();
    if (result instanceof Promise) {
      result
        .then((loaded) => {
          if (isCurrent) setValue(loaded);
        })
        .catch((err) => console.error('[useLoadedState] Could not load view state:', err));
    } else {
      setValue(result);
    }
    return () => {
      isCurrent = false;
    };
  }, [load]);

  return value;
}
