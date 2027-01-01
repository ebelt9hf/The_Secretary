// Notes that belong together, and linking one in the text.
import { editorWindow, listenInNoteDocuments, perNote } from '../../services/noteSessions';
import { linkNotePickerStoreBridge } from '../../store/linkNotePickerStore';
import { getLinkNoteButtonElement, getMainEditorElement } from '../../store/noteEditorHostStore';
import type { RetroNoteEntry } from '../../types/secretary';
import { renderInspectorPanel } from './inspector';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { isNoteEditorViewMode, overlayGlobal, overlayWin } from './shared';
import type { OverlayNoteRecord, OverlayPlannerEvent } from './types';
import { saveUndoState } from './undo';
import { enterOverlayEditMode } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function getNoteById(id: string): OverlayNoteRecord | null | undefined;
declare function getPlannerEventsForNote(noteId: string): OverlayPlannerEvent[];
declare function getPlannerEventLinkedNoteIds(ev: OverlayPlannerEvent, opts?: { includePrimary?: boolean }): string[];
declare function syncPlannerAssociationsFromNote(noteId: string, linkedIdsOrOpts?: string[] | Record<string, unknown>): Promise<void> | void;

export function getPastSeriesNotesForNote(note: OverlayNoteRecord | null | undefined): OverlayNoteRecord[] {
  if (!note || !note.id || !plannerEvents) return [];
  const noteId = note.id;
  const readLinkedIds = (event: OverlayPlannerEvent | null | undefined): string[] => {
    if (typeof getPlannerEventLinkedNoteIds === 'function') {
      return getPlannerEventLinkedNoteIds(event as OverlayPlannerEvent, { includePrimary: false });
    }
    return Array.isArray(event?.linkedNoteIds)
      ? event.linkedNoteIds.map(v => String(v || '').trim()).filter(Boolean)
      : [];
  };

  const primaryLinkedEvents = (typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(noteId)
    : plannerEvents.filter(e => e.noteId === noteId || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(noteId)));
  const recurrenceIds = [...new Set(
    primaryLinkedEvents
      .filter((e): e is OverlayPlannerEvent & { recurrenceId: string } => Boolean(e && e.recurrenceId && e.type !== 'prep'))
      .map(e => e.recurrenceId)
  )];
  const connectedNoteIds = new Set<string>();

  primaryLinkedEvents.forEach(e => {
    if (!e || e.type === 'prep') return;
    if (e.noteId && e.noteId !== noteId) connectedNoteIds.add(e.noteId);
    const linked = readLinkedIds(e);
    linked.forEach(id => {
      if (id && id !== noteId) connectedNoteIds.add(id);
    });
  });

  plannerEvents
    .filter(e => e && e.recurrenceId && recurrenceIds.includes(e.recurrenceId) && e.type !== 'prep')
    .forEach(e => {
      if (e.noteId && e.noteId !== noteId) connectedNoteIds.add(e.noteId);
      const linked = readLinkedIds(e);
      linked.forEach(id => {
        if (id && id !== noteId) connectedNoteIds.add(id);
      });
    });

  if (connectedNoteIds.size === 0) return [];

  const pastNotes: OverlayNoteRecord[] = [];
  connectedNoteIds.forEach(id => {
    const n = getNoteById(id);
    if (n) pastNotes.push(n);
  });
  return pastNotes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export function getNotesSharingTags(note: OverlayNoteRecord | null | undefined): OverlayNoteRecord[] {
  if (!note) return [];
  const noteGroup = new Set(note.group_tags || []);
  const noteMajor = new Set(note.major_topic_tags || []);
  const noteTopic = new Set(note.topic_tags || []);
  const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest
    : ((typeof window !== 'undefined' && Array.isArray(overlayWin().manifest)) ? overlayWin().manifest as OverlayNoteRecord[] : []);

  const results: OverlayNoteRecord[] = [];
  for (const n of curManifest) {
    if (n.id === note.id) continue;
    const hasSharedGroup = (n.group_tags || []).some(t => noteGroup.has(t));
    const hasSharedMajor = (n.major_topic_tags || []).some(t => noteMajor.has(t));
    const hasSharedTopic = (n.topic_tags || []).some(t => noteTopic.has(t));
    if (hasSharedGroup || hasSharedMajor || hasSharedTopic) {
      results.push(n);
    }
  }
  return results.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export function closeLinkNotePicker(): void {
  if (typeof window !== 'undefined' && linkNotePickerStoreBridge?.close) {
    linkNotePickerStoreBridge.close();
  }
}

export function openLinkNotePicker(anchorBtn: HTMLElement | null, options: Record<string, any> = {}): void {
  if (typeof window !== 'undefined' && linkNotePickerStoreBridge?.open) {
    linkNotePickerStoreBridge.open(anchorBtn, options);
  }
}

/** Where the caret was in the text, because the search field of the picker takes it away. */
const lastText = perNote(() => ({ range: null as Range | null }));
listenInNoteDocuments('selectionchange', () => {
  const selection = editorWindow().getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (range && getMainEditorElement()?.contains(range.commonAncestorContainer)) lastText.get().range = range.cloneRange();
});

export function insertLinkedNoteWikiLink(note: RetroNoteEntry | OverlayNoteRecord): void {
  const ta = getMainEditorElement();
  if (!ta) return;

  const isViewMode = (typeof isNoteEditorViewMode === 'function' && isNoteEditorViewMode());
  if (isViewMode) {
    enterOverlayEditMode();
  }

  const isInText = (range: Range | null): range is Range => !!range && ta.contains(range.commonAncestorContainer);
  const selectionNow = editorWindow().getSelection();
  const now = selectionNow?.rangeCount ? selectionNow.getRangeAt(0).cloneRange() : null;
  const place = isInText(now) ? now : lastText.get().range;
  ta.focus();

  const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(note.id || '')}" data-note-path="${escA(note.path || '')}" title="${escA(typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open note' : 'Open note')}: ${escA(note.title || '')}">📝 ${escH(note.title || 'Untitled')}</a>&nbsp;`;
  const isRich = ta.contentEditable === 'true';
  if (isRich) {
    saveUndoState(ta);
    const template = document.createElement('template');
    template.innerHTML = linkHtml;
    const space = template.content.lastChild as Text;
    if (isInText(place)) {
      // The link follows the selected text instead of taking its place
      place.collapse(false);
      place.insertNode(template.content);
    } else {
      const p = document.createElement('p');
      p.append(template.content);
      ta.appendChild(p);
    }
    editorWindow().getSelection()?.collapse(space, space.length);
  } else {
    const textArea = ta as unknown as HTMLTextAreaElement;
    const linkText = `[[${note.title || ''}]] `;
    const start = textArea.selectionStart;
    const end = textArea.selectionEnd;
    const val = textArea.value || '';
    let newVal: string;
    if (start !== undefined) {
      newVal = val.slice(0, start) + linkText + val.slice(end);
      textArea.value = newVal;
      textArea.selectionStart = textArea.selectionEnd = start + linkText.length;
    } else {
      newVal = val + (val.endsWith('\n') ? '' : '\n') + '\n' + linkText;
      textArea.value = newVal;
    }
  }

  ta.dispatchEvent(new Event('input', { bubbles: true }));
  if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
    const currentNoteId = currentNote.id;
    Promise.resolve(syncPlannerAssociationsFromNote(currentNoteId, { addedNoteId: note.id }))
      .then(() => {
        if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNoteId);
      })
      .catch((err: unknown) => console.warn('Could not sync planner note association from note link', err));
  }
  if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
}

window.insertLinkedNoteWikiLink = insertLinkedNoteWikiLink;
window.insertNoteLink = function(anchorBtn?: HTMLElement | null): void {
  const btn = anchorBtn || getLinkNoteButtonElement();
  if (btn) {
    const pickerFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().openLinkNotePicker === 'function')
      ? (overlayGlobal().openLinkNotePicker as typeof openLinkNotePicker)
      : openLinkNotePicker;
    pickerFn(btn, { activeNoteId: currentNote?.id || undefined });
  }
};
