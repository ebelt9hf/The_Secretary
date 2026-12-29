// The decisions in the text of a note, and changing them in its file.
import { changeNote } from '../../store/domain/notesStore';
import { getContainerElement, getMainEditorElement, getSummaryEditorElement } from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { readTagEditor } from './tagEditor';
import type { OverlayDecisionRecord, OverlayNoteRecord, OverlaySaveChanges, OverlaySnapshotItem } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare let decisionsList: OverlayDecisionRecord[];
declare let pendingDecisionsList: OverlayDecisionRecord[];
declare let collaborativeDataCache: Record<string, any> | null | undefined;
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
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function getMetaByPath(path: string): OverlayNoteRecord | null | undefined;
declare function upsertMeta(note: OverlayNoteRecord): void;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function applyNoteEdits(originalHtml: string | null | undefined, changes: OverlaySaveChanges): string;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function notifyDailyReviewNoteChanged(path?: string | null, opts?: Record<string, unknown>): void;
declare function encodeTagListToStorage(list: readonly string[]): string;
declare function decodeTagListFromStorage(raw: string): string[];
declare function parseNoteContentForCollab(html: string, path?: string): Record<string, any>;
declare function rebuildCollaborativeAggregates(): void;
declare function extractDecisionsFromHTML(html: string): OverlayDecisionRecord[];
declare function getAllMetadataDecisionEntries(): OverlayDecisionRecord[];
declare function openEditDecisionModal(dec: OverlayDecisionRecord, opts?: Record<string, unknown>): void;

export async function toggleDecision(): Promise<void> {
  const ta = getMainEditorElement();
  if (ta) ta.focus();
  try {
    const isRich = ta && ta.contentEditable === 'true';
    const sel = window.getSelection();
    const taInput = ta as unknown as HTMLTextAreaElement | null;
    const hasSelection = isRich
      ? !!(sel && sel.rangeCount && sel.toString().trim() !== '')
      : !!(taInput && taInput.selectionStart !== taInput.selectionEnd);
    if (hasSelection) {
      if (await wrapSelectionWithDecision()) {
        toast(t('common.selectionMarkedDecision') || 'Selection marked as Decision');
        return;
      }
    } else {
      if (await wrapSelectionWithDecision()) {
        return;
      }
    }
  } catch (e) { console.error('Decision insertion failed:', e); }
}

export async function wrapSelectionWithDecision(): Promise<boolean> {
  const ta = getMainEditorElement();
  if (!ta) return false;
  const isRich = ta.contentEditable === 'true';

  let range: Range | null = null;
  let selectedText = 'New Decision';
  let start: number | null = null;
  let end: number | null = null;

  if (isRich) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      range = selection.getRangeAt(0).cloneRange();
      selectedText = range.toString().trim() || 'New Decision';
    }
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    start = taInput.selectionStart;
    end = taInput.selectionEnd;
  }

  const status = 'active';
  const badgeText = `!decision:${status}`;

  if (isRich) {
    if (!range) return false;
    const containerNode = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? (range.commonAncestorContainer as Element)
      : range.commonAncestorContainer.parentElement;
    const existingDecWrapper = containerNode?.closest?.('.note-decision-wrapper');
    if (existingDecWrapper) {
      const textSpan = existingDecWrapper.querySelector<HTMLElement>('.note-decision-text');
      if (textSpan) {
        textSpan.focus();
        return true;
      }
    }
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }

    const span = document.createElement('span');
    span.className = 'note-decision-wrapper note-decision-draft';
    span.dataset.decisionStatus = status;
    span.dataset.decisionText = '';
    span.setAttribute('contenteditable', 'false');

    const badge = document.createElement('strong');
    badge.className = `pill-decision pill-decision-${status}`;
    badge.setAttribute('contenteditable', 'false');
    badge.textContent = badgeText;

    const textSpan = document.createElement('span');
    textSpan.className = 'note-decision-text';
    textSpan.setAttribute('contenteditable', 'true');
    textSpan.textContent = selectedText;

    span.appendChild(badge);
    span.appendChild(document.createTextNode(' '));
    span.appendChild(textSpan);

    range.deleteContents();
    range.insertNode(span);

    if (typeof window.focusAndSelectElementContents === 'function') {
      window.focusAndSelectElementContents(textSpan);
    } else {
      textSpan.focus();
    }

    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    const s = start ?? 0;
    const e = end ?? 0;
    const template = `!decision:${status} "${selectedText}"`;
    const before = taInput.value.slice(0, s);
    const after = taInput.value.slice(e);
    taInput.value = before + template + after;
    taInput.selectionStart = s;
    taInput.selectionEnd = s + template.length;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

export async function updateDecisionStatusInFile(notePath: string, decisionText: string, newStatus: string): Promise<void> {
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    // Update the decision status attribute directly in the DOM
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text === decisionText) {
        el.setAttribute('data-decision-status', newStatus);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${newStatus}`;
          badge.textContent = `!decision:${newStatus}`;
        }
        modified = true;
      }
    });
    if (modified) {
      const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
      const changes = {
        title: parsed.title,
        date: parsed.date || '',
        group_tags: parsed.group_tags || [],
        major_topic_tags: parsed.major_topic_tags || [],
        topic_tags: parsed.topic_tags || [],
        extra_tags: parsed.extra_tags || [],
        mainHTML: newMainHTML
      };
      const updatedHTML = applyNoteEdits(originalHTML, changes);
      await StorageAPI.writeNoteContent(notePath, updatedHTML);

      const meta = manifest.find(m => m.path === notePath);
      if (meta) {
        changeNote(meta, { modified: new Date().toISOString() });
      }

      if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath]) {
        const entry = parseNoteContentForCollab(updatedHTML, notePath);
        collaborativeDataCache[notePath] = entry;
        rebuildCollaborativeAggregates();
      }
      if (typeof broadcastSync === 'function') {
        broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
        broadcastSync({ type: 'DECISIONS_UPDATED' });
      }
    }
  } catch (e) {
    console.error('Failed to update decision status in file:', notePath, e);
  }
}

// Persist edits to a note-backed decision (matched by its original text) into the note file:
// status, authority, impact, per-decision major topics (data-decision-major), rationale, and optionally a new text.
window.updateDecisionInFile = async function(notePath: string, matchText: string, fields: Record<string, any> = {}): Promise<boolean> {
  const target = String(matchText || '').trim();
  if (!notePath || !target) return false;
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text !== target) return;

      if (typeof fields.status === 'string') {
        el.setAttribute('data-decision-status', fields.status);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${fields.status}`;
          badge.textContent = `!decision:${fields.status}`;
        }
      }
      if (typeof fields.authority === 'string') {
        if (fields.authority) el.setAttribute('data-decision-authority', fields.authority);
        else el.removeAttribute('data-decision-authority');
      }
      if (typeof fields.impact === 'string') {
        if (fields.impact) el.setAttribute('data-decision-impact', fields.impact);
        else el.removeAttribute('data-decision-impact');
      }
      if (Array.isArray(fields.major)) {
        if (fields.major.length) el.setAttribute('data-decision-major', encodeTagListToStorage(fields.major));
        else el.removeAttribute('data-decision-major');
      }
      if (typeof fields.rationale === 'string') {
        if (fields.rationale) el.setAttribute('data-decision-context', fields.rationale);
        else el.removeAttribute('data-decision-context');
      }
      if (typeof fields.newText === 'string' && fields.newText.trim() && fields.newText.trim() !== target) {
        const nt = fields.newText.trim();
        el.setAttribute('data-decision-text', nt);
        if (textEl) textEl.textContent = nt;
      }
      modified = true;
    });
    if (!modified) return false;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    if (typeof broadcastSync === 'function') {
      broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
      broadcastSync({ type: 'DECISIONS_UPDATED' });
    }
    return true;
  } catch (e) {
    console.error('Failed to update decision in file:', notePath, e);
    return false;
  }
};

window.handleDecisionClick = function(element: Element | null, event?: Event): void {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  if (!element) return;

  // Suppress opening global decision modal if clicked inside Perfect Note (Refactor) modal
  if (element.closest('#modal-refactor-proposals, .refactor-proposals-modal')) {
    return;
  }

  const status = element.getAttribute('data-decision-status') || 'active';
  const textSpan = element.querySelector('.note-decision-text');
  let text = element.getAttribute('data-decision-text') || (textSpan ? (textSpan.textContent || '').trim() : (element.textContent || '').trim());
  text = String(text || '').replace(/^!decision:\w+\s*/i, '').trim();

  // Major topics: use the decision's own if set, else default to the note's major topics.
  let majors = decodeTagListFromStorage(element.getAttribute('data-decision-major') || '');
  if (!majors.length && typeof readTagEditor === 'function' && getContainerElement('editor-major')) {
    majors = readTagEditor('editor-major');
  }

  const normText = text.toLowerCase();
  const existsInRegistry = (typeof decisionsList !== 'undefined' && Array.isArray(decisionsList) && decisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof pendingDecisionsList !== 'undefined' && Array.isArray(pendingDecisionsList) && pendingDecisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof getAllMetadataDecisionEntries === 'function' && getAllMetadataDecisionEntries().some(d => (d.text || '').trim().toLowerCase() === normText));

  const dec: OverlayDecisionRecord = {
    id: text,
    text,
    status,
    authority: element.getAttribute('data-decision-authority') || 'team',
    impact: element.getAttribute('data-decision-impact') || 'high',
    major_topic_tags: majors,
    rationale: element.getAttribute('data-decision-context') || '',
    isNoteDecision: true,
    isNew: !existsInRegistry
  };

  if (typeof openEditDecisionModal === 'function') {
    openEditDecisionModal(dec, { element, mode: 'note' });
  }
};

// Write the good decision modal's values back onto an inline note-decision span, then persist through
// the editor's autosave (the cleanNode serializer preserves all data-decision-* attributes on save).
window.saveDecisionModalToNote = function(element: HTMLElement | null, v: Record<string, any>): void {
  if (!element) return;
  const status = String(v.status || 'active');

  element.setAttribute('data-decision-status', status);
  element.setAttribute('data-decision-text', String(v.text || ''));
  if (v.authority) element.setAttribute('data-decision-authority', String(v.authority));
  else element.removeAttribute('data-decision-authority');
  if (v.impact) element.setAttribute('data-decision-impact', String(v.impact));
  else element.removeAttribute('data-decision-impact');
  if (Array.isArray(v.major_topic_tags) && v.major_topic_tags.length) {
    element.setAttribute('data-decision-major', encodeTagListToStorage(v.major_topic_tags));
  } else {
    element.removeAttribute('data-decision-major');
  }
  if (v.rationale) element.setAttribute('data-decision-context', String(v.rationale));
  else element.removeAttribute('data-decision-context');

  const textSpan = element.querySelector('.note-decision-text');
  if (textSpan) textSpan.textContent = String(v.text || '');

  const badge = element.querySelector('.pill-decision');
  if (badge) {
    badge.className = `pill-decision pill-decision-${status}`;
    badge.textContent = `!decision:${status}`;
  }

  const editTa = getMainEditorElement();
  if (editTa) {
    editTa.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
  const cardEl = element?.closest('[data-note-path]');
  const targetPath = cardEl?.getAttribute('data-note-path') || (typeof currentNote !== 'undefined' ? currentNote?.path : null);
  if (targetPath && typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(targetPath, { decisionText: v.text });
  }
  toast(t('common.noteSaved') || 'Saved ✓');
};

// Remove a decision (matched by text) from a note. If the note is currently open in the editor, edit
// the live DOM and let autosave persist; otherwise rewrite the note file directly and refresh metadata.
window.removeDecisionFromNoteFile = async function(notePath: string, decisionText: string): Promise<void> {
  const target = String(decisionText || '').trim();
  if (!notePath || !target) return;
  if (typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(notePath, { decisionText });
  }

  const matchesText = (el: Element): boolean => {
    const textEl = el.querySelector('.note-decision-text');
    const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
    return text === target;
  };

  // Currently-open note: mutate live DOM + autosave to avoid racing a direct file write.
  if (typeof currentNote !== 'undefined' && currentNote && currentNote.path === notePath) {
    let removed = false;
    const editTa = getMainEditorElement();
    const sumEl = getSummaryEditorElement();
    for (const root of [editTa, sumEl]) {
      root?.querySelectorAll('.note-decision-wrapper').forEach(el => {
        if (matchesText(el)) { el.remove(); removed = true; }
      });
    }
    if (removed) {
      if (editTa) {
        editTa.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
      }
      toast(t('common.noteSaved') || 'Saved ✓');
    }
    return;
  }

  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      if (matchesText(el)) { el.remove(); modified = true; }
    });
    if (!modified) return;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    // Refresh metadata decisions for this note so the registry reflects the removal.
    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    toast(t('common.noteSaved') || 'Saved ✓');
  } catch (e) {
    console.error('Failed to remove decision from note:', notePath, e);
  }
};
