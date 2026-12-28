// The menus that open with a right click.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import type { PlannerContextMenuIcon, PlannerContextMenuItem } from '../../types/secretary';
import { _pastePlannerEvent, _startPlannerClone } from './copies';
import { deleteLinkedPrepSession, deletePlannerEvent } from './deletion';
import { editPlannerEvent, openPlanEventModal } from './eventModal';
import { openNoteForEvent } from './eventNotes';
import { openContinueWorkModal } from './followUp';
import {
  getPlannerEventEffectiveNoteId, getPlannerEventNoteActionLabel, plannerEventSupportsNoteAction,
} from './links';
import { schedulePrepAfterCall, schedulePrepBeforeCall } from './prep';
import { shouldEventOccurOnDate } from './recurrence';
import { openPlannerRecurrenceOverlay, openPlannerSeriesModal } from './seriesModal';
import { _plannerContextMenuBridge, plWin } from './shared';
import { minutesToTime } from './slots';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function openTodoOverlay(todoId: string, opts?: Record<string, unknown>): Promise<void> | void;
declare function savePlanner(): Promise<void>;
declare function pushPlannerUndoState(desc?: string): void;
declare function setPlannerEventDuration(eventId: string, durationMins: number): void;
declare function detectVideoCallUrl(evt: PlannerEventItem | null | undefined): string | null;

export let _plannerClipboard: PlannerEventItem | null = null;   // copied event object

export function closePlannerContextMenu(): void {
  if (typeof window !== 'undefined' && _plannerContextMenuBridge?.close) {
    _plannerContextMenuBridge.close();
  }
}

type PlannerMenuPointerLike = {
  clientX?: number;
  clientY?: number;
  pageX?: number;
  pageY?: number;
};

export function _getPlannerContextMenuAnchor(e: PlannerMenuPointerLike | null | undefined): { anchorX: number; anchorY: number } {
  const anchorX = typeof e?.clientX === 'number'
    ? e.clientX
    : (typeof e?.pageX === 'number' ? e.pageX - window.scrollX : 8);
  const anchorY = typeof e?.clientY === 'number'
    ? e.clientY
    : (typeof e?.pageY === 'number' ? e.pageY - window.scrollY : 8);
  return { anchorX, anchorY };
}

export function _getPlannerCtxLabel(key: string, fallback: string): string {
  const raw = (key ? (t(key) || fallback) : fallback) || '';
  return raw.toString().replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '').trim() || fallback;
}

export function _placePlannerContextMenu(menu: HTMLElement, e: PlannerMenuPointerLike | null | undefined): void {
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const viewportWidth = Math.max(0, viewport?.width || window.innerWidth || document.documentElement.clientWidth || 0);
  const viewportHeight = Math.max(0, viewport?.height || window.innerHeight || document.documentElement.clientHeight || 0);
  const margin = 8;
  const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);

  menu.style.position = 'fixed';
  menu.style.left = '0px';
  menu.style.top = '0px';
  menu.style.visibility = 'hidden';
  menu.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
  menu.style.maxHeight = `calc(100vh - ${margin * 2}px)`;
  menu.style.overflowY = 'auto';
  document.body.appendChild(menu);

  const rect = menu.getBoundingClientRect();
  const availableRight = viewportLeft + viewportWidth - margin;
  const availableBottom = viewportTop + viewportHeight - margin;

  let left = anchorX + viewportLeft;
  let top = anchorY + viewportTop;

  if (left + rect.width > availableRight) {
    left = Math.max(viewportLeft + margin, availableRight - rect.width);
  }
  if (top + rect.height > availableBottom) {
    top = Math.max(viewportTop + margin, anchorY + viewportTop - rect.height);
  }

  left = Math.min(Math.max(left, viewportLeft + margin), Math.max(viewportLeft + margin, availableRight - rect.width));
  top = Math.min(Math.max(top, viewportTop + margin), Math.max(viewportTop + margin, availableBottom - rect.height));

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.style.visibility = 'visible';
  menu.style.transformOrigin = top > anchorY + viewportTop ? 'bottom left' : 'top left';
}

// Right click on a planned event card
export function showPlannerEventContextMenu(e: MouseEvent, eventId: string): boolean {
  e.preventDefault();
  e.stopPropagation();
  const event = plannerEvents.find(evt => evt.id === eventId);
  if (!event) return false;

  closePlannerContextMenu();

  // Auto-heal recurrence linkage before rendering either React or fallback menu
  let seriesRecId = event?.recurrenceId;
  if (!seriesRecId && event?.recurrenceRule) {
    changePlannerEvent(event, { recurrenceId: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) });
    seriesRecId = event.recurrenceId;
    if (typeof savePlanner === 'function') savePlanner();
  }
  if (!seriesRecId) {
    const candidateParent = (plannerEvents || []).find(p => p && p.id !== event.id && p.recurrenceRule && (
      (p.type === event.type && p.title === event.title && typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(p, event.date)) ||
      (event.type === 'prep' && event.prepForEventId === p.id) ||
      (p.recurrenceId && event.type === 'prep' && (plannerEvents || []).some(occ => occ.recurrenceId === p.recurrenceId && occ.id === event.prepForEventId))
    ));
    if (candidateParent) {
      if (!candidateParent.recurrenceId) {
        changePlannerEvent(candidateParent, { recurrenceId: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) });
      }
      changePlannerEvent(event, { recurrenceId: candidateParent.recurrenceId });
      seriesRecId = event.recurrenceId;
      if (typeof savePlanner === 'function') savePlanner();
    }
  }

  const ctxBridge = typeof window !== 'undefined' ? _plannerContextMenuBridge : null;
  if (ctxBridge && typeof ctxBridge.open === 'function') {
    const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);
    const items: PlannerContextMenuItem[] = [];

    const videoUrl = detectVideoCallUrl(event);
    if (videoUrl) {
      items.push({
        kind: 'action',
        id: 'video-call',
        label: t('planner.joinVideoCall') || 'Join Video Call',
        tooltip: t('planner.openVideoConferenceTooltip') || 'Open video conference link in a new window',
        icon: 'video',
        variant: 'video',
        onSelect: () => {
          window.open(videoUrl, '_blank');
        }
      });
    }

    if (plannerEventSupportsNoteAction(event)) {
      const noteActionLabel = getPlannerEventNoteActionLabel(event);
      const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
      items.push({
        kind: 'action',
        id: 'note-action',
        label: noteActionLabel,
        tooltip: t('planner.openNoteActionTooltip') || 'Open or create the linked note for this block',
        icon: effectiveNoteId ? 'note' : 'sparkle',
        onSelect: () => openNoteForEvent(event)
      });
    }

    if (event.type === 'todo' && event.todoId) {
      const linkedTodoId = event.todoId;
      items.push({
        kind: 'action',
        id: 'open-todo',
        label: _getPlannerCtxLabel('planner.openTodo', 'Open Todo'),
        tooltip: t('planner.openTodoTooltip') || 'Open the linked todo details overlay',
        icon: 'todo',
        onSelect: () => openTodoOverlay(linkedTodoId)
      });
    }

    items.push({
      kind: 'duration-row',
      id: 'duration-row',
      title: t('planner.setDuration') || 'Set Duration',
      durations: [15, 30, 45, 60, 120],
      tooltipTemplate: t('planner.setDurationMinutesTooltip') || 'Set block duration to {minutes} minutes',
      onSelectDuration: (mins: number) => {
        setPlannerEventDuration(eventId, mins);
      }
    });

    if (event.type === 'call' || event.type === 'sync') {
      const startMins = timeToMinutes(event.startTime);
      const prepStart = minutesToTime(Math.max(0, startMins - 30));
      const hasPrepBefore = plannerEvents.some(ev => ev.type === 'prep' && ev.prepForEventId === event.id && timeToMinutes(ev.startTime) < timeToMinutes(event.startTime));
      if (!hasPrepBefore) {
        const prepBeforeLabel = (t('planner.planPrepRange') || 'Plan Prep ({start} - {end})')
          .replace('{start}', prepStart)
          .replace('{end}', event.startTime || '');
        items.push({
          kind: 'action',
          id: 'prep-before',
          label: prepBeforeLabel,
          tooltip: t('planner.schedulePrepBeforeTooltip') || 'Schedule a 30-minute preparation session right before the call',
          icon: 'clock',
          onSelect: () => schedulePrepBeforeCall(eventId)
        });
      }
      const hasPrepAfter = plannerEvents.some(ev => ev.type === 'prep' && ev.prepForEventId === event.id && timeToMinutes(ev.startTime) >= timeToMinutes(event.endTime));
      if (!hasPrepAfter) {
        items.push({
          kind: 'action',
          id: 'prep-after',
          label: _getPlannerCtxLabel('planner.schedulePrepAfter', 'Plan Prep After'),
          tooltip: t('planner.schedulePrepAfterTooltip') || 'Schedule a 30-minute preparation session right after the call',
          icon: 'clock',
          onSelect: () => schedulePrepAfterCall(eventId)
        });
      }
      if (hasPrepBefore || hasPrepAfter) {
        items.push({
          kind: 'action',
          id: 'remove-prep',
          label: _getPlannerCtxLabel('planner.removePreparationSession', 'Remove Prep Session'),
          tooltip: t('planner.removePrepTooltip') || 'Remove the linked prep session',
          icon: 'trash',
          variant: 'danger',
          onSelect: () => deleteLinkedPrepSession(eventId)
        });
      }
    }

    if (event.type !== 'ooo') {
      items.push({
        kind: 'action',
        id: 'continue-work',
        label: _getPlannerCtxLabel('planner.continueWork', 'Continue work'),
        tooltip: t('planner.continueWorkTooltip') || 'Schedule a follow-up planned block for this event',
        icon: 'plus',
        onSelect: () => openContinueWorkModal(eventId)
      });
    }

    items.push({ kind: 'separator', id: 'sep-copy' });

    items.push({
      kind: 'action',
      id: 'copy-event',
      label: _getPlannerCtxLabel('planner.copyEvent', 'Copy Event'),
      tooltip: t('planner.copyEventTooltip') || 'Copy this event to clipboard',
      icon: 'copy',
      shortcut: '⌘C',
      onSelect: () => {
        _plannerClipboard = JSON.parse(JSON.stringify(event)) as PlannerEventItem;
        toast(t('planner.eventCopied'));
      }
    });

    items.push({
      kind: 'action',
      id: 'clone-event',
      label: _getPlannerCtxLabel('planner.cloneEvent', 'Clone Event'),
      tooltip: t('planner.cloneEventTooltip') || 'Start drag-and-clone for this event',
      icon: 'repeat',
      onSelect: () => _startPlannerClone(event)
    });

    if (_plannerClipboard) {
      items.push({
        kind: 'action',
        id: 'paste-event',
        label: (t('planner.pasteEventHere') || 'Paste "{title}" here').replace('{title}', _plannerClipboard.title || 'Event'),
        tooltip: t('planner.pasteEventTooltip') || 'Paste the copied calendar block at this time slot',
        icon: 'copy',
        shortcut: '⌘V',
        onSelect: () => _pastePlannerEvent(event.date, event.endTime || '10:00')
      });
    }

    items.push({ kind: 'separator', id: 'sep-mgmt' });

    items.push({
      kind: 'action',
      id: 'modify-block',
      label: _getPlannerCtxLabel('planner.modifyBlock', 'Modify Block'),
      tooltip: t('planner.editBlockTooltip') || 'Edit only this scheduled session',
      icon: 'edit',
      shortcut: '↵',
      onSelect: () => editPlannerEvent(eventId)
    });

    if (seriesRecId) {
      const targetRecId = seriesRecId;
      items.push({
        kind: 'action',
        id: 'edit-series',
        label: _getPlannerCtxLabel('planner.editSeries', 'Edit Series...'),
        tooltip: t('planner.editSeriesTooltip') || 'Edit this recurring series across sessions',
        icon: 'repeat',
        onSelect: () => openPlannerSeriesModal(targetRecId, eventId)
      });
    } else if (event.type !== 'ooo') {
      items.push({
        kind: 'action',
        id: 'repeat-event',
        label: _getPlannerCtxLabel('planner.repeatEvent', 'Repeat Event...'),
        tooltip: t('planner.recurrenceTooltip') || 'Toggle the repeat settings for this calendar event',
        icon: 'repeat',
        onSelect: () => {
          openPlanEventModal(event);
          setTimeout(() => {
            openPlannerRecurrenceOverlay();
          }, 50);
        }
      });
    }

    items.push({
      kind: 'action',
      id: 'delete-block',
      label: _getPlannerCtxLabel('planner.deleteBlock', 'Delete Block'),
      tooltip: t('planner.deleteEventTooltip') || 'Permanently delete this planned event block',
      icon: 'trash',
      variant: 'danger',
      shortcut: '⌫',
      onSelect: () => {
        pushPlannerUndoState('Delete event');
        deletePlannerEvent(eventId);
      }
    });

    ctxBridge.open({
      anchorX,
      anchorY,
      enableArrowNav: true,
      items
    });
  }
  return false;
}
plWin().showPlannerEventContextMenu = showPlannerEventContextMenu;

// Right click on an empty slot in the grid
export function showPlannerEmptyContextMenu(e: MouseEvent, dateStr: string, startTime: string, endTime: string): boolean {
  e.preventDefault();
  e.stopPropagation();

  closePlannerContextMenu();

  const ctxBridge = typeof window !== 'undefined' ? _plannerContextMenuBridge : null;
  if (ctxBridge && typeof ctxBridge.open === 'function') {
    const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);
    const makeEmptySlotAction = (
      id: string,
      key: string,
      fallback: string,
      tooltipKey: string,
      tooltipFallback: string,
      icon: PlannerContextMenuIcon,
      type: string,
      withRecurrence = false
    ): PlannerContextMenuItem => ({
      kind: 'action',
      id,
      label: _getPlannerCtxLabel(key, fallback),
      tooltip: t(tooltipKey) || tooltipFallback,
      icon,
      onSelect: () => {
        openPlanEventModal({
          type,
          title: '',
          date: dateStr,
          startTime,
          endTime
        });
        if (withRecurrence) {
          setTimeout(() => {
            openPlannerRecurrenceOverlay();
          }, 50);
        }
      }
    });

    const items: PlannerContextMenuItem[] = [
      makeEmptySlotAction('empty-call', 'planner.planCall', 'Plan Call', 'planner.planCallTooltip', 'Schedule a call or meeting in this time slot', 'call', 'call'),
      makeEmptySlotAction('empty-prep', 'planner.planPrep', 'Plan Prep', 'planner.planPrepTooltip', 'Schedule a preparation session in this time slot', 'edit', 'prep'),
      makeEmptySlotAction('empty-todo', 'planner.planTodo', 'Plan Todo', 'planner.planTodoTooltip', 'Schedule a task work session in this time slot', 'todo', 'todo'),
      makeEmptySlotAction('empty-work', 'planner.planWork', 'Plan Work', 'planner.planWorkTooltip', 'Schedule a focused work session in this time slot', 'work', 'work'),
      makeEmptySlotAction('empty-ooo', 'planner.markOoo', 'Mark OOO', 'planner.markOooTooltip', 'Schedule an out of office or time off block', 'ooo', 'ooo'),
      makeEmptySlotAction('empty-custom', 'planner.planCustom', 'Custom', 'planner.planCustomTooltip', 'Schedule a custom block in this time slot', 'custom', 'custom'),
      makeEmptySlotAction('empty-recurrence', 'planner.recurrence', 'Recurrence', 'planner.recurrenceTooltip', 'Toggle the repeat settings for this calendar event', 'repeat', 'call', true),
    ];

    if (_plannerClipboard) {
      items.push({ kind: 'separator', id: 'empty-sep-paste' });
      items.push({
        kind: 'action',
        id: 'empty-paste',
        label: (t('planner.pasteEventHere') || 'Paste "{title}" here').replace('{title}', _plannerClipboard.title || 'Event'),
        tooltip: t('planner.pasteEventTooltip') || 'Paste the copied calendar block at this time slot',
        icon: 'copy',
        onSelect: () => _pastePlannerEvent(dateStr, startTime)
      });
    }

    items.push({ kind: 'separator', id: 'empty-sep-cancel' });
    items.push({
      kind: 'action',
      id: 'empty-cancel',
      label: t('editor.cancel') || 'Cancel',
      tooltip: t('editor.cancelTooltip') || 'Close menu',
      icon: 'none',
      onSelect: () => {}
    });

    ctxBridge.open({
      anchorX,
      anchorY,
      enableArrowNav: false,
      items
    });
  }
  return false;
}
plWin().showPlannerEmptyContextMenu = showPlannerEmptyContextMenu;
