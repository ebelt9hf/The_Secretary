// Opens or creates the note from the event dialog.
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { withNoteWindow } from '../../services/noteWindowReservation';
import type { PlannerEventFormValues, PlannerEventNoteOption } from '../../types/secretary';
import type { EventDialog } from './eventModalStart';
import { renderPlannerInspector } from './inspector';
import { normalizePlannerLinkedNoteIds } from './links';
import { generateEventNoteMarkdown } from './noteContent';
import { renderPlanner } from './render';
import { plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const manifest: PlannerNoteItem[];
declare const StorageAPI: {
  getStorageEngine?: () => string;
  hasPlanner?: () => Promise<boolean>;
  readPlanner?: () => Promise<{ events?: PlannerEventItem[] } | null>;
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals?: () => Promise<{ proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  deleteNoteContent?: (path: string) => Promise<void>;
  _persistNoteTier1?: (...args: unknown[]) => Promise<void>;
  _isProcessingSyncQueue?: boolean;
  _syncQueue?: Set<string>;
  _noteCache?: Map<string, string>;
  [key: string]: unknown;
};
declare const NoteTemplateManager: {
  getTemplates?: (lang?: string) => Array<{ id: string; name: string; icon?: string }>;
  getTemplateHTML?: (id: string, lang?: string, opts?: Record<string, unknown>) => string;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(date: Date): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteId: string): string;
declare function buildNewNoteHTML(opts: Record<string, unknown>): string;
declare function upsertManifest(entry: PlannerNoteItem): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function renderFilterChips(): void;
declare function readTagEditor(id: string): string[];
declare function savePlanner(): Promise<void>;
declare function syncTagsBetweenBlocAndNote(evt: PlannerEventItem, note: PlannerNoteItem): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;

/** Opens the note of the event, or creates one from what the dialog shows. */
export async function openOrCreateDialogNote(dialog: EventDialog, noteId: string, values: PlannerEventFormValues): Promise<PlannerEventNoteOption | undefined> {
  const { event } = dialog;
  if (values.type === 'ooo') { toast(t('planner.oooNoNotes')); return; }
  if (values.type === 'custom' || values.type === 'personal') { toast(t('planner.customNoNotes')); return; }
  if (noteId) {
    const existing = manifest.find(n => String(n?.id || '').trim() === noteId);
    if (existing?.path) {
      if (typeof syncTagsBetweenBlocAndNote === 'function') {
        Promise.resolve(syncTagsBetweenBlocAndNote(event, existing)).catch(() => {});
      }
      openNoteOverlay(existing.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
    }
    return;
  }
  return withNoteWindow(() => createDialogNote(dialog, values));
}

async function createDialogNote({ event, isEdit }: EventDialog, values: PlannerEventFormValues): Promise<PlannerEventNoteOption | undefined> {
  try {
    const newNoteId = generateNoteId();
    const notePath = getCanonicalNotePath(newNoteId);
    const noteDate = values.date || event.date || formatLocalDateValue(new Date());
    const noteTitle = (values.title || event.title || '').trim() || 'Untitled Session';
    const groupTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-group-tags') || []) : values.groupTags;
    const majorTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-major-tags') || []) : values.majorTags;
    const topicTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-topic-tags') || []) : values.topicTags;
    const workingLang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
    const effectiveTemplateId = (values.type === 'sync' ? 'meeting_1on1' : (event.noteTemplateId || null));
    let mainHTML = '';
    if (effectiveTemplateId && typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplateHTML === 'function') {
      mainHTML = NoteTemplateManager.getTemplateHTML(effectiveTemplateId, workingLang, { context: values.context });
    }
    if (!mainHTML) {
      const markdown = await generateEventNoteMarkdown(event, values.type, { lang: workingLang, context: values.context });
      mainHTML = mdToPreviewHTML(markdown);
    }
    const note: PlannerNoteItem = { id: newNoteId, path: notePath, title: noteTitle, date: noteDate, group_tags: groupTags, major_topic_tags: majorTags, topic_tags: topicTags, extra_tags: [], mainHTML };
    const fullHTML = buildNewNoteHTML(note);
    if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
    if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(newNoteId, notePath, fullHTML, note);
    }
    upsertManifest(note);
    event.noteId = newNoteId;
    event.group_tags = [...groupTags];
    event.major_topic_tags = [...majorTags];
    event.topic_tags = [...topicTags];
    event.tags = [...new Set([...groupTags, ...majorTags, ...topicTags])];
    event.linkedNoteIds = normalizePlannerLinkedNoteIds([newNoteId, ...(event.linkedNoteIds || [])], newNoteId);
    const liveEv = (isEdit && Array.isArray(plannerEvents)) ? plannerEvents.find(e => e && e.id === event.id) : null;
    if (liveEv && liveEv !== event) changePlannerEvent(liveEv, { noteId: event.noteId, group_tags: event.group_tags, major_topic_tags: event.major_topic_tags, topic_tags: event.topic_tags, tags: event.tags, linkedNoteIds: event.linkedNoteIds });
    if (liveEv) { renderPlanner(); if (typeof renderPlannerInspector === 'function') renderPlannerInspector(); }
    renderFilterChips();
    void Promise.all([
      StorageAPI.writeNoteContent(notePath, fullHTML),
      saveManifest({ force: true }),
      rebuildIndexHTML(),
      liveEv ? savePlanner() : Promise.resolve()
    ]).catch((err: unknown) => toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true));
    if (typeof openNoteOverlay === 'function') {
      openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
    }
    return { id: newNoteId, title: noteTitle, date: noteDate, path: notePath, groupTags, majorTags, topicTags };
  } catch (err) {
    toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
  }
}
