import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  clearHighlightedDecisionInStore,
  useHighlightedDecision,
} from '../../store/collabStore';
import type { CollabRegisterDecisionItem } from '../../types/secretary';
import {
  BarChartIcon,
  BriefcaseIcon,
  CalendarIcon,
  CheckIcon,
  ChecklistIcon,
  ClockIcon,
  CopyIcon,
  EditIcon,
  LinkIcon,
  RotateCcwIcon,
  TrashIcon,
} from '../ui/Icons';

export interface DecisionViewCommonProps {
  decisions: CollabRegisterDecisionItem[];
  onEditDecision: (rawDecision: unknown) => void;
}

export interface DecisionCardsViewProps extends DecisionViewCommonProps {
  onValidateDecision: (decIdOrText: string) => void;
  onCreateTodoFromDecision: (decText: string) => void;
  onCopyDecisionLink: (decIdOrText: string) => void;
  onDeleteDecision: (rawDecision: unknown) => void;
  onOpenNote: (notePath: string) => void;
}

export interface DecisionCompactViewProps extends DecisionViewCommonProps {
  onCopyDecisionText: (decText: string) => void;
}

export interface DecisionKanbanViewProps extends DecisionViewCommonProps {
  onPersistKanbanStatus: (rawDecision: unknown, decIdOrText: string, newStatus: string) => void;
  onOpenNote: (notePath: string) => void;
}

export interface DecisionAnalyticsViewProps {
  rawDecisions: CollabRegisterDecisionItem[];
}

function EmptyDecisionsState({
  message,
}: {
  message: string;
}): React.ReactElement {
  return (
    <div
      style={{
        color: 'var(--text-muted)',
        fontStyle: 'italic',
        fontSize: 'var(--font-size-ui)',
        padding: '3rem 1rem',
        textAlign: 'center',
        background: 'rgba(255,255,255,0.02)',
        borderRadius: 'var(--radius-md)',
        border: '1px dashed var(--card-border)',
        minHeight: '460px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {message}
    </div>
  );
}

function StatusPill({
  status,
  t,
}: {
  status: string;
  t: (key: string, fallback?: string) => string;
}): React.ReactElement {
  const isProposed = status === 'proposed';
  const isSuperseded = status === 'superseded';
  const cls = isProposed
    ? 'pill-decision pill-decision-proposed'
    : isSuperseded
      ? 'pill-decision pill-decision-superseded'
      : 'pill-decision pill-decision-active';

  return (
    <span
      className={cls}
      style={{
        margin: 0,
        fontSize: 'var(--font-size-caption)',
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 'var(--radius-sm)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
      }}
    >
      {isProposed ? (
        <>
          <ClockIcon size={12} />
          <span>{t('team.statusProposed', 'Proposed')}</span>
        </>
      ) : isSuperseded ? (
        <>
          <RotateCcwIcon size={12} />
          <span>{t('team.statusSuperseded', 'Superseded')}</span>
        </>
      ) : (
        <>
          <CheckIcon size={12} />
          <span>{t('team.statusActive', 'Active')}</span>
        </>
      )}
    </span>
  );
}

export function DecisionCardsView({
  decisions,
  onEditDecision,
  onValidateDecision,
  onCreateTodoFromDecision,
  onCopyDecisionLink,
  onDeleteDecision,
  onOpenNote,
}: DecisionCardsViewProps): React.ReactElement {
  const { t } = useI18n();
  const highlightedDecision = useHighlightedDecision();
  const highlightedCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!highlightedDecision) return;
    highlightedCardRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    const timer = window.setTimeout(() => {
      clearHighlightedDecisionInStore(highlightedDecision.id);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [highlightedDecision]);

  if (decisions.length === 0) {
    return (
      <EmptyDecisionsState
        message={t('team.noDecisionsProject', 'No decisions match your criteria.')}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', minHeight: '460px' }}>
      {decisions.map((d, idx) => {
        const isHighlighted = Boolean(
          highlightedDecision &&
            (d.id === highlightedDecision.id || (d.text || '').includes(highlightedDecision.id)),
        );
        const cardStyle: React.CSSProperties = {
          borderRadius: 'var(--radius-lg)',
          padding: '1rem 1.1rem',
          transition: 'all 0.2s cubic-bezier(0.16,1,0.3,1)',
          position: 'relative',
          borderLeft:
            d.status === 'proposed'
              ? '4px solid #f59e0b'
              : d.status === 'superseded'
                ? '4px solid var(--text-muted)'
                : '4px solid #10b981',
          background:
            d.status === 'proposed'
              ? 'color-mix(in srgb, #f59e0b 8%, var(--card-bg))'
              : d.status === 'superseded'
                ? 'var(--card-bg-alt)'
                : 'var(--card-bg)',
          opacity: d.status === 'superseded' ? 0.75 : 1,
        };

        const takenSources =
          d.takenNotes && d.takenNotes.length > 0
            ? d.takenNotes
            : d.noteTitle && d.notePath
              ? [{ noteTitle: d.noteTitle, notePath: d.notePath }]
              : [];

        return (
          <div
            key={`${d.id || idx}-${d.text}`}
            id={d.id ? `dec-card-${d.id}` : undefined}
            ref={isHighlighted ? highlightedCardRef : undefined}
            data-dec-text={d.text}
            className={`collab-item-card decision-card-modern${
              d.status === 'proposed' ? ' decision-card-proposed' : ''
            }${isHighlighted ? ' decision-card-highlight-pulse' : ''}`}
            role="article"
            tabIndex={0}
            style={cardStyle}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onEditDecision(d.rawDecision);
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  flexWrap: 'wrap',
                }}
              >
                <StatusPill status={d.status} t={t} />

                {d.authority === 'manager' ? (
                  <span
                    className="pill-authority-manager"
                    title={t(
                      'team.authorityManagerTooltip',
                      'Decision validated by management',
                    )}
                    style={{
                      fontSize: 'var(--font-size-caption)',
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-sm)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <BriefcaseIcon size={12} />
                    <span>{t('team.managerBadge', 'Manager')}</span>
                  </span>
                ) : null}

                {d.impact === 'high' ? (
                  <span
                    className="pill-impact-high"
                    style={{
                      fontSize: 'var(--font-size-caption)',
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-sm)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: '#ef4444',
                      }}
                    />
                    <span>{t('team.impactHigh', 'High Impact')}</span>
                  </span>
                ) : null}
              </div>

              <div
                className="decision-card-actions"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                {d.status === 'proposed' ? (
                  <button
                    type="button"
                    className="decision-action-btn"
                    title={t(
                      'team.validateDecisionTooltip',
                      'Validate and promote decision to active',
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      onValidateDecision(d.id || d.text);
                    }}
                  >
                    <CheckIcon size={13} />
                    <span>{t('team.validateDecision', 'Validate')}</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  className="decision-action-btn"
                  title={t('team.editDecisionTitle', 'Edit this decision')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditDecision(d.rawDecision);
                  }}
                >
                  <EditIcon size={13} />
                  <span>{t('common.edit', 'Edit')}</span>
                </button>

                <button
                  type="button"
                  className="decision-action-btn"
                  title={t(
                    'team.createTodoFromDecisionTooltip',
                    'Create a task from this decision',
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateTodoFromDecision(d.text);
                  }}
                >
                  <ChecklistIcon size={13} />
                  <span>{t('team.createTodo', 'Task')}</span>
                </button>

                <button
                  type="button"
                  className="decision-action-btn"
                  title={t('team.copyLinkTooltip', 'Copy direct link to this decision')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopyDecisionLink(d.id || d.text);
                  }}
                >
                  <LinkIcon size={13} />
                  <span>{t('team.copyLink', 'Link')}</span>
                </button>

                <button
                  type="button"
                  className="decision-action-btn decision-action-btn--danger"
                  title={t('team.deleteDecisionTooltip', 'Delete this decision')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteDecision(d.rawDecision);
                  }}
                >
                  <TrashIcon size={13} />
                  <span>{t('common.delete', 'Delete')}</span>
                </button>

                <span
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    fontWeight: 600,
                    marginLeft: '0.3rem',
                  }}
                >
                  {d.date || ''}
                </span>
              </div>
            </div>

            <div
              style={{
                fontSize: 'var(--font-size-body)',
                fontWeight: 600,
                color: 'var(--text)',
                marginTop: '0.45rem',
                lineHeight: 1.45,
                textDecoration: d.status === 'superseded' ? 'line-through' : undefined,
              }}
            >
              {d.text}
            </div>

            {d.noteTitle && takenSources.length > 0 ? (
              <div
                style={{
                  fontSize: 'var(--font-size-small)',
                  color: 'var(--text-muted)',
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.3rem',
                }}
              >
                <span>{t('team.takenDuringMeeting', 'Recorded during:')}</span>
                {takenSources.map((note, noteIdx) => (
                  <React.Fragment key={`${note.notePath}-${noteIdx}`}>
                    {noteIdx > 0 ? <span>,</span> : null}
                    <button
                      type="button"
                      title={t('editor.openNoteTitleTooltip', `Open note ${note.noteTitle || ''}`, {
                        title: note.noteTitle || '',
                      })}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenNote(note.notePath);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        color: 'var(--accent-text)',
                        fontWeight: 500,
                        fontSize: 'inherit',
                        fontFamily: 'inherit',
                      }}
                    >
                      {note.noteTitle || t('common.note', 'Note')}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function DecisionCompactView({
  decisions,
  onEditDecision,
  onCopyDecisionText,
}: DecisionCompactViewProps): React.ReactElement {
  const { t } = useI18n();

  if (decisions.length === 0) {
    return (
      <EmptyDecisionsState
        message={t('team.noDecisionsProject', 'No decisions match your criteria.')}
      />
    );
  }

  return (
    <table
      className="decision-compact-table"
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: 'var(--font-size-ui)',
        minHeight: '460px',
      }}
    >
      <thead>
        <tr
          style={{
            borderBottom: '2px solid var(--card-border)',
            textAlign: 'left',
            color: 'var(--text-muted)',
          }}
        >
          <th style={{ padding: '8px' }}>{t('common.status', 'Status')}</th>
          <th style={{ padding: '8px' }}>{t('team.tabDecisions', 'Decision')}</th>
          <th style={{ padding: '8px' }}>{t('team.authority', 'Authority')}</th>
          <th style={{ padding: '8px' }}>{t('planner.date', 'Date')}</th>
          <th style={{ padding: '8px' }}>{t('team.actions', 'Actions')}</th>
        </tr>
      </thead>
      <tbody>
        {decisions.map((d, idx) => (
          <tr
            key={`${d.id || idx}-${d.text}`}
            className="decision-compact-row"
            title={t('team.dblClickToEditDecision', 'Double-click to edit decision')}
            style={{
              borderBottom: '1px solid var(--card-border)',
              cursor: 'pointer',
              transition: 'background 0.15s ease',
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onEditDecision(d.rawDecision);
            }}
          >
            <td style={{ padding: '8px' }}>
              <StatusPill status={d.status} t={t} />
            </td>
            <td
              style={{
                padding: '8px',
                fontWeight: 600,
                color: 'var(--text)',
                textDecoration: d.status === 'superseded' ? 'line-through' : undefined,
              }}
            >
              {d.text}
            </td>
            <td style={{ padding: '8px' }}>
              {d.authority === 'manager' ? (
                <span
                  className="pill-authority-manager"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    padding: '2px 6px',
                    borderRadius: 'var(--radius-xs)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  <BriefcaseIcon size={11} />
                  <span>{t('team.managerBadge', 'Manager')}</span>
                </span>
              ) : (
                t('team.teamRole', 'Team')
              )}
            </td>
            <td style={{ padding: '8px', color: 'var(--text-muted)', fontSize: 'var(--font-size-small)' }}>
              {d.date || ''}
            </td>
            <td style={{ padding: '8px' }}>
              <button
                type="button"
                className="topbar-srch-btn"
                title={t('team.copy', 'Copy decision text')}
                style={{ padding: '2px 5px', fontSize: 'var(--font-size-micro)' }}
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyDecisionText(d.text);
                }}
              >
                <CopyIcon size={12} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DecisionTimelineView({
  decisions,
  onEditDecision,
}: DecisionViewCommonProps): React.ReactElement {
  const { t } = useI18n();

  if (decisions.length === 0) {
    return (
      <EmptyDecisionsState
        message={t('team.noDecisionsProject', 'No decisions match your criteria.')}
      />
    );
  }

  return (
    <div
      className="decision-timeline-container"
      style={{
        position: 'relative',
        paddingLeft: '2rem',
        borderLeft: '2px solid var(--card-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.2rem',
        marginTop: '0.5rem',
      }}
    >
      {decisions.map((d, idx) => {
        const dotColor =
          d.status === 'proposed'
            ? '#f59e0b'
            : d.status === 'superseded'
              ? 'var(--text-muted)'
              : '#10b981';
        return (
          <div
            key={`${d.id || idx}-${d.text}`}
            className="decision-timeline-node"
            title={t('team.dblClickToEditDecision', 'Double-click to edit decision')}
            style={{
              position: 'relative',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              padding: '0.85rem 1rem',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, border-color 0.15s ease',
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onEditDecision(d.rawDecision);
            }}
          >
            <div
              className="timeline-node-dot"
              style={{
                position: 'absolute',
                left: '-2.45rem',
                top: '1.1rem',
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                background: dotColor,
                border: '2px solid var(--card-bg)',
              }}
            />
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                  marginBottom: '0.25rem',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <CalendarIcon size={12} />
                  <span>{d.date || 'N/A'}</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  {d.authority === 'manager' ? (
                    <>
                      <BriefcaseIcon size={12} />
                      <span>{t('team.managerBadge', 'Manager')}</span>
                    </>
                  ) : (
                    t('team.teamRole', 'Team')
                  )}
                </span>
              </div>
              <div
                style={{
                  fontSize: 'var(--font-size-ui)',
                  fontWeight: 600,
                  color: 'var(--text)',
                  textDecoration: d.status === 'superseded' ? 'line-through' : undefined,
                }}
              >
                {d.text}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DecisionKanbanView({
  decisions,
  onEditDecision,
  onPersistKanbanStatus,
  onOpenNote,
}: DecisionKanbanViewProps): React.ReactElement {
  const { t } = useI18n();
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  const columns = [
    {
      key: 'proposed',
      label: t('team.statusProposed', 'Proposed'),
      icon: <ClockIcon size={13} />,
      items: decisions.filter((d) => d.status === 'proposed'),
      color: 'var(--color-warning-text)',
    },
    {
      key: 'active',
      label: t('team.statusActive', 'Active'),
      icon: <CheckIcon size={13} />,
      items: decisions.filter((d) => d.status === 'active'),
      color: 'var(--color-success-text)',
    },
    {
      key: 'superseded',
      label: t('team.statusSuperseded', 'Superseded'),
      icon: <RotateCcwIcon size={13} />,
      items: decisions.filter((d) => d.status === 'superseded'),
      color: 'var(--text-muted)',
    },
  ];

  return (
    <div
      className="decision-kanban-board"
      style={{
        display: 'flex',
        gap: '1rem',
        overflowX: 'auto',
        paddingBottom: '0.5rem',
        width: '100%',
        height: '100%',
        minHeight: 0,
      }}
    >
      {columns.map((col) => (
        <div
          key={col.key}
          className={`decision-kanban-column${dragOverCol === col.key ? ' drag-over' : ''}`}
          style={{
            flex: 1,
            minWidth: '260px',
            background: 'rgba(0,0,0,0.12)',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem',
            border: '1px solid var(--card-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            transition: 'all 0.2s ease',
          }}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--card-border)',
              paddingBottom: '0.4rem',
              flexShrink: 0,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              {col.icon}
              <span>{col.label}</span>
            </span>
            <span
              style={{
                fontSize: 'var(--font-size-caption)',
                opacity: 0.8,
                background: 'rgba(255,255,255,0.1)',
                padding: '1px 6px',
                borderRadius: 'var(--radius-md)',
              }}
            >
              {col.items.length}
            </span>
          </div>

          <div
            className="decision-kanban-dropzone"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
              flex: 1,
              overflowY: 'auto',
              minHeight: '100px',
              padding: '2px',
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
              if (dragOverCol !== col.key) setDragOverCol(col.key);
            }}
            onDragLeave={(e) => {
              const related = e.relatedTarget as Node | null;
              if (!related || !e.currentTarget.contains(related)) {
                setDragOverCol((prev) => (prev === col.key ? null : prev));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverCol(null);
              const decIdOrText =
                e.dataTransfer?.getData('text/plain') || draggingKey || '';
              if (decIdOrText) {
                const found = decisions.find(
                  (item) => (item.id && item.id === decIdOrText) || item.text === decIdOrText,
                );
                onPersistKanbanStatus(found?.rawDecision ?? found ?? null, decIdOrText, col.key);
              }
              setDraggingKey(null);
            }}
          >
            {col.items.length === 0 ? (
              <div
                style={{
                  fontSize: 'var(--font-size-small)',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                  padding: '1.5rem 0',
                  textAlign: 'center',
                }}
              >
                {t('team.noDecisionsProject', 'No decisions')}
              </div>
            ) : (
              col.items.map((d, idx) => {
                const dragKey = d.id || d.text;
                const isDragging = draggingKey === dragKey;
                return (
                  <div
                    key={`${d.id || idx}-${d.text}`}
                    className="decision-kanban-card"
                    draggable
                    title={t(
                      'team.dragToChangeStatus',
                      'Drag and drop to change status, double-click to edit',
                    )}
                    style={{
                      background: 'var(--card-bg)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem',
                      borderLeft: `4px solid ${col.color}`,
                      fontSize: 'var(--font-size-ui)',
                      fontWeight: 600,
                      color: 'var(--text)',
                      cursor: 'grab',
                      textDecoration: d.status === 'superseded' ? 'line-through' : undefined,
                      opacity: isDragging ? 0.4 : d.status === 'superseded' ? 0.8 : 1,
                    }}
                    onDragStart={(e) => {
                      if (e.dataTransfer) {
                        e.dataTransfer.setData('text/plain', dragKey);
                        e.dataTransfer.effectAllowed = 'move';
                      }
                      setDraggingKey(dragKey);
                    }}
                    onDragEnd={() => {
                      setDraggingKey(null);
                      setDragOverCol(null);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onEditDecision(d.rawDecision);
                    }}
                  >
                    <div>{d.text}</div>
                    <div
                      style={{
                        fontSize: 'var(--font-size-caption)',
                        color: 'var(--text-muted)',
                        marginTop: '0.35rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '4px',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <CalendarIcon size={11} />
                        <span>{d.date || ''}</span>
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {d.impact === 'high' ? (
                          <span
                            className="pill-impact-high"
                            style={{
                              fontSize: 'var(--font-size-micro)',
                              padding: '1px 5px',
                              borderRadius: 'var(--radius-xs)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                            }}
                          >
                            <span
                              style={{
                                width: '5px',
                                height: '5px',
                                borderRadius: '50%',
                                background: '#ef4444',
                              }}
                            />
                            <span>{t('team.impactHigh', 'High')}</span>
                          </span>
                        ) : null}

                        {d.authority === 'manager' ? (
                          <span
                            className="pill-authority-manager"
                            style={{
                              fontSize: 'var(--font-size-micro)',
                              padding: '1px 5px',
                              borderRadius: 'var(--radius-xs)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                            }}
                          >
                            <BriefcaseIcon size={11} />
                            <span>{t('team.managerBadge', 'Manager')}</span>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {d.noteTitle && d.notePath ? (
                      <div style={{ fontSize: 'var(--font-size-caption)', marginTop: '0.3rem' }}>
                        <button
                          type="button"
                          title={t(
                            'editor.openNoteTitleTooltip',
                            `Open note ${d.noteTitle}`,
                            { title: d.noteTitle },
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenNote(d.notePath!);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: 'var(--accent-text)',
                            fontWeight: 500,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: 'inherit',
                            fontFamily: 'inherit',
                          }}
                        >
                          <LinkIcon size={12} />
                          <span>{d.noteTitle}</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DecisionAnalyticsView({
  rawDecisions,
}: DecisionAnalyticsViewProps): React.ReactElement {
  const { t } = useI18n();

  const activeCount = rawDecisions.filter((d) => d.status === 'active').length;
  const proposedCount = rawDecisions.filter((d) => d.status === 'proposed').length;
  const supersededCount = rawDecisions.filter((d) => d.status === 'superseded').length;
  const managerCount = rawDecisions.filter((d) => d.authority === 'manager').length;

  const stabilityRate =
    activeCount + supersededCount > 0
      ? Math.round((activeCount / (activeCount + supersededCount)) * 100)
      : 100;
  const managementCoverage =
    rawDecisions.length > 0 ? Math.round((managerCount / rawDecisions.length) * 100) : 0;

  const kpis = [
    {
      key: 'active',
      icon: <CheckIcon size={24} />,
      title: t('team.kpiActiveDecisions', 'Active Decisions'),
      value: activeCount,
      color: 'var(--color-success-text)',
    },
    {
      key: 'proposed',
      icon: <ClockIcon size={24} />,
      title: t('team.kpiProposedDecisions', 'To Decide / Proposed'),
      value: proposedCount,
      color: 'var(--color-warning-text)',
    },
    {
      key: 'superseded',
      icon: <RotateCcwIcon size={24} />,
      title: t('team.kpiSupersededDecisions', 'Superseded Decisions'),
      value: supersededCount,
      color: 'var(--text-muted)',
    },
    {
      key: 'manager',
      icon: <BriefcaseIcon size={24} />,
      title: t('team.kpiManagementDecisions', 'Management Decisions'),
      value: managerCount,
      color: '#818cf8',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      <div
        className="decision-analytics-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
        }}
      >
        {kpis.map((kpi) => (
          <div
            key={kpi.key}
            className="analytics-kpi-card"
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.1rem',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 'var(--font-size-3xl)', marginBottom: '0.2rem', color: kpi.color }}>
              {kpi.icon}
            </div>
            <div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 800, color: kpi.color }}>
              {kpi.value}
            </div>
            <div
              style={{
                fontSize: 'var(--font-size-small)',
                color: 'var(--text-muted)',
                fontWeight: 600,
                marginTop: '0.2rem',
              }}
            >
              {kpi.title}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: 'var(--card-bg)',
          border: '1px solid var(--card-border)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <h4
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body)',
            color: 'var(--text)',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <BarChartIcon size={16} />
          <span>{t('team.registryHealthIndicators', 'Registry Health Indicators')}</span>
        </h4>
        <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          <div>
            • <strong>{t('team.stabilityRate', 'Stability Rate')} :</strong> {stabilityRate}%{' '}
            {t('team.stabilityRateDesc', 'of recorded decisions remain active.')}
          </div>
          <div>
            • <strong>{t('team.managementCoverage', 'Management Coverage')} :</strong>{' '}
            {managementCoverage}%{' '}
            {t(
              'team.managementCoverageDesc',
              'of decisions carry the Management validation badge.',
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
