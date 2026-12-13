import { useSyncExternalStore } from 'react';
import type { AiConnectionTestState, PrefsTabId } from '../types/secretary';

let activePrefsTab: PrefsTabId = 'general';
let aiTestState: AiConnectionTestState = { status: 'idle' };
let discoveredAiModels: string[] | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setActivePrefsTabStore(tabId: PrefsTabId): void {
  if (activePrefsTab === tabId) return;
  activePrefsTab = tabId;
  notify();
}

export function setAiConnectionTestState(next: AiConnectionTestState): void {
  aiTestState = { ...next };
  notify();
}

export function setDiscoveredAiModels(models: string[] | null): void {
  discoveredAiModels = Array.isArray(models) && models.length > 0 ? [...models] : null;
  notify();
}

export function clearDiscoveredAiModels(): void {
  if (discoveredAiModels === null) return;
  discoveredAiModels = null;
  notify();
}

export function resetPrefsStore(): void {
  activePrefsTab = 'general';
  aiTestState = { status: 'idle' };
  discoveredAiModels = null;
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

export function useAiConnectionTestState(): AiConnectionTestState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => aiTestState,
    () => aiTestState,
  );
}

export function useDiscoveredAiModels(): string[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => discoveredAiModels,
    () => discoveredAiModels,
  );
}
