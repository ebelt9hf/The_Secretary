import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { NoteEditorOverlay } from '../../src/components/note-editor/NoteEditorOverlay';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - NoteEditorOverlay portals the complete Note Editor panel ([data-react-note-editor="true"])
 *      into #note-edit-overlay, invokes idempotent window.bindNoteEditorDomEvents() once portal
 *      DOM mounts, preserves imperative style.display and .collapsed state across i18n
 *      re-renders, keeps childless contenteditable/imperative containers untouched, and delegates
 *      header/banner/toolbar/AI/nested-note actions to window globals.
 * 2. Regression Target:
 *    - Fails if any control ID, popover toggle, callback-ref display/.collapsed persistence,
 *      mount-time bindNoteEditorDomEvents hook, or click delegation breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated React unit test suite for NoteEditorOverlay (paired with
 *      tests/e2e/react-overlay-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM and window globals cleanly in afterEach.
 */

describe('NoteEditorOverlay React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="note-edit-overlay" style="display:none"></div>`;
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.StateBus;
    delete window.bindNoteEditorDomEvents;
    delete window._setupEditorToolbarFocusListeners;
    delete window.closeNoteOverlay;
    delete window.toggleMetadataCollapse;
    delete window.enterOverlayEditMode;
    delete window.deleteCurrentNote;
    delete window.openNoteShareModal;
    delete window.openNoteHistoryModal;
    delete window.openNoteInNewWindow;
    delete window.toggleFloatingChat;
    delete window.OmnibarController;
    delete window.DailyReviewController;
    delete window.reloadNoteFromDisk;
    delete window.dismissReloadBanner;
    delete window.ConflictResolverController;
    delete window.RefactorModalController;
    delete window.zoomEditor;
    delete window.toggleFormatAaPopover;
    delete window.insertMd;
    delete window.insertNoteLink;
    delete window.toggleInsertItemsPopover;
    delete window.toggleTodoPriority;
    delete window.closeInsertItemsPopover;
    delete window.toggleDecision;
    delete window.showLinkTodoPicker;
    delete window.openNoteTemplatePicker;
    delete window.generateNoteSummaryWithAI;
    delete window.analyzeCurrentNoteWithLLM;
    delete window.refactorCurrentNoteWithLLM;
    delete window.popoutNestedNoteToWindow;
    delete window.closeNestedNoteOverlay;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals full editor tree, triggers bindNoteEditorDomEvents, and preserves imperative DOM state', () => {
    const bindNoteEditorDomEvents = vi.fn();
    const setupFocusListeners = vi.fn();
    window.bindNoteEditorDomEvents = bindNoteEditorDomEvents;
    window._setupEditorToolbarFocusListeners = setupFocusListeners;

    render(<NoteEditorOverlay />);

    expect(
      document.querySelector('#note-edit-overlay [data-react-note-editor="true"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('#overlay-header [data-react-note-overlay-header="true"]'),
    ).not.toBeNull();
    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(1);
    expect(setupFocusListeners).toHaveBeenCalledTimes(1);

    const metaWrap = document.getElementById('edit-meta-wrap') as HTMLDivElement;
    const metaBtn = document.getElementById('btn-overlay-toggle-meta') as HTMLButtonElement;
    const editBtn = document.getElementById('overlay-edit-btn') as HTMLButtonElement;
    const aaPopover = document.getElementById('format-aa-popover') as HTMLDivElement;
    const insertPopover = document.getElementById('insert-items-popover') as HTMLDivElement;
    const nestedOverlay = document.getElementById('nested-note-overlay') as HTMLDivElement;
    const summaryEl = document.getElementById('edit-summary') as HTMLDivElement;
    const textareaEl = document.getElementById('edit-textarea') as HTMLDivElement;

    expect(metaWrap.classList.contains('collapsed')).toBe(true);
    expect(metaBtn.classList.contains('collapsed')).toBe(true);
    expect(editBtn.style.display).toBe('none');
    expect(aaPopover.style.display).toBe('none');
    expect(insertPopover.style.display).toBe('none');
    expect(nestedOverlay.style.display).toBe('none');
    expect(summaryEl.getAttribute('contenteditable')).toBe('true');
    expect(textareaEl.getAttribute('contenteditable')).toBe('true');

    // Simulate imperative DOM state mutations that must survive i18n re-renders
    metaWrap.classList.remove('collapsed');
    metaBtn.classList.remove('collapsed');
    editBtn.style.display = 'inline-flex';
    aaPopover.style.display = 'block';
    summaryEl.innerHTML = '<p>Keep summary content</p>';
    textareaEl.innerHTML = '<p>Keep body content</p>';

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'en' });
    });

    expect(metaWrap.classList.contains('collapsed')).toBe(false);
    expect(metaBtn.classList.contains('collapsed')).toBe(false);
    expect(editBtn.style.display).toBe('inline-flex');
    expect(aaPopover.style.display).toBe('block');
    expect(summaryEl.innerHTML).toBe('<p>Keep summary content</p>');
    expect(textareaEl.innerHTML).toBe('<p>Keep body content</p>');
  });

  it('delegates header, banner, toolbar, AI, and nested note actions to window callbacks', () => {
    const closeNoteOverlay = vi.fn();
    const toggleMetadataCollapse = vi.fn();
    const reloadNoteFromDisk = vi.fn();
    const dismissReloadBanner = vi.fn();
    const openConflictModal = vi.fn();
    const dismissConflictBanner = vi.fn();
    const cancelRefactor = vi.fn();
    const zoomEditor = vi.fn();
    const toggleFormatAaPopover = vi.fn();
    const insertMd = vi.fn();
    const insertNoteLink = vi.fn();
    const toggleInsertItemsPopover = vi.fn();
    const generateNoteSummaryWithAI = vi.fn();
    const analyzeCurrentNoteWithLLM = vi.fn();
    const refactorCurrentNoteWithLLM = vi.fn();
    const popoutNestedNoteToWindow = vi.fn();
    const closeNestedNoteOverlay = vi.fn();

    window.closeNoteOverlay = closeNoteOverlay;
    window.toggleMetadataCollapse = toggleMetadataCollapse;
    window.reloadNoteFromDisk = reloadNoteFromDisk;
    window.dismissReloadBanner = dismissReloadBanner;
    window.ConflictResolverController = {
      openModalForCurrentNote: openConflictModal,
      dismissBanner: dismissConflictBanner,
    };
    window.RefactorModalController = { cancelRefactor };
    window.zoomEditor = zoomEditor;
    window.toggleFormatAaPopover = toggleFormatAaPopover;
    window.insertMd = insertMd;
    window.insertNoteLink = insertNoteLink;
    window.toggleInsertItemsPopover = toggleInsertItemsPopover;
    window.generateNoteSummaryWithAI = generateNoteSummaryWithAI;
    window.analyzeCurrentNoteWithLLM = analyzeCurrentNoteWithLLM;
    window.refactorCurrentNoteWithLLM = refactorCurrentNoteWithLLM;
    window.popoutNestedNoteToWindow = popoutNestedNoteToWindow;
    window.closeNestedNoteOverlay = closeNestedNoteOverlay;

    render(<NoteEditorOverlay />);

    fireEvent.click(document.getElementById('btn-overlay-toggle-meta')!);
    fireEvent.click(document.getElementById('overlay-close-note-btn')!);
    expect(toggleMetadataCollapse).toHaveBeenCalledTimes(1);
    expect(closeNoteOverlay).toHaveBeenCalledWith(true);

    const reloadBtn = document.querySelector('#overlay-reload-banner button:first-of-type')!;
    const dismissBtn = document.querySelector('#overlay-reload-banner button:last-of-type')!;
    fireEvent.click(reloadBtn);
    fireEvent.click(dismissBtn);
    expect(reloadNoteFromDisk).toHaveBeenCalledTimes(1);
    expect(dismissReloadBanner).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-open-conflict-resolver')!);
    fireEvent.click(document.getElementById('btn-dismiss-conflict-banner')!);
    fireEvent.click(document.getElementById('btn-note-editor-ai-cancel')!);
    expect(openConflictModal).toHaveBeenCalledTimes(1);
    expect(dismissConflictBanner).toHaveBeenCalledTimes(1);
    expect(cancelRefactor).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('editor-zoom-out-btn')!);
    fireEvent.click(document.getElementById('editor-zoom-label')!);
    fireEvent.click(document.getElementById('editor-zoom-in-btn')!);
    expect(zoomEditor).toHaveBeenNthCalledWith(1, -1);
    expect(zoomEditor).toHaveBeenNthCalledWith(2, 0);
    expect(zoomEditor).toHaveBeenNthCalledWith(3, 1);

    fireEvent.click(document.getElementById('btn-format-aa')!);
    fireEvent.click(document.getElementById('btn-insert-items')!);
    expect(toggleFormatAaPopover).toHaveBeenCalledTimes(1);
    expect(toggleInsertItemsPopover).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('fmt-btn-bold')!);
    const linkNoteBtn = document.getElementById('fmt-link-note-btn')!;
    fireEvent.click(linkNoteBtn);
    expect(insertMd).toHaveBeenCalledWith('bold');
    expect(insertNoteLink).toHaveBeenCalledWith(linkNoteBtn);

    fireEvent.click(document.getElementById('btn-generate-summary-ai')!);
    fireEvent.click(document.getElementById('btn-ai-analyze')!);
    fireEvent.click(document.getElementById('btn-ai-refactor')!);
    expect(generateNoteSummaryWithAI).toHaveBeenCalledTimes(1);
    expect(analyzeCurrentNoteWithLLM).toHaveBeenCalledTimes(1);
    expect(refactorCurrentNoteWithLLM).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('nested-note-popout-btn')!);
    fireEvent.click(document.getElementById('nested-note-close-btn')!);
    expect(popoutNestedNoteToWindow).toHaveBeenCalledTimes(1);
    expect(closeNestedNoteOverlay).toHaveBeenCalledTimes(1);
  });
});
