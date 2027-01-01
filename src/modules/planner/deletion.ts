// Deleting events, series and their notes.
import { withOpenNote } from '../../services/noteWindows';
import { changePlannerEvent, setPlannerEvents } from '../../store/domain/plannerDataStore';
import type { PlannerDeleteConfirmResult, PlannerScopeChoice } from '../../types/secretary';
import { closePlannerContextMenu } from './contextMenu';
import { normalizePlannerLinkedNoteIds } from './links';
import { _isPrepSeries, findPlannerSeriesRuleEvent, passOnPlannerSeriesRule } from './recurrence';
import { renderPlanner } from './render';
import { closePlannerSeriesModal } from './seriesModal';
import { _plannerDialogsBridge, plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem } from './types';
import { setNotes } from '../../store/domain/notesStore';

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare const manifest: PlannerNoteItem[];
declare const currentNote: PlannerNoteItem | null | undefined;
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
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function broadcastSync(payload: unknown): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function closeNoteOverlay(opts?: unknown): Promise<void> | void;
declare function pruneUnusedAutoCreatedColleagues(): boolean;
declare function savePlanner(): Promise<void>;
declare function pushPlannerUndoState(desc: string): void;

// Every event left once a whole series is removed. In a call or work series, only prep linked to a removed event goes too.
function _withoutPlannerSeries(recurrenceId: string): PlannerEventItem[] {
  if (_isPrepSeries(recurrenceId)) return plannerEvents.filter(e => e.recurrenceId !== recurrenceId);
  const removedMainIds = new Set(
    plannerEvents.filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep').map(e => e.id)
  );
  return plannerEvents.filter(e => {
    if (e.recurrenceId !== recurrenceId) return true;
    return e.type === 'prep' && !(e.prepForEventId && removedMainIds.has(e.prepForEventId));
  });
}

// Delete an entire recurring series
export async function deletePlannerSeries(recurrenceId: string): Promise<void> {
  if (!recurrenceId) return;
  const confirmMsg = t('planner.confirmDeleteSeries') || 'Are you sure you want to delete all sessions in this series?';
  const confirmed = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('planner.deleteEvent') || 'Delete Series' })
    : confirm(confirmMsg);
  if (!confirmed) return;

  pushPlannerUndoState(t('planner.undoDeleteSeries'));
  setPlannerEvents(_withoutPlannerSeries(recurrenceId));
  closePlannerSeriesModal();
  await savePlanner();
  renderPlanner();
  toast(t('planner.seriesDeletedSuccess') || 'Series deleted');
}
plWin().deletePlannerSeries = deletePlannerSeries;

export function _getPlannerReferencedNoteIds(events: PlannerEventItem[] = plannerEvents): Set<string> {
  const ids = new Set<string>();
  (events || []).forEach(ev => {
    const primary = String(ev?.noteId || '').trim();
    if (primary) ids.add(primary);
    const linked = normalizePlannerLinkedNoteIds(Array.isArray(ev?.linkedNoteIds) ? ev.linkedNoteIds : []);
    linked.forEach(id => ids.add(id));
  });
  return ids;
}

export async function _deletePlannerNotesById(noteIds: string[] = []): Promise<number> {
  const uniqueIds = Array.from(new Set((noteIds || []).map(id => String(id || '').trim()).filter(Boolean)));
  if (!uniqueIds.length) return 0;

  let deletedCount = 0;
  for (const noteId of uniqueIds) {
    const noteMeta = manifest.find(n => String(n?.id || '').trim() === noteId);
    if (!noteMeta?.path) continue;
    try {
      await StorageAPI.deleteNoteContent?.(noteMeta.path);
      const idx = manifest.findIndex(n => String(n?.id || '').trim() === noteId);
      if (idx >= 0) setNotes(manifest.filter((_, i) => i !== idx));
      broadcastSync({ type: 'NOTE_DELETED', noteId, path: noteMeta.path });
      deletedCount += 1;
    } catch (err) {
      console.warn('Planner note delete failed', noteId, err);
    }
  }

  if (deletedCount > 0) {
    await saveManifest({ force: true });
    for (const id of uniqueIds) {
      try {
        await withOpenNote({ id }, () => closeNoteOverlay());
      } catch (err) {
        console.warn('Failed to close deleted note overlay', err);
      }
    }
  }
  return deletedCount;
}

export function showPlannerDeleteConfirmDialog(event: PlannerEventItem | null | undefined, scope = 'only'): Promise<PlannerDeleteConfirmResult> {
  const scopeLabel = scope === 'all'
    ? (t('planner.deleteAllInSeries') || 'Delete all in series')
    : scope === 'following'
      ? (t('planner.deleteThisAndFollowing') || 'Delete this and following')
      : (t('planner.deleteOnlyThis') || 'Delete this bloc only');
  const messageText = scope === 'only'
    ? (t('planner.deleteEventNamed', { title: event?.title || '' }) || `Delete "${event?.title || ''}"?`)
    : `${scopeLabel}: ${event?.title || ''}`;
  const noteId = String(event?.noteId || '').trim();
  const noteMeta = noteId ? manifest.find(n => String(n?.id || '').trim() === noteId) : null;

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openDeleteConfirm === 'function') {
    return dialogsBridge.openDeleteConfirm({
      message: messageText,
      noteTitle: noteMeta ? (noteMeta.title || noteMeta.id || noteId) : undefined,
    });
  }
  return Promise.resolve({ confirmed: false, deleteBlocNote: false });
}

// Delete planned block — uses custom in-app confirm dialog (native confirm() conflicts with context menu listeners)
export async function deletePlannerEvent(eventId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  // Close the context menu first to avoid listener conflicts
  closePlannerContextMenu();

  const shouldRemoveLinkedPrep = event.type === 'call' || event.type === 'sync';
  let shouldDeleteBlocNotes = false;

  if (event.recurrenceId) {
    const scope = await showScopePromptDialog(
      t('planner.deleteEvent') || 'Delete Event',
      t('planner.deleteSeriesScope') || 'Which blocs should be deleted?',
      true
    );
    if (!scope) return; // user cancelled

    const confirmResult = await showPlannerDeleteConfirmDialog(event, scope);
    if (!confirmResult?.confirmed) return;
    shouldDeleteBlocNotes = !!confirmResult.deleteBlocNote;

    const recurrenceId = event.recurrenceId;
    if (scope === 'only') {
      // Keep the deleted date as an exception on the rule in force so it won't be regenerated
      if (event.recurrenceRule) {
        passOnPlannerSeriesRule(event);
      } else {
        const parent = findPlannerSeriesRuleEvent(recurrenceId, event.date);
        if (parent && event.date) {
          changePlannerEvent(parent, { recurrenceExceptions: Array.from(new Set([...(parent.recurrenceExceptions || []), event.date])) });
        }
      }
      setPlannerEvents(plannerEvents.filter(e => e.id !== eventId && !(shouldRemoveLinkedPrep && e.type === 'prep' && e.prepForEventId === event.id)));
    } else if (scope === 'all') {
      setPlannerEvents(_withoutPlannerSeries(recurrenceId));
    } else if (scope === 'following') {
      const targetDate = event.date;
      const isPrepSeries = _isPrepSeries(recurrenceId);
      const removedIds = new Set(
        plannerEvents
          .filter(e => e.recurrenceId === recurrenceId && (isPrepSeries || e.type !== 'prep') && e.date >= targetDate)
          .map(e => e.id)
      );
      setPlannerEvents(plannerEvents.filter(e => {
        if (removedIds.has(e.id)) return false;
        if (e.type === 'prep' && e.prepForEventId && removedIds.has(e.prepForEventId)) return false;
        return true;
      }));
      // Limit the parent's recurrence rule to stop before targetDate so it won't regenerate removed occurrences
      const parent = findPlannerSeriesRuleEvent(recurrenceId, targetDate);
      if (parent) {
        const limitDate = parseLocalDateValue(targetDate);
        if (limitDate) {
          limitDate.setDate(limitDate.getDate() - 1);
          changePlannerEvent(parent, { recurrenceRule: { ...parent.recurrenceRule, until: formatLocalDateValue(limitDate) } });
        }
      }
    }
  } else {
    const confirmResult = await showPlannerDeleteConfirmDialog(event, 'only');
    if (!confirmResult?.confirmed) return;
    shouldDeleteBlocNotes = !!confirmResult.deleteBlocNote;
    setPlannerEvents(plannerEvents.filter(e => e.id !== eventId && !(shouldRemoveLinkedPrep && e.type === 'prep' && e.prepForEventId === event.id)));
  }

  if (shouldDeleteBlocNotes) {
    const removedPrimaryNoteIds = Array.from(new Set([String(event?.noteId || '').trim()].filter(Boolean)));
    if (removedPrimaryNoteIds.length) {
      const stillReferenced = _getPlannerReferencedNoteIds(plannerEvents);
      const deletableNoteIds = removedPrimaryNoteIds.filter(id => !stillReferenced.has(id));
      await _deletePlannerNotesById(deletableNoteIds);
    }
  }

  if (selectedPlannerEventId === eventId || (selectedPlannerEventId && !plannerEvents.find(e => e.id === selectedPlannerEventId))) {
    selectedPlannerEventId = null;
  }
  await savePlanner();
  if (typeof pruneUnusedAutoCreatedColleagues === 'function') {
    pruneUnusedAutoCreatedColleagues();
  }
  renderPlanner();
  toast(t('planner.blockDeleted'));
}

export async function deleteLinkedPrepSession(eventId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  const linkedPreps = plannerEvents.filter(e => e.type === 'prep' && e.prepForEventId === event.id);
  if (linkedPreps.length === 0) {
    toast(t('planner.noPrepToRemove') || 'No prep session to remove.', true);
    return;
  }

  closePlannerContextMenu();

  const confirmed = await showConfirmDialog(
    t('planner.deletePrepConfirm', { title: event.title }) || `Delete the prep session for "${event.title}"?`,
    { isDanger: true, confirmLabel: t('common.delete') || 'Delete' }
  );
  if (!confirmed) return;

  const linkedIds = new Set(linkedPreps.map(e => e.id));
  setPlannerEvents(plannerEvents.filter(e => !linkedIds.has(e.id)));
  if (selectedPlannerEventId && linkedIds.has(selectedPlannerEventId)) selectedPlannerEventId = null;
  await savePlanner();
  renderPlanner();
  toast(t('planner.prepDeleted') || 'Prep session deleted');
}

export function showScopePromptDialog(title: string, message: string, isDelete = false): Promise<PlannerScopeChoice | null> {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openScopePrompt === 'function') {
    return dialogsBridge.openScopePrompt({ title, message, isDelete });
  }
  return Promise.resolve(null);
}
