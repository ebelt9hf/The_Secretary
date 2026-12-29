import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getContainerRefRegistrar } from '../../store/noteEditorHostStore';
import { useI18n } from '../../bridge/useI18n';
import { notifyToast } from '../../hooks/useAppUI';
import type {
  PlannerEventCallOption,
  PlannerEventFormValues,
  PlannerEventModalPayload,
  PlannerEventNoteOption,
  PlannerEventPrepSessionItem,
  PlannerEventTodoOption,
  PlannerRecurrenceDraft,
} from '../../types/secretary';
import {
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  DocIcon,
  RefreshIcon,
  SettingsIcon,
  TrashIcon,
} from '../ui/Icons';
import { PickerList } from '../ui/SearchableCombobox';
import { formatPlannerRecurrenceSummary, PlannerRecurrencePopover } from './PlannerRecurrencePopover';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import { isTagSuggestDropdownOpen } from '../../store/boardOverlaysStore';
import {
  calcDurationMinutes as calcDurationMins,
  minutesToTime,
  parseTimeToMinutes as parseTimeToMins,
} from '../../services/dateTime';

const minsToTimeStr = (mins: number) => minutesToTime(mins, 1439);

/** Until a repeat is switched on, its suggested weekday and day of the month follow the date of the event. */
function withEventDate<T extends { date: string; recurrence: PlannerRecurrenceDraft }>(values: T, date: string): T {
  const [y, m, d] = date.split('-').map(Number);
  if (values.recurrence.enabled || !y || !m || !d) return { ...values, date };
  const weekday = new Date(y, m - 1, d).getDay();
  return { ...values, date, recurrence: { ...values.recurrence, weekdays: [weekday], monthlyDay: d } };
}

interface PlannerEventModalProps {
  payload: PlannerEventModalPayload & { requestId: number };
  recurrenceOpenTick: number;
  onClose: () => void;
}

const STANDARD_DURATIONS = [15, 30, 45, 60, 90, 120, 180] as const;
const EVENT_TYPES = ['call', 'sync', 'prep', 'work', 'todo', 'personal', 'ooo', 'custom'] as const;

function EventTypeIcon({ type, size = 13 }: { type: string; size?: number }): React.ReactElement {
  switch (type) {
    case 'call':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
      );
    case 'sync':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'prep':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      );
    case 'work':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
      );
    case 'todo':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="9 11 12 14 22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case 'personal':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
      );
    case 'ooo':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h11z" />
          <path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-11" />
          <path d="M5.8 15.5c1.5 1.5 3.7 2.5 6.2 2.5s4.7-1 6.2-2.5" />
          <path d="M12 10v12" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
          <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
          <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
          <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
        </svg>
      );
  }
}

/**
 * Controlled React modal for creating/editing a Planner event block, draft, or proposal,
 * replacing `openPlanEventModal` HTML template generation and `PlannerDynamicModal`.
 */
export function PlannerEventModal({
  payload,
  recurrenceOpenTick,
  onClose,
}: PlannerEventModalProps): React.ReactElement {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cleanedRef = useRef(false);

  const [values, setValues] = useState<PlannerEventFormValues>(() => ({
    ...payload.initialValues,
    linkedNoteIds: [...payload.initialValues.linkedNoteIds],
    linkedTodoIds: [...payload.initialValues.linkedTodoIds],
    collaboratorIds: [...payload.initialValues.collaboratorIds],
    groupTags: [...payload.initialValues.groupTags],
    majorTags: [...payload.initialValues.majorTags],
    topicTags: [...payload.initialValues.topicTags],
    recurrence: {
      ...payload.initialValues.recurrence,
      weekdays: [...payload.initialValues.recurrence.weekdays],
    },
  }));
  const valuesRef = useRef(values);
  valuesRef.current = values;

  const [isCustomDuration, setIsCustomDuration] = useState<boolean>(() => {
    const dur = calcDurationMins(
      payload.initialValues.startTime,
      payload.initialValues.endTime,
      payload.defaultDuration ?? 30,
    );
    return !STANDARD_DURATIONS.includes(dur as (typeof STANDARD_DURATIONS)[number]);
  });

  const [extraNotes, setExtraNotes] = useState<PlannerEventNoteOption[]>([]);
  const [prepSessions, setPrepSessions] = useState<PlannerEventPrepSessionItem[]>(payload.prepSessions);
  const [callQuery, setCallQuery] = useState('');
  const [todoQuery, setTodoQuery] = useState('');
  const [todoDropdownOpen, setTodoDropdownOpen] = useState(false);
  const [noteSearchMode, setNoteSearchMode] = useState<'dummy' | 'search'>(
    payload.initialValues.noteId ? 'search' : 'dummy',
  );
  const [noteQuery, setNoteQuery] = useState('');
  const [linkedNotesQuery, setLinkedNotesQuery] = useState('');
  const [linkedNotesOpen, setLinkedNotesOpen] = useState(false);
  const [linkedTodosQuery, setLinkedTodosQuery] = useState('');
  const [linkedTodosOpen, setLinkedTodosOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);

  const [recOpen, setRecOpen] = useState(Boolean(payload.openRecurrenceOnMount));
  const [recDraft, setRecDraft] = useState<PlannerRecurrenceDraft>(() => ({
    ...payload.initialValues.recurrence,
    weekdays: [...payload.initialValues.recurrence.weekdays],
  }));
  const [recBaseline, setRecBaseline] = useState<PlannerRecurrenceDraft | null>(null);

  const allNotes = useMemo(() => {
    const map = new Map<string, PlannerEventNoteOption>();
    payload.noteOptions.forEach((n) => map.set(n.id, n));
    extraNotes.forEach((n) => map.set(n.id, n));
    return Array.from(map.values());
  }, [payload.noteOptions, extraNotes]);

  const runCleanup = (overlayEl: HTMLElement | null = overlayRef.current): void => {
    if (cleanedRef.current) return;
    cleanedRef.current = true;
    payload.onCleanup?.(overlayEl);
  };

  const cleanupAndClose = (): void => {
    runCleanup(overlayRef.current);
    onClose();
  };

  useEffect(() => {
    if (recurrenceOpenTick > 0) {
      setRecBaseline({
        ...valuesRef.current.recurrence,
        weekdays: [...valuesRef.current.recurrence.weekdays],
      });
      setRecDraft({
        ...valuesRef.current.recurrence,
        weekdays: [...valuesRef.current.recurrence.weekdays],
      });
      setRecOpen(true);
    }
  }, [recurrenceOpenTick]);

  useEffect(() => {
    cleanedRef.current = false;
    const overlayEl = overlayRef.current;
    let unmountWidgets: (() => void) | void;
    if (overlayEl && typeof payload.onMountTagWidgets === 'function') {
      unmountWidgets = payload.onMountTagWidgets(overlayEl, valuesRef.current, {
        onGroupTagsChange: (groupTags) =>
          setValues((prev) => ({ ...prev, groupTags: [...groupTags] })),
        onMajorTagsChange: (majorTags) =>
          setValues((prev) => ({ ...prev, majorTags: [...majorTags] })),
        onTopicTagsChange: (topicTags) =>
          setValues((prev) => ({ ...prev, topicTags: [...topicTags] })),
        onCollaboratorIdsChange: (collaboratorIds) =>
          setValues((prev) => ({ ...prev, collaboratorIds: [...collaboratorIds] })),
      });
    }
    return () => {
      if (typeof unmountWidgets === 'function') unmountWidgets();
      runCleanup(overlayEl);
    };
  }, [payload]);

  useEffect(() => {
    if (!payload.isEdit) {
      payload.onChangePreview?.(values);
    }
  }, [
    payload,
    values.type,
    values.title,
    values.date,
    values.startTime,
    values.endTime,
    values.allDay,
  ]);

  useEscapeToClose(async () => {
    if (recOpen) {
      if (recBaseline) {
        setRecDraft(recBaseline);
        setValues((prev) => ({ ...prev, recurrence: recBaseline }));
      }
      setRecOpen(false);
      setRecBaseline(null);
      return;
    }
    if (isTagSuggestDropdownOpen()) return;

    if (typeof payload.onBackdropClick === 'function') {
      try {
        const handled = await payload.onBackdropClick(valuesRef.current);
        if (handled === 'save') {
          await handleSaveClick();
          return;
        }
        if (handled === false) return;
      } catch (err) {
        console.warn('Error during planner escape handling:', err);
      }
    }
    cleanupAndClose();
  });

  const handleCancelClick = async (): Promise<void> => {
    if (typeof payload.onCancel === 'function') {
      try {
        await payload.onCancel();
      } catch (err) {
        console.warn('Error during planner modal cancel:', err);
      }
    }
    cleanupAndClose();
  };

  const handleSaveClick = async (): Promise<void> => {
    const currentValues = recOpen
      ? { ...valuesRef.current, recurrence: recDraft }
      : valuesRef.current;
    if (recOpen) {
      setValues(currentValues);
      setRecOpen(false);
      setRecBaseline(null);
    }
    try {
      const ok = await payload.onSave(currentValues);
      if (ok !== false) {
        cleanupAndClose();
      }
    } catch (err) {
      notifyToast((err as Error)?.message || String(err), true);
    }
  };

  const handleDeleteClick = async (): Promise<void> => {
    if (typeof payload.onDelete !== 'function') return;
    const deleted = await payload.onDelete();
    if (deleted !== false) {
      cleanupAndClose();
    }
  };

  const handleBackdropClick = async (event: React.MouseEvent<HTMLDivElement>): Promise<void> => {
    if (event.target !== overlayRef.current) return;
    event.stopPropagation(); // the global backdrop handler (app-overlay-modals.js) would close or ask as well
    if (typeof payload.onBackdropClick === 'function') {
      try {
        const handled = await payload.onBackdropClick(valuesRef.current);
        if (handled === 'save') {
          await handleSaveClick();
          return;
        }
        if (handled === false) return;
      } catch (err) {
        console.warn('Error during planner backdrop close:', err);
      }
    }
    cleanupAndClose();
  };

  const handleModalBodyClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (!target.closest('#pe-todo-search-wrap')) setTodoDropdownOpen(false);
    if (!target.closest('#pe-note-combobox-wrap')) {
      if (noteSearchMode === 'search' && !values.noteId) {
        // Keep note selector accessible while searching; close dropdown on outside clicks
      }
    }
    if (!target.closest('#pe-linked-notes-search-wrap')) setLinkedNotesOpen(false);
    if (!target.closest('#pe-linked-todos-search-wrap')) setLinkedTodosOpen(false);
    if (!target.closest('#pe-workstream-chip-selector')) setWsDropdownOpen(false);
  };

  const durMins = calcDurationMins(values.startTime, values.endTime, payload.defaultDuration ?? 30);
  const selectDurationVal = isCustomDuration
    ? 'custom'
    : STANDARD_DURATIONS.includes(durMins as (typeof STANDARD_DURATIONS)[number])
      ? String(durMins)
      : 'custom';

  const handleStartTimeChange = (newStart: string): void => {
    const s = parseTimeToMins(newStart);
    if (!Number.isNaN(s) && !isCustomDuration) {
      const currentDur = STANDARD_DURATIONS.includes(durMins as (typeof STANDARD_DURATIONS)[number])
        ? durMins
        : payload.defaultDuration ?? 30;
      setValues((prev) => ({
        ...prev,
        startTime: newStart,
        endTime: minsToTimeStr(s + currentDur),
      }));
    } else {
      setValues((prev) => ({ ...prev, startTime: newStart }));
    }
  };

  const handleDurationSelect = (val: string): void => {
    if (val === 'custom') {
      setIsCustomDuration(true);
      return;
    }
    setIsCustomDuration(false);
    const mins = parseInt(val, 10) || 30;
    const s = parseTimeToMins(values.startTime);
    if (!Number.isNaN(s)) {
      setValues((prev) => ({ ...prev, endTime: minsToTimeStr(s + mins) }));
    }
  };

  const handleEndTimeChange = (newEnd: string): void => {
    const calc = calcDurationMins(values.startTime, newEnd, -1);
    const matched = STANDARD_DURATIONS.includes(calc as (typeof STANDARD_DURATIONS)[number]);
    setIsCustomDuration(!matched);
    setValues((prev) => ({ ...prev, endTime: newEnd }));
  };

  const isOooAllDay = values.type === 'ooo' && values.allDay;
  const hideNotes = values.type === 'ooo' || values.type === 'prep' || values.type === 'custom' || values.type === 'personal';
  const hideTags = hideNotes;
  const showLinkedTodos = values.type === 'call' || values.type === 'sync' || values.type === 'prep';
  const showCollaborators = values.type === 'call' || values.type === 'sync';
  const showPrepSessions = !payload.isEdit && (values.type === 'call' || values.type === 'sync');
  const typeCap = values.type.charAt(0).toUpperCase() + values.type.slice(1);
  const typeExplainText =
    t(`planner.explain${typeCap}`) ||
    (values.type === 'personal'
      ? t('planner.explainCustom')
      : values.type === 'custom'
        ? t('planner.explainPersonal')
        : '') ||
    '';
  const typeLabel = t(`planner.${values.type}`) || values.type;

  const suggestions = useMemo(() => {
    if (isOooAllDay || typeof payload.onGetSuggestions !== 'function') return [];
    return payload.onGetSuggestions(values.date, values.startTime, durMins, payload.eventId);
  }, [isOooAllDay, payload, values.date, values.startTime, durMins]);

  const selectedCall = useMemo(
    () => payload.callOptions.find((c) => c.id === values.prepForEventId) || null,
    [payload.callOptions, values.prepForEventId],
  );
  const filteredCalls = useMemo(() => {
    const q = callQuery.toLowerCase().trim();
    return payload.callOptions.filter(
      (c) => !q || c.title.toLowerCase().includes(q) || c.date.includes(q),
    );
  }, [payload.callOptions, callQuery]);

  const selectedTodo = useMemo(
    () => payload.allTodoOptions.find((tOpt) => String(tOpt.id) === String(values.todoId)) || null,
    [payload.allTodoOptions, values.todoId],
  );
  const filteredTodosByQuadrant = useMemo(() => {
    const q = todoQuery.toLowerCase().trim();
    const pool = q ? payload.allTodoOptions : payload.openTodoOptions;
    return pool.filter((item) => !q || item.title.toLowerCase().includes(q));
  }, [payload.allTodoOptions, payload.openTodoOptions, todoQuery]);

  const selectedPrimaryNote = useMemo(
    () => (values.noteId ? allNotes.find((n) => n.id === values.noteId) || null : null),
    [allNotes, values.noteId],
  );
  const filteredPrimaryNotes = useMemo(() => {
    const q = noteQuery.toLowerCase().trim();
    return allNotes
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [allNotes, noteQuery]);

  const linkedNotes = useMemo(
    () =>
      values.linkedNoteIds
        .filter((id) => id !== values.noteId)
        .map((id) => allNotes.find((n) => n.id === id))
        .filter((n): n is PlannerEventNoteOption => Boolean(n)),
    [values.linkedNoteIds, values.noteId, allNotes],
  );
  const filteredLinkedNotes = useMemo(() => {
    const q = linkedNotesQuery.toLowerCase().trim();
    const selSet = new Set(values.linkedNoteIds);
    return allNotes
      .filter((n) => n.id !== values.noteId && !selSet.has(n.id))
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [allNotes, values.noteId, values.linkedNoteIds, linkedNotesQuery]);

  const linkedTodos = useMemo(
    () =>
      values.linkedTodoIds
        .map((id) => payload.allTodoOptions.find((tOpt) => String(tOpt.id) === String(id)))
        .filter((tOpt): tOpt is PlannerEventTodoOption => Boolean(tOpt)),
    [values.linkedTodoIds, payload.allTodoOptions],
  );
  const filteredLinkedTodos = useMemo(() => {
    const q = linkedTodosQuery.toLowerCase().trim();
    const selSet = new Set(values.linkedTodoIds);
    return payload.openTodoOptions.filter(
      (item) => !selSet.has(item.id) && (!q || item.title.toLowerCase().includes(q)),
    );
  }, [payload.openTodoOptions, values.linkedTodoIds, linkedTodosQuery]);

  const handleOpenPrimaryNoteCard = async (): Promise<void> => {
    if (selectedPrimaryNote?.path) {
      payload.onOpenNoteOverlay?.(selectedPrimaryNote.path);
      return;
    }
    const confirmed = await payload.onConfirmCreateNoteNow?.();
    if (!confirmed) return;
    const created = await payload.onOpenOrCreateNote?.('', valuesRef.current);
    if (created) {
      setExtraNotes((prev) => [...prev, created]);
      setValues((prev) => ({
        ...prev,
        noteId: created.id,
        linkedNoteIds: Array.from(new Set([...prev.linkedNoteIds, created.id])),
      }));
    }
  };

  const recSummaryText = formatPlannerRecurrenceSummary(
    values.recurrence,
    values.date,
    t,
  );

  const visibleHeaderSelectTypes =
    values.type === 'personal'
      ? EVENT_TYPES
      : EVENT_TYPES.filter((typeVal) => typeVal !== 'personal');

  return (
    <div
      ref={overlayRef}
      id="planner-dynamic-modal"
      className={`modal-overlay active pe-type-${values.type}`}
      style={{ zIndex: payload.zIndex ?? 2100 }}
      data-event-id={payload.eventId}
      data-is-creation={String(!payload.isEdit)}
      data-react-planner-event-modal="true"
      onClick={handleBackdropClick}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pe-modal-headline"
        style={{ maxHeight: '90vh', overflowY: 'auto' }}
        onClick={handleModalBodyClick}
      >
        <button
          type="button"
          className="planner-modal-close-btn"
          title={t('common.close') || 'Close'}
          aria-label={t('common.close') || 'Close'}
          onClick={handleCancelClick}
        >
          <CloseIcon size={14} strokeWidth={2.5} />
        </button>

        <h2 id="pe-modal-headline">
          <div className="pe-modal-header-container">
            <div className="pe-modal-header-top">
              {payload.isProposal ? (
                <span className="pe-modal-headline">
                  {t('planner.reviewProposedModalTitle') || 'Review Proposed Event'}
                </span>
              ) : (
                <>
                  <span className="pe-modal-headline">
                    {payload.isEdit
                      ? t('planner.editBlock') || 'Edit Block'
                      : t('planner.newEvent') || 'New Block'}
                  </span>
                  <div className="pe-header-legacy-compat" style={{ display: 'none' }} aria-hidden="true">
                    <select
                      id="pe-type"
                      className="pe-header-type-select"
                      value={values.type}
                      onChange={(e) => setValues((prev) => ({ ...prev, type: e.target.value }))}
                      title={t('planner.type') || 'Block Type'}
                    >
                      {visibleHeaderSelectTypes.map((typeVal) => (
                        <option key={typeVal} value={typeVal}>
                          {t(`planner.${typeVal}`) || typeVal}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            {!payload.isProposal ? (
              <div
                className="pe-type-segmented-control"
                role="radiogroup"
                aria-label={t('planner.type') || 'Block Type'}
              >
                {EVENT_TYPES.map((tVal) => {
                  const isSel = tVal === values.type;
                  const label = t(`planner.${tVal}`) || tVal;
                  return (
                    <button
                      key={tVal}
                      type="button"
                      className={`pe-type-segment-btn pe-segment-${tVal}${isSel ? ' active' : ''}`}
                      data-type={tVal}
                      role="radio"
                      aria-checked={isSel}
                      title={`${t('planner.type') || 'Block Type'}: ${label}`}
                      onClick={() => setValues((prev) => ({ ...prev, type: tVal }))}
                    >
                      <span className="pe-segment-icon">
                        <EventTypeIcon type={tVal} size={13} />
                      </span>
                      <span className="pe-segment-label">{label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </h2>

        <div>
          {payload.isDraft ? (
            <div className="planner-draft-notice-banner">
              <span>
                <strong>{t('planner.draftBannerTitle') || 'Draft Block'}:</strong>{' '}
                {t('planner.draftBannerDesc') || 'Unsaved block draft. Click Save to confirm or Cancel to delete.'}
              </span>
            </div>
          ) : payload.isProposal ? (
            <div
              className="planner-proposal-notice-banner"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                marginBottom: '0.8rem',
                background: 'color-mix(in srgb, var(--accent) 15%, var(--card-bg))',
                border: '1.5px dashed var(--accent)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
              }}
            >
              <span>
                <strong>{t('planner.reviewProposedModalTitle')}:</strong>{' '}
                {payload.proposalSource || t('planner.proposedByAgent')}
              </span>
            </div>
          ) : null}

          {payload.recurrenceId ? (
            <div className="planner-series-notice-banner">
              <span className="planner-series-notice-banner-text">
                {t('planner.partOfSeriesNotice') ||
                  'This session is part of a recurring series. Modifying it will only affect this individual block.'}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                onClick={() => {
                  cleanupAndClose();
                  payload.onOpenSeries?.(payload.recurrenceId!, payload.eventId);
                }}
                title={t('planner.editSeriesInsteadTooltip') || 'Open modal to configure the entire recurring series'}
              >
                <RefreshIcon size={13} />
                <span>{t('planner.editSeriesInstead') || 'Edit Series...'}</span>
              </button>
            </div>
          ) : null}

          <div className="pe-modal-card-group" id="pe-section-details">
            <div className="pe-modal-card-group-header">
              <SettingsIcon size={15} />
              <span>{t('planner.eventDetails') || 'Event Details'}</span>
            </div>
            <div className="field-row" id="pe-title-field" style={{ marginBottom: '0.4rem' }}>
              <label className="field-label" htmlFor="pe-title">
                {t('planner.title')}
              </label>
              <input
                type="text"
                id="pe-title" ref={getContainerRefRegistrar('pe-title')}
                className="field-input"
                value={values.title}
                onChange={(e) => setValues((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={t('planner.eventTitlePlaceholder') || 'Event title…'}
                title={t('planner.eventTitlePlaceholder') || 'Enter title for this block'}
              />
            </div>
            <div
              id="pe-type-explanation"
              style={{
                fontSize: 'var(--font-size-caption)',
                color: 'var(--text-muted)',
                background: 'var(--card-bg)',
                padding: '0.5rem 0.75rem',
                borderLeft: '3px solid var(--accent)',
                borderRadius: 'var(--radius-sm)',
                marginTop: '0.4rem',
                marginBottom: '0.2rem',
                lineHeight: 1.4,
              }}
            >
              {typeExplainText}
            </div>
          </div>

          <div className="pe-modal-card-group" id="pe-section-schedule">
            <div className="pe-modal-card-group-header">
              <ClockIcon size={15} />
              <span>{t('planner.scheduleAndTime') || 'Date & Time'}</span>
            </div>

            <div
              id="pe-time-fields-row"
              style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem', width: '100%' }}
            >
              <div className="pe-time-field-wrapper" style={{ flex: 1, minWidth: '140px', marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="field-label" htmlFor="pe-date" style={{ width: 'auto', marginRight: 0 }}>
                  {t('planner.date')}
                </label>
                <input
                  type="date"
                  id="pe-date"
                  className="field-input"
                  value={values.date}
                  onChange={(e) => setValues((prev) => withEventDate(prev, e.target.value))}
                  style={{ width: '100%' }}
                  title={t('planner.date') || 'Date'}
                />
              </div>

              {!isOooAllDay ? (
                <>
                  <div className="pe-time-field-wrapper" style={{ flex: 1, minWidth: '120px', marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label className="field-label" htmlFor="pe-start-time" style={{ width: 'auto', marginRight: 0 }}>
                      {t('planner.startTime')}
                    </label>
                    <input
                      type="time"
                      id="pe-start-time"
                      className="field-input"
                      value={values.startTime}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      style={{ width: '100%' }}
                      title={t('planner.startTime') || 'Start Time'}
                    />
                  </div>
                  <div className="pe-time-field-wrapper" style={{ flex: 1, minWidth: '110px', marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label className="field-label" htmlFor="pe-duration" style={{ width: 'auto', marginRight: 0 }}>
                      {t('planner.durationLabel') || 'Dur.'}
                    </label>
                    <select
                      id="pe-duration"
                      className="field-input"
                      value={selectDurationVal}
                      onChange={(e) => handleDurationSelect(e.target.value)}
                      style={{ width: '100%' }}
                      title={t('planner.durationLabel') || 'Duration'}
                    >
                      <option value="15">{t('planner.duration15m') || '15 min'}</option>
                      <option value="30">{t('planner.duration30m') || '30 min'}</option>
                      <option value="45">{t('planner.duration45m') || '45 min'}</option>
                      <option value="60">{t('planner.duration1h') || '1 h'}</option>
                      <option value="90">{t('planner.duration1h30m') || '1 h 30'}</option>
                      <option value="120">{t('planner.duration2h') || '2 h'}</option>
                      <option value="180">{t('planner.duration3h') || '3 h'}</option>
                      <option value="custom">{t('planner.customEndTime') || 'Custom end time'}</option>
                    </select>
                  </div>
                  <div
                    id="pe-end-time-field"
                    className="pe-time-field-wrapper"
                    style={{
                      flex: 1,
                      minWidth: '120px',
                      marginBottom: 0,
                      display: isCustomDuration ? 'flex' : 'none',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <label className="field-label" htmlFor="pe-end-time" style={{ width: 'auto', marginRight: 0 }}>
                      {t('planner.endTime')}
                    </label>
                    <input
                      type="time"
                      id="pe-end-time"
                      className="field-input"
                      value={values.endTime}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
                      style={{ width: '100%' }}
                      title={t('planner.endTime') || 'End Time'}
                    />
                  </div>
                </>
              ) : null}
            </div>

            <div
              id="pe-call-options-group"
              className="field-row"
              style={{
                display: !payload.isEdit && (values.type === 'call' || values.type === 'sync') ? undefined : 'none',
                marginTop: '0.3rem',
                marginBottom: '0.5rem',
                padding: '0.35rem 0.5rem',
                background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
                borderRadius: 'var(--radius-sm)',
                border: '1px dashed color-mix(in srgb, var(--accent) 35%, transparent)',
              }}
            >
              <label htmlFor="pe-create-prep" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--font-size-small)', cursor: 'pointer', fontWeight: 500 }}>
                <input
                  type="checkbox"
                  id="pe-create-prep"
                  checked={values.createPrep}
                  onChange={(e) => setValues((prev) => ({ ...prev, createPrep: e.target.checked }))}
                  style={{ width: 'auto', margin: 0, accentColor: 'var(--accent)' }}
                  title={t('planner.automaticallyScheduleCallPrep') || 'Automatically schedule 30m call prep beforehand'}
                />
                <span>{t('planner.automaticallyScheduleCallPrep') || 'Automatically schedule 30m call prep beforehand'}</span>
              </label>
            </div>

            {values.type === 'ooo' ? (
              <div id="pe-ooo-controls" style={{ marginBottom: '0.5rem', marginTop: '0.2rem' }}>
                <label htmlFor="pe-ooo-allday" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 500, fontSize: 'var(--font-size-ui)', marginBottom: '0.5rem' }}>
                  <input
                    type="checkbox"
                    id="pe-ooo-allday"
                    checked={values.allDay}
                    onChange={(e) => setValues((prev) => ({ ...prev, allDay: e.target.checked }))}
                    style={{ width: 'auto', margin: 0 }}
                    title={t('planner.oooFullDay') || 'Full day (covers entire day)'}
                  />
                  <span>{t('planner.oooFullDay') || 'Full day (covers entire day)'}</span>
                </label>
                {values.allDay ? (
                  <div id="pe-ooo-enddate-row" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', fontSize: 'var(--font-size-ui)' }}>
                    <label className="field-label" htmlFor="pe-ooo-enddate" style={{ width: 'auto', marginRight: 0 }}>
                      {t('planner.oooEndDate') || 'End date'}
                    </label>
                    <input
                      type="date"
                      id="pe-ooo-enddate"
                      className="field-input"
                      value={values.endDate || values.date}
                      onChange={(e) => setValues((prev) => ({ ...prev, endDate: e.target.value }))}
                      style={{ flex: 1, minWidth: '130px' }}
                      title={t('planner.oooEndDate') || 'Out of office end date'}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {!payload.recurrenceId && !isOooAllDay ? (
              <button
                type="button"
                className={`btn${values.recurrence.enabled ? ' btn-save' : ''}`}
                id="pe-recurrence-btn"
                onClick={() => {
                  setRecBaseline({
                    ...values.recurrence,
                    weekdays: [...values.recurrence.weekdays],
                  });
                  setRecDraft({
                    ...values.recurrence,
                    weekdays: [...values.recurrence.weekdays],
                  });
                  setRecOpen(true);
                }}
                title={t('planner.recurrenceTooltip') || 'Configure repeating schedule'}
                style={{ marginTop: '0.15rem', marginBottom: '0.4rem', alignSelf: 'flex-start', width: 'auto', maxWidth: 'max-content', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <RefreshIcon size={14} />
                  <span>{recSummaryText}</span>
                </span>
              </button>
            ) : null}

            <PlannerRecurrencePopover
              isOpen={recOpen}
              value={recDraft}
              onChange={setRecDraft}
              onApply={() => {
                setValues((prev) => ({ ...prev, recurrence: recDraft }));
                setRecOpen(false);
                setRecBaseline(null);
              }}
              onCancel={() => {
                if (recBaseline) {
                  setRecDraft(recBaseline);
                  setValues((prev) => ({ ...prev, recurrence: recBaseline }));
                }
                setRecOpen(false);
                setRecBaseline(null);
              }}
            />

            {!isOooAllDay ? (
              <div id="pe-time-suggestions" style={{ marginTop: '0.15rem', fontSize: 'var(--font-size-caption)', display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center', minHeight: '18px' }}>
                {suggestions.length > 0 ? (
                  <>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600, marginRight: '4px' }}>
                      {t('planner.suggestionTimeTooltip') || 'Suggested:'}
                    </span>
                    {suggestions.map((slot) =>
                      slot.booked ? (
                        <span
                          key={slot.time}
                          className="planner-suggestion-btn booked"
                          title={t('planner.alreadyBookedTooltip') || 'Already booked'}
                        >
                          {slot.time}
                        </span>
                      ) : (
                        <button
                          key={slot.time}
                          type="button"
                          className="planner-suggestion-btn"
                          onClick={() => handleStartTimeChange(slot.time)}
                          title={t('planner.suggestionTimeTooltip') || 'Select this suggested start time'}
                        >
                          {slot.time}
                        </button>
                      ),
                    )}
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="pe-modal-grid">
            <div className="pe-modal-col pe-modal-col-left">
              <div className="pe-modal-card-group" id="pe-section-context">
                <div className="pe-modal-card-group-header">
                  <DocIcon size={15} />
                  <span>{t('planner.contextAndLinks') || 'Context & Linked Items'}</span>
                </div>

                {values.type !== 'ooo' ? (
                  <div className="field-row" id="pe-context-field" style={{ marginBottom: '0.8rem', width: '100%' }}>
                    <label className="field-label" htmlFor="pe-context">
                      {t('planner.meetingContext') || 'Meeting Context'}
                    </label>
                    <textarea
                      id="pe-context"
                      className="field-input"
                      rows={3}
                      value={values.context}
                      onChange={(e) => setValues((prev) => ({ ...prev, context: e.target.value }))}
                      style={{ width: '100%', minHeight: '60px', resize: 'vertical', fontFamily: 'inherit' }}
                      placeholder={t('planner.meetingContextPlaceholder') || 'Call goal, topic, agenda items, or context...'}
                      title={t('planner.meetingContextTooltip') || 'Enter context or goals for this meeting/call to guide note generation and AI agents'}
                    />
                  </div>
                ) : null}

                {values.type === 'prep' ? (
                  <div className="field-row" id="pe-call-field" style={{ marginBottom: '0.8rem', width: '100%' }}>
                    <label className="field-label" htmlFor="pe-call-search">
                      {t('planner.selectCall')}
                    </label>
                    {selectedCall ? (
                      <div
                        id="pe-call-selected-display"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0.6rem', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-sm)', background: 'color-mix(in srgb, var(--accent) 10%, var(--card-bg))', fontSize: 'var(--font-size-ui)', width: '100%' }}
                      >
                        <span id="pe-call-selected-title" style={{ fontWeight: 600, color: 'var(--accent-text)' }}>
                          {`${selectedCall.date} ${selectedCall.startTime} - ${selectedCall.title}`}
                        </span>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 6px', fontSize: 'var(--font-size-caption)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }}
                          onClick={() => setValues((prev) => ({ ...prev, prepForEventId: '' }))}
                          title={t('planner.clearLinkedCallTooltip') || 'Clear linked call association'}
                        >
                          &times;
                        </button>
                      </div>
                    ) : (
                      <div id="pe-call-selector-search-wrap" style={{ width: '100%' }}>
                        <input
                          type="text"
                          id="pe-call-search"
                          className="field-input"
                          value={callQuery}
                          onChange={(e) => setCallQuery(e.target.value)}
                          placeholder={t('planner.searchCallPlaceholder') || 'Search call by title...'}
                          title={t('planner.searchCallPlaceholder') || 'Search call by title'}
                          style={{ width: '100%', marginBottom: '0.3rem' }}
                        />
                        <PickerList<PlannerEventCallOption>
                          items={filteredCalls}
                          getItemKey={(c) => c.id}
                          listId="pe-call-selector-list"
                          listClassName="pe-call-selector-list"
                          emptyMessage={t('planner.selectCall') || 'No calls scheduled'}
                          ariaLabel={t('planner.selectCall') || 'Select call'}
                          renderItem={(callOpt) => (
                            <button
                              type="button"
                              className="planner-dropdown-item"
                              style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
                              title={callOpt.title}
                              onClick={() => setValues((prev) => ({ ...prev, prepForEventId: callOpt.id }))}
                            >
                              <span>{`${callOpt.date} ${callOpt.startTime} - ${callOpt.title}`}</span>
                            </button>
                          )}
                        />
                      </div>
                    )}
                    <input type="hidden" id="pe-call-id" value={values.prepForEventId} readOnly />
                  </div>
                ) : null}

                {values.type === 'todo' ? (
                  <div className="field-row" id="pe-todo-field" style={{ marginBottom: '0.8rem', width: '100%', position: 'relative' }}>
                    <label className="field-label" htmlFor="pe-todo-search">
                      {t('planner.selectTodo') || 'Select Todo'}
                    </label>
                    {selectedTodo ? (
                      <div
                        id="pe-todo-selected-display"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-sm)', background: 'color-mix(in srgb, var(--accent) 10%, var(--card-bg))', fontSize: 'var(--font-size-ui)', width: '100%', fontWeight: 600, color: 'var(--accent-text)' }}
                      >
                        <span id="pe-todo-selected-title">{selectedTodo.title}</span>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 6px', fontSize: 'var(--font-size-caption)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }}
                          onClick={() => {
                            setValues((prev) => ({ ...prev, todoId: '' }));
                            setTodoQuery('');
                            setTodoDropdownOpen(true);
                          }}
                          title={t('planner.clearLinkedTodoTooltip') || 'Clear linked task association'}
                        >
                          &times;
                        </button>
                      </div>
                    ) : (
                      <div id="pe-todo-search-wrap" style={{ width: '100%' }}>
                        <input
                          type="text"
                          id="pe-todo-search"
                          className="field-input"
                          value={todoQuery}
                          onFocus={() => setTodoDropdownOpen(true)}
                          onChange={(e) => {
                            setTodoQuery(e.target.value);
                            setTodoDropdownOpen(true);
                          }}
                          placeholder={t('planner.searchToDoPlaceholder') || 'Click to select or start typing todo...'}
                          title={t('planner.searchToDoPlaceholder') || 'Search task'}
                          style={{ width: '100%' }}
                        />
                        {todoDropdownOpen ? (
                          <div id="pe-todo-dropdown" className="planner-todo-dropdown" style={{ display: 'block' }}>
                            <div id="pe-todo-lanes" style={{ display: 'flex', gap: '0.5rem', width: '100%', minHeight: '180px', overflowX: 'auto', padding: '2px' }}>
                              {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((qKey) => {
                                const qColors = { Q1: '#ef4444', Q2: '#f59e0b', Q3: '#6366f1', Q4: '#14b8a6' };
                                const qLabels = {
                                  Q1: t('todo.q1Short') || 'Do First',
                                  Q2: t('todo.q2Short') || 'Schedule',
                                  Q3: t('todo.q3Short') || 'Delegate',
                                  Q4: t('todo.q4Short') || 'Eliminate',
                                };
                                const laneItems = filteredTodosByQuadrant.filter((it) => it.quadrant === qKey);
                                return (
                                  <div
                                    key={qKey}
                                    style={{
                                      flex: 1,
                                      minWidth: '135px',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '0.4rem',
                                      borderRight: qKey === 'Q4' ? 'none' : '1px solid var(--card-border)',
                                      paddingRight: '0.4rem',
                                    }}
                                  >
                                    <div style={{ fontSize: 'var(--font-size-caption)', fontWeight: 700, textTransform: 'uppercase', color: qColors[qKey], marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                      <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: qColors[qKey] }} />
                                      <span>{qLabels[qKey]} ({laneItems.length})</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                      {laneItems.length === 0 ? (
                                        <div style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)', fontStyle: 'italic', padding: '0.2rem 0' }}>
                                          {t('planner.noTasksShort') || 'No tasks'}
                                        </div>
                                      ) : (
                                        laneItems.map((todo) => {
                                          const statusCls = todo.isDone ? 'status-done' : todo.isWip ? 'status-wip' : 'status-pending';
                                          const statusText = todo.isDone
                                            ? t('todo.done') || 'Done'
                                            : todo.isWip
                                              ? t('todo.wip') || 'WIP'
                                              : t('todo.pending') || 'Pending';
                                          return (
                                            <button
                                              key={todo.id}
                                              type="button"
                                              className="todo-selector-card"
                                              title={t('planner.selectTodoHover') || 'Select todo for this event'}
                                              style={{
                                                padding: '0.35rem 0.5rem',
                                                fontSize: 'var(--font-size-caption)',
                                                borderRadius: 'var(--radius-sm)',
                                                background: 'var(--card-bg)',
                                                border: '1px solid var(--card-border)',
                                                color: 'var(--text)',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'flex-start',
                                                gap: '2px',
                                                textAlign: 'left',
                                              }}
                                              onClick={() => {
                                                const cur = valuesRef.current;
                                                const hasNoTags =
                                                  !cur.groupTags.length &&
                                                  !cur.majorTags.length &&
                                                  !cur.topicTags.length;
                                                const nextVals = {
                                                  ...cur,
                                                  todoId: todo.id,
                                                  ...(hasNoTags
                                                    ? {
                                                        groupTags: todo.groupTags?.length
                                                          ? [...todo.groupTags]
                                                          : cur.groupTags,
                                                        majorTags: todo.majorTags?.length
                                                          ? [...todo.majorTags]
                                                          : cur.majorTags,
                                                        topicTags: todo.topicTags?.length
                                                          ? [...todo.topicTags]
                                                          : cur.topicTags,
                                                      }
                                                    : {}),
                                                };
                                                setValues(nextVals);
                                                setTodoDropdownOpen(false);
                                                payload.onSyncTodoTagsToWidgets?.(todo, nextVals);
                                              }}
                                            >
                                              <div style={{ width: '100%' }}>
                                                {todo.isHighPriority ? '★ ' : ''}
                                                {todo.title}
                                              </div>
                                              <span className={`todo-selector-status-badge ${statusCls}`}>
                                                {statusText}
                                              </span>
                                            </button>
                                          );
                                        })
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                    <input type="hidden" id="pe-todo-id" ref={getContainerRefRegistrar('pe-todo-id')} value={values.todoId} readOnly />
                  </div>
                ) : null}

                <div
                  className="field-row"
                  id="pe-collaborators-field"
                  style={{ marginBottom: '0.8rem', display: showCollaborators ? undefined : 'none' }}
                >
                  <span className="field-label">{t('planner.withWhom') || 'With Whom'}</span>
                  <div className="tags-editor" id="pe-collaborators-list" ref={getContainerRefRegistrar('pe-collaborators-list')} data-type="collaborator" style={{ minHeight: '36px', padding: '2px 6px' }} />
                </div>

                {!hideNotes ? (
                  <>
                    <div className="field-row" id="pe-note-field" style={{ marginBottom: '0.8rem', width: '100%' }}>
                      <label className="field-label" htmlFor="pe-note-combobox">
                        {`${t('planner.noteLabel') || 'Note'} · ${typeLabel}`}
                      </label>
                      {selectedPrimaryNote ? (
                        <div
                          className="planner-bloc-box note-type"
                          id="pe-note-active-block"
                          title={t('planner.openNote') || 'Open Note'}
                          onClick={() => handleOpenPrimaryNoteCard()}
                        >
                          <span className="bloc-icon"><DocIcon size={14} /></span>
                          <span className="title-text">{selectedPrimaryNote.title}</span>
                          <span className="meta-text">{selectedPrimaryNote.date}</span>
                          <button
                            type="button"
                            className="remove-btn"
                            id="pe-note-remove-btn"
                            title={t('planner.removeToChange') || 'Remove to change'}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteSearchMode('search');
                              setNoteQuery('');
                              setValues((prev) => ({ ...prev, noteId: '', linkedNoteIds: [] }));
                            }}
                          >
                            <CloseIcon size={11} />
                          </button>
                        </div>
                      ) : noteSearchMode === 'dummy' ? (
                        <div
                          className="planner-bloc-box note-type default-note"
                          id="pe-note-active-block"
                          title={t('planner.clickHereCreateNow') || 'Click here to create now'}
                          onClick={() => handleOpenPrimaryNoteCard()}
                        >
                          <span className="bloc-icon"><DocIcon size={14} /></span>
                          <span className="title-text">{t('planner.newNoteToCreate') || 'New note will be created'}</span>
                          <button
                            type="button"
                            className="remove-btn"
                            id="pe-note-remove-btn"
                            title={t('planner.removeToChange') || 'Remove to change'}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteSearchMode('search');
                              setNoteQuery('');
                            }}
                          >
                            <CloseIcon size={11} />
                          </button>
                        </div>
                      ) : (
                        <div id="pe-note-combobox-wrap" style={{ width: '100%', position: 'relative' }}>
                          <input
                            type="text"
                            id="pe-note-combobox"
                            className="field-input"
                            autoComplete="off"
                            value={noteQuery}
                            onChange={(e) => setNoteQuery(e.target.value)}
                            placeholder={t('planner.searchNoteReplacement') || t('planner.searchNotePlaceholder') || 'Search note by title...'}
                            title={t('planner.searchNotePlaceholder') || 'Search note'}
                            style={{ width: '100%' }}
                          />
                          <PickerList<PlannerEventNoteOption | { id: '__default__' }>
                            items={[{ id: '__default__' as const }, ...filteredPrimaryNotes]}
                            getItemKey={(it) => it.id}
                            listId="pe-note-selector-list"
                            listClassName="planner-dropdown-list"
                            listStyle={{ display: 'block' }}
                            emptyMessage={t('planner.noNotesFound') || 'No notes found.'}
                            ariaLabel={t('planner.linkedNote') || 'Linked Note'}
                            renderItem={(it) => {
                              if (it.id === '__default__' && !('title' in it)) {
                                return (
                                  <button
                                    type="button"
                                    className="planner-dropdown-item"
                                    style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
                                    title={t('planner.defaultNoteOption') || 'Create default note on demand'}
                                    onClick={() => {
                                      setNoteSearchMode('dummy');
                                      setNoteQuery('');
                                      setValues((prev) => ({ ...prev, noteId: '' }));
                                    }}
                                  >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                      <DocIcon size={13} />
                                      <span>{t('planner.defaultNoteOption') || 'Default note (will be created on demand)'}</span>
                                    </span>
                                  </button>
                                );
                              }
                              const noteOpt = it as PlannerEventNoteOption;
                              return (
                                <button
                                  type="button"
                                  className={`planner-dropdown-item${noteOpt.ownerEventId ? ' linked' : ''}`}
                                  style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
                                  title={noteOpt.ownerEventId ? t('planner.linkedTo', 'Linked to: {title}', { title: noteOpt.ownerEventTitle || '' }) : noteOpt.title}
                                  onClick={async () => {
                                    if (noteOpt.ownerEventId && payload.onConfirmNoteTransfer) {
                                      const ok = await payload.onConfirmNoteTransfer(noteOpt);
                                      if (!ok) return;
                                    }
                                    const nextVals = {
                                      ...valuesRef.current,
                                      noteId: noteOpt.id,
                                      groupTags: [...(noteOpt.groupTags || [])],
                                      majorTags: [...(noteOpt.majorTags || [])],
                                      topicTags: [...(noteOpt.topicTags || [])],
                                    };
                                    setValues(nextVals);
                                    payload.onSyncNoteTagsToWidgets?.(noteOpt, nextVals);
                                  }}
                                >
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <span style={{ fontWeight: 500 }}>{noteOpt.title}</span>
                                    <span className="item-meta">{noteOpt.date}</span>
                                  </div>
                                  {noteOpt.ownerEventId ? (
                                    <span className="badge">{t('planner.linkedNote') || 'Linked'}</span>
                                  ) : null}
                                </button>
                              );
                            }}
                          />
                        </div>
                      )}
                      <input type="hidden" id="pe-note-id" ref={getContainerRefRegistrar('pe-note-id')} value={values.noteId} readOnly />
                    </div>

                    <div className="field-row" id="pe-linked-notes-field" style={{ marginBottom: '0.8rem', width: '100%' }}>
                      <label className="field-label" htmlFor="pe-linked-notes-search">
                        {t('planner.relatedNotes') || 'Linked Notes'}
                      </label>
                      <div id="pe-linked-notes-container" className="planner-selected-container">
                        {linkedNotes.map((noteOpt) => (
                          <div
                            key={noteOpt.id}
                            className="planner-bloc-box note-type assoc-note"
                            title={t('planner.openNote') || 'Open Note'}
                            onClick={() => payload.onOpenNoteOverlay?.(noteOpt.path)}
                          >
                            <span className="bloc-icon"><DocIcon size={14} /></span>
                            <span className="title-text">{noteOpt.title}</span>
                            <span className="meta-text">{noteOpt.date}</span>
                            <button
                              type="button"
                              className="remove-btn"
                              title={t('planner.removeToChange') || 'Remove'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setValues((prev) => ({
                                  ...prev,
                                  linkedNoteIds: prev.linkedNoteIds.filter((id) => id !== noteOpt.id),
                                }));
                              }}
                            >
                              <CloseIcon size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                      <div id="pe-linked-notes-search-wrap" style={{ width: '100%', position: 'relative' }}>
                        <input
                          type="text"
                          id="pe-linked-notes-search"
                          className="field-input"
                          autoComplete="off"
                          value={linkedNotesQuery}
                          onFocus={() => setLinkedNotesOpen(true)}
                          onChange={(e) => {
                            setLinkedNotesQuery(e.target.value);
                            setLinkedNotesOpen(true);
                          }}
                          placeholder={t('planner.associateANote') || 'Associate a note...'}
                          title={t('planner.associateANote') || 'Associate a note'}
                          style={{ width: '100%' }}
                        />
                        {linkedNotesOpen ? (
                          <PickerList<PlannerEventNoteOption>
                            items={filteredLinkedNotes}
                            getItemKey={(n) => n.id}
                            listId="pe-linked-notes-list"
                            listClassName="planner-dropdown-list"
                            listStyle={{ display: 'block' }}
                            emptyMessage={t('planner.noNotesFound') || 'No notes found.'}
                            ariaLabel={t('planner.relatedNotes') || 'Linked Notes'}
                            renderItem={(noteOpt) => (
                              <button
                                type="button"
                                className="planner-dropdown-item"
                                style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
                                title={noteOpt.title}
                                onClick={() => {
                                  setValues((prev) => ({
                                    ...prev,
                                    linkedNoteIds: Array.from(new Set([...prev.linkedNoteIds, noteOpt.id])),
                                  }));
                                  setLinkedNotesQuery('');
                                  setLinkedNotesOpen(false);
                                }}
                              >
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                  <span style={{ fontWeight: 500 }}>{noteOpt.title}</span>
                                  <span className="item-meta">{noteOpt.date}</span>
                                </div>
                              </button>
                            )}
                          />
                        ) : null}
                      </div>
                      <input type="hidden" id="pe-linked-note-ids" ref={getContainerRefRegistrar('pe-linked-note-ids')} value={values.linkedNoteIds.join(',')} readOnly />
                    </div>
                  </>
                ) : null}

                {showLinkedTodos ? (
                  <div className="field-row" id="pe-linked-todos-field" style={{ marginBottom: '0.8rem', width: '100%' }}>
                    <label className="field-label" htmlFor="pe-linked-todos-search">
                      {t('planner.associatedTasks') || 'Associated Tasks'}
                    </label>
                    <div id="pe-linked-todos-container" className="planner-selected-container">
                      {linkedTodos.map((todoOpt) => (
                        <div
                          key={todoOpt.id}
                          className="planner-bloc-box todo-type assoc-todo"
                          title={t('todo.clickToOpen') || 'Click to open task'}
                          style={{ cursor: 'pointer' }}
                          onClick={() => payload.onOpenTodoOverlay?.(todoOpt.id)}
                        >
                          <span className="title-text">{todoOpt.title}</span>
                          <span className="meta-text">{todoOpt.priority}</span>
                          <button
                            type="button"
                            className="remove-btn"
                            title={t('planner.removeToChange') || 'Remove'}
                            onClick={(e) => {
                              e.stopPropagation();
                              setValues((prev) => ({
                                ...prev,
                                linkedTodoIds: prev.linkedTodoIds.filter((id) => id !== todoOpt.id),
                              }));
                            }}
                          >
                            <CloseIcon size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div id="pe-linked-todos-search-wrap" style={{ width: '100%', position: 'relative' }}>
                      <input
                        type="text"
                        id="pe-linked-todos-search"
                        className="field-input"
                        autoComplete="off"
                        value={linkedTodosQuery}
                        onFocus={() => setLinkedTodosOpen(true)}
                        onChange={(e) => {
                          setLinkedTodosQuery(e.target.value);
                          setLinkedTodosOpen(true);
                        }}
                        placeholder={t('planner.associateATask') || 'Associate a task...'}
                        title={t('planner.associateATask') || 'Associate a task'}
                        style={{ width: '100%' }}
                      />
                      {linkedTodosOpen ? (
                        <div id="pe-linked-todos-list" className="planner-todo-dropdown" style={{ display: 'block', maxWidth: 'none' }}>
                          <div id="pe-linked-todos-lanes" style={{ display: 'flex', gap: '0.5rem', width: '100%', minHeight: '180px', overflowX: 'auto', padding: '2px' }}>
                            {(['High', 'Medium', 'Low'] as const).map((prio) => {
                              const prioColors = {
                                High: 'var(--color-high)',
                                Medium: 'var(--color-medium)',
                                Low: 'var(--color-low)',
                              };
                              const laneTodos = filteredLinkedTodos.filter((item) => {
                                const eff = item.priority === 'WIP' ? item.originalPriority || 'Medium' : item.priority;
                                return eff === prio;
                              });
                              return (
                                <div
                                  key={prio}
                                  style={{
                                    flex: 1,
                                    minWidth: '130px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.4rem',
                                    borderRight: prio === 'Low' ? 'none' : '1px solid var(--card-border)',
                                    paddingRight: '0.4rem',
                                  }}
                                >
                                  <div style={{ fontSize: 'var(--font-size-caption)', fontWeight: 700, textTransform: 'uppercase', color: prioColors[prio], marginBottom: '0.2rem' }}>
                                    {t(`todo.priority${prio}`) || prio} ({laneTodos.length})
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', overflowY: 'auto', flex: 1 }}>
                                    {laneTodos.length === 0 ? (
                                      <div style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                        {t('planner.noTasksShort') || 'No tasks'}
                                      </div>
                                    ) : (
                                      laneTodos.map((todoOpt) => (
                                        <button
                                          key={todoOpt.id}
                                          type="button"
                                          className="todo-selector-card"
                                          title={todoOpt.title}
                                          style={{ padding: '0.35rem 0.5rem', fontSize: 'var(--font-size-caption)', borderRadius: 'var(--radius-sm)', background: 'var(--card-bg)', border: '1px solid var(--card-border)', color: 'var(--text)', cursor: 'pointer', textAlign: 'left' }}
                                          onClick={() => {
                                            setValues((prev) => ({
                                              ...prev,
                                              linkedTodoIds: Array.from(new Set([...prev.linkedTodoIds, todoOpt.id])),
                                            }));
                                            setLinkedTodosQuery('');
                                            setLinkedTodosOpen(false);
                                          }}
                                        >
                                          {todoOpt.title}
                                        </button>
                                      ))
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <input type="hidden" id="pe-linked-todo-ids" value={values.linkedTodoIds.join(',')} readOnly />
                  </div>
                ) : null}

                {payload.isEdit && (values.type === 'call' || values.type === 'sync') ? (
                  <div className="field-row" id="pe-prep-sessions-field" style={{ marginBottom: '0.2rem', width: '100%' }}>
                    <span className="field-label">{t('planner.preparationSessions') || 'Preparation Sessions'}</span>
                    <div id="pe-prep-sessions-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '0.45rem' }}>
                      {prepSessions.length === 0 ? (
                        <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          {t('planner.noPrepSessionsLinked') || 'No preparation session linked'}
                        </div>
                      ) : (
                        prepSessions.map((prep) => (
                          <div
                            key={prep.id}
                            className="planner-inline-row"
                            style={{ border: '1px solid var(--card-border)', borderRadius: 'var(--radius-sm)', padding: '0.35rem 0.55rem', background: 'color-mix(in srgb, var(--accent) 8%, var(--card-bg))' }}
                          >
                            <span>{prep.title}</span>
                            <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                              {`${prep.date} ${prep.startTime}-${prep.endTime}`}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn"
                        id="pe-prep-create-btn"
                        disabled={prepSessions.length > 0}
                        onClick={() => {
                          const updated = payload.onCreatePrepSession?.(payload.eventId);
                          if (Array.isArray(updated)) setPrepSessions(updated);
                        }}
                        title={t('planner.schedulePrepBeforeTooltip') || 'Schedule a dedicated preparation session before this event'}
                      >
                        {t('planner.createPreparationSession') || 'Create preparation session'}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        id="pe-prep-remove-btn"
                        disabled={prepSessions.length === 0}
                        onClick={async () => {
                          const updated = await payload.onRemovePrepSession?.(payload.eventId);
                          if (Array.isArray(updated)) setPrepSessions(updated);
                        }}
                        title={t('planner.quickDelete') || 'Remove preparation session'}
                      >
                        {t('planner.removePreparationSession') || 'Remove preparation session'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {showPrepSessions ? null : null}
              </div>
            </div>

            <div className="pe-modal-col pe-modal-col-right" style={hideTags ? { display: 'none' } : undefined}>
              <div className="pe-modal-card-group" id="pe-section-taxonomy">
                <div className="pe-modal-card-group-header">
                  <span>{t('planner.tagsAndWorkstreams') || 'Taxonomy & Workstreams'}</span>
                </div>

                <div className="field-row field-row-split" id="pe-group-workstream-row" style={{ marginBottom: '0.8rem', display: 'flex', gap: '0.75rem', width: '100%' }}>
                  <div className="field-col" style={{ flex: 1, minWidth: '130px' }}>
                    <span className="field-label" id="label-pe-group">{t('editor.groupTag')}</span>
                    <div className="tags-editor" id="pe-group-tags" ref={getContainerRefRegistrar('pe-group-tags')} data-type="group" style={{ minHeight: '36px', padding: '2px 6px' }} />
                  </div>
                  <div className="field-col" style={{ flex: 1, minWidth: '130px' }}>
                    <span className="field-label" id="label-pe-workstream">{t('editor.workstreamLabel') || 'Workstream'}</span>
                    <div className="workstream-editor-box" id="pe-workstream-box" style={{ minHeight: '36px' }}>
                      <div className="workstream-chip-selector" id="pe-workstream-chip-selector" ref={getContainerRefRegistrar('pe-workstream-chip-selector')}>
                        {(() => {
                          const detected = payload.onDetectWorkstreams?.(values) ?? [];
                          const activeNames = detected.map((d) => d.name);
                          const knownList = payload.knownWorkstreams ?? [];
                          const applyWsPatch = (patch: Partial<PlannerEventFormValues> | void) => {
                            if (!patch) return;
                            setValues((prev) => ({
                              ...prev,
                              groupTags: patch.groupTags ? [...patch.groupTags] : prev.groupTags,
                              majorTags: patch.majorTags ? [...patch.majorTags] : prev.majorTags,
                              topicTags: patch.topicTags ? [...patch.topicTags] : prev.topicTags,
                            }));
                          };
                          return (
                            <div
                              className="workstream-chip-wrap"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                flexWrap: 'wrap',
                                position: 'relative',
                              }}
                            >
                              {detected.length > 0 ? (
                                <>
                                  {detected.map((ws) => (
                                    <span
                                      key={ws.name}
                                      className={`workstream-chip active-workstream-chip ${
                                        ws.isSelectionGroupMatch
                                          ? 'workstream-chip-auto'
                                          : 'workstream-chip-manual'
                                      }`}
                                      title={ws.tooltip}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setWsDropdownOpen((prev) => !prev);
                                      }}
                                    >
                                      <span>{ws.name}</span>
                                      {!ws.isSelectionGroupMatch ? (
                                        <button
                                          type="button"
                                          className="workstream-chip-clear-btn"
                                          title={
                                            t('editor.clearWorkstreamTooltip') ||
                                            `Remove ${ws.name} from block`
                                          }
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            const patch = await payload.onRemoveWorkstream?.(
                                              ws.name,
                                              valuesRef.current,
                                            );
                                            applyWsPatch(patch);
                                          }}
                                        >
                                          ✕
                                        </button>
                                      ) : null}
                                    </span>
                                  ))}
                                  <button
                                    type="button"
                                    className="workstream-add-btn"
                                    title={
                                      t('editor.addWorkstreamTooltip') ||
                                      'Add or select workstreams'
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setWsDropdownOpen((prev) => !prev);
                                    }}
                                  >
                                    <span style={{ fontSize: 'var(--font-size-ui)', fontWeight: 700 }}>+</span>{' '}
                                    <ChevronDownIcon size={12} />
                                  </button>
                                </>
                              ) : (
                                <span
                                  className="workstream-chip workstream-chip-empty"
                                  title={
                                    t('editor.addWorkstreamTooltip') ||
                                    'Assign this block to a workstream'
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setWsDropdownOpen((prev) => !prev);
                                  }}
                                >
                                  <span>{t('editor.noWorkstream') || 'None'}</span>{' '}
                                  <ChevronDownIcon size={12} />
                                </span>
                              )}

                              {wsDropdownOpen ? (
                                <div className="workstream-dropdown-menu">
                                  <button
                                    type="button"
                                    className={`workstream-dropdown-item${
                                      activeNames.length === 0 ? ' active' : ''
                                    }`}
                                    title={
                                      t('editor.clearWorkstreamTooltip') ||
                                      'Clear all workstreams'
                                    }
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      setWsDropdownOpen(false);
                                      const patch = await payload.onAssignWorkstream?.(
                                        '',
                                        valuesRef.current,
                                      );
                                      applyWsPatch(patch);
                                    }}
                                  >
                                    {t('editor.noWorkstream') || 'None'}
                                  </button>
                                  {knownList.length > 0 ? (
                                    knownList.map((wsName) => {
                                      const isActive = activeNames.some(
                                        (a) => a.toLowerCase() === wsName.toLowerCase(),
                                      );
                                      return (
                                        <button
                                          key={wsName}
                                          type="button"
                                          className={`workstream-dropdown-item${
                                            isActive ? ' active' : ''
                                          }`}
                                          title={
                                            isActive
                                              ? t('editor.clearWorkstreamTooltip') ||
                                                `Remove ${wsName} from block`
                                              : t('editor.addWorkstreamTooltip') ||
                                                `Assign ${wsName} to block`
                                          }
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            setWsDropdownOpen(false);
                                            const patch = isActive
                                              ? await payload.onRemoveWorkstream?.(
                                                  wsName,
                                                  valuesRef.current,
                                                )
                                              : await payload.onAssignWorkstream?.(
                                                  wsName,
                                                  valuesRef.current,
                                                );
                                            applyWsPatch(patch);
                                          }}
                                        >
                                          <span>{wsName}</span>
                                          {isActive ? (
                                            <span style={{ marginLeft: 'auto', opacity: 0.7 }}>✓</span>
                                          ) : null}
                                        </button>
                                      );
                                    })
                                  ) : (
                                    <div
                                      className="workstream-dropdown-empty"
                                      style={{
                                        padding: '6px 10px',
                                        fontSize: 'var(--font-size-small)',
                                        color: 'var(--text-muted)',
                                        fontStyle: 'italic',
                                      }}
                                    >
                                      {t('editor.noKnownWorkstreams') ||
                                        'No workstreams defined yet'}
                                    </div>
                                  )}
                                  <div className="workstream-dropdown-divider" />
                                  <button
                                    type="button"
                                    className="workstream-dropdown-item workstream-dropdown-create-btn"
                                    title={
                                      t('workstream.createTooltip') ||
                                      'Create new workstream memory dossier'
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setWsDropdownOpen(false);
                                      window.openCreateWorkstreamModal?.();
                                    }}
                                  >
                                    <span>
                                      +{' '}
                                      {t('editor.createWorkstreamAction') ||
                                        'Create new workstream...'}
                                    </span>
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="field-row" id="pe-major-tags-field" style={{ marginBottom: '0.8rem' }}>
                  <span className="field-label" id="label-pe-major">{t('editor.majorTopicTag')}</span>
                  <div className="tags-editor" id="pe-major-tags" ref={getContainerRefRegistrar('pe-major-tags')} data-type="major" style={{ minHeight: '36px', padding: '2px 6px' }} />
                </div>

                <div className="field-row" id="pe-topic-tags-field" style={{ marginBottom: '0.2rem' }}>
                  <span className="field-label" id="label-pe-topic">{t('editor.topicTag')}</span>
                  <div className="tags-editor" id="pe-topic-tags" ref={getContainerRefRegistrar('pe-topic-tags')} data-type="topic" style={{ minHeight: '36px', padding: '2px 6px' }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            title={t('editor.cancelTooltip') || 'Cancel and discard changes'}
            onClick={handleCancelClick}
          >
            {t('editor.cancel') || 'Cancel'}
          </button>
          {payload.isEdit && !payload.isProposal && payload.eventId && payload.onDelete ? (
            <button
              type="button"
              className="btn-danger-subtle pe-modal-delete-btn"
              title={t('planner.quickDelete') || 'Delete this block'}
              onClick={handleDeleteClick}
            >
              <TrashIcon size={14} />
              <span>{t('planner.deleteBlock') || 'Delete'}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-save"
            title={t('planner.saveModalTooltip') || t('todo.save') || 'Save changes'}
            onClick={handleSaveClick}
          >
            {t('todo.save') || 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
