import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import '../helpers/install-secretary-ui.js';
import { WorkspaceModals } from '../../src/components/modals/WorkspaceModals';
import { RefactorModals } from '../../src/components/modals/RefactorModals';
import '../../src/bridge/stateBus';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceModals portals all 12 workspace/note-action/decision/template/share/history/
 *      workstream/lightbox modals into their host roots, invokes bindNoteEditorDomEvents() on
 *      mount so #nn-content autocomplete/paste listeners attach, keeps imperative hosts childless,
 *      and preserves imperative DOM overrides across React i18n:change re-renders.
 *    - RefactorModals portals #modal-refactor-clarifications and #modal-refactor-proposals with
 *      94vw/90vh boundaries, formatting toolbar actions, and imperative display/class persistence.
 * 2. Regression Target:
 *    - Fails if any modal root fails to portal, imperative display/readOnly/active overrides are
 *      clobbered on i18n:change, bindNoteEditorDomEvents is skipped, or window callbacks break.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated happy-dom unit suite for WorkspaceModals and RefactorModals (complemented by
 *      button delegation tests in app-buttons-overlays-and-modals.test.js and live Chromium E2E
 *      in tests/e2e/react-modals.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up React mounts, DOM, and window globals in afterEach.
 */

const MODAL_HOST_IDS = [
  'modal-new-note',
  'modal-label-manager',
  'modal-new-todo',
  'modal-attach-context',
  'modal-collab-details',
  'modal-edit-decision',
  'modal-export-decisions',
  'modal-template-picker',
  'modal-note-share',
  'modal-note-history',
  'modal-delete-workstream',
  'modal-refactor-clarifications',
  'modal-refactor-proposals',
];

describe('WorkspaceModals & RefactorModals React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML =
      MODAL_HOST_IDS.map((id) => `<div class="modal-overlay" id="${id}"></div>`).join('\n') +
      '\n<dialog id="note-image-lightbox" class="note-image-lightbox"></dialog>';
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.bindNoteEditorDomEvents;
    delete window.closeModal;
    delete window.createNewNote;
    delete window.createNewTodo;
    delete window.updateNewTodoPinColor;
    delete window.closeNoteImageLightbox;
    delete window.RefactorModalController;
    delete window.switchShareTab;
    delete window.copyFormattedShareText;
    delete window.createManualSnapshotFromUI;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals all WorkspaceModals, binds note editor DOM events on mount, and preserves imperative state', () => {
    const bindNoteEditorDomEvents = vi.fn();
    const closeModal = vi.fn();
    const createNewNote = vi.fn();
    const createNewTodo = vi.fn();
    const updateNewTodoPinColor = vi.fn();
    const closeNoteImageLightbox = vi.fn();

    window.bindNoteEditorDomEvents = bindNoteEditorDomEvents;
    window.closeModal = closeModal;
    window.createNewNote = createNewNote;
    window.createNewTodo = createNewTodo;
    window.updateNewTodoPinColor = updateNewTodoPinColor;
    window.closeNoteImageLightbox = closeNoteImageLightbox;

    render(<WorkspaceModals />);

    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(1);

    for (const id of MODAL_HOST_IDS.slice(0, 11)) {
      expect(document.querySelector(`#${id} [data-react-modal="true"]`)).not.toBeNull();
    }
    expect(document.querySelector('#note-image-lightbox [data-react-modal="true"]')).not.toBeNull();

    // Childless hosts for legacy innerHTML injection
    expect(document.getElementById('label-manager-body')?.children.length).toBe(0);
    expect(document.getElementById('nt-owner-picker')?.children.length).toBe(0);
    expect(document.getElementById('attach-modal-content')).not.toBeNull();
    expect(document.getElementById('attach-modal-search')).not.toBeNull();
    expect(document.getElementById('template-picker-grid')?.children.length).toBe(0);
    expect(document.getElementById('note-history-list')?.children.length).toBe(0);

    // Imperative state preservation across i18n:change
    const emailPreview = document.getElementById('share-export-email-preview') as HTMLElement;
    const shareEmailBtn = document.getElementById('share-tab-email-btn') as HTMLElement;
    const shareSlackBtn = document.getElementById('share-tab-slack-btn') as HTMLElement;
    expect(emailPreview.style.display).toBe('none');
    expect(shareSlackBtn.classList.contains('active')).toBe(true);

    emailPreview.style.display = 'block';
    shareSlackBtn.classList.remove('active');
    shareEmailBtn.classList.add('active');

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'fr' });
    });

    expect(emailPreview.style.display).toBe('block');
    expect(shareSlackBtn.classList.contains('active')).toBe(false);
    expect(shareEmailBtn.classList.contains('active')).toBe(true);

    // Verify action wiring
    fireEvent.click(document.querySelector('#modal-new-note .btn-save')!);
    fireEvent.change(document.getElementById('nt-priority')!, { target: { value: 'Q1' } });
    fireEvent.click(document.querySelector('#modal-new-todo .btn-save')!);
    fireEvent.click(document.querySelector('#note-image-lightbox .note-image-lightbox-close')!);

    expect(createNewNote).toHaveBeenCalledTimes(1);
    expect(updateNewTodoPinColor).toHaveBeenCalledWith('Q1');
    expect(createNewTodo).toHaveBeenCalledTimes(1);
    expect(closeNoteImageLightbox).toHaveBeenCalledTimes(1);
  });

  it('portals RefactorModals with 94vw/90vh bounds, format toolbar delegation, and tabs rendered from state', () => {
    const formatProposal = vi.fn();
    const switchTab = vi.fn();
    window.RefactorModalController = {
      formatProposal,
      switchTab,
    };

    render(<RefactorModals />);

    const proposalsModal = document.querySelector(
      '#modal-refactor-proposals .refactor-proposals-modal',
    ) as HTMLElement;
    expect(proposalsModal).not.toBeNull();
    expect(proposalsModal.style.maxWidth).toBe('94vw');
    expect(proposalsModal.style.maxHeight).toBe('90vh');

    const tabC = document.getElementById('tab-proposal-c') as HTMLElement;
    const tabB = document.getElementById('tab-proposal-b') as HTMLElement;
    const tabA = document.getElementById('tab-proposal-a') as HTMLElement;
    const scratchpadPane = document.getElementById('refactor-scratchpad-pane') as HTMLElement;

    expect(tabC.style.display).toBe('none');
    expect(scratchpadPane.style.display).toBe('none');
    expect(tabA.classList.contains('active')).toBe(true);

    act(() => {
      window.SecretaryUI.refactor.set('isOptionCAvailable', true);
      window.SecretaryUI.refactor.set('activeTab', 'B');
    });

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'de' });
    });

    expect(tabC.style.display).toBe('inline-flex');
    expect(tabA.classList.contains('active')).toBe(false);
    expect(tabB.classList.contains('active')).toBe(true);

    fireEvent.click(document.querySelector('#refactor-modal-format-toolbar .fmt-bold')!);
    fireEvent.click(tabB);

    expect(formatProposal).toHaveBeenCalledWith('bold');
    expect(switchTab).toHaveBeenCalledWith('B');
  });
});
