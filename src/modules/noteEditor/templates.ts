// The templates for a new text.
import { closeAppModal, openAppModal } from '../../store/modalStore';
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { noteEditorModalsStoreBridge } from '../../store/noteEditorModalsStore';
import { scheduleAutoSave } from './autosave';
import { _setUI, _uiRepo, overlayWin } from './shared';
import type { OverlayNoteRecord, OverlaySnapshotItem } from './types';
import { syncPreview } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const StorageAPI: {
  _deleteNoteTier1?: (id: string, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  writeAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  readAsset?: (relPath: string) => Promise<string | null>;
  on?: (event: string, cb: (e: any) => void) => void;
  saveSnapshot?: (path: string, html: string, reason?: string) => Promise<void>;
  listSnapshots: (path: string) => Promise<OverlaySnapshotItem[]>;
  restoreSnapshot: (path: string, snapshotId: string) => Promise<string>;
  getNoteFromCache: (path: string) => string | null | undefined;
};
declare const NoteTemplateManager: {
  getTemplates: (lang: string) => Array<{ id: string; name: string; description: string; headers?: string[] }>;
  getTemplateHTML: (id: string, lang: string) => string;
};
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function sanitizeHTML(html: string): string;
declare function stripHtmlTags(html: string): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sample?: string): string;

export function getDefaultNoteTemplateHTML(lang?: string, options: string | { context?: string; description?: string } = {}): string {
  const l = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
  const goalHeader = t('common.goal', { lang: l }) || 'Goal';
  const notesHeader = t('common.notes', { lang: l }) || 'Notes';
  const decisionsHeader = t('common.decisions', { lang: l }) || 'Decisions';
  const actionsHeader = t('common.actions', { lang: l }) || 'Action Items';
  const context = (typeof options === 'string' ? options : (options?.context || options?.description || '')).trim();

  return `
<h1>${escH(goalHeader)}</h1>
<p>${context ? escH(context) : ''}</p>
<h1>${escH(notesHeader)}</h1>
<p></p>
<h1>${escH(decisionsHeader)}</h1>
<p></p>
<h1>${escH(actionsHeader)}</h1>
<p></p>
  `.trim();
}

export function openNoteTemplatePicker(defaultLang?: string): void {
  const initialLang = defaultLang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');

  // Detect whether note has existing text/content
  const ta = getMainEditorElement();
  let hasExistingContent = false;
  if (ta) {
    const rawContent = ta.contentEditable === 'true' ? ta.innerHTML : (currentNote?.mainHTML || (ta as unknown as HTMLTextAreaElement).value || '');
    const cleanText = (typeof stripHtmlTags === 'function' ? stripHtmlTags(rawContent) : rawContent).replace(/&nbsp;/g, ' ').trim();
    hasExistingContent = cleanText.length > 0;
  }

  _setUI('templatePicker', {
    lang: initialLang,
    isMerge: hasExistingContent,
    isMergeVisible: hasExistingContent,
  });

  renderTemplatePickerGrid(initialLang);
  openAppModal('modal-template-picker');
}
window.openNoteTemplatePicker = openNoteTemplatePicker;

export function onTemplatePickerLanguageChange(val: string): void {
  renderTemplatePickerGrid(val);
}
overlayWin().onTemplatePickerLanguageChange = onTemplatePickerLanguageChange;

export function renderTemplatePickerGrid(lang?: string): void {
  if (typeof NoteTemplateManager === 'undefined') return;

  const activeLang = lang || _uiRepo('templatePicker')?.get('lang') || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');
  const templates = NoteTemplateManager.getTemplates(activeLang);

  const modalsBridge = noteEditorModalsStoreBridge;
  if (modalsBridge && typeof modalsBridge.syncTemplatePicker === 'function') {
    modalsBridge.syncTemplatePicker({
      activeLang,
      templates: templates.map((tpl) => ({
        id: tpl.id,
        name: tpl.name || '',
        description: tpl.description || '',
        headers: Array.isArray(tpl.headers) ? tpl.headers : [],
      })),
      onSelectTemplate: (templateId: string, targetLang: string, shouldMerge: boolean) => {
        applyTemplateToCurrentNote(templateId, targetLang, { merge: shouldMerge });
        closeAppModal('modal-template-picker');
      },
    });
  }
}

export function applyTemplateToCurrentNote(templateId: string, lang?: string, options: { merge?: boolean } = {}): void {
  if (typeof NoteTemplateManager === 'undefined') return;
  const targetLang = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');
  const tplHTML = NoteTemplateManager.getTemplateHTML(templateId, targetLang);
  const ta = getMainEditorElement();
  if (!ta) return;

  const taInput = ta as unknown as { value?: string };
  const currentContent = ta.contentEditable === 'true' ? ta.innerHTML : (currentNote?.mainHTML || taInput.value || '');
  const cleanExisting = (typeof stripHtmlTags === 'function' ? stripHtmlTags(currentContent) : currentContent).replace(/&nbsp;/g, ' ').trim();
  const shouldMerge = Boolean(options.merge && cleanExisting.length > 0);

  // Auto-save pre-template snapshot
  if (currentNote && currentNote.path && typeof StorageAPI !== 'undefined' && StorageAPI.saveSnapshot) {
    try {
      if (currentContent && currentContent.trim()) {
        StorageAPI.saveSnapshot(currentNote.path, currentContent, 'pre-template');
      }
    } catch (e) {}
  }

  if (ta.contentEditable === 'true') {
    const rawApplied = shouldMerge ? currentContent.trim() + '<p><br></p>' + tplHTML : tplHTML;
    ta.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(rawApplied) : rawApplied;
  } else {
    if (shouldMerge) {
      taInput.value = currentContent.trim() + '\n\n' + tplHTML;
    } else {
      taInput.value = tplHTML;
    }
  }

  if (typeof syncPreview === 'function') syncPreview();
  if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  toast(t('templates.templateApplied', { lang: targetLang }) || 'Template applied!');
}
overlayWin().applyTemplateToCurrentNote = applyTemplateToCurrentNote;
