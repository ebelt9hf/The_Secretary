import { createExternalStore } from './createExternalStore';

const store = createExternalStore<{ openModalIds: ReadonlySet<string> }>({
  openModalIds: new Set(),
});

/**
 * Opens an application modal by ID, tracking it in modalStore and
 * delegating to `window.openModal` when legacy side-effects are mounted.
 */
export function openAppModal(id: string): void {
  if (!id) return;
  const prev = store.getState().openModalIds;
  if (!prev.has(id)) {
    const next = new Set(prev);
    next.add(id);
    store.setState({ openModalIds: next });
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
  const prev = store.getState().openModalIds;
  if (prev.has(id)) {
    const next = new Set(prev);
    next.delete(id);
    store.setState({ openModalIds: next });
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
  return store.getState().openModalIds.has(id);
}

export function resetModalStore(): void {
  if (store.getState().openModalIds.size === 0) return;
  store.setState({ openModalIds: new Set() });
}

export function useOpenModalIds(): ReadonlySet<string> {
  return store.useSelector((s) => s.openModalIds);
}
