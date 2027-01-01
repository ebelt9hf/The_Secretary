// The dialog that creates or changes an event.
import { closeDialogWindow, hasDialogWindow } from '../../services/dialogWindows';
import type { PlannerEventFormValues } from '../../types/secretary';
import { deleteLinkedPrepSession } from './deletion';
import { removePlannerCreatePreview, syncPlannerModalCreationPreview } from './dragCreate';
import { openOrCreateDialogNote } from './eventModalNote';
import { saveDialogDraft, saveDialogEvent } from './eventModalSave';
import {
  completeFromNote, createDialogEvent, findDialogSeries, getCallOptions, getDialogZIndex, getInitialCollaboratorIds,
  getInitialLinks, getInitialRecurrence, getInitialTags, getNewPeople, getNoteOptions, getPrepSessions,
  getTimeSuggestions, getTodoOptions,
} from './eventModalStart';
import type { EventDialog } from './eventModalStart';
import { schedulePrepBeforeCall } from './prep';
import { renderPlanner } from './render';
import { openPlannerSeriesModal } from './seriesModal';
import { _plannerDialogsBridge, plGlobal, plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem, PlannerProposalItem } from './types';
import {
  _detectPlannerEventWorkstreamChips, assignPlannerEventToWorkstream, removeWorkstreamFromPlannerEvent,
} from './workstreams';

declare const plannerEvents: PlannerEventItem[];
declare const defaultPlannerDuration: number;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function showUnsavedChangesDialog(...args: unknown[]): Promise<string>;
declare function stripHtmlTags(html: string): string;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function openTodoOverlay(todoId: string, opts?: Record<string, unknown>): Promise<void> | void;
declare function getKnownWorkstreamsList(notes?: PlannerNoteItem[]): string[];
declare function populateTagEditor(id: string, tags: readonly string[], type: string, onChange?: () => void): void;
declare function readTagEditor(id: string): string[];
declare function populateCollaboratorMultiPicker(containerId: string, ids?: unknown[], opts?: { onChange?: (ids: string[]) => void; [key: string]: unknown }): void;
declare function readCollaboratorMultiPicker(containerId: string): string[];
declare function rememberDialogFormState(container: HTMLElement | null | undefined): void;
declare function clearDialogFormState(container: HTMLElement | null | undefined): void;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function discardPlannerDraft(draft: PlannerProposalItem): Promise<void>;
declare function deletePlannerEventWithDissolve(eventId: string): void;

export let _activeCreationModalValues: Partial<PlannerEventFormValues> | null = null;

export function openPlanEventModalById(eventId: string) {
  const evObj = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? (plannerEvents.find(e => e.id === eventId) || {})
    : {};
  openPlanEventModal(evObj);
}
plWin().openPlanEventModalById = openPlanEventModalById;

export function closePlannerDynamicModal() {
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.closeEventModal) {
    _plannerDialogsBridge.closeEventModal();
  }
}
if (typeof window !== 'undefined') plWin().closePlannerDynamicModal = closePlannerDynamicModal;

export function getHeaderPrefixAndSuffix(type: string, _lang?: string, isEdit = false): { prefix: string; suffix: string } {
  let prefix = '';
  let suffix = '';

  // Types that are grammatically feminine in French
  const feminineTypes = new Set(['sync', 'prep', 'todo', 'work']);
  const isFeminine = feminineTypes.has(type);

  if (isEdit) {
    if (type === 'ooo') {
      prefix = t('planner.headerModifyOoo');
    } else if (isFeminine) {
      prefix = t('planner.headerEditFeminine');
    } else {
      prefix = t('planner.headerEdit');
    }
    suffix = t('planner.headerSuffixEdit');
  } else {
    if (type === 'ooo') {
      prefix = t('planner.headerMarkOoo');
      suffix = t('planner.headerSuffixOoo');
    } else if (isFeminine) {
      prefix = t('planner.headerScheduleFeminine');
      suffix = t('planner.headerSuffixSchedule');
    } else {
      prefix = t('planner.headerSchedule');
      suffix = t('planner.headerSuffixSchedule');
    }
  }
  return {
    prefix: typeof prefix === 'string' ? prefix : '',
    suffix: typeof suffix === 'string' ? suffix : ''
  };
}

export function getHeaderOptionsHtml(_lang: string | undefined, currentType: string): string {
  const isSelected = (t_val: string): string => t_val === currentType ? 'selected' : '';
  const types = currentType === 'personal'
    ? ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']
    : ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom'];
  return types.map(type => {
    const label = t('planner.' + type) || type;
    // Nur das reine Label zurückgeben, da die Erklärung im separaten Info-Kasten steht
    return `<option value="${type}" ${isSelected(type)}>${escH(label)}</option>`;
  }).join('\n        ');
}

export function sanitizePlannerInputText(val: unknown): string {
  if (val === null || val === undefined) return '';
  const text = (typeof stripHtmlTags === 'function') ? stripHtmlTags(String(val)) : String(val);
  return String(text).replace(/[&<>"']/g, '').trim();
}

export function openPlanEventModal(prefill: Partial<PlannerEventItem> = {}): void {
  if (hasDialogWindow('planner-event')) {
    void closeDialogWindow('planner-event').then((isClosed) => { if (isClosed) openPlanEventModal(prefill); });
    return;
  }
  plGlobal()._customRecurrenceDates = [];
  const isDraft = Boolean(prefill._isDraft || prefill._proposalSource === 'Draft' || (prefill._proposalId && getPlannerProposals().some(p => p.id === prefill._proposalId && (p.isDraft || p.source === 'Draft'))));
  const winPlannerEvents = typeof window !== 'undefined' && Array.isArray(plWin().plannerEvents) ? plWin().plannerEvents : undefined;
  const currentPlannerEvents: PlannerEventItem[] = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents
    : (winPlannerEvents || []);
  const isExistingEvent = Boolean(prefill.id && currentPlannerEvents.some(e => e && e.id === prefill.id));
  const isProposal = !isExistingEvent && !isDraft && Boolean(prefill._proposalId || (prefill.proposalId && !prefill.id));
  const isEdit = isExistingEvent || (!isProposal && !isDraft && !!prefill.id);
  const defDur = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;

  const event = createDialogEvent(prefill, isEdit, isDraft, defDur);
  const initialEventDate = isEdit ? String(prefill.date || event.date || '').trim() : '';

  const initialLinks = getInitialLinks(event, isEdit);
  const parentEvent = findDialogSeries(event, isEdit);
  const { recurrence, defaultUntil } = getInitialRecurrence(event, parentEvent);
  const newPeople = getNewPeople(event, isEdit);
  completeFromNote(event, isEdit);
  const dialog: EventDialog = { event, prefill, isEdit, isDraft, isProposal, parentEvent, initialEventDate, noteTransfers: new Map() };

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (!dialogsBridge || typeof dialogsBridge.openEventModal !== 'function') return;

  // The people and tag widgets keep their values in the DOM, not in the form values.
  const readFormState = (values: PlannerEventFormValues): string => JSON.stringify([
    values,
    typeof readCollaboratorMultiPicker === 'function' ? readCollaboratorMultiPicker('pe-collaborators-list') : [],
    ...['pe-group-tags', 'pe-major-tags', 'pe-topic-tags'].map(id => (typeof readTagEditor === 'function' ? readTagEditor(id) : []))
  ]);
  let savedFormState: string | null = null;

  const initialFormValues: PlannerEventFormValues = {
    eventId: event.id,
    type: event.type || 'call',
    title: event.title || '',
    date: event.date || '',
    startTime: event.startTime || '10:00',
    endTime: event.endTime || '10:30',
    allDay: Boolean(event.allDay),
    endDate: event.endDate || event.date || '',
    createPrep: false,
    context: event.context || '',
    prepForEventId: event.prepForEventId || '',
    todoId: event.todoId || '',
    noteId: event.noteId || '',
    ...initialLinks,
    recurrence,
    collaboratorIds: getInitialCollaboratorIds(event, newPeople),
    ...getInitialTags(event)
  };

  _activeCreationModalValues = !isEdit ? initialFormValues : null;

  dialogsBridge.openEventModal({
    eventId: event.id,
    isEdit,
    isDraft,
    isProposal,
    proposalSource: prefill._proposalSource || (typeof t === 'function' ? t('planner.proposedByAgent') : 'Agent'),
    recurrenceId: event.recurrenceId || undefined,
    hasRecurrenceParent: Boolean(parentEvent),
    zIndex: getDialogZIndex(),
    defaultDuration: defDur,
    defaultUntil,
    initialValues: initialFormValues,
    knownWorkstreams: typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : [],
    onDetectWorkstreams: (values) => _detectPlannerEventWorkstreamChips(event, values),
    onAssignWorkstream: (wsName) => assignPlannerEventToWorkstream(event, wsName),
    onRemoveWorkstream: (wsName, values) => removeWorkstreamFromPlannerEvent(event, wsName, values?.majorTags),
    callOptions: getCallOptions(),
    noteOptions: getNoteOptions(event),
    ...getTodoOptions(),
    prepSessions: isEdit ? getPrepSessions(event.id) : [],
    onGetSuggestions: getTimeSuggestions,
    onOpenSeries: (recurrenceId, evtId) => {
      if (typeof openPlannerSeriesModal === 'function') openPlannerSeriesModal(recurrenceId, evtId || null);
    },
    onConfirmNoteTransfer: async (noteOpt) => {
      const msg = t('planner.noteAlreadyLinkedToOtherMeeting', {
        noteTitle: noteOpt.title || 'Untitled',
        blockTitle: noteOpt.ownerEventTitle || '',
        date: noteOpt.ownerEventDate || ''
      }) || `The note "${noteOpt.title || 'Untitled'}" is already linked as primary note to "${noteOpt.ownerEventTitle || ''}". Unlink it from that block and use it here?`;
      const confirmed = await showConfirmDialog(msg, {
        confirmLabel: t('planner.unlinkFromOtherMeeting') || 'Unlink from other meeting'
      });
      if (confirmed) {
        dialog.noteTransfers.set(String(noteOpt.id).trim(), String(noteOpt.ownerEventId || '').trim());
      }
      return Boolean(confirmed);
    },
    onConfirmCreateNoteNow: () => showConfirmDialog(t('planner.confirmCreateNoteNow') || 'Do you really want to create the note now?'),
    onOpenNoteOverlay: (notePath) => {
      if (notePath && typeof openNoteOverlay === 'function') openNoteOverlay(notePath);
    },
    onOpenTodoOverlay: (todoId) => {
      if (todoId && typeof openTodoOverlay === 'function') openTodoOverlay(todoId);
    },
    onSyncNoteTagsToWidgets: (noteOpt) => {
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', noteOpt.groupTags || [], 'group');
        populateTagEditor('pe-major-tags', noteOpt.majorTags || [], 'major');
        populateTagEditor('pe-topic-tags', noteOpt.topicTags || [], 'topic');
      }
    },
    onSyncTodoTagsToWidgets: (todoOpt) => {
      const currentGroups = typeof readTagEditor === 'function' ? (readTagEditor('pe-group-tags') || []) : [];
      const currentMajors = typeof readTagEditor === 'function' ? (readTagEditor('pe-major-tags') || []) : [];
      const currentTopics = typeof readTagEditor === 'function' ? (readTagEditor('pe-topic-tags') || []) : [];
      if (!currentGroups.length && !currentMajors.length && !currentTopics.length && typeof populateTagEditor === 'function') {
        if (todoOpt.groupTags?.length) populateTagEditor('pe-group-tags', todoOpt.groupTags, 'group');
        if (todoOpt.majorTags?.length) populateTagEditor('pe-major-tags', todoOpt.majorTags, 'major');
        if (todoOpt.topicTags?.length) populateTagEditor('pe-topic-tags', todoOpt.topicTags, 'topic');
      }
    },
    onOpenOrCreateNote: (noteId, values) => openOrCreateDialogNote(dialog, noteId, values),
    onCreatePrepSession: (evtId) => {
      if (typeof schedulePrepBeforeCall === 'function') schedulePrepBeforeCall(evtId);
      return getPrepSessions(evtId);
    },
    onRemovePrepSession: async (evtId) => {
      if (typeof deleteLinkedPrepSession === 'function') await deleteLinkedPrepSession(evtId);
      return getPrepSessions(evtId);
    },
    onMountTagWidgets: (overlayEl, initVals, callbacks) => {
      if (typeof populateCollaboratorMultiPicker === 'function') {
        populateCollaboratorMultiPicker('pe-collaborators-list', initVals.collaboratorIds || [], {
          includeMe: false,
          allowEmpty: true,
          createOnType: true,
          placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
          title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion',
          onChange: (ids) => {
            callbacks?.onCollaboratorIdsChange?.(Array.isArray(ids) ? ids : []);
          }
        });
      }
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', initVals.groupTags || [], 'group', () => {
          callbacks?.onGroupTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-group-tags') : []);
        });
        populateTagEditor('pe-major-tags', initVals.majorTags || [], 'major', () => {
          callbacks?.onMajorTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : []);
        });
        populateTagEditor('pe-topic-tags', initVals.topicTags || [], 'topic', () => {
          callbacks?.onTopicTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-topic-tags') : []);
        });
      }
      savedFormState = readFormState(initVals);
      if (overlayEl && typeof rememberDialogFormState === 'function') {
        rememberDialogFormState(overlayEl);
      }
      return undefined;
    },
    onChangePreview: (values) => {
      _activeCreationModalValues = !isEdit ? values : null;
      if (!isEdit && typeof syncPlannerModalCreationPreview === 'function') {
        syncPlannerModalCreationPreview(values);
      }
    },
    onSave: (values) => saveDialogEvent(dialog, values),
    onCancel: async () => {
      const pId = event._proposalId || event.proposalId;
      if (pId) {
        const draft = getPlannerProposals().find(p => p.id === pId && (p.isDraft || p.source === 'Draft'));
        if (draft) {
          await discardPlannerDraft(draft);
          renderPlanner();
          toast(t('planner.draftDiscarded') || 'Draft discarded');
        }
      }
    },
    onBackdropClick: async (values) => {
      if (isEdit && !event._isDraft) {
        if (savedFormState === null || readFormState(values) === savedFormState) return true;
        const choice = await showUnsavedChangesDialog();
        if (choice === 'save') return 'save';
        return choice === 'discard';
      }
      return saveDialogDraft(event, values);
    },
    onDelete: (isEdit && !isProposal && event.id) ? async () => {
      const confirmMsg = t('planner.deleteEventNamed', { title: event.title || t('planner.event') }) || `Delete "${event.title || 'Event'}"?`;
      const confirmed = await showConfirmDialog(confirmMsg, {
        title: t('planner.deleteBlock') || 'Delete Block',
        confirmLabel: t('planner.deleteBlock') || 'Delete',
        isDanger: true
      });
      if (!confirmed) return false;
      if (typeof deletePlannerEventWithDissolve === 'function') deletePlannerEventWithDissolve(event.id);
      return true;
    } : undefined,
    onCleanup: (overlayEl) => {
      _activeCreationModalValues = null;
      if (typeof removePlannerCreatePreview === 'function') removePlannerCreatePreview();
      if (typeof clearDialogFormState === 'function' && overlayEl) clearDialogFormState(overlayEl);
      const aiCtrl = plWin().AIChatController as { activeSuggestionRoute?: unknown } | undefined;
      if (aiCtrl) aiCtrl.activeSuggestionRoute = null;
    }
  });
}
plWin().openPlanEventModal = openPlanEventModal;

// Edit existing planned block
export function editPlannerEvent(eventId: string): void {
  const event = plannerEvents.find(e => e.id === eventId);
  if (event) {
    openPlanEventModal(event);
  }
}
