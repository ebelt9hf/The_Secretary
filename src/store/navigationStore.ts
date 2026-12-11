import { useSyncExternalStore } from 'react';

let activeTab = 'notes';
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setActiveTabStore(tab: string): void {
  const next = String(tab || 'notes');
  if (next === activeTab) return;
  activeTab = next;
  emit();
}

export function getActiveTabStore(): string {
  return activeTab;
}

export function resetNavigationStore(initialTab = 'notes'): void {
  activeTab = initialTab;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): string {
  return activeTab;
}

export function useActiveTab(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
