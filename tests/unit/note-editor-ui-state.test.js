import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import {
  registerContainerElement,
  registerDateInputElement,
  registerMainEditorElement,
  registerSummaryEditorElement,
  registerTitleInputElement,
  resetNoteEditorHostStore,
} from '../../src/store/noteEditorHostStore';
import { newNoteDraftRepository } from '../../src/store/ui/newNoteDraftRepository';
import { noteEditorRepository } from '../../src/store/ui/noteEditorRepository';
import { shareExportRepository } from '../../src/store/ui/shareExportRepository';
import { templatePickerRepository } from '../../src/store/ui/templatePickerRepository';

const UI_REPOS = {
  noteEditor: noteEditorRepository,
  shareExport: shareExportRepository,
  templatePicker: templatePickerRepository,
  newNoteDraft: newNoteDraftRepository,
};

// `src/modules/overlay.ts` publishes its state to the UI repositories; React renders it.
describe('Note editor state published by src/modules/overlay.ts', () => {
  const ui = (repo, key) => UI_REPOS[repo].get(key);

  beforeAll(() => {
    globalThis.t = (key) => key;
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/app-notes.js', 'js/app-overlay.js']);
  });

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <input id="edit-title" value="Weekly sync"><input id="edit-date" value="2026-12-21">
      <div id="editor-group"></div><div id="edit-textarea" contenteditable="true"><p>Hello</p></div>
      <div id="edit-summary" contenteditable="true"></div>
      <textarea id="nn-content"></textarea>`;
    document.getElementById('edit-textarea').contentEditable = 'true';
    registerTitleInputElement(document.getElementById('edit-title'));
    registerDateInputElement(document.getElementById('edit-date'));
    registerContainerElement('editor-group', document.getElementById('editor-group'));
    registerMainEditorElement(document.getElementById('edit-textarea'));
    registerSummaryEditorElement(document.getElementById('edit-summary'));
    registerContainerElement('nn-content', document.getElementById('nn-content'));
    globalThis.toast = vi.fn();
    globalThis.openModal = vi.fn();
    globalThis.closeModal = vi.fn();
    globalThis.currentNote = { id: 'n1', path: 'notes/n1.html', title: 'Weekly sync', mainHTML: '<p>Hello</p>' };
  });

  afterEach(() => {
    resetNoteEditorHostStore();
    registerContainerElement('editor-group', null);
    registerContainerElement('nn-content', null);
    vi.useRealTimers();
    globalThis.currentNote = null;
  });

  it('view mode sets isViewMode, the header buttons and the read-only text areas', () => {
    setOverlayViewMode(true);
    expect(ui('noteEditor', 'isViewMode')).toBe(true);
    expect(ui('noteEditor', 'isDeleteVisible')).toBe(true);
    expect(ui('noteEditor', 'isNewWindowVisible')).toBe(true);
    expect(document.getElementById('edit-textarea').contentEditable).toBe('false');
    expect(hasUnsavedNoteOverlayChanges()).toBe(false);
    setOverlayViewMode(false);
    expect(ui('noteEditor', 'isViewMode')).toBe(false);
    expect(document.getElementById('edit-textarea').contentEditable).toBe('true');
  });

  it('mirrors the title, date and tags, and publishes the title preview', () => {
    noteEditorRepository.set('title', 'Weekly sync');
    noteEditorRepository.set('date', '2026-12-21');
    populateTagEditor('editor-group', ['Corporate'], 'group');
    _updateMetaTitlePreview();
    expect(ui('noteEditor', 'title')).toBe('Weekly sync');
    expect(ui('noteEditor', 'date')).toBe('2026-12-21');
    expect(ui('noteEditor', 'groupTags')).toEqual(['Corporate']);
    expect(ui('noteEditor', 'metaTitlePreview')).toBe('Weekly sync · 2026-12-21 · Corporate');
  });

  it('changing only the date saves the note and updates the title preview', () => {
    bindNoteEditorDomEvents();
    globalThis.autoSaveNote = vi.fn().mockResolvedValue(true);
    const date = document.getElementById('edit-date');
    date.value = '2026-12-24';
    date.dispatchEvent(new Event('input', { bubbles: true }));
    expect(ui('noteEditor', 'metaTitlePreview')).toBe('Weekly sync · 2026-12-24');
    vi.advanceTimersByTime(2000);
    expect(globalThis.autoSaveNote).toHaveBeenCalled();
  });

  it('banners are booleans', () => {
    ConflictResolverController.showBanner();
    noteEditorRepository.set('isReloadBannerVisible', true);
    expect(ui('noteEditor', 'isConflictBannerVisible')).toBe(true);
    ConflictResolverController.hideBanner();
    dismissReloadBanner();
    expect(ui('noteEditor', 'isConflictBannerVisible')).toBe(false);
    expect(ui('noteEditor', 'isReloadBannerVisible')).toBe(false);
  });

  it('restricts the toolbar while the summary has the focus', () => {
    updateToolbarForFocusedElement(document.getElementById('edit-summary'));
    expect(ui('noteEditor', 'isSummaryFocused')).toBe(true);
    updateToolbarForFocusedElement(document.getElementById('edit-textarea'));
    expect(ui('noteEditor', 'isSummaryFocused')).toBe(false);
  });

  it('the share dialog gets its text and email preview, and the copied hint disappears again', async () => {
    window._currentShareNoteData = { title: 'Weekly sync', mainHTML: '<p>Hello</p>' };
    switchShareTab('email');
    expect(ui('shareExport', 'emailPreview')).toContain('Hello');
    expect(ui('shareExport', 'text')).toContain('<p>Hello</p>');
    expect(ui('shareExport', 'text')).toContain('<!DOCTYPE html>');
    switchShareTab('markdown');
    expect(ui('shareExport', 'text')).toContain('Hello');
    expect(ui('shareExport', 'emailPreview')).toBe('');

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await copyFormattedShareText();
    vi.unstubAllGlobals();
    expect(writeText).toHaveBeenCalledWith(ui('shareExport', 'text'));
    expect(ui('shareExport', 'isCopied')).toBe(true);
    vi.advanceTimersByTime(2500);
    expect(ui('shareExport', 'isCopied')).toBe(false);
  });

  it('the template picker offers merging only when the note has text', () => {
    openNoteTemplatePicker('de');
    expect(ui('templatePicker', 'lang')).toBe('de');
    expect(ui('templatePicker', 'isMerge')).toBe(true);
    expect(ui('templatePicker', 'isMergeVisible')).toBe(true);
    document.getElementById('edit-textarea').innerHTML = '';
    openNoteTemplatePicker('fr');
    expect(ui('templatePicker', 'isMerge')).toBe(false);
    expect(ui('templatePicker', 'isMergeVisible')).toBe(false);
  });

  it('createNewNote reads the draft and clears it after saving', async () => {
    const draft = newNoteDraftRepository;
    draft.set('title', '  From draft ');
    draft.set('date', '2026-12-21');
    draft.set('major', 'Alpha');
    document.getElementById('nn-content').value = 'Body text';
    const written = [];
    globalThis.StorageAPI = { writeNoteContent: vi.fn(async (path, html) => written.push(html)) };
    globalThis.processAndExternalizeImages = async (html) => html;
    for (const name of ['upsertManifest', 'renderFilterChips']) globalThis[name] = vi.fn();
    for (const name of ['saveManifest', 'rebuildIndexHTML', 'renderBoard', 'openNoteOverlay', 'switchTab']) {
      globalThis[name] = vi.fn().mockResolvedValue(true);
    }
    await createNewNote();
    expect(globalThis.toast.mock.calls).toEqual([['common.noteCreated']]);
    expect(globalThis.upsertManifest).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'From draft', date: '2026-12-21', major_topic_tags: ['Alpha'] }),
    );
    expect(written[0]).toContain('Body text');
    expect([draft.get('title'), draft.get('content'), draft.get('major')]).toEqual(['', '', '']);
  });
});
