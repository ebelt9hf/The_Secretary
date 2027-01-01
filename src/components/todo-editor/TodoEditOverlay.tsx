import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { OverlayPanel } from '../ui/OverlayPrimitives';
import { useI18n } from '../../bridge/useI18n';
import { formatDayLabel } from '../../services/dateTime';
import {
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  DocIcon,
  EditIcon,
  LinkIcon,
  LockIcon,
  MapPinIcon,
  MergeIcon,
  TrashIcon,
} from '../ui/Icons';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import { getContainerRefRegistrar } from '../../store/noteEditorHostStore';
import {
  registerTodoEditorRefs,
  updateTodoEditorState,
  useTodoEditorState,
  type TodoEditorStatus,
} from '../../store/todosOverlaysStore';
import { TodoOverlayHost } from './TodoOverlayHost';
import { DialogWindowButton } from '../ui/DialogHost';

const STATUS_OPTIONS: Array<{
  status: TodoEditorStatus;
  labelKey: string;
  labelFallback: string;
  tooltipKey: string;
  tooltipFallback: string;
}> = [
  {
    status: 'pending',
    labelKey: 'todo.statusPending',
    labelFallback: 'Pending',
    tooltipKey: 'todo.statusPendingTooltip',
    tooltipFallback: 'Mark task status as pending',
  },
  {
    status: 'wip',
    labelKey: 'todo.statusInProgress',
    labelFallback: 'In Progress',
    tooltipKey: 'todo.statusWipTooltip',
    tooltipFallback: 'Mark task as in progress',
  },
  {
    status: 'done',
    labelKey: 'todo.statusDone',
    labelFallback: 'Done',
    tooltipKey: 'todo.statusDoneTooltip',
    tooltipFallback: 'Mark task as completed',
  },
  {
    status: 'wont_do',
    labelKey: 'todo.statusWontDo',
    labelFallback: "Won't Do",
    tooltipKey: 'todo.statusWontDoTooltip',
    tooltipFallback: "Mark task as won't do",
  },
];

function StatusIcon({ status }: { status: TodoEditorStatus }): React.ReactElement {
  const common = {
    width: 14,
    height: 14,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (status === 'wip') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (status === 'done') {
    return (
      <svg {...common}>
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    );
  }
  if (status === 'wont_do') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

const UPDATE_BADGES: Record<string, { color: string; key: string; fallback: string }> = {
  feedback_received: { color: 'var(--color-success-text)', key: 'todo.updateTypeFeedbackReceived', fallback: 'Feedback' },
  awaiting_feedback: { color: 'var(--color-warning-text)', key: 'todo.updateTypeAwaitingFeedback', fallback: 'Awaiting' },
  sync_meeting: { color: '#8b5cf6', key: 'todo.updateTypeSyncMeeting', fallback: '1-on-1 Sync' },
};

const EMPTY_LIST_STYLE: React.CSSProperties = {
  fontSize: 'var(--font-size-caption)',
  color: 'var(--text-muted)',
  fontStyle: 'italic',
  padding: '0.4rem 0.6rem',
};

const OVERLAY_BASE_STYLE: React.CSSProperties = {
  position: 'fixed',
  inset: '0',
  background: 'rgba(0,0,0,.48)',
  backdropFilter: 'blur(8px)',
  alignItems: 'center',
  justifyContent: 'center',
};

/**
 * Todo View/Edit Overlay (#todo-edit-overlay). Open while `overlaysRepository.get('todoEdit')` is true;
 * every field, list and visibility comes from the todo editor store, which js/app-todos-board.js
 * fills. Inputs write their value to the store and call the board's handlers for side effects.
 * The owner and requester pickers are still built by `populateCollaboratorPicker` (js/app-overlay.js).
 */
export function TodoEditOverlay(): React.ReactElement | null {
  const { t } = useI18n();
  const isOpen = overlaysRepository.useValue('todoEdit');
  const s = useTodoEditorState();
  const busy = s.isBusy;
  const mergeSearchRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const dueDateInputRef = useRef<HTMLInputElement | null>(null);
  const ownerPickerRef = useRef<HTMLDivElement | null>(null);
  const askedByPickerRef = useRef<HTMLDivElement | null>(null);
  const dependsListRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    registerTodoEditorRefs({
      titleInput: titleInputRef.current,
      dueDateInput: dueDateInputRef.current,
      ownerPicker: ownerPickerRef.current,
      askedByPicker: askedByPickerRef.current,
      dependsList: dependsListRef.current,
    });
    return () => {
      registerTodoEditorRefs({
        titleInput: null,
        dueDateInput: null,
        ownerPicker: null,
        askedByPicker: null,
        dependsList: null,
      });
    };
  }, []);

  useEffect(() => {
    if (s.isMergePanelOpen) mergeSearchRef.current?.focus();
  }, [s.isMergePanelOpen]);

  const optionalText = t('todo.optional', '(optional)');
  const currentStatus = STATUS_OPTIONS.find((o) => o.status === s.status) || STATUS_OPTIONS[0];
  const statusTooltip = t(currentStatus.tooltipKey, currentStatus.tooltipFallback);
  const workstreamOptions =
    s.workstream && !s.workstreamOptions.includes(s.workstream)
      ? [s.workstream, ...s.workstreamOptions]
      : s.workstreamOptions;

  return (
    <TodoOverlayHost
      id="todo-edit-overlay"
      hostRef={(el) => registerTodoEditorRefs({ overlayEl: el })}
      style={{
        ...OVERLAY_BASE_STYLE,
        display: isOpen ? 'flex' : 'none',
        zIndex: s.zIndex || '1001',
      }}
      ariaLabelledBy="todo-edit-title"
      onBackdropClick={() => window.closeTodoOverlay?.()}
      isOpen={isOpen}
      canOpenWindow
      windowTitle={s.title}
      onRequestClose={() => window.askAndCloseTodoOverlay?.()}
    >
      <OverlayPanel
        className={busy ? 'todo-overlay-panel overlay-busy' : 'todo-overlay-panel'}
        dataAttrs={{ 'data-react-todo-overlay': 'true' }}
      >
      <div className="overlay-header todo-modal-header todo-dark-header">
        <div className="todo-modal-title-group" style={{ flex: 1, marginRight: '12px' }}>
          <input
            ref={titleInputRef}
            id="todo-edit-title"
            name="todo-edit-title"
            type="text"
            className={s.isTitleEditing ? 'todo-modal-title-input is-editing' : 'todo-modal-title-input'}
            readOnly={!s.isTitleEditing}
            disabled={busy}
            value={s.title}
            placeholder={t('todo.todoTitlePlaceholder', 'Task title...')}
            title={t('todo.clickToTypeTitle', 'Type the task title')}
            onChange={(e) => updateTodoEditorState({ title: e.currentTarget.value })}
            onDoubleClick={() => window.enableTodoModalTitleEdit?.()}
            onBlur={() => window.finishTodoModalTitleEdit?.()}
          />
          <button
            type="button"
            id="todo-edit-title-btn"
            className="todo-modal-title-edit-btn"
            disabled={busy}
            onClick={() => window.enableTodoModalTitleEdit?.()}
            data-i18n-title="todo.editTodo"
            title={t('todo.editTodo', 'Edit task title')}
          >
            <EditIcon size={14} />
          </button>
          <span
            id="todo-overlay-indicator"
            className={busy ? `save-indicator ${s.busyState}` : 'save-indicator'}
          >
            {busy ? t('common.saveIndicatorSaving', 'Saving...') : ''}
          </span>
        </div>
        <DialogWindowButton disabled={busy} />
        <button
          type="button"
          className="overlay-close-btn"
          disabled={busy}
          onClick={() => window.requestCloseTodoOverlay?.()}
          title={t('todo.closeOverlay', 'Close overlay')}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      <div
        id="todo-edit-body"
        className="todo-edit-body"
        style={{ display: 'flex', flexDirection: 'column' }}
      >
        <div className="todo-edit-grid">
          {/* Eisenhower Quadrant & Matrix Picker Button */}
          <div className="todo-edit-field todo-edit-span-2">
            <label className="todo-edit-label" htmlFor="todo-edit-quadrant">
              {t('todo.quadrant', 'Eisenhower Quadrant')}
            </label>
            <div className="todo-quadrant-input-group">
              <select
                id="todo-edit-quadrant"
                name="todo-edit-quadrant"
                className="todo-edit-input"
                value={s.quadrant}
                disabled={busy}
                title={t('todo.choosePriorityTooltip', 'Choose Eisenhower Quadrant')}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  updateTodoEditorState({ quadrant: value });
                  window.onTodoModalQuadrantChanged?.(value);
                }}
              >
                <option value="Q1">
                  {`Q1 - ${t('todo.q1', 'Do First (Urgent & Important)')}`}
                </option>
                <option value="Q2">
                  {`Q2 - ${t('todo.q2', 'Schedule (Important, Not Urgent)')}`}
                </option>
                <option value="Q3">
                  {`Q3 - ${t('todo.q3', 'Delegate (Urgent, Not Important)')}`}
                </option>
                <option value="Q4">
                  {`Q4 - ${t('todo.q4', 'Eliminate (Not Urgent & Not Important)')}`}
                </option>
                <option value="Done">{t('todo.done', 'Done')}</option>
              </select>
              <button
                type="button"
                className="btn btn-secondary btn-matrix-picker"
                id="todo-matrix-picker-btn"
                disabled={busy}
                onClick={() => window.openSingleTodoMatrixPicker?.()}
                data-i18n-title="todo.applyPositionTooltip"
                title={t(
                  'todo.applyPositionTooltip',
                  'Position this task directly in the 2D Eisenhower matrix',
                )}
              >
                <span className="ui-icon-wrap">
                  <MapPinIcon size={14} />
                </span>{' '}
                <span data-i18n="todo.interactiveMatrixPicker">
                  {t('todo.interactiveMatrixPicker', 'Interactive Matrix')}
                </span>
              </button>
            </div>
          </div>

          {/* Owner & Requested by (childless pickers built by populateCollaboratorPicker) */}
          <div className="todo-edit-field">
            <div className="todo-edit-label">
              {t('todo.owner', 'Owner')}{' '}
              <span className="todo-field-hint">{optionalText}</span>
            </div>
            <div
              ref={(el) => {
                ownerPickerRef.current = el;
                getContainerRefRegistrar('todo-edit-owner-picker')(el);
              }}
              id="todo-edit-owner-picker"
              className="tags-editor todo-owner-picker"
              data-type="topic"
              title={t('todo.clickToTypeOwner', 'Select colleague owner')}
            />
          </div>
          <div className="todo-edit-field">
            <div className="todo-edit-label">
              {t('todo.requestedBy', 'Requested by')}{' '}
              <span className="todo-field-hint">{optionalText}</span>
            </div>
            <div
              ref={(el) => {
                askedByPickerRef.current = el;
                getContainerRefRegistrar('todo-edit-asked-by-picker')(el);
              }}
              id="todo-edit-asked-by-picker"
              className="tags-editor todo-owner-picker"
              data-type="topic"
              title={t('todo.askedByPlaceholder', 'Select colleague who requested this task')}
            />
          </div>

          {/* Due Date & Execution Status */}
          <div className="todo-edit-field">
            <label className="todo-edit-label" htmlFor="todo-edit-due-date">
              {t('todo.dueDate', 'Due Date')}
            </label>
            <div
              className="todo-due-picker-widget"
              id="todo-due-picker-container"
              onClick={() => window.triggerTodoDatePicker?.()}
              title={t('todo.dueDateTooltip', 'Click to choose a due date')}
            >
              <span className="todo-due-icon">
                <CalendarIcon size={14} />
              </span>
              <span
                id="todo-due-display-text"
                className={s.dueDate ? 'todo-due-text' : 'todo-due-text is-empty'}
              >
                {s.dueDate
                  ? formatDayLabel(s.dueDate)
                  : t('todo.notSet', 'Not set')}
              </span>
              <input
                ref={dueDateInputRef}
                id="todo-edit-due-date"
                name="todo-edit-due-date"
                type="date"
                className="todo-hidden-date-input"
                value={s.dueDate}
                disabled={busy}
                title={t('todo.dueDateTooltip', 'Click to choose a due date')}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  updateTodoEditorState({ dueDate: value });
                  window.onTodoDueDateChanged?.(value);
                }}
              />
              <button
                type="button"
                id="todo-due-clear-btn"
                className="todo-due-clear-btn"
                style={{ display: s.dueDate ? 'inline-block' : 'none' }}
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  window.clearTodoDueDate?.();
                }}
                data-i18n-title="todo.clearDueDateTooltip"
                title={t('todo.clearDueDateTooltip', 'Clear due date')}
              >
                <CloseIcon size={12} />
              </button>
            </div>
          </div>

          <div className="todo-edit-field">
            <label className="todo-edit-label" htmlFor="todo-edit-status" data-i18n="todo.status">
              {t('todo.status', 'Execution Status')}
            </label>
            <div
              className={s.isStatusComboOpen ? 'todo-status-combo is-open' : 'todo-status-combo'}
              id="todo-status-combo"
              data-status={s.status}
              onMouseEnter={() => window.openTodoStatusCombo?.()}
              onMouseLeave={() => window.closeTodoStatusCombo?.()}
            >
              <select
                id="todo-edit-status"
                name="todo-edit-status"
                className="todo-edit-input todo-status-select"
                style={{ display: 'none' }}
                data-status={s.status}
                value={s.status}
                disabled={busy}
                onChange={(e) => window.setTodoModalStatus?.(e.currentTarget.value)}
                data-i18n-title={currentStatus.tooltipKey}
                title={statusTooltip}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.status} value={o.status} data-i18n={o.labelKey}>
                    {t(o.labelKey, o.labelFallback)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                id="todo-status-combo-trigger"
                className="todo-edit-input todo-status-combo-trigger"
                disabled={busy}
                onClick={(e) => window.toggleTodoStatusCombo?.(e.nativeEvent)}
                aria-haspopup="listbox"
                aria-expanded={s.isStatusComboOpen ? 'true' : 'false'}
                data-i18n-title={currentStatus.tooltipKey}
                title={statusTooltip}
              >
                <span
                  className="todo-status-combo-icon"
                  id="todo-status-combo-icon"
                  aria-hidden="true"
                >
                  <StatusIcon status={s.status} />
                </span>
                <span
                  className="todo-status-combo-label"
                  id="todo-status-combo-label"
                  data-i18n={currentStatus.labelKey}
                >
                  {t(currentStatus.labelKey, currentStatus.labelFallback)}
                </span>
                <span className="todo-status-combo-chevron" aria-hidden="true">
                  <ChevronDownIcon size={12} strokeWidth={2.2} />
                </span>
              </button>
              <div className="todo-status-combo-menu" id="todo-status-combo-menu" role="listbox">
                {STATUS_OPTIONS.map((o) => (
                  <button
                    key={o.status}
                    type="button"
                    className={
                      o.status === s.status
                        ? 'todo-status-combo-option active'
                        : 'todo-status-combo-option'
                    }
                    data-status={o.status}
                    role="option"
                    aria-selected={o.status === s.status}
                    disabled={busy}
                    onClick={() => window.selectTodoModalStatus?.(o.status)}
                    data-i18n-title={o.tooltipKey}
                    title={t(o.tooltipKey, o.tooltipFallback)}
                  >
                    <span className="todo-status-combo-icon" aria-hidden="true">
                      <StatusIcon status={o.status} />
                    </span>
                    <span data-i18n={o.labelKey}>{t(o.labelKey, o.labelFallback)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Description / Context & Workstream */}
          <div className="todo-edit-field todo-edit-span-2">
            <label className="todo-edit-label" htmlFor="todo-edit-context">
              {`${t('todo.description', 'Description')} / ${t('todo.context', 'Context')}`}
            </label>
            <div className="todo-context-workstream-row">
              <label
                className="todo-edit-sublabel"
                id="todo-edit-workstream-label"
                htmlFor="todo-edit-workstream"
              >
                {t('todo.workstreamLabel', 'Workstream')}{' '}
                <span className="todo-field-hint">{optionalText}</span>
              </label>
              <select
                id="todo-edit-workstream"
                name="todo-edit-workstream"
                className="todo-edit-input"
                value={s.workstream}
                disabled={busy}
                onChange={(e) => updateTodoEditorState({ workstream: e.currentTarget.value })}
                title={t('todo.workstreamTooltip', 'Associate this task with a workstream')}
              >
                <option value="">{t('todo.unassignedWorkstream', '-- None / Unassigned --')}</option>
                {workstreamOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              id="todo-edit-context"
              name="todo-edit-context"
              rows={4}
              className="todo-edit-textarea"
              value={s.context}
              disabled={busy}
              onChange={(e) => updateTodoEditorState({ context: e.currentTarget.value })}
              placeholder={t('todo.todoContextPlaceholder', 'Add optional details, context, or notes...')}
              title={t('todo.clickToTypeContext', 'Click and type description or context')}
            />
          </div>

          {/* Checklist / Subtasks */}
          <div className="todo-edit-field todo-edit-span-2">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '4px',
              }}
            >
              <label
                className="todo-edit-label"
                htmlFor="todo-edit-new-checklist-input"
                style={{ margin: 0 }}
              >
                <span data-i18n="todo.checklistTitle">
                  {t('todo.checklistTitle', 'Checklist / Subtasks')}
                </span>{' '}
                <span id="todo-edit-checklist-badge" className="todo-field-hint">
                  {s.checklistProgress ? `(${s.checklistProgress})` : ''}
                </span>
              </label>
            </div>
            <div
              id="todo-edit-checklist-items"
              style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}
            >
              {s.checklist.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '4px 6px',
                    borderRadius: 'var(--radius-xs)',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                  }}
                >
                  <input
                    type="checkbox"
                    name={`todo-checklist-item-${item.id}`}
                    checked={item.done}
                    disabled={busy}
                    title={t('todo.toggleSubtask', 'Toggle subtask')}
                    onChange={(e) =>
                      window.toggleTodoChecklistItemFromUI?.(item.id, e.currentTarget.checked)
                    }
                  />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 'var(--font-size-small)',
                      color: item.done ? 'var(--text-muted)' : 'var(--text)',
                      ...(item.done ? { textDecoration: 'line-through' } : {}),
                    }}
                  >
                    {item.text}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '1px 6px', fontSize: 'var(--font-size-micro)' }}
                    disabled={busy}
                    title={t('common.delete', 'Delete')}
                    onClick={() => window.removeTodoChecklistItemFromUI?.(item.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                id="todo-edit-new-checklist-input"
                name="todo-edit-new-checklist-input"
                type="text"
                className="todo-edit-input"
                value={s.newChecklistText}
                disabled={busy}
                onChange={(e) => updateTodoEditorState({ newChecklistText: e.currentTarget.value })}
                placeholder={t('todo.addChecklistPlaceholder', 'Add a subtask step...')}
                data-i18n-placeholder="todo.addChecklistPlaceholder"
                title={t('todo.addChecklistTooltip', 'Type a subtask step and press Enter')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    window.addTodoChecklistItemFromUI?.();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => window.addTodoChecklistItemFromUI?.()}
                title={t('todo.addChecklistTooltip', 'Add subtask')}
                data-i18n-title="todo.addChecklistTooltip"
                data-i18n="todo.addChecklistBtn"
              >
                {t('todo.addChecklistBtn', '+ Add')}
              </button>
            </div>
          </div>

          {/* Recurrence Settings */}
          <div
            className="todo-edit-field todo-edit-span-2"
            style={{
              background: 'var(--card-bg-alt)',
              padding: '10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--card-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 600,
                  fontSize: 'var(--font-size-ui)',
                  cursor: 'pointer',
                }}
              >
                <input
                  id="todo-edit-recurrence-enabled"
                  name="todo-edit-recurrence-enabled"
                  type="checkbox"
                  checked={s.isRecurrenceEnabled}
                  disabled={busy}
                  title={t('todo.recurrenceEnabled', 'Enable recurrence for this task')}
                  onChange={(e) => {
                    const checked = e.currentTarget.checked;
                    updateTodoEditorState({ isRecurrenceEnabled: checked });
                    window.onTodoRecurrenceToggle?.(checked);
                  }}
                />
                <span data-i18n="todo.recurrenceEnabled">
                  {t('todo.recurrenceEnabled', 'Recurring Task')}
                </span>
              </label>
              <div
                id="todo-edit-recurrence-controls"
                style={{
                  display: s.isRecurrenceEnabled ? 'inline-flex' : 'none',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span
                  style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}
                  data-i18n="todo.recurrenceRepeatEvery"
                >
                  {t('todo.recurrenceRepeatEvery', 'Repeat:')}
                </span>
                <select
                  id="todo-edit-recurrence-freq"
                  name="todo-edit-recurrence-freq"
                  className="todo-edit-input"
                  value={s.recurrenceFreq}
                  disabled={busy}
                  onChange={(e) => updateTodoEditorState({ recurrenceFreq: e.currentTarget.value })}
                  style={{ width: 'auto', padding: '2px 8px', fontSize: 'var(--font-size-small)' }}
                  title={t('todo.recurrenceRepeatEvery', 'Choose recurrence frequency')}
                >
                  <option value="daily" data-i18n="todo.recDaily">
                    {t('todo.recDaily', 'Daily')}
                  </option>
                  <option value="weekly" data-i18n="todo.recWeekly">
                    {t('todo.recWeekly', 'Weekly')}
                  </option>
                  <option value="biweekly" data-i18n="todo.recBiweekly">
                    {t('todo.recBiweekly', 'Every 2 Weeks')}
                  </option>
                  <option value="monthly" data-i18n="todo.recMonthly">
                    {t('todo.recMonthly', 'Monthly')}
                  </option>
                </select>
              </div>
            </div>
          </div>

          {/* Delegation Tracking & Dated Updates */}
          <div
            className="todo-edit-field todo-edit-span-2"
            id="todo-edit-delegation-updates-section"
            style={{
              background: 'var(--card-bg-alt)',
              padding: '10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--card-border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
              }}
            >
              <div
                className="todo-edit-label"
                style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <span className="ui-icon-wrap" style={{ color: 'var(--accent-text)' }}>
                  <ClockIcon size={14} />
                </span>
                <span data-i18n="todo.delegatedUpdatesSectionTitle">
                  {t('todo.delegatedUpdatesSectionTitle', 'Delegation Tracking & Dated Updates')}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--font-size-small)' }}>
                <label
                  htmlFor="todo-edit-delegated-date"
                  style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
                  data-i18n="todo.delegatedDateLabel"
                >
                  {t('todo.delegatedDateLabel', 'Delegated:')}
                </label>
                <input
                  id="todo-edit-delegated-date"
                  name="todo-edit-delegated-date"
                  type="date"
                  className="todo-edit-input"
                  value={s.delegatedDate}
                  disabled={busy}
                  style={{ width: 'auto', padding: '2px 6px', fontSize: 'var(--font-size-small)' }}
                  title={t('todo.delegatedDateTooltip', 'Date when this task was delegated')}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    updateTodoEditorState({ delegatedDate: value });
                    window.onTodoDelegatedDateChanged?.(value);
                  }}
                />
              </div>
            </div>
            <div
              id="todo-edit-updates-container"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                marginBottom: '8px',
                maxHeight: '160px',
                overflowY: 'auto',
              }}
            >
              {s.updates.length === 0 ? (
                <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', padding: '4px' }}>
                  {t('todo.noUpdatesLogged', 'No updates logged yet.')}
                </div>
              ) : (
                s.updates.map((upd, idx) => {
                  const badge = UPDATE_BADGES[upd.type];
                  const badgeColor = badge ? badge.color : 'var(--accent)';
                  const badgeText = badge
                    ? t(badge.key, badge.fallback)
                    : t('todo.updateTypeGeneral', 'Update');
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '4px 8px',
                        background: 'var(--card-bg)',
                        border: '1px solid var(--card-border)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: 'var(--font-size-small)',
                      }}
                    >
                      <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {upd.date || '—'}
                      </span>
                      <span
                        style={{
                          fontSize: 'var(--font-size-caption)',
                          padding: '1px 5px',
                          borderRadius: 'var(--radius-xs)',
                          background: `${badgeColor}22`,
                          color: badgeColor,
                          fontWeight: 600,
                        }}
                      >
                        {badgeText}
                      </span>
                      <span style={{ flex: 1, color: 'var(--text)' }}>{upd.text || ''}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0px 5px', fontSize: 'var(--font-size-micro)' }}
                        disabled={busy}
                        onClick={() => window.removeTodoDatedUpdate?.(idx)}
                        title={t('common.delete', 'Delete')}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <div
              className="todo-edit-new-update-form"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}
            >
              <input
                id="todo-edit-update-date"
                name="todo-edit-update-date"
                type="date"
                className="todo-edit-input"
                value={s.updateDate}
                disabled={busy}
                onChange={(e) => updateTodoEditorState({ updateDate: e.currentTarget.value })}
                style={{ width: '130px', fontSize: 'var(--font-size-small)', padding: '3px 6px' }}
                title={t('todo.updateDateTooltip', 'Update date')}
              />
              <select
                id="todo-edit-update-type"
                name="todo-edit-update-type"
                className="todo-edit-input"
                value={s.updateType}
                disabled={busy}
                onChange={(e) => updateTodoEditorState({ updateType: e.currentTarget.value })}
                style={{ width: '150px', fontSize: 'var(--font-size-small)', padding: '3px 6px' }}
                title={t('todo.updateTypeTooltip', 'Update type')}
              >
                <option value="general_update" data-i18n="todo.updateTypeGeneral">
                  {t('todo.updateTypeGeneral', 'Progress update')}
                </option>
                <option value="feedback_received" data-i18n="todo.updateTypeFeedbackReceived">
                  {t('todo.updateTypeFeedbackReceived', 'Feedback received')}
                </option>
                <option value="awaiting_feedback" data-i18n="todo.updateTypeAwaitingFeedback">
                  {t('todo.updateTypeAwaitingFeedback', 'Awaiting feedback')}
                </option>
                <option value="sync_meeting" data-i18n="todo.updateTypeSyncMeeting">
                  {t('todo.updateTypeSyncMeeting', '1-on-1 Sync meeting')}
                </option>
              </select>
              <input
                id="todo-edit-update-text"
                name="todo-edit-update-text"
                type="text"
                className="todo-edit-input"
                value={s.updateText}
                disabled={busy}
                onChange={(e) => updateTodoEditorState({ updateText: e.currentTarget.value })}
                style={{ flex: 1, minWidth: '160px', fontSize: 'var(--font-size-small)', padding: '3px 8px' }}
                placeholder={t('todo.updateTextPlaceholder', 'Add status details, feedback notes...')}
                title={t('todo.updateTextTooltip', 'Type update details')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    window.addTodoDatedUpdateFromUI?.();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => window.addTodoDatedUpdateFromUI?.()}
                data-i18n-title="todo.updateAddTooltip"
                title={t('todo.updateAddTooltip', 'Add dated progress update')}
                data-i18n="todo.updateAddBtn"
              >
                {t('todo.updateAddBtn', '+ Add')}
              </button>
            </div>
          </div>

          {/* Associated Notes */}
          <div className="todo-edit-field todo-edit-span-2">
            <label className="todo-edit-label" htmlFor="todo-edit-assoc-notes-search">
              {t('workstream.associatedNotes', 'Associated Notes')}{' '}
              <span className="todo-field-hint">{optionalText}</span>
            </label>
            <div
              id="todo-edit-assoc-notes-container"
              className="todo-assoc-notes-container"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}
            >
              {s.assocNoteChips.map((chip) => (
                <div
                  key={chip.noteId}
                  className="planner-bloc-box note-type assoc-note"
                  title={t('planner.openNote', 'Open Note')}
                  onClick={() => window.openTodoAssocNote?.(chip.noteId)}
                >
                  <span className="bloc-icon">{chip.isPrimary ? <DocIcon size={14} /> : <LinkIcon size={14} />}</span>
                  <span className="title-text">{chip.title}</span>
                  <span className="meta-text">{chip.date}</span>
                  {chip.isPrimary ? null : (
                    <button
                      type="button"
                      className="remove-btn"
                      disabled={busy}
                      title={t('planner.removeToChange', 'Remove')}
                      onClick={(e) => {
                        e.stopPropagation();
                        window.removeTodoAssocNote?.(chip.noteId);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="todo-edit-assoc-notes-search"
                name="todo-edit-assoc-notes-search"
                type="text"
                className="todo-edit-input"
                value={s.assocNotesQuery}
                disabled={busy}
                placeholder={t('planner.searchNotePlaceholder', 'Search a note to associate...')}
                autoComplete="off"
                title={t('workstream.associatedNotes', 'Search a note to associate with this task')}
                onFocus={() => window.showTodoAssocNotesDropdown?.()}
                onChange={(e) => {
                  updateTodoEditorState({ assocNotesQuery: e.currentTarget.value });
                  window.filterTodoAssocNotes?.();
                }}
              />
              <div
                id="todo-edit-assoc-notes-list"
                className="planner-dropdown-list"
                style={{
                  display: s.isAssocNotesListOpen ? 'block' : 'none',
                  position: 'absolute',
                  zIndex: 10,
                  left: 0,
                  right: 0,
                  maxHeight: '200px',
                  overflowY: 'auto',
                }}
              >
                {s.assocNoteOptions.length === 0 ? (
                  <div style={EMPTY_LIST_STYLE}>{t('planner.noNotesFound', 'No notes found.')}</div>
                ) : (
                  s.assocNoteOptions.map((note) => (
                    <div
                      key={note.id}
                      className="planner-dropdown-item"
                      onClick={() => window.addTodoAssocNote?.(note.id)}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontWeight: 500 }}>{note.title}</span>
                        <span className="item-meta">{note.date}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Task Prerequisites & Dependencies */}
          <div className="todo-edit-field todo-edit-span-2">
            <label className="todo-edit-label" htmlFor="todo-edit-depends-search">
              {t('todo.prerequisites', 'Prerequisites')}{' '}
              <span className="todo-field-hint">
                {`(${t('todo.blockedBadgeTitle', 'this task is blocked until selected tasks are done')})`}
              </span>
            </label>
            <div
              id="todo-edit-depends-container"
              className="todo-assoc-notes-container"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}
            >
              {s.dependsChips.map((dep) => (
                <div
                  key={dep.id}
                  className={
                    dep.isDone
                      ? 'planner-bloc-box note-type assoc-note is-done'
                      : 'planner-bloc-box note-type assoc-note'
                  }
                  title={`${t('todo.prerequisite', 'Prerequisite')}: ${dep.title} (${dep.isDone ? 'Done' : dep.quadrant})`}
                >
                  <span className="bloc-icon" style={{ color: dep.color }}>
                    {dep.isDone ? <CheckIcon size={13} /> : <LockIcon size={13} />}
                  </span>
                  <span
                    className="title-text"
                    style={dep.isDone ? { textDecoration: 'line-through', opacity: 0.7 } : undefined}
                  >
                    {dep.title}
                  </span>
                  <span className="meta-text" style={{ color: dep.color, fontWeight: 600 }}>
                    {dep.quadrant}
                  </span>
                  <button
                    type="button"
                    className="remove-btn"
                    disabled={busy}
                    title={t('planner.removeToChange', 'Remove')}
                    onClick={(e) => {
                      e.stopPropagation();
                      window.removeTodoDependency?.(dep.id);
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="todo-edit-depends-search"
                name="todo-edit-depends-search"
                type="text"
                className="todo-edit-input"
                value={s.dependsQuery}
                disabled={busy}
                placeholder={t('todo.searchPlaceholder', 'Search prerequisite tasks...')}
                autoComplete="off"
                title={t(
                  'todo.blockedBadgeTitle',
                  'Select prerequisite tasks that must be completed before this task',
                )}
                onFocus={() => window.showTodoDependsDropdown?.()}
                onChange={(e) => {
                  updateTodoEditorState({ dependsQuery: e.currentTarget.value });
                  window.filterTodoDepends?.();
                }}
                onKeyDown={(e) => window.handleTodoDependsSearchKeydown?.(e.nativeEvent)}
              />
              <div
                ref={dependsListRef}
                id="todo-edit-depends-list"
                className="planner-dropdown-list secretary-scrollbar"
                style={{
                  display: s.isDependsListOpen ? 'block' : 'none',
                  position: 'absolute',
                  zIndex: 10,
                  left: 0,
                  right: 0,
                  maxHeight: '200px',
                  overflowY: 'auto',
                }}
              >
                {s.dependsOptions.length === 0 ? (
                  <div style={EMPTY_LIST_STYLE}>
                    {t('todo.noMatchingPrereqs', 'No available prerequisite tasks found.')}
                  </div>
                ) : (
                  s.dependsOptions.map((cand) => (
                    <div
                      key={cand.id}
                      className="planner-dropdown-item"
                      onClick={() => window.addTodoDependency?.(cand.id)}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                        <span style={{ fontWeight: 500 }}>{cand.title}</span>
                        <span className="item-meta" style={{ color: cand.color, fontWeight: 600 }}>
                          {`${cand.quadrant} · ${cand.priority}`}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Merge / Fusion Panel */}
        <div
          id="todo-edit-merge-panel"
          className="todo-merge-panel"
          style={{
            display: s.isMergePanelOpen ? 'block' : 'none',
            marginTop: '10px',
            padding: '12px',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--accent)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                color: 'var(--accent-text)',
                fontSize: 'var(--font-size-ui)',
              }}
            >
              <span className="ui-icon-wrap">
                <MergeIcon size={15} />
              </span>
              <span data-i18n="todo.mergeModalTitle">{t('todo.mergeModalTitle', 'Merge Tasks')}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => window.closeTodoMergePanel?.()}
              data-i18n-title="common.cancelTooltip"
              title={t('common.cancelTooltip', 'Cancel merge')}
              data-i18n="todo.mergeCancelBtn"
            >
              {t('todo.mergeCancelBtn', 'Cancel')}
            </button>
          </div>
          <p
            style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', margin: '0 0 8px 0' }}
            data-i18n="todo.mergeModalDesc"
          >
            {t(
              'todo.mergeModalDesc',
              'Select a task to merge into this one. Checklists, descriptions, linked notes, and dependencies will be combined.',
            )}
          </p>
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <input
              ref={mergeSearchRef}
              id="todo-edit-merge-search"
              name="todo-edit-merge-search"
              type="text"
              className="todo-edit-input"
              value={s.mergeQuery}
              disabled={busy}
              placeholder={t('todo.mergeSearchPlaceholder', 'Search a task to merge...')}
              data-i18n-placeholder="todo.mergeSearchPlaceholder"
              autoComplete="off"
              title={t('todo.mergeSearchPlaceholder', 'Type to search tasks for fusion')}
              onChange={(e) => {
                const value = e.currentTarget.value;
                updateTodoEditorState({ mergeQuery: value });
                window.filterTodoMergeCandidates?.(value);
              }}
            />
            <div
              id="todo-edit-merge-candidates-list"
              className="planner-dropdown-list secretary-scrollbar"
              style={{ maxHeight: '160px', overflowY: 'auto', marginTop: '4px' }}
            >
              {s.mergeCandidates.length === 0 ? (
                <div style={{ padding: '6px 10px', fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                  {t('todo.mergeNoCandidates', 'No matching tasks found')}
                </div>
              ) : (
                s.mergeCandidates.map((c) => (
                  <div
                    key={c.id}
                    className="planner-dropdown-item"
                    style={{
                      padding: '6px 10px',
                      fontSize: 'var(--font-size-small)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                    onClick={() => window.selectTodoMergeCandidate?.(c.id)}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{c.title}</span>
                      <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {`@${c.owner || 'me'} • ${c.priority || 'Medium'} ${c.workstream ? `• ${c.workstream}` : ''}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 'var(--font-size-caption)', padding: '2px 6px' }}
                      disabled={busy}
                      title={t('todo.mergeSelectTooltip', 'Select for merge')}
                    >
                      {t('todo.mergeSelect', 'Select')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
          <div
            id="todo-edit-merge-preview"
            style={{
              display: s.mergePreview ? 'block' : 'none',
              background: 'var(--card-bg)',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--card-border)',
              fontSize: 'var(--font-size-small)',
              marginBottom: '8px',
            }}
          >
            <div
              style={{ fontWeight: 600, marginBottom: '4px', color: 'var(--text)' }}
              data-i18n="todo.mergePreviewTitle"
            >
              {t('todo.mergePreviewTitle', 'Merged Task Preview:')}
            </div>
            <div
              id="todo-edit-merge-preview-content"
              style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)' }}
            >
              {s.mergePreview ? (
                <>
                  <div>
                    <strong>{t('todo.mergeSourceTask', 'Merging:')}</strong>
                    {` "${s.mergePreview.sourceTitle}"`}
                  </div>
                  <div>
                    <strong>{t('todo.mergeTargetTask', 'Into:')}</strong>
                    {` "${s.mergePreview.targetTitle}"`}
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    {`✓ ${s.mergePreview.checklistCount} ${t('todo.mergeChecklistCombined', 'subtasks combined')} • ✓ ${s.mergePreview.updatesCount} ${t('todo.mergeUpdatesCombined', 'updates combined')} • ✓ ${t('todo.mergeNotesRewritten', 'Vault notes & calendar links updated')}`}
                  </div>
                </>
              ) : null}
            </div>
            <div
              style={{
                marginTop: '8px',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '6px',
              }}
            >
              <button
                type="button"
                id="todo-edit-merge-confirm-btn"
                className="btn btn-save btn-sm"
                disabled={busy}
                onClick={() => window.confirmExecuteTodoMerge?.()}
                data-i18n-title="todo.mergeConfirmBtn"
                title={t(
                  'todo.mergeConfirmBtn',
                  'Execute task merge and propagate across notes',
                )}
                data-i18n="todo.mergeConfirmBtn"
              >
                {t('todo.mergeConfirmBtn', 'Confirm Merge')}
              </button>
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="todo-edit-actions" id="todo-edit-actions-bar">
          <div
            className="todo-edit-actions-left"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <button
              type="button"
              id="todo-edit-delete-btn"
              className="btn btn-danger-soft todo-btn-danger"
              style={{ display: s.isExistingTodo ? 'inline-flex' : 'none' }}
              disabled={busy}
              onClick={() => window.deleteTodoFromOverlay?.()}
              title={t('todo.deleteTooltip', 'Delete this todo')}
            >
              <span className="ui-icon-wrap">
                <TrashIcon size={14} />
              </span>{' '}
              <span>{t('todo.delete', 'Delete')}</span>
            </button>

            <button
              type="button"
              id="todo-edit-merge-btn"
              className="btn btn-secondary"
              style={{ display: s.isExistingTodo ? 'inline-flex' : 'none' }}
              disabled={busy}
              onClick={() => window.openTodoMergePanel?.()}
              data-i18n-title="todo.mergeButtonTooltip"
              title={t('todo.mergeButtonTooltip', 'Merge this task with another task')}
            >
              <span className="ui-icon-wrap">
                <MergeIcon size={14} />
              </span>{' '}
              <span data-i18n="todo.mergeButton">{t('todo.mergeButton', 'Merge')}</span>
            </button>
          </div>

          <div className="todo-edit-actions-right" data-react-todo-overlay-actions="true">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => window.requestCloseTodoOverlay?.()}
              data-i18n="todo.cancel"
              data-i18n-title="todo.cancelChangesTooltip"
              title={t('todo.cancelChangesTooltip', 'Cancel changes and close modal')}
            >
              {t('todo.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-save"
              disabled={busy}
              onClick={() => window.saveTodoFromOverlay?.()}
              data-i18n="todo.save"
              data-i18n-title="todo.saveTodoTooltip"
              title={t('todo.saveTodoTooltip', 'Save changes and close modal')}
            >
              {t('todo.save', 'Save')}
            </button>
          </div>
        </div>
      </div>
      </OverlayPanel>
    </TodoOverlayHost>
  );
}
