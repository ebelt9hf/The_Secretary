import type { FirebaseGlobalScope } from './types';

export function _getGlobalScope(): FirebaseGlobalScope {
  if (typeof window !== 'undefined') return window as unknown as FirebaseGlobalScope;
  if (typeof globalThis !== 'undefined') return globalThis as unknown as FirebaseGlobalScope;
  return {};
}

export function _emitFirebaseSyncEvent(eventName: string, payload?: unknown): boolean {
  const winBus = typeof window !== 'undefined' ? (window as unknown as FirebaseGlobalScope).__secretaryEventBus : undefined;
  const globalBus = typeof globalThis !== 'undefined' ? (globalThis as unknown as FirebaseGlobalScope).__secretaryEventBus : undefined;
  const bus = winBus || globalBus;
  if (bus && typeof bus.emit === 'function') {
    bus.emit(eventName, payload);
    return true;
  }
  return false;
}

export const _isMainWindow = (): boolean => !_getGlobalScope().isFocusedNoteWindow?.();
