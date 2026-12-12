import React, { useCallback } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

const PENDING_CLOCK_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

const STATUS_ICON_SVG: Record<string, string> = {
  pending: PENDING_CLOCK_SVG,
  wip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/></svg>',
  done: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  wont_do:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
};

/**
 * Full React component for the Todo View/Edit Overlay (#todo-edit-overlay).
 * Uses one-time callback refs for attributes/displays mutated imperatively by
 * `js/app-todos-board.js` (e.g. `readOnly`, `style.display`, dynamic child lists)
 * so React re-renders (such as `i18n:change`) never clobber runtime state.
 */
export function TodoEditOverlay(): React.ReactElement {
  const { t } = useI18n();

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const initFlexColDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
    }
  }, []);

  const initReadOnly = useCallback((el: HTMLInputElement | null) => {
    if (el && !el.dataset.reactReadOnlyInit) {
      el.dataset.reactReadOnlyInit = '1';
      el.readOnly = true;
    }
  }, []);

  const initWorkstreamSelect = useCallback(
    (el: HTMLSelectElement | null) => {
      if (el && !el.dataset.reactSelectInit) {
        el.dataset.reactSelectInit = '1';
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = `-- ${t('todo.unassignedWorkstream', 'None / Unassigned')} --`;
        el.appendChild(opt);
      }
    },
    [t],
  );

  const initStatusIcon = useCallback((status: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactIconInit) {
        el.dataset.reactIconInit = '1';
        el.innerHTML = STATUS_ICON_SVG[status] || PENDING_CLOCK_SVG;
      }
    };
  }, []);

  const initTextOnce = useCallback((fallbackText: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactTextInit) {
        el.dataset.reactTextInit = '1';
        el.textContent = fallbackText;
      }
    };
  }, []);

  const optionalText = t('todo.optional', '(optional)');

  return (
    <PortalSlot targetId="todo-edit-overlay" clearOnMount>
      <div
        className="overlay-panel todo-overlay-panel"
        data-react-todo-overlay="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="overlay-header todo-modal-header todo-dark-header">
          <div className="todo-modal-title-group" style={{ flex: 1, marginRight: '12px' }}>
            <input
              id="todo-edit-title"
              name="todo-edit-title"
              ref={initReadOnly}
              type="text"
              className="todo-modal-title-input"
              placeholder={t('todo.todoTitlePlaceholder', 'Task title...')}
              title={t('todo.clickToTypeTitle', 'Type the task title')}
              onDoubleClick={() => window.enableTodoModalTitleEdit?.()}
              onBlur={() => window.finishTodoModalTitleEdit?.()}
            />
            <button
              type="button"
              id="todo-edit-title-btn"
              className="todo-modal-title-edit-btn"
              onClick={() => window.enableTodoModalTitleEdit?.()}
              data-i18n-title="todo.editTodo"
              title={t('todo.editTodo', 'Edit task title')}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            </button>
            <span id="todo-overlay-indicator" className="save-indicator" />
          </div>
          <button
            type="button"
            className="overlay-close-btn"
            onClick={() => window.requestCloseTodoOverlay?.()}
            title={t('todo.closeOverlay', 'Close overlay')}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div id="todo-edit-body" className="todo-edit-body" ref={initFlexColDisplay}>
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
                  defaultValue="Q2"
                  title={t('todo.choosePriorityTooltip', 'Choose Eisenhower Quadrant')}
                  onChange={(e) => window.onTodoModalQuadrantChanged?.(e.currentTarget.value)}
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
                  onClick={() => window.openSingleTodoMatrixPicker?.()}
                  data-i18n-title="todo.applyPositionTooltip"
                  title={t(
                    'todo.applyPositionTooltip',
                    'Position this task directly in the 2D Eisenhower matrix',
                  )}
                >
                  <span className="ui-icon-wrap">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  </span>{' '}
                  <span data-i18n="todo.interactiveMatrixPicker">
                    {t('todo.interactiveMatrixPicker', 'Interactive Matrix')}
                  </span>
                </button>
              </div>
            </div>

            {/* Owner & Requested by (childless imperative tag pickers) */}
            <div className="todo-edit-field">
              <div className="todo-edit-label">
                {t('todo.owner', 'Owner')}{' '}
                <span className="todo-field-hint">{optionalText}</span>
              </div>
              <div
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
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </span>
                <span
                  id="todo-due-display-text"
                  ref={initTextOnce(t('todo.notSet', 'Not set'))}
                  className="todo-due-text"
                />
                <input
                  id="todo-edit-due-date"
                  name="todo-edit-due-date"
                  type="date"
                  className="todo-hidden-date-input"
                  title={t('todo.dueDateTooltip', 'Click to choose a due date')}
                  onChange={(e) => window.onTodoDueDateChanged?.(e.currentTarget.value)}
                />
                <button
                  type="button"
                  id="todo-due-clear-btn"
                  ref={initHiddenDisplay}
                  className="todo-due-clear-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    window.clearTodoDueDate?.();
                  }}
                  data-i18n-title="todo.clearDueDateTooltip"
                  title={t('todo.clearDueDateTooltip', 'Clear due date')}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="todo-edit-field">
              <label className="todo-edit-label" htmlFor="todo-edit-status" data-i18n="todo.status">
                {t('todo.status', 'Execution Status')}
              </label>
              <div
                className="todo-status-combo"
                id="todo-status-combo"
                data-status="pending"
                onMouseEnter={() => window.openTodoStatusCombo?.()}
                onMouseLeave={() => window.closeTodoStatusCombo?.()}
              >
                <select
                  id="todo-edit-status"
                  name="todo-edit-status"
                  ref={initHiddenDisplay}
                  className="todo-edit-input todo-status-select"
                  data-status="pending"
                  defaultValue="pending"
                  onChange={(e) => window.setTodoModalStatus?.(e.currentTarget.value)}
                  data-i18n-title="todo.statusPendingTooltip"
                  title={t('todo.statusPendingTooltip', 'Mark task status as pending')}
                >
                  <option value="pending" data-i18n="todo.statusPending">
                    {t('todo.statusPending', 'Pending')}
                  </option>
                  <option value="wip" data-i18n="todo.statusInProgress">
                    {t('todo.statusInProgress', 'In Progress')}
                  </option>
                  <option value="done" data-i18n="todo.statusDone">
                    {t('todo.statusDone', 'Done')}
                  </option>
                  <option value="wont_do" data-i18n="todo.statusWontDo">
                    {t('todo.statusWontDo', "Won't Do")}
                  </option>
                </select>
                <button
                  type="button"
                  id="todo-status-combo-trigger"
                  className="todo-edit-input todo-status-combo-trigger"
                  onClick={(e) => window.toggleTodoStatusCombo?.(e.nativeEvent)}
                  aria-haspopup="listbox"
                  aria-expanded="false"
                  data-i18n-title="todo.statusPendingTooltip"
                  title={t('todo.statusPendingTooltip', 'Mark task status as pending')}
                >
                  <span
                    className="todo-status-combo-icon"
                    id="todo-status-combo-icon"
                    ref={initStatusIcon('pending')}
                    aria-hidden="true"
                  />
                  <span
                    className="todo-status-combo-label"
                    id="todo-status-combo-label"
                    ref={initTextOnce(t('todo.statusPending', 'Pending'))}
                    data-i18n="todo.statusPending"
                  />
                  <span className="todo-status-combo-chevron" aria-hidden="true">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </span>
                </button>
                <div className="todo-status-combo-menu" id="todo-status-combo-menu" role="listbox">
                  <button
                    type="button"
                    className="todo-status-combo-option active"
                    data-status="pending"
                    role="option"
                    onClick={() => window.selectTodoModalStatus?.('pending')}
                    data-i18n-title="todo.statusPendingTooltip"
                    title={t('todo.statusPendingTooltip', 'Mark task status as pending')}
                  >
                    <span
                      className="todo-status-combo-icon"
                      ref={initStatusIcon('pending')}
                      aria-hidden="true"
                    />
                    <span data-i18n="todo.statusPending">{t('todo.statusPending', 'Pending')}</span>
                  </button>
                  <button
                    type="button"
                    className="todo-status-combo-option"
                    data-status="wip"
                    role="option"
                    onClick={() => window.selectTodoModalStatus?.('wip')}
                    data-i18n-title="todo.statusWipTooltip"
                    title={t('todo.statusWipTooltip', 'Mark task as in progress')}
                  >
                    <span
                      className="todo-status-combo-icon"
                      ref={initStatusIcon('wip')}
                      aria-hidden="true"
                    />
                    <span data-i18n="todo.statusInProgress">
                      {t('todo.statusInProgress', 'In Progress')}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="todo-status-combo-option"
                    data-status="done"
                    role="option"
                    onClick={() => window.selectTodoModalStatus?.('done')}
                    data-i18n-title="todo.statusDoneTooltip"
                    title={t('todo.statusDoneTooltip', 'Mark task as completed')}
                  >
                    <span
                      className="todo-status-combo-icon"
                      ref={initStatusIcon('done')}
                      aria-hidden="true"
                    />
                    <span data-i18n="todo.statusDone">{t('todo.statusDone', 'Done')}</span>
                  </button>
                  <button
                    type="button"
                    className="todo-status-combo-option"
                    data-status="wont_do"
                    role="option"
                    onClick={() => window.selectTodoModalStatus?.('wont_do')}
                    data-i18n-title="todo.statusWontDoTooltip"
                    title={t('todo.statusWontDoTooltip', "Mark task as won't do")}
                  >
                    <span
                      className="todo-status-combo-icon"
                      ref={initStatusIcon('wont_do')}
                      aria-hidden="true"
                    />
                    <span data-i18n="todo.statusWontDo">{t('todo.statusWontDo', "Won't Do")}</span>
                  </button>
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
                  ref={initWorkstreamSelect}
                  className="todo-edit-input"
                  title={t('todo.workstreamTooltip', 'Associate this task with a workstream')}
                />
              </div>
              <textarea
                id="todo-edit-context"
                name="todo-edit-context"
                rows={4}
                className="todo-edit-textarea"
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
                  <span id="todo-edit-checklist-badge" className="todo-field-hint" />
                </label>
              </div>
              <div
                id="todo-edit-checklist-items"
                style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}
              />
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  id="todo-edit-new-checklist-input"
                  name="todo-edit-new-checklist-input"
                  type="text"
                  className="todo-edit-input"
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
                borderRadius: '8px',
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
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    id="todo-edit-recurrence-enabled"
                    name="todo-edit-recurrence-enabled"
                    type="checkbox"
                    title={t('todo.recurrenceEnabled', 'Enable recurrence for this task')}
                    onChange={(e) => window.onTodoRecurrenceToggle?.(e.currentTarget.checked)}
                  />
                  <span data-i18n="todo.recurrenceEnabled">
                    {t('todo.recurrenceEnabled', 'Recurring Task')}
                  </span>
                </label>
                <div
                  id="todo-edit-recurrence-controls"
                  ref={initHiddenDisplay}
                  style={{ alignItems: 'center', gap: '8px' }}
                >
                  <span
                    style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}
                    data-i18n="todo.recurrenceRepeatEvery"
                  >
                    {t('todo.recurrenceRepeatEvery', 'Repeat:')}
                  </span>
                  <select
                    id="todo-edit-recurrence-freq"
                    name="todo-edit-recurrence-freq"
                    className="todo-edit-input"
                    defaultValue="weekly"
                    style={{ width: 'auto', padding: '2px 8px', fontSize: '0.82rem' }}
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
                borderRadius: '8px',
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
                  <span className="ui-icon-wrap" style={{ color: 'var(--accent)' }}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </span>
                  <span data-i18n="todo.delegatedUpdatesSectionTitle">
                    {t('todo.delegatedUpdatesSectionTitle', 'Delegation Tracking & Dated Updates')}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem' }}>
                  <label
                    htmlFor="todo-edit-delegated-date"
                    style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                    data-i18n="todo.delegatedDateLabel"
                  >
                    {t('todo.delegatedDateLabel', 'Delegated:')}
                  </label>
                  <input
                    id="todo-edit-delegated-date"
                    name="todo-edit-delegated-date"
                    type="date"
                    className="todo-edit-input"
                    style={{ width: 'auto', padding: '2px 6px', fontSize: '0.78rem' }}
                    title={t('todo.delegatedDateTooltip', 'Date when this task was delegated')}
                    onChange={(e) => window.onTodoDelegatedDateChanged?.(e.currentTarget.value)}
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
              />
              <div
                className="todo-edit-new-update-form"
                style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}
              >
                <input
                  id="todo-edit-update-date"
                  name="todo-edit-update-date"
                  type="date"
                  className="todo-edit-input"
                  style={{ width: '130px', fontSize: '0.8rem', padding: '3px 6px' }}
                  title={t('todo.updateDateTooltip', 'Update date')}
                />
                <select
                  id="todo-edit-update-type"
                  name="todo-edit-update-type"
                  className="todo-edit-input"
                  defaultValue="general_update"
                  style={{ width: '150px', fontSize: '0.8rem', padding: '3px 6px' }}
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
                  style={{ flex: 1, minWidth: '160px', fontSize: '0.8rem', padding: '3px 8px' }}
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
              />
              <div style={{ position: 'relative' }}>
                <input
                  id="todo-edit-assoc-notes-search"
                  name="todo-edit-assoc-notes-search"
                  type="text"
                  className="todo-edit-input"
                  placeholder={t('planner.searchNotePlaceholder', 'Search a note to associate...')}
                  autoComplete="off"
                  title={t('workstream.associatedNotes', 'Search a note to associate with this task')}
                  onFocus={() => window.showTodoAssocNotesDropdown?.()}
                  onInput={() => window.filterTodoAssocNotes?.()}
                />
                <div
                  id="todo-edit-assoc-notes-list"
                  ref={initHiddenDisplay}
                  className="planner-dropdown-list"
                  style={{
                    position: 'absolute',
                    zIndex: 10,
                    left: 0,
                    right: 0,
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                />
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
              />
              <div style={{ position: 'relative' }}>
                <input
                  id="todo-edit-depends-search"
                  name="todo-edit-depends-search"
                  type="text"
                  className="todo-edit-input"
                  placeholder={t('todo.searchPlaceholder', 'Search prerequisite tasks...')}
                  autoComplete="off"
                  title={t(
                    'todo.blockedBadgeTitle',
                    'Select prerequisite tasks that must be completed before this task',
                  )}
                  onFocus={() => window.showTodoDependsDropdown?.()}
                  onInput={() => window.filterTodoDepends?.()}
                  onKeyDown={(e) => window.handleTodoDependsSearchKeydown?.(e.nativeEvent)}
                />
                <div
                  id="todo-edit-depends-list"
                  ref={initHiddenDisplay}
                  className="planner-dropdown-list secretary-scrollbar"
                  style={{
                    position: 'absolute',
                    zIndex: 10,
                    left: 0,
                    right: 0,
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Inline Merge / Fusion Panel */}
          <div
            id="todo-edit-merge-panel"
            ref={initHiddenDisplay}
            className="todo-merge-panel"
            style={{
              marginTop: '10px',
              padding: '12px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--accent)',
              borderRadius: '8px',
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
                  color: 'var(--accent)',
                  fontSize: '0.92rem',
                }}
              >
                <span className="ui-icon-wrap">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 3h5v5" />
                    <path d="M8 3H3v5" />
                    <path d="M12 21v-8" />
                    <path d="m9 16 3 3 3-3" />
                    <path d="M4 8l5 5" />
                    <path d="M20 8l-5 5" />
                  </svg>
                </span>
                <span data-i18n="todo.mergeModalTitle">{t('todo.mergeModalTitle', 'Merge Tasks')}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.closeTodoMergePanel?.()}
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Cancel merge')}
                data-i18n="todo.mergeCancelBtn"
              >
                {t('todo.mergeCancelBtn', 'Cancel')}
              </button>
            </div>
            <p
              style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 8px 0' }}
              data-i18n="todo.mergeModalDesc"
            >
              {t(
                'todo.mergeModalDesc',
                'Select a task to merge into this one. Checklists, descriptions, linked notes, and dependencies will be combined.',
              )}
            </p>
            <div style={{ position: 'relative', marginBottom: '8px' }}>
              <input
                id="todo-edit-merge-search"
                name="todo-edit-merge-search"
                type="text"
                className="todo-edit-input"
                placeholder={t('todo.mergeSearchPlaceholder', 'Search a task to merge...')}
                data-i18n-placeholder="todo.mergeSearchPlaceholder"
                autoComplete="off"
                title={t('todo.mergeSearchPlaceholder', 'Type to search tasks for fusion')}
                onInput={(e) => window.filterTodoMergeCandidates?.(e.currentTarget.value)}
              />
              <div
                id="todo-edit-merge-candidates-list"
                className="planner-dropdown-list secretary-scrollbar"
                style={{ maxHeight: '160px', overflowY: 'auto', marginTop: '4px' }}
              />
            </div>
            <div
              id="todo-edit-merge-preview"
              ref={initHiddenDisplay}
              style={{
                background: 'var(--card-bg)',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--card-border)',
                fontSize: '0.82rem',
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
                style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}
              />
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
                ref={initHiddenDisplay}
                type="button"
                id="todo-edit-delete-btn"
                className="btn btn-danger-soft todo-btn-danger"
                onClick={() => window.deleteTodoFromOverlay?.()}
                title={t('todo.deleteTooltip', 'Delete this todo')}
              >
                <span className="ui-icon-wrap">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                </span>{' '}
                <span>{t('todo.delete', 'Delete')}</span>
              </button>

              <button
                type="button"
                id="todo-edit-merge-btn"
                className="btn btn-secondary"
                onClick={() => window.openTodoMergePanel?.()}
                data-i18n-title="todo.mergeButtonTooltip"
                title={t('todo.mergeButtonTooltip', 'Merge this task with another task')}
              >
                <span className="ui-icon-wrap">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 3h5v5" />
                    <path d="M8 3H3v5" />
                    <path d="M12 21v-8" />
                    <path d="m9 16 3 3 3-3" />
                    <path d="M4 8l5 5" />
                    <path d="M20 8l-5 5" />
                  </svg>
                </span>{' '}
                <span data-i18n="todo.mergeButton">{t('todo.mergeButton', 'Merge')}</span>
              </button>
            </div>

            <div className="todo-edit-actions-right" data-react-todo-overlay-actions="true">
              <button
                type="button"
                className="btn btn-secondary"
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
      </div>
    </PortalSlot>
  );
}
