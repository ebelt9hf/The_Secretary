import '../helpers/load-app-state.js';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { NoteEditorOverlay } from '../../src/components/note-editor/NoteEditorOverlay';
import {
  noteEditorStoreBridge,
  registerNoteEditorHostContainer,
  resetNoteEditorHostStore,
} from '../../src/store/noteEditorHostStore';
import { noteEditorRepository } from '../../src/store/ui/noteEditorRepository';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';

const NOTE_EDITOR_UI_DEFAULTS = {
  isMetaCollapsed: false,
  isViewMode: false,
  isBackVisible: false,
  isValidateVisible: false,
  isCloseVisible: true,
  formatPopover: null,
  insertPopover: null,
} as const;

function resetNoteEditorUi(): void {
  for (const [key, value] of Object.entries(NOTE_EDITOR_UI_DEFAULTS)) {
    noteEditorRepository.set(key as keyof typeof NOTE_EDITOR_UI_DEFAULTS, value as never);
  }
  overlaysRepository.set('noteEdit', false);
  overlaysRepository.set('nestedNote', false);
}

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - NoteEditorOverlay portals the complete Note Editor panel ([data-react-note-editor="true"])
 *      into #note-edit-overlay, switches cleanly between #note-edit-overlay, Daily Review Step 4
 *      (#dr-note-review-editor-container), and Daily Review Step 5 (#dr-step5-editor-container)
 *      via noteEditorStoreBridge.setHost, invokes idempotent window.bindNoteEditorDomEvents()
 *      on each host mount, preserves imperative style.display / .collapsed / view-mode
 *      contentEditable="false" state across i18n re-renders, and delegates header/banner/toolbar/AI/
 *      nested-note actions to window globals.
 * 2. Regression Target:
 *    - Fails if any control ID, host portal switch, popover toggle, callback-ref display/.collapsed/
 *      contentEditable persistence, mount-time bindNoteEditorDomEvents hook, or click delegation breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated React unit test suite for NoteEditorOverlay (paired with
 *      tests/e2e/react-overlay-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM and window globals cleanly in afterEach.
 */

describe('NoteEditorOverlay React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="dr-note-review-editor-container"></div>
      <div id="dr-step5-editor-container"></div>
    `;
    resetNoteEditorHostStore();
    registerNoteEditorHostContainer(
      'daily-review-step3',
      document.getElementById('dr-note-review-editor-container'),
    );
    registerNoteEditorHostContainer(
      'daily-review-step5',
      document.getElementById('dr-step5-editor-container'),
    );
    resetNoteEditorUi();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetNoteEditorHostStore();
    vi.restoreAllMocks();
    delete window.bindNoteEditorDomEvents;
    delete window._setupEditorToolbarFocusListeners;
    delete window.closeNoteOverlay;
    delete window.overlayBackdropClick;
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
    delete window.toggleAiFeatureEnabled;
    delete window.syncAiEditorButtonState;
    delete window.updateLLMToolbarVisibility;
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
    delete window.focusNoteImageFromStrip;
    delete window.removeNoteImageFromStrip;
    delete window.renderLatexInElement;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('keeps the text and tags of the open note when the editor moves to another host', () => {
    render(<NoteEditorOverlay />);
    act(() => noteEditorStoreBridge.setHost('daily-review-step3'));
    const fill = (id: string, html: string) => { document.getElementById(id)!.innerHTML = html; };
    fill('edit-textarea', '<p>Typed text</p>');
    fill('edit-summary', '<p>Short</p>');
    fill('editor-group', '<span class="tag-pill" data-tag="Client">Client</span>');

    act(() => noteEditorStoreBridge.setHost('overlay'));

    expect(document.getElementById('note-edit-overlay')!.contains(document.getElementById('edit-textarea'))).toBe(true);
    expect(document.getElementById('edit-textarea')!.innerHTML).toBe('<p>Typed text</p>');
    expect(document.getElementById('edit-summary')!.innerHTML).toBe('<p>Short</p>');
    expect(document.querySelectorAll('#editor-group .tag-pill')).toHaveLength(1);
  });

  it('portals full editor tree, triggers bindNoteEditorDomEvents, and renders its state from noteEditorRepository', () => {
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

    expect(metaWrap.classList.contains('collapsed')).toBe(false);
    expect(metaBtn.classList.contains('active')).toBe(true);
    expect(metaBtn.getAttribute('aria-expanded')).toBe('true');
    expect(editBtn.style.display).toBe('none');
    expect(aaPopover.style.display).toBe('none');
    expect(insertPopover.style.display).toBe('none');
    expect(nestedOverlay.style.display).toBe('none');
    expect(summaryEl.getAttribute('contenteditable')).toBe('true');
    expect(textareaEl.getAttribute('contenteditable')).toBe('true');

    // The rich text areas stay DOM-driven and keep their content across re-renders.
    summaryEl.innerHTML = '<p>Keep summary content</p>';
    textareaEl.innerHTML = '<p>Keep body content</p>';

    act(() => {
      noteEditorRepository.set('isMetaCollapsed', true);
      noteEditorRepository.set('isViewMode', true);
      noteEditorRepository.set('formatPopover', { top: 40, left: 20 });
      noteEditorRepository.set('metaTitlePreview', 'Weekly sync · 2026-12-20');
      window.StateBus?.emit?.('i18n:change', { lang: 'en' });
    });

    expect(metaWrap.classList.contains('collapsed')).toBe(true);
    expect(metaBtn.classList.contains('collapsed')).toBe(true);
    expect(metaBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById('edit-meta-chevron')!.classList.contains('collapsed')).toBe(true);
    expect(document.getElementById('edit-meta-title-preview')!.textContent).toBe('Weekly sync · 2026-12-20');
    expect(editBtn.style.display).toBe('');
    expect(document.getElementById('overlay-save-indicator')!.style.display).toBe('none');
    expect(aaPopover.style.display).toBe('flex');
    expect(aaPopover.style.top).toBe('40px');
    expect(document.getElementById('btn-format-aa')!.getAttribute('aria-expanded')).toBe('true');
    expect(summaryEl.innerHTML).toBe('<p>Keep summary content</p>');
    expect(textareaEl.innerHTML).toBe('<p>Keep body content</p>');
  });

  it('renders the save indicator states, with a retry button after an error', () => {
    const retrySaveNote = vi.fn();
    (window as unknown as { retrySaveNote: () => void }).retrySaveNote = retrySaveNote;
    render(<NoteEditorOverlay />);
    const indicator = document.getElementById('overlay-save-indicator')!;

    act(() => {
      noteEditorRepository.set('saveIndicator', { state: 'saving', label: 'Saving...', interval: '', tooltip: '' });
    });
    expect(indicator.className).toBe('save-indicator saving');
    expect(indicator.textContent).toBe('Saving...');

    act(() => {
      noteEditorRepository.set('saveIndicator', {
        state: 'error',
        label: 'Network issue',
        interval: '(2s)',
        tooltip: 'Retrying in 2s',
      });
    });
    expect(indicator.className).toBe('save-indicator error');
    expect(indicator.title).toBe('Retrying in 2s');
    expect(indicator.textContent).toContain('Network issue');
    expect(indicator.textContent).toContain('(2s)');
    const retryBtn = document.getElementById('overlay-save-retry-btn') as HTMLButtonElement;
    expect(retryBtn.title).toBe('Retry saving the note now');
    expect(retryBtn.textContent).toBe('Retry');
    fireEvent.click(retryBtn);
    expect(retrySaveNote).toHaveBeenCalledTimes(1);

    act(() => {
      noteEditorRepository.set('saveIndicator', { state: '', label: '', interval: '', tooltip: '' });
    });
    expect(indicator.className).toBe('save-indicator');
    expect(indicator.textContent).toBe('');
    delete (window as unknown as { retrySaveNote?: unknown }).retrySaveNote;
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

  it('switches portal hosts into Daily Review Step 3/4 and Step 5 while preserving click handlers and View Mode across i18n updates', () => {
    const bindNoteEditorDomEvents = vi.fn();
    const toggleMetadataCollapse = vi.fn();
    const markCurrentNoteAsReviewed = vi.fn();
    const toggleFormatAaPopover = vi.fn();
    const toggleInsertItemsPopover = vi.fn();

    window.bindNoteEditorDomEvents = bindNoteEditorDomEvents;
    window.toggleMetadataCollapse = toggleMetadataCollapse;
    window.DailyReviewController = { markCurrentNoteAsReviewed };
    window.toggleFormatAaPopover = toggleFormatAaPopover;
    window.toggleInsertItemsPopover = toggleInsertItemsPopover;

    render(<NoteEditorOverlay />);

    expect(noteEditorStoreBridge.getHost()).toBe('overlay');
    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(1);

    // Switch host synchronously into Daily Review Step 4 container
    act(() => {
      noteEditorStoreBridge.setHost('daily-review-step3');
    });
    expect(noteEditorStoreBridge.getHost()).toBe('daily-review-step3');
    expect(
      document.querySelector('#dr-note-review-editor-container [data-react-note-editor="true"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('#note-edit-overlay [data-react-note-editor="true"]'),
    ).toBeNull();
    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(2);

    // Embedded SVG + label span inside #overlay-validate-note-btn remain intact
    const validateBtn = document.getElementById('overlay-validate-note-btn') as HTMLButtonElement;
    expect(validateBtn.querySelector('svg')).not.toBeNull();
    expect(validateBtn.querySelector('.validate-note-label')).not.toBeNull();

    // React delegated clicks fire cleanly inside Daily Review host
    fireEvent.click(document.getElementById('btn-overlay-toggle-meta')!);
    fireEvent.click(validateBtn);
    fireEvent.click(document.getElementById('btn-format-aa')!);
    fireEvent.click(document.getElementById('btn-insert-items')!);
    expect(toggleMetadataCollapse).toHaveBeenCalledTimes(1);
    expect(markCurrentNoteAsReviewed).toHaveBeenCalledTimes(1);
    expect(toggleFormatAaPopover).toHaveBeenCalledTimes(1);
    expect(toggleInsertItemsPopover).toHaveBeenCalledTimes(1);

    // Switch host into Daily Review Step 5 container
    act(() => {
      noteEditorStoreBridge.setHost('daily-review-step5');
    });
    expect(noteEditorStoreBridge.getHost()).toBe('daily-review-step5');
    expect(
      document.querySelector('#dr-step5-editor-container [data-react-note-editor="true"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('#dr-note-review-editor-container [data-react-note-editor="true"]'),
    ).toBeNull();
    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(3);

    // Switch back to main overlay and verify View Mode DOM mutations survive i18n updates
    act(() => {
      noteEditorStoreBridge.setHost('overlay');
    });
    expect(
      document.querySelector('#note-edit-overlay [data-react-note-editor="true"]'),
    ).not.toBeNull();
    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(4);

    const panel = document.querySelector('#note-edit-overlay .overlay-panel') as HTMLElement;
    const summaryEl = document.getElementById('edit-summary') as HTMLElement;
    const textareaEl = document.getElementById('edit-textarea') as HTMLElement;
    const toolbarEl = document.getElementById('edit-toolbar') as HTMLElement;
    const editBtn = document.getElementById('overlay-edit-btn') as HTMLElement;

    summaryEl.contentEditable = 'false';
    textareaEl.contentEditable = 'false';

    act(() => {
      noteEditorRepository.set('isViewMode', true);
      window.StateBus?.emit?.('i18n:change', { lang: 'en' });
    });

    expect(panel.classList.contains('overlay-view-mode')).toBe(true);
    expect(summaryEl.contentEditable).toBe('false');
    expect(textareaEl.contentEditable).toBe('false');
    expect(toolbarEl.style.display).toBe('none');
    expect(editBtn.style.display).toBe('');
  });

  it('syncs AI Check, Perfect Note, and Summary AI controls declaratively via syncAiControls', async () => {
    const toggleAiFeatureEnabled = vi.fn().mockResolvedValue(undefined);
    const syncAiEditorButtonState = vi.fn();
    const updateLLMToolbarVisibility = vi.fn();
    window.toggleAiFeatureEnabled = toggleAiFeatureEnabled;
    window.syncAiEditorButtonState = syncAiEditorButtonState;
    window.updateLLMToolbarVisibility = updateLLMToolbarVisibility;

    render(<NoteEditorOverlay />);

    const analyzeBtn = document.getElementById('btn-ai-analyze') as HTMLButtonElement;
    const refactorBtn = document.getElementById('btn-ai-refactor') as HTMLButtonElement;
    const summaryBtn = document.getElementById('btn-generate-summary-ai') as HTMLButtonElement;

    act(() => {
      noteEditorStoreBridge.syncAiControls?.({
        synced: true,
        actionState: 'idle',
        llmEnabled: false,
        showAnalyze: true,
        showRefactor: false,
        showSummary: false,
      });
    });

    expect(analyzeBtn.style.display).toBe('inline-flex');
    expect(analyzeBtn.textContent?.trim()).toBe('Enable AI');
    expect(analyzeBtn.disabled).toBe(false);
    expect(refactorBtn.style.display).toBe('none');
    expect(summaryBtn.style.display).toBe('none');

    await act(async () => {
      fireEvent.click(analyzeBtn);
    });
    expect(toggleAiFeatureEnabled).toHaveBeenCalledTimes(1);
    expect(syncAiEditorButtonState).toHaveBeenCalledTimes(1);
    expect(updateLLMToolbarVisibility).toHaveBeenCalledTimes(1);

    act(() => {
      noteEditorStoreBridge.syncAiControls?.({
        synced: true,
        actionState: 'analyzing',
        llmEnabled: true,
        showAnalyze: true,
        showRefactor: true,
        showSummary: true,
      });
    });

    expect(analyzeBtn.disabled).toBe(true);
    expect(analyzeBtn.textContent?.trim()).toBe('Analyzing...');
    expect(analyzeBtn.querySelector('.spinner')).not.toBeNull();
    expect(analyzeBtn.title).toBe('AI note verification in progress...');
    expect(refactorBtn.disabled).toBe(true);
    expect(refactorBtn.style.display).toBe('inline-flex');
    expect(summaryBtn.disabled).toBe(true);
    expect(summaryBtn.textContent?.trim()).toBe('Queued...');

    act(() => {
      noteEditorStoreBridge.syncAiControls?.({
        synced: true,
        actionState: 'idle',
        llmEnabled: true,
        showAnalyze: true,
        showRefactor: true,
        showSummary: true,
      });
    });

    expect(analyzeBtn.disabled).toBe(false);
    expect(analyzeBtn.textContent?.trim()).toBe('AI Check');
    expect(refactorBtn.disabled).toBe(false);
    expect(summaryBtn.disabled).toBe(false);
  });

  it('renders NestedNoteOverlay via syncNestedNote (loading, loaded with tags and LaTeX, error, and close)', () => {
    const renderLatexSpy = vi.fn();
    window.renderLatexInElement = renderLatexSpy;

    render(<NoteEditorOverlay />);

    const nestedOverlay = document.getElementById('nested-note-overlay') as HTMLDivElement;
    const titleEl = document.getElementById('nested-note-title') as HTMLSpanElement;
    const bodyEl = document.getElementById('nested-note-body') as HTMLDivElement;

    act(() => {
      noteEditorStoreBridge.syncNestedNote?.({
        visible: true,
        loading: true,
        path: 'notes/a.html',
        title: 'Loading…',
        tags: [],
        bodyHtml: '',
      });
    });
    expect(nestedOverlay.style.display).toBe('flex');
    expect(nestedOverlay.classList.contains('active')).toBe(true);
    expect(titleEl.textContent).toBe('Loading…');
    expect(bodyEl.children.length).toBe(0);

    act(() => {
      noteEditorStoreBridge.syncNestedNote?.({
        visible: true,
        loading: false,
        path: 'notes/a.html',
        title: 'Architecture Spec',
        date: '2026-12-13',
        tags: [{ label: 'Platform', bg: '#eee', text: '#111' }],
        bodyHtml: '<p>Specs ready</p>',
      });
    });

    expect(titleEl.textContent).toBe('Architecture Spec');
    expect(bodyEl.textContent).toContain('2026-12-13');
    expect(bodyEl.textContent).toContain('Platform');
    expect(bodyEl.querySelector('.edit-preview-content')?.innerHTML).toBe('<p>Specs ready</p>');
    expect(renderLatexSpy).toHaveBeenCalledTimes(1);
    expect(renderLatexSpy).toHaveBeenCalledWith(bodyEl);

    act(() => {
      noteEditorStoreBridge.syncNestedNote?.({
        visible: true,
        loading: false,
        path: 'notes/a.html',
        title: 'Error',
        tags: [],
        bodyHtml: '',
        error: 'Disk read failed',
      });
    });
    expect(bodyEl.textContent).toBe('Disk read failed');

    act(() => {
      noteEditorStoreBridge.syncNestedNote?.({
        visible: false,
        loading: false,
        path: null,
        title: '',
        tags: [],
        bodyHtml: '',
      });
    });
    expect(nestedOverlay.style.display).toBe('none');
    expect(nestedOverlay.classList.contains('active')).toBe(false);
  });

  it('renders NoteEditorMetadata image strip thumbnails and delegates focus/remove actions via syncImageStrip', () => {
    const focusSpy = vi.fn();
    const removeSpy = vi.fn();
    window.focusNoteImageFromStrip = focusSpy;
    window.removeNoteImageFromStrip = removeSpy;

    render(<NoteEditorOverlay />);

    const row = document.getElementById('overlay-images-row') as HTMLDivElement;
    const strip = document.getElementById('overlay-images-strip') as HTMLDivElement;
    expect(row.style.display).toBe('none');

    const item = {
      src: 'blob:demo-image',
      id: 'img-1',
      assetPath: 'assets/demo.png',
      tagHtml: '<img src="blob:demo-image" data-id="img-1">',
    };

    act(() => {
      noteEditorStoreBridge.syncImageStrip?.([item]);
    });

    expect(row.style.display).toBe('flex');
    const thumb = strip.querySelector('img.edit-img-thumb') as HTMLImageElement;
    const delBtn = strip.querySelector('button.edit-img-thumb-del') as HTMLButtonElement;
    expect(thumb).not.toBeNull();
    expect(thumb.getAttribute('src')).toBe('blob:demo-image');
    expect(thumb.title).toBe('Scroll to and select image in note');
    expect(delBtn.title).toBe('Remove this image from note');
    expect(delBtn.title).not.toBe(delBtn.textContent?.trim());

    fireEvent.click(thumb);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy).toHaveBeenCalledWith(item);

    fireEvent.click(delBtn);
    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith(item);

    act(() => {
      noteEditorStoreBridge.syncImageStrip?.([]);
    });
    expect(row.style.display).toBe('none');
    expect(strip.children.length).toBe(0);
  });

  it('portals #note-edit-overlay directly to document.body, renders its open state from overlaysRepository, and delegates backdrop clicks', () => {
    const overlayBackdropClick = vi.fn();
    window.overlayBackdropClick = overlayBackdropClick;

    render(<NoteEditorOverlay />);

    const backdrop = document.getElementById('note-edit-overlay') as HTMLDivElement;
    expect(backdrop.parentElement).toBe(document.body);
    expect(backdrop.getAttribute('role')).toBe('dialog');
    expect(backdrop.getAttribute('aria-modal')).toBe('true');
    expect(backdrop.getAttribute('aria-labelledby')).toBe('edit-title');
    expect(backdrop.style.display).toBe('none');
    expect(backdrop.classList.contains('note-edit-overlay')).toBe(true);

    act(() => {
      overlaysRepository.set('noteEdit', true);
      noteEditorRepository.set('overlayZIndex', '3500');
      window.StateBus?.emit?.('i18n:change', { lang: 'fr' });
    });
    expect(backdrop.style.display).toBe('flex');
    expect(backdrop.style.zIndex).toBe('3500');
    expect(backdrop.classList.contains('active')).toBe(true);

    // flush renders at once, so classic code can focus the title right after opening
    act(() => overlaysRepository.set('noteEdit', false));
    overlaysRepository.set('noteEdit', true);
    noteEditorStoreBridge.flush!();
    expect(backdrop.style.display).toBe('flex');

    // Clicking inside panel does not bubble to backdrop
    const panel = backdrop.querySelector('.overlay-panel') as HTMLElement;
    fireEvent.click(panel);
    expect(overlayBackdropClick).not.toHaveBeenCalled();

    // Clicking directly on backdrop delegates to window.overlayBackdropClick with nativeEvent
    fireEvent.click(backdrop);
    expect(overlayBackdropClick).toHaveBeenCalledTimes(1);
    expect(overlayBackdropClick.mock.calls[0][0]).toBeInstanceOf(MouseEvent);
  });
});
