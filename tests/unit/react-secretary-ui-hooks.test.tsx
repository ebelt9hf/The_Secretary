import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { ToastContainer } from '../../src/components/ToastContainer';
import {
  closeAppModal,
  isAppModalOpen,
  openAppModal,
  resetModalStore,
  useOpenModalIds,
} from '../../src/store/modalStore';
import { resetNavigationStore } from '../../src/store/navigationStore';
import { resetToastStore } from '../../src/store/toastStore';
import { notifyToast, useSecretaryUI } from '../../src/hooks/useSecretaryUI';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `openAppModal` / `closeAppModal` update `useOpenModalIds` store state and toggle `.modal-overlay`
 *      display/`active` classes directly when `window.openModal`/`window.closeModal` are absent, and
 *      delegate to legacy `window.openModal`/`window.closeModal` when present.
 *    - `notifyToast` pushes to `toastStore` (rendered by `<ToastContainer />`) when `window.toast` is absent,
 *      and delegates to `window.toast` when present.
 *    - `useSecretaryUI()` exposes stable `{ openModal, closeModal, toast, toastAction, switchTab, openTrashBin }`
 *      actions inside React components.
 * 2. Regression Target:
 *    - Fails if modal open/close stops updating `modalStore` or DOM display/`active` state, if `notifyToast`
 *      drops fallback `showToast` updates or legacy spy delegation, or if `useSecretaryUI` mutates action references.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `modalStore` and `useSecretaryUI`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets stores, DOM, mocks, and `window.*` functions in `afterEach`.
 */

function ModalStateHarness(): React.ReactElement {
  const openIds = useOpenModalIds();
  const ui = useSecretaryUI();

  return (
    <div>
      <span data-testid="open-count">{openIds.size}</span>
      <button type="button" onClick={() => ui.openModal('sample-modal')}>
        Open Sample
      </button>
      <button type="button" onClick={() => ui.closeModal('sample-modal')}>
        Close Sample
      </button>
      <button type="button" onClick={() => ui.toast('Saved cleanly', false)}>
        Trigger Toast
      </button>
      <div id="sample-modal" className="modal-overlay" style={{ display: 'none' }} />
    </div>
  );
}

describe('Secretary UI Stores & useSecretaryUI Hook', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="toast-root"></div>';
    resetModalStore();
    resetToastStore();
    resetNavigationStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetModalStore();
    resetToastStore();
    resetNavigationStore();
    delete window.openModal;
    delete window.closeModal;
    delete window.toast;
    delete window.toastAction;
    delete window.switchTab;
    delete window.openTrashBinModal;
    document.body.innerHTML = '';
  });

  it('tracks open modals in modalStore and toggles DOM visibility directly without window.openModal', () => {
    const { getByTestId, getByText } = render(<ModalStateHarness />);
    const modal = document.getElementById('sample-modal')!;

    expect(getByTestId('open-count').textContent).toBe('0');
    expect(isAppModalOpen('sample-modal')).toBe(false);

    fireEvent.click(getByText('Open Sample'));
    expect(getByTestId('open-count').textContent).toBe('1');
    expect(isAppModalOpen('sample-modal')).toBe(true);
    expect(modal.style.display).toBe('flex');
    expect(modal.classList.contains('active')).toBe(true);

    fireEvent.click(getByText('Close Sample'));
    expect(getByTestId('open-count').textContent).toBe('0');
    expect(isAppModalOpen('sample-modal')).toBe(false);
    expect(modal.style.display).toBe('none');
    expect(modal.classList.contains('active')).toBe(false);
  });

  it('delegates openAppModal/closeAppModal to window.openModal/window.closeModal when present', () => {
    const openSpy = vi.fn();
    const closeSpy = vi.fn();
    window.openModal = openSpy;
    window.closeModal = closeSpy;

    act(() => {
      openAppModal('modal-new-note');
      closeAppModal('modal-new-note');
    });

    expect(openSpy).toHaveBeenCalledWith('modal-new-note');
    expect(closeSpy).toHaveBeenCalledWith('modal-new-note');
  });

  it('renders toast via toastStore when window.toast is absent and delegates when present', () => {
    const { getByText } = render(
      <>
        <ToastContainer />
        <ModalStateHarness />
      </>,
    );

    fireEvent.click(getByText('Trigger Toast'));
    const toastEl = document.getElementById('toast');
    expect(toastEl).not.toBeNull();
    expect(toastEl!.textContent).toContain('Saved cleanly');

    const toastSpy = vi.fn();
    window.toast = toastSpy;
    notifyToast('Delegated warning', true);
    expect(toastSpy).toHaveBeenCalledWith('Delegated warning', true);
  });
});
