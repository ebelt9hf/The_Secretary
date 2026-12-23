import { createExternalStore } from './createExternalStore';

const store = createExternalStore<{ openModalIds: ReadonlySet<string> }>({
  openModalIds: new Set(),
});
const registeredModalElements = new Map<string, HTMLElement>();

export function registerModalElement(id: string, el: HTMLElement | null): void {
  if (!id) return;
  if (el) {
    registeredModalElements.set(id, el);
  } else {
    registeredModalElements.delete(id);
  }
}

export function getRegisteredModalElement(id: string): HTMLElement | null {
  if (!id) return null;
  return registeredModalElements.get(id) ?? null;
}

export function isAppModalActive(id: string): boolean {
  if (!id) return false;
  if (store.getState().openModalIds.has(id)) return true;
  const modal = registeredModalElements.get(id);
  return Boolean(modal && modal.classList.contains('active'));
}

export function hasRegisteredModalElement(id: string): boolean {
  return Boolean(id && registeredModalElements.has(id));
}

export function isRegisteredModalActive(id: string): boolean {
  if (!id) return false;
  const modal = registeredModalElements.get(id);
  if (modal) return modal.classList.contains('active');
  return isAppModalOpen(id);
}
}

export function isAppModalClosedOrClosing(id: string): boolean {
  const modal =
    registeredModalElements.get(id) ??
    (typeof document !== 'undefined' ? document.getElementById(id) : null);
  return !modal || !modal.classList.contains('active') || modal.classList.contains('closing');
}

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

export function getActiveRegisteredModals(): HTMLElement[] {
  return Array.from(registeredModalElements.values()).filter((el) =>
    el.classList.contains('active'),
  );
}

export function resetModalStore(): void {
  registeredModalElements.clear();
  if (store.getState().openModalIds.size === 0) return;
  store.setState({ openModalIds: new Set() });
}

export function useOpenModalIds(): ReadonlySet<string> {
  return store.useSelector((s) => s.openModalIds);
}
