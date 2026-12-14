import { useSyncExternalStore } from 'react';

let openModalIds: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Opens an application modal by ID, tracking it in modalStore and
 * delegating to `window.openModal` when legacy side-effects are mounted.
 */
export function openAppModal(id: string): void {
  if (!id) return;
  if (!openModalIds.has(id)) {
    const next = new Set(openModalIds);
    next.add(id);
    openModalIds = next;
    notify();
  }
  if (typeof window !== 'undefined' && typeof window.openModal === 'function') {
    window.openModal(id);
    return;
  }
  if (typeof document !== 'undefined') {
    const modal = document.getElementById(id);
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.remove('closing');
      modal.classList.add('active');
    }
  }
}

/**
 * Closes an application modal by ID, updating modalStore and
 * delegating to `window.closeModal` when legacy side-effects are mounted.
 */
export function closeAppModal(id: string): void {
  if (!id) return;
  if (openModalIds.has(id)) {
    const next = new Set(openModalIds);
    next.delete(id);
    openModalIds = next;
    notify();
  }
  if (typeof window !== 'undefined' && typeof window.closeModal === 'function') {
    window.closeModal(id);
    return;
  }
  if (typeof document !== 'undefined') {
    const modal = document.getElementById(id);
    if (modal) {
      modal.classList.remove('active', 'closing');
      modal.style.display = 'none';
    }
  }
}

export function isAppModalOpen(id: string): boolean {
  return openModalIds.has(id);
}

export function resetModalStore(): void {
  if (openModalIds.size === 0) return;
  openModalIds = new Set();
  notify();
}

export function useOpenModalIds(): ReadonlySet<string> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => openModalIds,
    () => openModalIds,
  );
}
