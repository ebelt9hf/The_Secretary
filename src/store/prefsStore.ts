import { useSyncExternalStore } from 'react';
import type { PrefsTabId } from '../types/secretary';

let activePrefsTab: PrefsTabId = 'general';
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setActivePrefsTabStore(tabId: PrefsTabId): void {
  if (activePrefsTab === tabId) return;
  activePrefsTab = tabId;
  notify();
}

export function resetPrefsStore(): void {
  activePrefsTab = 'general';
  notify();
}

export function useActivePrefsTab(): PrefsTabId {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => activePrefsTab,
    () => activePrefsTab,
  );
}
