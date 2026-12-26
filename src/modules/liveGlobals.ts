export type LiveGlobalBinding = [name: string, get: () => unknown, set: (value: unknown) => void];

/**
 * Puts variables of a module on the window as accessors, so that other modules read and write
 * the current value. A plain copy would keep the value of the moment it was made.
 */
export function bindLiveGlobals(bindings: LiveGlobalBinding[]): void {
  for (const [name, get, set] of bindings) {
    Object.defineProperty(globalThis, name, { get, set, configurable: true });
    if (typeof window !== 'undefined' && (window as unknown) !== globalThis) {
      Object.defineProperty(window, name, { get, set, configurable: true });
    }
  }
}
