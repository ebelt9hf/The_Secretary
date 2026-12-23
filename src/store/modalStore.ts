import { createExternalStore } from './createExternalStore';

interface ModalLifecycleGlobals {
  openModal?: (id: string) => void;
  closeModal?: (id: string) => void;
  _closeModalOverlayElement?: (overlay: HTMLElement | null) => void;
  _requestCloseModalOverlay?: (overlay: HTMLElement | null) => Promise<void>;
  prepareCloudDialog?: (id: string) => void;
  onCloudDialogClosed?: (id: string) => void;
  rememberDialogFormState?: (container: HTMLElement) => void;
  clearDialogFormState?: (container: HTMLElement) => void;
  hasDialogUnsavedChanges?: (container: HTMLElement) => boolean;
  showUnsavedChangesDialog?: () => Promise<string>;
  resolveCloudExitDialog?: (choice?: string) => void;
  removePlannerCreatePreview?: () => void;
  AIChatController?: { activeSuggestionRoute?: unknown } | null;
}

const store = createExternalStore<{ openModalIds: ReadonlySet<string> }>({
  openModalIds: new Set(),
});
const registeredModalElements = new Map<string, HTMLElement>();
const closeTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

let modalPanelMouseDown = false;
let backdropListenersBound = false;

function getGlobals(): ModalLifecycleGlobals {
  return (typeof window !== 'undefined' ? window : globalThis) as unknown as ModalLifecycleGlobals;
}

function resolveModalElement(id: string): HTMLElement | null {
  if (!id) return null;
  return (
    registeredModalElements.get(id) ??
    (typeof document !== 'undefined' ? document.getElementById(id) : null)
  );
}

function clearPendingCloseTimer(el: HTMLElement): void {
  const timer = closeTimers.get(el);
  if (timer !== undefined) {
    clearTimeout(timer);
    closeTimers.delete(el);
  }
}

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

export function isAppModalClosedOrClosing(id: string): boolean {
  const modal = resolveModalElement(id);
  return !modal || !modal.classList.contains('active') || modal.classList.contains('closing');
}

/**
 * Opens an application modal by ID, tracking it in modalStore and
 * delegating to a custom `window.openModal` override when present.
 */
export function openAppModal(id: string): void {
  if (!id) return;
  const prev = store.getState().openModalIds;
  if (!prev.has(id)) {
    const next = new Set(prev);
    next.add(id);
    store.setState({ openModalIds: next });
  }
  const g = getGlobals();
  if (typeof window !== 'undefined' && typeof window.openModal === 'function' && window.openModal !== openAppModal) {
    window.openModal(id);
    return;
  }
  const modal = resolveModalElement(id);
  if (!modal) return;
  clearPendingCloseTimer(modal);
  modal.style.display = 'flex';
  modal.classList.remove('closing');
  modal.classList.add('active');
  if (typeof g.prepareCloudDialog === 'function') g.prepareCloudDialog(id);
  if (typeof g.rememberDialogFormState === 'function') g.rememberDialogFormState(modal);
}

/**
 * Closes an application modal by ID, updating modalStore and
 * delegating to a custom `window.closeModal` override when present.
 */
export function closeAppModal(id: string): void {
  if (!id) return;
  const prev = store.getState().openModalIds;
  if (prev.has(id)) {
    const next = new Set(prev);
    next.delete(id);
    store.setState({ openModalIds: next });
  }
  const g = getGlobals();
  if (typeof window !== 'undefined' && typeof window.closeModal === 'function' && window.closeModal !== closeAppModal) {
    window.closeModal(id);
    return;
  }
  const modal = resolveModalElement(id);
  if (!modal) return;

  if (id === 'modal-cloud-exit-confirm' && typeof g.resolveCloudExitDialog === 'function') {
    g.resolveCloudExitDialog('cancel');
  }

  // Fallback unregistered hosts (e.g. standalone unit test fixtures) close synchronously.
  if (!registeredModalElements.has(id)) {
    clearPendingCloseTimer(modal);
    modal.classList.remove('active', 'closing');
    modal.style.display = 'none';
    return;
  }

  if (modal.classList.contains('closing')) return;
  if (typeof g.onCloudDialogClosed === 'function') g.onCloudDialogClosed(id);
  clearPendingCloseTimer(modal);
  modal.classList.add('closing');
  const timer = setTimeout(() => {
    modal.classList.remove('active', 'closing');
    modal.style.display = '';
    closeTimers.delete(modal);
    if (typeof g.clearDialogFormState === 'function') g.clearDialogFormState(modal);
    if (g.AIChatController) {
      g.AIChatController.activeSuggestionRoute = null;
    }
  }, 160);
  closeTimers.set(modal, timer);
}

/** Closes a `.modal-overlay` element with its closing animation and dialog cleanup hooks. */
export function closeModalOverlayElement(overlay: HTMLElement | null): void {
  if (!overlay) return;
  const g = getGlobals();
  if (overlay.id) {
    const prev = store.getState().openModalIds;
    if (prev.has(overlay.id)) {
      const next = new Set(prev);
      next.delete(overlay.id);
      store.setState({ openModalIds: next });
    }
  }
  if (overlay.id === 'modal-cloud-exit-confirm' && typeof g.resolveCloudExitDialog === 'function') {
    g.resolveCloudExitDialog('cancel');
  }
  if (typeof g.removePlannerCreatePreview === 'function') g.removePlannerCreatePreview();
  if (overlay.classList.contains('closing')) return;
  if (typeof g.onCloudDialogClosed === 'function') g.onCloudDialogClosed(overlay.id);
  clearPendingCloseTimer(overlay);
  overlay.classList.add('closing');
  const timer = setTimeout(() => {
    overlay.classList.remove('active', 'closing');
    overlay.style.display = '';
    closeTimers.delete(overlay);
    if (typeof g.clearDialogFormState === 'function') g.clearDialogFormState(overlay);
  }, 160);
  closeTimers.set(overlay, timer);
}

export function findPrimarySaveButton(overlay: HTMLElement | null): HTMLButtonElement | null {
  if (!overlay) return null;
  return overlay.querySelector('.modal-actions .btn-save, .btn-save');
}

/** Requests closing a modal overlay, prompting to save or discard when form inputs have unsaved changes. */
export async function requestCloseModalOverlay(overlay: HTMLElement | null): Promise<void> {
  if (!overlay) return;
  const g = getGlobals();
  const saveBtn = findPrimarySaveButton(overlay);
  const requiresGuard = Boolean(saveBtn);
  const dirty =
    requiresGuard &&
    typeof g.hasDialogUnsavedChanges === 'function' &&
    g.hasDialogUnsavedChanges(overlay);

  if (!dirty) {
    closeModalOverlayElement(overlay);
    return;
  }

  const choice =
    typeof g.showUnsavedChangesDialog === 'function' ? await g.showUnsavedChangesDialog() : 'discard';
  if (choice === 'discard') {
    closeModalOverlayElement(overlay);
    return;
  }
  if (choice === 'save' && saveBtn) {
    saveBtn.click();
  }
}

/** Installs global backdrop-click listeners for `.modal-overlay.active` elements once. */
export function installModalBackdropListeners(): void {
  if (typeof document === 'undefined' || backdropListenersBound) return;
  backdropListenersBound = true;

  document.addEventListener(
    'mousedown',
    (e: MouseEvent) => {
      const target = e.target as Element | null;
      const activeOverlay = target?.closest?.('.modal-overlay.active');
      if (!activeOverlay) {
        modalPanelMouseDown = false;
        return;
      }
      modalPanelMouseDown = Boolean(target?.closest?.('.modal'));
    },
    true,
  );

  document.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const overlay = target?.closest?.('.modal-overlay.active') as HTMLElement | null;
    if (!overlay || target !== overlay) return;
    if (modalPanelMouseDown) {
      modalPanelMouseDown = false;
      return;
    }
    if (e.button !== 0) return;
    modalPanelMouseDown = false;
    void requestCloseModalOverlay(overlay);
  });
}

/** Binds legacy `window.openModal` / `window.closeModal` compatibility aliases to `modalStore`. */
export function installModalWindowCompat(): void {
  const targets: ModalLifecycleGlobals[] = [globalThis as unknown as ModalLifecycleGlobals];
  if (typeof window !== 'undefined' && (window as unknown) !== globalThis) {
    targets.push(window as unknown as ModalLifecycleGlobals);
  }
  for (const target of targets) {
    target.openModal = openAppModal;
    target.closeModal = closeAppModal;
    target._closeModalOverlayElement = closeModalOverlayElement;
    target._requestCloseModalOverlay = requestCloseModalOverlay;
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
  for (const timer of closeTimers.values()) {
    clearTimeout(timer);
  }
  closeTimers.clear();
  modalPanelMouseDown = false;
  registeredModalElements.clear();
  if (store.getState().openModalIds.size === 0) return;
  store.setState({ openModalIds: new Set() });
}

export function useOpenModalIds(): ReadonlySet<string> {
  return store.useSelector((s) => s.openModalIds);
}
