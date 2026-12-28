import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { PlannerInspectorAssocRow } from '../../types/secretary';
import { usePlannerInspectorState } from '../../store/plannerStore';
import {
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  LinkIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
  UsersIcon,
} from '../ui/Icons';

function InspectorAssocRow({ row }: { row: PlannerInspectorAssocRow }): React.ReactElement {
  const { t } = useI18n();
  const classes = ['planner-assoc-row'];
  if (row.dummy) classes.push('dummy');
  if (row.selected) classes.push('selected');

  const handleDblClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    (row.onDblClick || row.onClick)();
  };

  return (
    <div
      className={classes.join(' ')}
      onClick={() => row.onClick()}
      onDoubleClick={handleDblClick}
      title={row.rowTitle}
    >
      <div className="planner-assoc-row-main">
        <div className="planner-assoc-row-title">{row.title}</div>
        {row.subtitle ? <div className="planner-assoc-row-subtitle">{row.subtitle}</div> : null}
      </div>
      {row.onRemove ? (
        <button
          type="button"
          className="planner-assoc-row-remove"
          title={row.removeTitle || t('planner.removeToChange', 'Remove to change')}
          onClick={(e) => {
            e.stopPropagation();
            row.onRemove?.();
          }}
        >
          <CloseIcon size={11} />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Right sidebar Block Details inspector inside Planner (`#planner-right-sidebar-inspector`).
 */
export function PlannerInspector(): React.ReactElement {
  const state = usePlannerInspectorState();
  const { t } = useI18n();

  if (!state) {
    return (
      <div className="sidebar-empty">
        {t('planner.noEventSelected', 'Select a planned block to view details and related notes.')}
      </div>
    );
  }

  const hasRecurrence = Boolean(state.recurrenceId);

  return (
    <div className="planner-todo-section" style={{ gap: '0.6rem' }}>
      <div>
        <span
          className="planner-todo-card-badge"
          style={{ background: 'var(--accent)', color: 'var(--bg)' }}
        >
          {state.eventTypeLabel}
        </span>
      </div>
      <div className="planner-inspector-title">{state.title}</div>

      <div className="planner-inspector-meta">
        <div>
          <CalendarIcon size={12} /> <strong>{t('planner.date', 'Date')}:</strong> {state.date}
          {state.allDay && state.endDate && state.endDate !== state.date
            ? ` – ${state.endDate}`
            : ''}
        </div>
        <div>
          <ClockIcon size={12} />{' '}
          <strong>
            {state.allDay
              ? t('planner.allDayBadge', 'All day')
              : t('planner.startTime', 'Start Time')}
            :
          </strong>{' '}
          {state.allDay
            ? t('planner.allDayBadge', 'All day')
            : `${state.startTime || '??:??'} - ${state.endTime || '??:??'}`}
        </div>
        {state.collaborators.length > 0 ? (
          <div style={{ marginTop: '2px' }}>
            <UsersIcon size={12} />{' '}
            <strong>{t('planner.collaboratorsLabel', 'Collaborators')}:</strong>{' '}
            {state.collaborators.join(', ')}
          </div>
        ) : null}
      </div>

      <div
        className="planner-inspector-tags-compact"
        role="button"
        tabIndex={0}
        onClick={() => window.editPlannerEvent?.(state.eventId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            window.editPlannerEvent?.(state.eventId);
          }
        }}
        title={t('planner.clickToEditTags', 'Click to edit tags in block editor')}
      >
        {state.tags.length > 0 ? (
          state.tags.map((tag) => (
            <span key={tag} className="planner-tag-badge">
              #{tag}
            </span>
          ))
        ) : (
          <span className="planner-tag-badge-add">{t('planner.addTags', '+ Add tags')}</span>
        )}
      </div>

      {state.showPrepSection ? (
        <div className="planner-inspector-prep-section">
          <div className="planner-inspector-prep-header">
            <div className="planner-inspector-prep-title">
              <span>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <circle cx="12" cy="12" r="6" />
                  <circle cx="12" cy="12" r="2" />
                </svg>{' '}
                {t('planner.preparationSessions', 'Preparation Sessions')}
              </span>
              {state.prepRows.length > 0 ? (
                <span className="planner-prep-count-badge">{state.prepRows.length}</span>
              ) : null}
            </div>
            <button
              type="button"
              className="planner-inspector-prep-add-btn"
              onClick={() => window.schedulePrepForCall?.(state.eventId)}
              title={t('planner.createPreparationSession', 'Create preparation session')}
            >
              + {t('planner.schedulePrep', 'Schedule Prep')}
            </button>
          </div>
          <div className="planner-assoc-list">
            {state.prepRows.length === 0 ? (
              <div
                className="planner-prep-empty-cta"
                role="button"
                tabIndex={0}
                onClick={() => window.schedulePrepForCall?.(state.eventId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    window.schedulePrepForCall?.(state.eventId);
                  }
                }}
                title={t('planner.createPreparationSession', 'Create preparation session')}
              >
                <div className="planner-prep-empty-icon">
                  <ClockIcon size={22} />
                </div>
                <div className="planner-prep-empty-text">
                  <div className="planner-prep-empty-title">
                    {t('planner.noPrepScheduled', 'No preparation scheduled yet')}
                  </div>
                  <div className="planner-prep-empty-sub">
                    {t('planner.clickToSchedulePrep', 'Click to block dedicated prep time')}
                  </div>
                </div>
              </div>
            ) : (
              state.prepRows.map((row) => <InspectorAssocRow key={row.id} row={row} />)
            )}
          </div>
        </div>
      ) : null}

      {state.showNoteSection ? (
        <div className="planner-inspector-notes-section">
          <div className="planner-inspector-notes-label">
            {t('planner.linkedNote', 'Linked Note')}
          </div>
          <div className="planner-assoc-list">
            {state.noteRows.map((row) => (
              <InspectorAssocRow key={row.id} row={row} />
            ))}
          </div>
        </div>
      ) : null}

      {state.showTodoSection ? (
        <div className="planner-inspector-notes-section">
          <div className="planner-inspector-notes-label">
            {t('planner.associatedTasks', 'Associated Tasks')}
          </div>
          <div className="planner-assoc-list">
            {state.todoRows.map((row) => (
              <InspectorAssocRow key={row.id} row={row} />
            ))}
          </div>
        </div>
      ) : null}

      <div className="planner-inspector-btn-container">
        {state.canContinueWork ? (
          <button
            type="button"
            className="planner-inspector-action-btn primary full-width"
            onClick={() => window.openContinueWorkModal?.(state.eventId)}
            title={t('planner.continueWorkTooltip', 'Schedule a follow-up planned block for this event')}
          >
            <PlusIcon size={13} />{' '}
            {t('planner.continueWork', 'Continue work on this')}
          </button>
        ) : null}
        <button
          type="button"
          className="planner-inspector-action-btn secondary"
          onClick={() => window.editPlannerEvent?.(state.eventId)}
          title={
            hasRecurrence
              ? t('planner.editBlockTooltip', 'Edit only this scheduled session')
              : t('planner.editEventTooltip', 'Open the editor modal to modify details of this event')
          }
        >
          <EditIcon size={13} />{' '}
          {hasRecurrence
            ? t('planner.editBlock', 'Edit Block')
            : t('planner.editEvent', 'Edit Event')}
        </button>
        {state.recurrenceId ? (
          <button
            type="button"
            className="planner-inspector-action-btn secondary"
            onClick={() => window.openPlannerSeriesModal?.(state.recurrenceId!, state.eventId)}
            title={t('planner.editSeriesTooltip', 'Edit this recurring series across sessions')}
          >
            <RefreshIcon size={13} />{' '}
            {t('planner.editSeries', 'Edit Series...')}
          </button>
        ) : null}
        <button
          type="button"
          className="planner-inspector-action-btn secondary"
          style={{ color: '#dc2626', borderColor: '#fca5a5' }}
          onClick={() => {
            void window.deletePlannerEvent?.(state.eventId);
          }}
          title={t('planner.deleteEventTooltip', 'Permanently delete this planned event block')}
        >
          <TrashIcon size={13} />{' '}
          {t('planner.deleteEvent', 'Delete Event')}
        </button>
      </div>

      {state.recurrenceChain.length > 0 ? (
        <div className="planner-inspector-notes-section">
          <div
            className="planner-inspector-notes-label"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <span>
              <span className="planner-series-icon">
                <LinkIcon size={12} />
              </span>{' '}
              {t('planner.partOfSeries', 'Part of a series')} (
              {t('planner.seriesCount', 'Series ({count})', {
                count: state.recurrenceChain.length,
              })}
              )
            </span>
            {state.recurrenceId ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '2px 8px', fontSize: 'var(--font-size-caption)' }}
                onClick={() => window.openPlannerSeriesModal?.(state.recurrenceId!, state.eventId)}
                title={t('planner.editSeriesTooltip', 'Edit this recurring series across sessions')}
              >
                <RefreshIcon size={12} /> {t('planner.editSeries', 'Edit Series...')}
              </button>
            ) : null}
          </div>
          <div className="planner-continuation-chain">
            {state.recurrenceChain.map((chip) => (
              <div
                key={chip.id}
                role="button"
                tabIndex={0}
                className={`planner-continuation-chip${chip.active ? ' active' : ''}`}
                onClick={() => window.selectPlannerEventAndFocus?.(chip.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    window.selectPlannerEventAndFocus?.(chip.id);
                  }
                }}
                title={t('planner.focusContinuationTooltip', 'Focus this occurrence in the calendar')}
              >
                <span className="planner-continuation-chip-date">{chip.date}</span>
                <span className="planner-continuation-chip-time">
                  {chip.startTime} - {chip.endTime}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
