// The calendar events that belong to the open note.
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import { _updateMetaTitlePreview } from './fields';
import type { OverlayNoteRecord, OverlayPlannerEvent } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const plannerEvents: OverlayPlannerEvent[];
declare let plannerLoadState: string;
declare const rootHandle: FileSystemDirectoryHandle | null | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function getMetaByPath(path: string): OverlayNoteRecord | null | undefined;
declare function switchTab(tab: string): Promise<void> | void;
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void>;
declare function loadPlanner(): Promise<void>;
declare function getPlannerEventsForNote(noteId: string): OverlayPlannerEvent[];
declare function editPlannerEvent(id: string): void;
declare function openPlanEventModal(prefill?: Record<string, unknown>): void;

export function _getPlannerBlocksSummaryText(noteId?: string): string {
  const plannerReady = typeof plannerLoadState !== 'undefined' ? (plannerLoadState !== 'loading' && plannerLoadState !== 'idle') : true;
  if (!plannerReady) return '';
  const resolvedNoteId = noteId
    || ((currentNote?.path && typeof getMetaByPath === 'function') ? (getMetaByPath(currentNote.path)?.id || '') : '');
  if (!resolvedNoteId) return '';
  const linked = (typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(resolvedNoteId)
    : [];
  if (!linked.length) return '';
  const displayItems = _buildPlannerBlockDisplayItems(linked, currentNote?.date || '');
  const seriesCount = displayItems.filter(item => item.kind === 'series').length;
  const singleCount = displayItems.filter(item => item.kind === 'single').length;
  const parts: string[] = [];
  if (seriesCount > 0) parts.push(seriesCount === 1 ? '1 series' : `${seriesCount} series`);
  if (singleCount > 0) parts.push(singleCount === 1 ? '1 block' : `${singleCount} blocks`);
  return parts.join(' · ');
}

interface PlannerBlockDisplayItem {
  kind: 'single' | 'series';
  primary: OverlayPlannerEvent;
  count: number;
  events?: OverlayPlannerEvent[];
}

export function _buildPlannerBlockDisplayItems(events: OverlayPlannerEvent[] | null | undefined, noteDate = ''): PlannerBlockDisplayItem[] {
  const singles: PlannerBlockDisplayItem[] = [];
  const grouped = new Map<string, OverlayPlannerEvent[]>();

  (events || []).forEach(ev => {
    if (!ev) return;
    if (ev.recurrenceId) {
      if (!grouped.has(ev.recurrenceId)) grouped.set(ev.recurrenceId, []);
      grouped.get(ev.recurrenceId)!.push(ev);
    } else {
      singles.push({ kind: 'single', primary: ev, count: 1 });
    }
  });

  const seriesItems: PlannerBlockDisplayItem[] = Array.from(grouped.values()).map(group => {
    const sorted = group.slice().sort((a, b) => {
      const dateDiff = (a.date || '').localeCompare(b.date || '');
      if (dateDiff !== 0) return dateDiff;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
    const primary = (noteDate && sorted.find(ev => ev.date === noteDate && ev.type !== 'prep'))
      || sorted.find(ev => ev.type !== 'prep')
      || sorted[0];
    return { kind: 'series', primary, count: sorted.length, events: sorted };
  });

  return [...singles, ...seriesItems].sort((a, b) => {
    const aDate = a.primary?.date || '';
    const bDate = b.primary?.date || '';
    const dateDiff = aDate.localeCompare(bDate);
    if (dateDiff !== 0) return dateDiff;
    return (a.primary?.startTime || '').localeCompare(b.primary?.startTime || '');
  });
}

// Open the planner block modal (and if series, open to series parent)
export function openMainBlockModal(eventId: string, isSeries?: boolean): void {
  if (!eventId) return;
  if (isSeries && typeof plannerEvents !== 'undefined') {
    const targetEv = plannerEvents.find(ev => ev.id === eventId);
    if (targetEv?.recurrenceId) {
      const holders = plannerEvents.filter(ev => ev.recurrenceId === targetEv.recurrenceId && ev.recurrenceRule);
      const parent = holders.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).filter(ev => String(ev.date || '') <= String(targetEv.date || '')).pop() || holders[0] || targetEv;
      if (typeof editPlannerEvent === 'function') {
        editPlannerEvent(parent.id);
        return;
      }
    }
  }
  if (typeof editPlannerEvent === 'function') {
    editPlannerEvent(eventId);
  }
}
window.openMainBlockModal = openMainBlockModal;

// Show planner blocks linked to this note inside the overlay (Main block on right of Date, Associated blocks below)
export function _renderPlannerBlocksForNote(noteId?: string): void {
  const resolvedNoteId = noteId
    || ((currentNote?.path && typeof getMetaByPath === 'function') ? (getMetaByPath(currentNote.path)?.id || '') : '');
  if (typeof plannerLoadState !== 'undefined' && plannerLoadState === 'idle' && typeof loadPlanner === 'function' && typeof rootHandle !== 'undefined' && rootHandle) {
    loadPlanner().catch(() => {});
  }
  const plannerReady = typeof plannerLoadState !== 'undefined' ? (plannerLoadState !== 'loading' && plannerLoadState !== 'idle') : true;

  const linked = (plannerReady && resolvedNoteId && typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(resolvedNoteId)
    : [];

  // Separate main block (primary note) from associated blocks
  let mainBlock = null as OverlayPlannerEvent | null;
  const associatedEvents: OverlayPlannerEvent[] = [];

  linked.forEach(ev => {
    if (!ev) return;
    const isPrimary = String(ev.noteId || '').trim() === String(resolvedNoteId || '').trim();
    if (isPrimary && !mainBlock) {
      mainBlock = ev;
    } else if (isPrimary && ev.type !== 'prep' && mainBlock && mainBlock.type === 'prep') {
      mainBlock = ev;
    } else {
      associatedEvents.push(ev);
    }
  });

  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.syncPlannerBlocks === 'function') {
    const displayAssociated = plannerReady && typeof _buildPlannerBlockDisplayItems === 'function'
      ? _buildPlannerBlockDisplayItems(associatedEvents, currentNote?.date || '')
      : [];
    overlaysBridge.syncPlannerBlocks({
      ready: plannerReady,
      mainBlock: mainBlock
        ? {
            id: mainBlock.id,
            startTime: mainBlock.startTime || '',
            endTime: mainBlock.endTime || '',
            title: mainBlock.title || '',
            isSeries: !!mainBlock.recurrenceId,
          }
        : null,
      associatedBlocks: displayAssociated.map((item) => {
        const ev = item.primary;
        return {
          id: ev.id,
          type: ev.type || 'work',
          date: ev.date || '',
          startTime: ev.startTime || '',
          endTime: ev.endTime || '',
          isSeries: !!ev.recurrenceId || item.kind === 'series',
        };
      }),
      onOpenMainBlock: (id: string, isSeries?: boolean) => openMainBlockModal(id, isSeries),
      onEditBlock: (id: string) => {
        if (typeof editPlannerEvent === 'function') editPlannerEvent(id);
      },
      onJumpToPlanner: () => {
        if (typeof switchTab === 'function') switchTab('planner');
      },
      onUnlinkBlock: (id: string) => {
        if (typeof unlinkPlannerBlockFromNote === 'function') unlinkPlannerBlockFromNote(id);
      },
      onScheduleBlock: () => {
        if (typeof scheduleBlockForCurrentNote === 'function') scheduleBlockForCurrentNote();
      },
    });
    _updateMetaTitlePreview();
  }
}

export async function unlinkPlannerBlockFromNote(eventId: string): Promise<void> {
  if (typeof plannerEvents === 'undefined') return;
  const evObj = plannerEvents.find(ev => ev.id === eventId);
  if (evObj) {
    const currentNoteId = currentNote?.id || '';
    if (!currentNoteId || String(evObj.noteId || '').trim() === String(currentNoteId).trim()) {
      changePlannerEvent(evObj, { noteId: '' });
    }
    if (Array.isArray(evObj.linkedNoteIds) && currentNoteId) {
      changePlannerEvent(evObj, { linkedNoteIds: evObj.linkedNoteIds.filter(id => String(id || '').trim() !== String(currentNoteId).trim()) });
    }
    if (evObj.type === 'call' || evObj.type === 'sync') {
      plannerEvents.forEach(pe => {
        if (pe.type === 'prep' && pe.prepForEventId === evObj.id) {
          if (!currentNoteId || String(pe.noteId || '').trim() === String(currentNoteId).trim()) {
            changePlannerEvent(pe, { noteId: '' });
          }
          if (Array.isArray(pe.linkedNoteIds) && currentNoteId) {
            changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => String(id || '').trim() !== String(currentNoteId).trim()) });
          }
        }
      });
    }
    if (typeof savePlanner === 'function') await savePlanner();
    if (currentNote) {
      _renderPlannerBlocksForNote(currentNote.id);
    }
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderBoard === 'function') renderBoard();
    toast(t('editor.blockUnlinked'));
  }
}

export async function scheduleBlockForCurrentNote(): Promise<void> {
  if (!currentNote) return;
  const noteId = currentNote.id;
  const noteTitle = currentNote.title;
  // Open planner modal directly
  if (typeof openPlanEventModal === 'function') {
    openPlanEventModal({
      noteId: noteId,
      title: noteTitle
    });
  }
}
