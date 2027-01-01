// Opens the note of an event or task, or creates it.
import { addPlannerEvents, changePlannerEvent } from '../../store/domain/plannerDataStore';
import type { EventDraft } from '../../store/domain/plannerDataStore';
import { withNoteWindow } from '../../services/noteWindowReservation';
import { renderPlannerInspector } from './inspector';
import { getPlannerEventEffectiveNoteId, normalizePlannerLinkedNoteIds } from './links';
import { generateEventNoteMarkdown } from './noteContent';
import { renderPlanner } from './render';
import { plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem, PlannerTodoItem } from './types';
import { changeTodo } from '../../store/domain/todosStore';

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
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
declare function broadcastSync(payload: unknown): void;
declare function formatLocalDateValue(date: Date): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteId: string): string;
declare function getNoteById(id: string): PlannerNoteItem | null | undefined;
declare function buildNewNoteHTML(opts: Record<string, unknown>): string;
declare function upsertManifest(entry: PlannerNoteItem): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function getTodoById(id: string): PlannerTodoItem | null | undefined;
declare function saveTodosManifest(opts?: unknown): Promise<void>;
declare function renderFilterChips(): void;
declare function savePlanner(): Promise<void>;
declare function syncTagsBetweenBlocAndNote(evt: PlannerEventItem, note: PlannerNoteItem): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;

// ── Todo Note link and creation in inspector ──
export async function createNoteForPlannerTodo(todoId: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;

  const noteId = generateNoteId();
  const notePath = getCanonicalNotePath(noteId);
  const noteTitle = todo.title || 'Todo Note';

  const markdown = `# Todo Details\n\n- Todo ID: ${todo.id}\n- Priority: ${todo.priority}\n- Status: ${todo.status}\n\n# Tasks / Checklist\n\n- `;
  const mainHTML = mdToPreviewHTML(markdown);

  const note: PlannerNoteItem = {
    id: noteId,
    path: notePath,
    title: noteTitle,
    date: formatLocalDateValue(new Date()),
    group_tags: ['Todos'], // Default group tags
    major_topic_tags: [],
    topic_tags: [],
    extra_tags: [],
    mainHTML
  };
  const fullHTML = buildNewNoteHTML(note);

  try {
    if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
    if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
    }
    upsertManifest(note);

    // Link todo to note
    changeTodo(todo, { noteId });

    // Link event to note too if the planner event was selected and matches
    let linkedPlannerEvent = false;
    if (selectedPlannerEventId) {
      const event = plannerEvents.find(e => e.id === selectedPlannerEventId);
      if (event && event.todoId === todoId) {
        changePlannerEvent(event, { noteId, linkedNoteIds: normalizePlannerLinkedNoteIds([noteId], noteId) });
        if (event.type === 'call' || event.type === 'sync') {
          plannerEvents.forEach(pe => {
            if (pe.type === 'prep' && pe.prepForEventId === event.id) {
              changePlannerEvent(pe, { noteId, linkedNoteIds: normalizePlannerLinkedNoteIds([noteId], noteId) });
            }
          });
        }
        linkedPlannerEvent = true;
      }
    }

    toast(t('planner.noteCreatedLinkedTodo'));
    renderFilterChips();
    renderPlannerInspector();
    renderPlanner();

    Promise.all([
      StorageAPI.writeNoteContent(notePath, fullHTML),
      saveTodosManifest(),
      linkedPlannerEvent ? savePlanner() : Promise.resolve(),
      saveManifest({ force: true }),
      rebuildIndexHTML()
    ]).then(() => {
      if (typeof broadcastSync === 'function') {
        broadcastSync({ type: 'NOTE_SAVED', noteId, path: notePath, modified: new Date().toISOString(), isInitialCreate: true });
      }
    }).catch((e: unknown) => {
      console.error('Failed to persist note for todo:', e);
      const msg = e instanceof Error ? e.message : String(e);
      toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
    });
  } catch (e: unknown) {
    console.error('Failed to create note for todo:', e);
    const msg = e instanceof Error ? e.message : String(e);
    toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
  }
}

export async function associateNoteWithPlannerTodo(todoId: string, noteId: string): Promise<void> {
  if (!noteId) {
    toast(t('planner.selectNoteToAssociate'), true);
    return;
  }
  const todo = getTodoById(todoId);
  if (!todo) return;

  changeTodo(todo, { noteId });

  try {
    await saveTodosManifest();

    // Link event to note too if the planner event was selected and matches
    if (selectedPlannerEventId) {
      const event = plannerEvents.find(e => e.id === selectedPlannerEventId);
      if (event && event.todoId === todoId) {
        changePlannerEvent(event, { noteId, linkedNoteIds: normalizePlannerLinkedNoteIds([noteId], noteId) });
        if (event.type === 'call' || event.type === 'sync') {
          plannerEvents.forEach(pe => {
            if (pe.type === 'prep' && pe.prepForEventId === event.id) {
              changePlannerEvent(pe, { noteId, linkedNoteIds: normalizePlannerLinkedNoteIds([noteId], noteId) });
            }
          });
        }
        await savePlanner();
      }
    }

    toast(t('planner.noteLinkedTodo'));
    renderPlannerInspector();
    renderPlanner();
  } catch (e: unknown) {
    console.error('Failed to associate note with todo:', e);
    toast(t('planner.linkNoteFailed', { message: e instanceof Error ? e.message : String(e) }), true);
  }
}

/** For planned-note cards: prefer the current event over the copy that the card was drawn with. */
export function openNoteForPlannedEvent(event: PlannerEventItem | null | undefined): Promise<void> {
  return openNoteForEvent(plannerEvents.find(e => e.id === event?.id) || event);
}

export function openNoteForEventById(eventId: string): Promise<void> {
  return openNoteForEvent(plannerEvents.find(e => e.id === eventId));
}

export async function openNoteForEvent(event: PlannerEventItem | null | undefined): Promise<void> {
  if (!event) return;

  if (event.type === 'custom' || event.type === 'personal') {
    if (event.noteId || (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0)) {
      changePlannerEvent(event, { noteId: '', linkedNoteIds: [] });
      savePlanner();
      renderPlanner();
    }
    toast(t('planner.customNoNotes'));
    return;
  }

  if (event.type === 'prep') {
    const mainEv = event.prepForEventId ? plannerEvents.find(e => e.id === event.prepForEventId) : null;
    if (mainEv) {
      const prepNoteId = String(event.noteId || '').trim();
      const mainNoteId = String(mainEv.noteId || '').trim();
      const sharedNoteId = prepNoteId || mainNoteId;

      if (sharedNoteId && prepNoteId !== sharedNoteId) {
        changePlannerEvent(event, {
          noteId: sharedNoteId,
          linkedNoteIds: normalizePlannerLinkedNoteIds([sharedNoteId, ...(event.linkedNoteIds || [])], sharedNoteId),
        });
      }
      if (sharedNoteId && mainNoteId !== sharedNoteId) {
        changePlannerEvent(mainEv, {
          noteId: sharedNoteId,
          linkedNoteIds: normalizePlannerLinkedNoteIds([sharedNoteId, ...(mainEv.linkedNoteIds || [])], sharedNoteId),
        });
      }

      if (sharedNoteId) {
        const note = getNoteById(sharedNoteId);
        if (note) {
          if (typeof syncTagsBetweenBlocAndNote === 'function') {
            Promise.resolve(syncTagsBetweenBlocAndNote(mainEv || event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
          }
          openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: mainEv || event });
          savePlanner();
          renderPlanner();
          return;
        }
        savePlanner();
        renderPlanner();
      } else {
        await openNoteForEvent(mainEv);
        return;
      }
    }
  }

  if (event.type === 'todo' && event.todoId) {
    const todo = getTodoById(event.todoId);
    if (todo) {
      // If this bloc already has its own primary note, just open it.
      if (event.noteId) {
        const note = getNoteById(event.noteId);
        if (note) {
          if (typeof syncTagsBetweenBlocAndNote === 'function') {
            Promise.resolve(syncTagsBetweenBlocAndNote(event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
          }
          openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
          return;
        }
      }

      // Otherwise generate a NEW note in memory, open immediately, and persist in the background.
      try {
        const noteId = generateNoteId();
        const notePath = getCanonicalNotePath(noteId);
        const noteTitle = todo.title || 'Todo Note';
        const markdown = `# Todo Details\n\n- Todo ID: ${todo.id}\n- Priority: ${todo.priority}\n- Status: ${todo.status}\n\n# Tasks / Checklist\n\n- `;
        const mainHTML = mdToPreviewHTML(markdown);
        const note: PlannerNoteItem = {
          id: noteId,
          path: notePath,
          title: noteTitle,
          date: event.date || formatLocalDateValue(new Date()),
          group_tags: event.group_tags && event.group_tags.length ? [...event.group_tags] : ['Todos'],
          major_topic_tags: event.major_topic_tags ? [...event.major_topic_tags] : [],
          topic_tags: event.topic_tags ? [...event.topic_tags] : [],
          extra_tags: [],
          mainHTML
        };
        const fullHTML = buildNewNoteHTML(note);

        if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
        if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
          await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
        }

        const writeContentPromise = StorageAPI.writeNoteContent(notePath, fullHTML);

        upsertManifest(note);

        // Bloc: new note becomes primary; the origin note (if any) is kept as an associated note.
        const originNoteId = String(todo.noteId || '').trim();
        changePlannerEvent(event, {
          noteId,
          linkedNoteIds: normalizePlannerLinkedNoteIds(
            [noteId, ...(originNoteId ? [originNoteId] : []), ...(event.linkedNoteIds || [])],
            noteId
          ),
        });
        const liveTodoEv = Array.isArray(plannerEvents) ? plannerEvents.find(e => e && e.id === event.id) : null;
        if (liveTodoEv && liveTodoEv !== event) {
          changePlannerEvent(liveTodoEv, { noteId: event.noteId, linkedNoteIds: [...(event.linkedNoteIds || [])] });
        }

        // Task: keep the origin note as its primary; add the new note as an associated note.
        // (If the task had no origin note, the new note becomes its primary — prior behaviour.)
        if (!originNoteId) {
          changeTodo(todo, { noteId });
        } else {
          const linkedNoteIds = Array.isArray(todo.linkedNoteIds) ? todo.linkedNoteIds : [];
          if (!linkedNoteIds.includes(noteId)) changeTodo(todo, { linkedNoteIds: [...linkedNoteIds, noteId] });
        }

        (plWin().renderPlanner || renderPlanner)();
        renderFilterChips();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();

        const persistPromise = Promise.all([
          writeContentPromise,
          saveTodosManifest(),
          saveManifest({ force: true }),
          rebuildIndexHTML(),
          savePlanner()
        ]).then(() => {
          renderPlanner();
          renderFilterChips();
          if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
          if (typeof broadcastSync === 'function') {
            broadcastSync({ type: 'NOTE_SAVED', noteId, path: notePath, modified: new Date().toISOString(), isInitialCreate: true });
          }
        }).catch((e: unknown) => {
          console.error('Failed to persist new note for todo bloc:', e);
          const msg = e instanceof Error ? e.message : String(e);
          toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
        });
        void persistPromise;

        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
      } catch (e: unknown) {
        console.error('Failed to create new note for todo bloc:', e);
        const msg = e instanceof Error ? e.message : String(e);
        toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
      }
      return;
    }
  }

  const targetNoteId = getPlannerEventEffectiveNoteId(event);
  if (targetNoteId) {
    const note = getNoteById(targetNoteId);
    if (note) {
      if (!event.noteId && note.id) changePlannerEvent(event, { noteId: note.id });
      if (typeof syncTagsBetweenBlocAndNote === 'function') {
        Promise.resolve(syncTagsBetweenBlocAndNote(event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
      }
      openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
      return;
    } else {
      // Stale note reference pointing to deleted note: clean up immediately
      if (event.noteId === targetNoteId) changePlannerEvent(event, { noteId: '' });
      if (Array.isArray(event.linkedNoteIds)) {
        changePlannerEvent(event, { linkedNoteIds: event.linkedNoteIds.filter(id => id !== targetNoteId) });
      }
    }
  }

  if (event.type === 'ooo') {
    toast(t('planner.oooNoNotes'));
    return;
  }

  await withNoteWindow(() => createNoteForEvent(event));
}

/** Creates the Call/Sync/Work note in memory, opens it, and saves it in the background. */
async function createNoteForEvent(event: PlannerEventItem): Promise<void> {
  const noteId = generateNoteId();
  const notePath = getCanonicalNotePath(noteId);
  const noteTitle = event.title || 'Untitled Session';

  const workingLang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
  const effectiveTemplateId = event.noteTemplateId || (event.recurrenceId && (() => {
    const parent = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.recurrenceId === event.recurrenceId && e.noteTemplateId);
    return parent ? parent.noteTemplateId : null;
  })()) || (event.type === 'sync' ? 'meeting_1on1' : null);

  const blockContext = (event.context || event.description || '').trim();

  let mainHTML = '';
  if (effectiveTemplateId && typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplateHTML === 'function') {
    const templateContent = NoteTemplateManager.getTemplateHTML(effectiveTemplateId, workingLang, { context: blockContext });
    if (templateContent) {
      mainHTML = templateContent;
    } else {
      const markdown = await generateEventNoteMarkdown(event, event.type, { lang: workingLang, context: blockContext });
      mainHTML = mdToPreviewHTML(markdown);
    }
  } else {
    const markdown = await generateEventNoteMarkdown(event, event.type, { lang: workingLang, context: blockContext });
    mainHTML = mdToPreviewHTML(markdown);
  }
  const note: PlannerNoteItem = {
    id: noteId,
    path: notePath,
    title: noteTitle,
    date: event.date,
    group_tags: [...(event.group_tags || [])],
    major_topic_tags: [...(event.major_topic_tags || [])],
    topic_tags: [...(event.topic_tags || [])],
    extra_tags: [],
    mainHTML
  };
  const fullHTML = buildNewNoteHTML(note);

  try {
    if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
    if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
    }

    const writeContentPromise = StorageAPI.writeNoteContent(notePath, fullHTML);

    upsertManifest(note);

    changePlannerEvent(event, { noteId });
    const isNoteValid = (id: string): boolean => Boolean(id && (typeof getNoteById === 'function' ? !!getNoteById(id) : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.some(m => m && m.id === id) : false)));
    const validExistingLinked = (event.linkedNoteIds || []).filter(isNoteValid);
    changePlannerEvent(event, { linkedNoteIds: normalizePlannerLinkedNoteIds([noteId, ...validExistingLinked], noteId) });
    const liveEv = Array.isArray(plannerEvents) ? plannerEvents.find(e => e && e.id === event.id) : null;
    if (liveEv && liveEv !== event) {
      changePlannerEvent(liveEv, { noteId: event.noteId, linkedNoteIds: [...(event.linkedNoteIds || [])] });
    }

    // Propagate noteId and linkedNoteIds to linked prep events
    if (event.type === 'call' || event.type === 'sync') {
      plannerEvents.forEach(pe => {
        if (pe.type === 'prep' && pe.prepForEventId === event.id) {
          changePlannerEvent(pe, { noteId });
          const peValidLinked = (pe.linkedNoteIds || []).filter(isNoteValid);
          changePlannerEvent(pe, { linkedNoteIds: normalizePlannerLinkedNoteIds([noteId, ...peValidLinked], noteId) });
        }
      });
    }

    (plWin().renderPlanner || renderPlanner)();
    renderFilterChips();
    const inspectorFn = (typeof window !== 'undefined' && plWin().renderPlannerInspector) || renderPlannerInspector;
    if (typeof inspectorFn === 'function') inspectorFn();

    const persistPromise = Promise.all([
      writeContentPromise,
      (plWin().savePlanner || savePlanner)(),
      saveManifest({ force: true }),
      rebuildIndexHTML()
    ]).then(() => {
      (plWin().renderPlanner || renderPlanner)();
      renderFilterChips();
      const postInspectorFn = (typeof window !== 'undefined' && plWin().renderPlannerInspector) || renderPlannerInspector;
      if (typeof postInspectorFn === 'function') postInspectorFn();
    }).catch((err: unknown) => {
      console.error('Failed to persist note on demand:', err);
      toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
    });
    void persistPromise;

    const openNoteFn = (typeof window !== 'undefined' && plWin().openNoteOverlay) || openNoteOverlay;
    if (typeof openNoteFn === 'function') {
      openNoteFn(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
    }
  } catch (err: unknown) {
    console.error('Failed to create note on demand:', err);
    toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
  }
}

export async function quickCreateCallAndOpenNote(customTitle = ''): Promise<void> {
  await withNoteWindow(() => createCallAndOpenNote(customTitle));
}

async function createCallAndOpenNote(customTitle: string): Promise<void> {
  try {
    const now = new Date();
    const dateStr = formatLocalDateValue(now);
    
    // Get current time formatted as HH:MM
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const startTime = `${hours}:${minutes}`;
    
    // Duration is 30 mins
    const startMin = now.getHours() * 60 + now.getMinutes();
    const endMin = startMin + 30;
    const endH = Math.floor(endMin / 60) % 24;
    const endM = endMin % 60;
    const endTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    
    const eventId = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const eventTitle = typeof customTitle === 'string' && customTitle.trim() ? customTitle.trim() : ('Call ' + startTime);
    const newEvent: EventDraft<PlannerEventItem> = {
      id: eventId,
      type: 'call',
      title: eventTitle,
      date: dateStr,
      startTime: startTime,
      endTime: endTime,
      noteId: ''
    };
    
    // Create the note
    const noteId = generateNoteId();
    const notePath = getCanonicalNotePath(noteId);
    
    // Generate templates or markdown
    const markdown = await generateEventNoteMarkdown(newEvent, 'call', { ignoreModal: true });
    const mainHTML = mdToPreviewHTML(markdown);
    
    const note: PlannerNoteItem = {
      id: noteId,
      path: notePath,
      title: eventTitle,
      date: dateStr,
      group_tags: [],
      major_topic_tags: [],
      topic_tags: [],
      extra_tags: [],
      mainHTML
    };
    
    await StorageAPI.writeNoteContent(notePath, buildNewNoteHTML(note));
    upsertManifest(note);
    await saveManifest({ force: true });
    await rebuildIndexHTML();
    
    newEvent.noteId = noteId;
    
    // Add to plannerEvents and save
    addPlannerEvents(newEvent);
    await savePlanner();
    
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderFilterChips === 'function') renderFilterChips();
    
    openNoteOverlay(notePath);
  } catch (err: unknown) {
    console.error('Failed to quick-create call note:', err);
    toast(t('common.error') + ': ' + (err instanceof Error ? err.message : String(err)), true);
  }
}
plWin().quickCreateCallAndOpenNote = quickCreateCallAndOpenNote;
