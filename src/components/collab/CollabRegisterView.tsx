import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { sanitizeHtml } from '../../services/richText';
import type {
  CollabRegisterDecisionViewMode,
  CollabRegisterSubTab,
  CollabRegisterViewState,
} from '../../types/secretary';
import {
  BarChartIcon,
  BotIcon,
  BrainIcon,
  BriefcaseIcon,
  BulletListIcon,
  CalendarIcon,
  ChecklistIcon,
  ClockIcon,
  CloseIcon,
  ColumnsIcon,
  DocIcon,
  LayersIcon,
  PinIcon,
  PlusIcon,
  RefreshIcon,
  ScaleIcon,
  TagIcon,
  UsersIcon,
} from '../ui/Icons';
import { registerUnifiedToolbarElement } from '../../store/collabStore';
import {
  DecisionAnalyticsView,
  DecisionCardsView,
  DecisionCompactView,
  DecisionKanbanView,
  DecisionTimelineView,
} from './CollabDecisionViews';
import { WorkstreamChat } from './WorkstreamChat';
import { WorkstreamHeader } from './WorkstreamHeader';
import { WorkstreamMeetings } from './WorkstreamMeetings';
import { WorkstreamOverview } from './WorkstreamOverview';

export interface CollabRegisterViewProps {
  state: CollabRegisterViewState;
}

const REGISTRY_OTHER_KEY = '__other__';

/**
 * React implementation of the Workstreams & Decisions Registry workspace
 * inside TeamPanel (#collab-team-layout-host).
 */
export function CollabRegisterView({ state }: CollabRegisterViewProps): React.ReactElement {
  const { t } = useI18n();

  const tabsStripRef = useRef<HTMLDivElement | null>(null);
  const unifiedRef = useRef<HTMLDivElement | null>(null);
  const setUnifiedRef = useCallback((el: HTMLDivElement | null) => {
    unifiedRef.current = el;
    registerUnifiedToolbarElement(el);
  }, []);

  const [draggedTab, setDraggedTab] = useState<string | null>(null);
  const [dropSide, setDropSide] = useState<{ target: string; side: 'left' | 'right' } | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<CollabRegisterSubTab>(state.activeSubTab);
  const [searchQuery, setSearchQuery] = useState(state.searchQuery);
  const [statusFilter, setStatusFilter] = useState(state.statusFilter);
  const [authorityFilter, setAuthorityFilter] = useState(state.authorityFilter);
  const [viewMode, setViewMode] = useState<CollabRegisterDecisionViewMode>(state.viewMode);
  const [taskCompletedMap, setTaskCompletedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveSubTab(state.activeSubTab);
  }, [state.activeSubTab, state.selectedProject]);

  useEffect(() => {
    setSearchQuery(state.searchQuery);
  }, [state.searchQuery]);

  useEffect(() => {
    setStatusFilter(state.statusFilter);
  }, [state.statusFilter]);

  useEffect(() => {
    setAuthorityFilter(state.authorityFilter);
  }, [state.authorityFilter]);

  useEffect(() => {
    setViewMode(state.viewMode);
  }, [state.viewMode]);

  useEffect(() => {
    const nextMap: Record<string, boolean> = {};
    state.tasks.forEach((task) => {
      nextMap[task.id] = Boolean(task.completed);
    });
    setTaskCompletedMap(nextMap);
  }, [state.tasks]);

  const restoreScrollPosition = useCallback(() => {
    if (state.prevScrollTop > 0 && unifiedRef.current) {
      unifiedRef.current.scrollTop = state.prevScrollTop;
    }
  }, [state.prevScrollTop]);

  useEffect(() => {
    restoreScrollPosition();
    const rafId =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(restoreScrollPosition)
        : 0;
    const timer = window.setTimeout(restoreScrollPosition, 60);
    return () => {
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      window.clearTimeout(timer);
    };
  }, [restoreScrollPosition, state]);

  useEffect(() => {
    const strip = tabsStripRef.current;
    if (!strip) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.shiftKey) {
        const maxScrollLeft = strip.scrollWidth - strip.clientWidth;
        if (maxScrollLeft > 0) {
          strip.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      }
    };
    strip.addEventListener('wheel', onWheel, { passive: false });
    return () => strip.removeEventListener('wheel', onWheel);
  }, []);

  const filteredDecisions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.groupedDecisions.filter((d) => {
      if (statusFilter === 'active' && d.status !== 'active') return false;
      if (statusFilter === 'proposed' && d.status !== 'proposed') return false;
      if (statusFilter === 'superseded' && d.status !== 'superseded') return false;
      if (authorityFilter === 'manager' && d.authority !== 'manager') return false;
      if (state.impactFilter && state.impactFilter !== 'all' && d.impact !== state.impactFilter) {
        return false;
      }
      if (q) {
        const textMatch = (d.text || '').toLowerCase().includes(q);
        const dateMatch = (d.date || '').toLowerCase().includes(q);
        const noteMatch = (d.takenNotes || []).some((n) =>
          (n.noteTitle || '').toLowerCase().includes(q),
        );
        if (!textMatch && !dateMatch && !noteMatch) return false;
      }
      return true;
    });
  }, [state.groupedDecisions, state.impactFilter, statusFilter, authorityFilter, searchQuery]);

  const handleSubTabClick = (tabKey: CollabRegisterSubTab) => {
    if (activeSubTab === tabKey) return;
    setActiveSubTab(tabKey);
    state.onSubTabChange(tabKey);
    if (tabKey === 'chat') {
      window.setTimeout(() => {
        const chatInput = unifiedRef.current?.querySelector('#ws-chat-input') as HTMLElement | null;
        if (chatInput && typeof chatInput.focus === 'function') {
          chatInput.focus();
        }
      }, 40);
    }
  };

  const allTabNames = state.allMajors.map((m) => m.name);

  const subTabs: Array<{
    key: CollabRegisterSubTab;
    icon: React.ReactElement;
    label: string;
    count?: number | string;
    tooltip: string;
  }> = [];

  if (!state.isOther) {
    subTabs.push({
      key: 'overview',
      icon: <DocIcon size={14} />,
      label: t('workstream.subtabOverview', 'Overview'),
      tooltip: t(
        'workstream.subtabOverviewTooltip',
        'View workstream executive summary and context',
      ),
    });
  }

  subTabs.push(
    {
      key: 'decisions',
      icon: <ScaleIcon size={14} />,
      label: t('workstream.subtabDecisions', 'Decisions'),
      count: state.decisionsTotalCount,
      tooltip: t('workstream.subtabDecisionsTooltip', 'View decisions for this workstream'),
    },
    {
      key: 'tasks',
      icon: <ChecklistIcon size={14} />,
      label: t('workstream.subtabTasks', 'Tasks'),
      count: state.tasks.length,
      tooltip: t('workstream.subtabTasksTooltip', 'View tasks for this workstream'),
    },
    {
      key: 'notes',
      icon: <DocIcon size={14} />,
      label: t('workstream.subtabNotes', 'Notes'),
      count: state.noteCount,
      tooltip: t('workstream.subtabNotesTooltip', 'View notes for this workstream'),
    },
    {
      key: 'meetings',
      icon: <CalendarIcon size={14} />,
      label: t('workstream.subtabMeetings', 'Meetings'),
      count: state.upcomingMeetingsCount,
      tooltip: t('workstream.subtabMeetingsTooltip', 'View meetings for this workstream'),
    },
    {
      key: 'chat',
      icon: <BotIcon size={14} />,
      label: t('workstream.subtabCopilot', 'AI Copilot'),
      tooltip: t('workstream.subtabCopilotTooltip', 'Open AI Copilot for this workstream'),
    },
  );

  const statusPillItems: Array<{
    key: 'all' | 'active' | 'proposed' | 'superseded';
    label: string;
    tooltip: string;
    icon?: React.ReactElement;
  }> = [
    {
      key: 'all',
      label: t('team.filterAll', 'All'),
      tooltip: t('team.filterAllTooltip', 'Show all decisions'),
    },
    {
      key: 'active',
      label: t('team.filterActive', 'Active'),
      tooltip: t('team.filterActiveTooltip', 'Show active decisions only'),
    },
    {
      key: 'proposed',
      label: t('team.filterProposed', 'Proposed'),
      tooltip: t('team.filterProposedTooltip', 'Show proposed decisions only'),
      icon: <ClockIcon size={12} />,
    },
    {
      key: 'superseded',
      label: t('team.filterSuperseded', 'Superseded'),
      tooltip: t('team.filterSupersededTooltip', 'Show superseded decisions only'),
    },
  ];

  const viewModeItems: Array<{
    key: CollabRegisterDecisionViewMode;
    icon: React.ReactElement;
    label: string;
  }> = [
    { key: 'cards', icon: <LayersIcon size={13} />, label: t('team.viewCards', 'Cards') },
    { key: 'compact', icon: <BulletListIcon size={13} />, label: t('team.viewCompact', 'Compact') },
    { key: 'timeline', icon: <CalendarIcon size={13} />, label: t('team.viewTimeline', 'Timeline') },
    { key: 'kanban', icon: <ColumnsIcon size={13} />, label: t('team.viewKanban', 'Kanban') },
    {
      key: 'analytics',
      icon: <BarChartIcon size={13} />,
      label: t('team.viewAnalytics', 'Analytics'),
    },
  ];

  return (
    <div
      className="collab-register-view"
      data-react-collab-register="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0,
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* 1. Workstream Tabs Strip */}
      <div
        ref={tabsStripRef}
        className="workstream-tabs-strip"
        role="tablist"
        onDragOver={(e) => {
          if (draggedTab) {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          }
        }}
        onDrop={(e) => {
          if (e.target === tabsStripRef.current && draggedTab) {
            e.preventDefault();
            const order = [...allTabNames];
            const fromIdx = order.indexOf(draggedTab);
            if (fromIdx !== -1) order.splice(fromIdx, 1);
            order.push(draggedTab);
            setDraggedTab(null);
            setDropSide(null);
            state.onReorderWorkstreams(order);
          }
        }}
      >
        <div
          className={`workstream-tab workstream-tab-other${state.isOther ? ' active' : ''}${
            dropSide?.target === REGISTRY_OTHER_KEY ? ' drag-over-right' : ''
          }`}
          role="tab"
          tabIndex={0}
          aria-selected={state.isOther ? 'true' : 'false'}
          title={t(
            'workstream.otherTabTooltip',
            'View non-categorized decisions, tasks, and remaining work',
          )}
          onClick={() => state.onSelectProject(REGISTRY_OTHER_KEY)}
          onDragOver={(e) => {
            if (!draggedTab) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            setDropSide({ target: REGISTRY_OTHER_KEY, side: 'right' });
          }}
          onDragLeave={() => {
            setDropSide((prev) => (prev?.target === REGISTRY_OTHER_KEY ? null : prev));
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDropSide(null);
            if (!draggedTab) return;
            const order = [...allTabNames];
            const fromIdx = order.indexOf(draggedTab);
            if (fromIdx !== -1) order.splice(fromIdx, 1);
            order.unshift(draggedTab);
            setDraggedTab(null);
            state.onReorderWorkstreams(order);
          }}
        >
          <span className="workstream-tab-label">{t('workstream.otherTab', 'Other')}</span>
        </div>

        {state.allMajors.map((tab) => {
          const isSelected = state.selectedProject === tab.name;
          const isDragging = draggedTab === tab.name;
          const isLeft = dropSide?.target === tab.name && dropSide.side === 'left';
          const isRight = dropSide?.target === tab.name && dropSide.side === 'right';
          const tabCls = [
            'workstream-tab',
            isSelected ? 'active' : '',
            tab.isPinned ? 'pinned' : '',
            isDragging ? 'dragging' : '',
            isLeft ? 'drag-over-left' : '',
            isRight ? 'drag-over-right' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={tab.name}
              className={tabCls}
              role="tab"
              tabIndex={0}
              aria-selected={isSelected ? 'true' : 'false'}
              draggable
              title={t('collab.filterByProjectTooltip', `Filter by ${tab.name}`, {
                value: tab.name,
              })}
              onClick={() => state.onSelectProject(tab.name)}
              onDragStart={(e) => {
                setDraggedTab(tab.name);
                if (e.dataTransfer) {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData(
                    'text/plain',
                    JSON.stringify({ type: 'workstream-tab-order', name: tab.name }),
                  );
                }
              }}
              onDragEnd={() => {
                setDraggedTab(null);
                setDropSide(null);
              }}
              onDragOver={(e) => {
                if (!draggedTab || draggedTab === tab.name) return;
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                const rect = e.currentTarget.getBoundingClientRect();
                const midX = rect.left + rect.width / 2;
                setDropSide({
                  target: tab.name,
                  side: e.clientX < midX ? 'left' : 'right',
                });
              }}
              onDragLeave={() => {
                setDropSide((prev) => (prev?.target === tab.name ? null : prev));
              }}
              onDrop={(e) => {
                e.preventDefault();
                const wasDropRight = dropSide?.target === tab.name && dropSide.side === 'right';
                setDropSide(null);
                if (!draggedTab || draggedTab === tab.name) return;

                const order = [...allTabNames];
                const fromIdx = order.indexOf(draggedTab);
                if (fromIdx !== -1) order.splice(fromIdx, 1);
                let targetIdx = order.indexOf(tab.name);
                if (targetIdx !== -1) {
                  if (wasDropRight) targetIdx++;
                  order.splice(targetIdx, 0, draggedTab);
                } else {
                  order.push(draggedTab);
                }
                setDraggedTab(null);
                state.onReorderWorkstreams(order);
              }}
            >
              <span className="workstream-tab-label">{tab.name}</span>
            </div>
          );
        })}

        <div
          className="workstream-tab workstream-tab-add"
          role="tab"
          tabIndex={0}
          aria-selected="false"
          title={t('workstream.createTooltip', 'Create new workstream memory dossier')}
          onClick={() => state.onOpenCreateWorkstream()}
        >
          <span
            className="workstream-tab-label"
            style={{
              fontWeight: 700,
              fontSize: 'var(--font-size-body)',
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            +
          </span>
        </div>
      </div>

      {/* 2. Unified Container */}
      <div
        ref={setUnifiedRef}
        className="decision-toolbar-unified"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          overflowX: 'hidden',
          background: 'var(--card-bg)',
          border: '1px solid var(--card-border)',
          borderTop: 'none',
          borderRadius: '0 0 var(--radius-md) var(--radius-md)',
          padding: '10px',
          gap: '8px',
        }}
      >
        {state.isWorkstreamLoading ? (
          <div
            style={{
              padding: '2.5rem 1.5rem',
              border: '1px solid var(--accent)',
              background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
              borderRadius: 'var(--radius-lg)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '14px',
              margin: '16px auto',
              maxWidth: '480px',
              animation: 'decisionGlowPulse 1.5s infinite ease-in-out',
            }}
          >
            <div className="ws-loading-spinner" aria-hidden="true" />
            <div
              style={{
                fontWeight: 700,
                fontSize: 'var(--font-size-body)',
                color: 'var(--accent-text)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                justifyContent: 'center',
              }}
            >
              <BotIcon size={20} />
              <span>
                {t(
                  'workstream.synthesizingWorkstreamTitle',
                  `Secretary AI is synthesizing workstream "${state.workstreamLoadingName}"...`,
                  { name: state.workstreamLoadingName },
                )}
              </span>
            </div>
            <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)' }}>
              {t(
                'workstream.synthesizingWorkstreamSubtitle',
                'Scanning notes, extracting key facts, milestones, and decisions in the background.',
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="workstream-header-slot">
              {!state.isOther && (
                <WorkstreamHeader key={state.selectedProject} load={state.loadWorkstreamHeader} />
              )}
            </div>

            <div
              className="workstream-subtabs-strip"
              role="tablist"
              style={{
                position: 'sticky',
                top: '-10px',
                zIndex: 10,
                background: 'var(--card-bg)',
                margin: '0 0 6px 0',
                padding: '6px 0',
                borderBottom: '1px solid var(--card-border)',
              }}
            >
              {subTabs.map((subTab) => {
                const isActive = activeSubTab === subTab.key;
                return (
                  <button
                    key={subTab.key}
                    type="button"
                    className={`workstream-subtab-btn${isActive ? ' active' : ''}`}
                    data-tab-key={subTab.key}
                    role="tab"
                    aria-selected={isActive ? 'true' : 'false'}
                    title={subTab.tooltip}
                    onClick={() => handleSubTabClick(subTab.key)}
                  >
                    <span>{subTab.icon}</span>
                    <span>{subTab.label}</span>
                    {subTab.count !== undefined && subTab.count !== '' ? (
                      <span
                        style={{
                          fontSize: 'var(--font-size-caption)',
                          opacity: 0.85,
                          background: 'rgba(0,0,0,0.2)',
                          padding: '1px 6px',
                          borderRadius: 'var(--radius-md)',
                        }}
                      >
                        {subTab.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div
              className="decision-toolbar-body"
              style={{ flex: 1, minHeight: '540px', overflow: 'visible', padding: '0.2rem 0' }}
            >
              {activeSubTab === 'tasks' ? (
                <div
                  className="workstream-tasks-view"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    width: '100%',
                    minHeight: '540px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px',
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 'var(--font-size-ui)',
                        color: 'var(--text)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <ChecklistIcon size={16} />
                      <span>
                        {t('workstream.subtabTasks', 'Tasks')} ({state.tasks.length})
                      </span>
                    </div>
                  </div>

                  {state.tasks.length === 0 ? (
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
                      {t('workstream.noTasks', 'No tasks associated with this workstream.')}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {state.tasks.map((tItem, idx) => {
                        const isComp = Boolean(taskCompletedMap[tItem.id] ?? tItem.completed);
                        const chkTooltip = isComp
                          ? t('tasks.markIncomplete', 'Mark task as incomplete')
                          : t('tasks.markComplete', 'Mark task as completed');
                        const safeId = `workstream-task-${tItem.id || idx}`;
                        return (
                          <div
                            key={`${tItem.id || idx}-${tItem.title}`}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px 12px',
                              background: 'var(--card-bg)',
                              border: '1px solid var(--card-border)',
                              borderRadius: 'var(--radius-md)',
                              fontSize: 'var(--font-size-ui)',
                              gap: '10px',
                              transition: 'background 0.15s ease',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                flex: 1,
                                minWidth: 0,
                              }}
                            >
                              <input
                                type="checkbox"
                                id={safeId}
                                name={safeId}
                                className="workstream-task-checkbox"
                                checked={isComp}
                                title={chkTooltip}
                                style={{ cursor: 'pointer' }}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setTaskCompletedMap((prev) => ({
                                    ...prev,
                                    [tItem.id]: checked,
                                  }));
                                  state.onToggleTaskCompleted(tItem.id, checked);
                                }}
                              />
                              <span
                                className="workstream-task-title"
                                style={{
                                  fontWeight: 600,
                                  color: 'var(--text)',
                                  textDecoration: isComp ? 'line-through' : 'none',
                                  opacity: isComp ? 0.7 : 1,
                                }}
                              >
                                {tItem.title || t('team.taskFallback', 'Task')}
                              </span>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                flexShrink: 0,
                              }}
                            >
                              <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                                {tItem.dueDate || ''}
                              </span>
                              <button
                                type="button"
                                className="btn-icon btn-deassoc-task"
                                title={t(
                                  'workstream.deassociateTooltip',
                                  'De-associate item from this workstream',
                                )}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '2px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                }}
                                onClick={() => state.onDeassociateTask(tItem.id || tItem.title)}
                              >
                                <CloseIcon size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : activeSubTab === 'notes' ? (
                <div
                  className="workstream-notes-view"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    width: '100%',
                    minHeight: '540px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px',
                      flexWrap: 'wrap',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 'var(--font-size-ui)',
                        color: 'var(--text)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <DocIcon size={16} />
                      <span>
                        {t('workstream.subtabNotes', 'Notes')} ({state.noteCount})
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {state.hasManualNotes ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          id="btn-clear-manual-notes"
                          title={t(
                            'workstream.clearManualNotesTooltip',
                            'Remove all manually associated notes to show only notes matching the tags',
                          )}
                          style={{
                            fontSize: 'var(--font-size-caption)',
                            padding: '3px 8px',
                            color: 'var(--text-muted)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          onClick={() => {
                            void state.onClearManualNotes();
                          }}
                        >
                          <RefreshIcon size={13} />
                          <span>{t('workstream.clearManualNotes', 'Clear Manual Notes')}</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        className="btn btn-secondary"
                        id="btn-associate-note"
                        title={t('workstream.associateNote', '+ Associate Note')}
                        style={{ fontSize: 'var(--font-size-caption)', padding: '3px 10px', fontWeight: 600 }}
                        onClick={() => state.onAssociateNote()}
                      >
                        {t('workstream.associateNote', '+ Associate Note')}
                      </button>
                    </div>
                  </div>

                  {state.noteCount === 0 ? (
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
                      {t('workstream.noNotes', 'No associated notes found for this workstream.')}
                    </div>
                  ) : (
                    state.noteWeekGroups.map((wg) => (
                      <div key={wg.key} className="workstream-week-section">
                        <div className="workstream-week-header">
                          <div className="workstream-week-title">
                            <CalendarIcon size={14} />
                            <span>{wg.label}</span>
                          </div>
                          <span className="workstream-week-badge">{wg.notes.length}</span>
                          <div className="workstream-week-divider" />
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                            gap: '12px',
                            width: '100%',
                          }}
                        >
                          {wg.notes.map((n, nIdx) => (
                            <div
                              key={`${n.path || n.id || nIdx}`}
                              className="workstream-note-card"
                              role="article"
                              tabIndex={0}
                              title={t(
                                'workstream.doubleClickToOpenNote',
                                'Double-click to open note',
                              )}
                              onDoubleClick={(e) => {
                                const target = e.target as HTMLElement | null;
                                if (
                                  target?.closest('.btn-deassoc-note') ||
                                  target?.closest('.btn-clear-single-manual')
                                ) {
                                  return;
                                }
                                if (n.path) state.onOpenNote(n.path);
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '6px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'flex-start',
                                    gap: '8px',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontWeight: 700,
                                      fontSize: 'var(--font-size-ui)',
                                      color: 'var(--text)',
                                      lineHeight: 1.3,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                    }}
                                  >
                                    <DocIcon size={14} />
                                    <span>{n.title || t('common.untitledNote', 'Untitled Note')}</span>
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-icon btn-deassoc-note"
                                    title={t(
                                      'workstream.deassociateTooltip',
                                      'De-associate item from this workstream',
                                    )}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'var(--text-muted)',
                                      cursor: 'pointer',
                                      padding: '2px',
                                      flexShrink: 0,
                                      lineHeight: 1,
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      state.onDeassociateNote(n.path || n.id);
                                    }}
                                  >
                                    <CloseIcon size={13} />
                                  </button>
                                </div>
                                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                                  {n.date || ''}
                                </div>
                              </div>

                              {n.summaryHtml ? (
                                <div
                                  className="workstream-note-summary"
                                  dangerouslySetInnerHTML={{
                                    __html: sanitizeHtml(n.summaryHtml),
                                  }}
                                />
                              ) : null}

                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '6px',
                                  flexWrap: 'wrap',
                                  marginTop: '4px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    gap: '4px',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                  }}
                                >
                                  {n.isManuallyAssoc ? (
                                    <button
                                      type="button"
                                      className="manual-assoc-badge btn-clear-single-manual"
                                      title={t(
                                        'workstream.manualAssocBadgeTooltip',
                                        'Manually associated note. Click to remove manual association.',
                                      )}
                                      style={{ cursor: 'pointer' }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        state.onDeassociateNote(n.path || n.id || n.title);
                                      }}
                                    >
                                      <PinIcon size={11} />
                                      <span>{t('workstream.manualLabel', 'Manual')}</span>
                                      <CloseIcon size={10} />
                                    </button>
                                  ) : null}

                                  {n.groupTag ? (
                                    <span
                                      className="tag-pill group-tag"
                                      style={{
                                        fontSize: 'var(--font-size-micro)',
                                        padding: '1px 6px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                      }}
                                    >
                                      <UsersIcon size={11} />
                                      <span>{n.groupTag}</span>
                                    </span>
                                  ) : null}

                                  {n.majorTag ? (
                                    <span
                                      className="tag-pill major-tag"
                                      style={{
                                        fontSize: 'var(--font-size-micro)',
                                        padding: '1px 6px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                      }}
                                    >
                                      <BrainIcon size={11} />
                                      <span>{n.majorTag}</span>
                                    </span>
                                  ) : null}

                                  {n.topicTag ? (
                                    <span
                                      className="tag-pill topic-tag"
                                      style={{
                                        fontSize: 'var(--font-size-micro)',
                                        padding: '1px 6px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                      }}
                                    >
                                      <TagIcon size={11} />
                                      <span>{n.topicTag}</span>
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : activeSubTab === 'overview' ||
                activeSubTab === 'meetings' ||
                activeSubTab === 'chat' ? (
                // A plain block, so the surrounding flex column neither stretches nor squeezes it
                <div key={state.selectedProject}>
                  {activeSubTab === 'overview' && (
                    <WorkstreamOverview load={state.loadWorkstreamOverview} />
                  )}
                  {activeSubTab === 'meetings' && (
                    <WorkstreamMeetings load={state.loadWorkstreamMeetings} />
                  )}
                  {activeSubTab === 'chat' && <WorkstreamChat state={state.workstreamChat} />}
                </div>
              ) : (
                <>
                  <div
                    className="decision-toolbar-header"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                      padding: '0.4rem 0.6rem',
                      borderBottom: '1px solid var(--card-border)',
                      marginBottom: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.6rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <input
                        id="decision-search-input"
                        name="decision-search-input"
                        type="search"
                        className="topbar-search decision-search-input"
                        value={searchQuery}
                        placeholder={t(
                          'team.searchDecisionsPlaceholder',
                          'Search decisions...',
                        )}
                        title={t('team.searchDecisionsTitle', 'Filter decisions')}
                        style={{
                          minWidth: '160px',
                          maxWidth: '220px',
                          padding: '0.28rem 0.6rem',
                          fontSize: 'var(--font-size-small)',
                          borderRadius: 'var(--radius-sm)',
                        }}
                        onChange={(e) => {
                          const next = e.target.value;
                          setSearchQuery(next);
                          state.onSearchQueryChange(next);
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div
                        className="axis-pills decision-filter-pills"
                        style={{
                          display: 'inline-flex',
                          gap: '2px',
                          background: 'rgba(0,0,0,0.15)',
                          padding: '2px',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        {statusPillItems.map((pill) => (
                          <button
                            key={pill.key}
                            type="button"
                            className={`axis-pill${statusFilter === pill.key ? ' active' : ''}`}
                            title={pill.tooltip}
                            style={{
                              padding: '2px 8px',
                              fontSize: 'var(--font-size-caption)',
                              borderRadius: 'var(--radius-xs)',
                              border: 'none',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            onClick={() => {
                              setStatusFilter(pill.key);
                              state.onStatusFilterChange(pill.key);
                            }}
                          >
                            {pill.icon}
                            <span>{pill.label}</span>
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        className={`axis-pill${authorityFilter === 'manager' ? ' active' : ''}`}
                        title={t('team.filterManagerTooltip', 'Filter management decisions')}
                        style={{
                          padding: '2px 8px',
                          fontSize: 'var(--font-size-caption)',
                          borderRadius: 'var(--radius-xs)',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        onClick={() => {
                          const next = authorityFilter === 'manager' ? 'all' : 'manager';
                          setAuthorityFilter(next);
                          state.onAuthorityFilterChange(next);
                        }}
                      >
                        <BriefcaseIcon size={12} />
                        <span>{t('team.filterManager', 'Manager')}</span>
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div
                        className="decision-view-switcher"
                        style={{
                          display: 'inline-flex',
                          gap: '2px',
                          background: 'rgba(0,0,0,0.15)',
                          padding: '2px',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        {viewModeItems.map((vm) => {
                          const isActive = viewMode === vm.key;
                          return (
                            <button
                              key={vm.key}
                              type="button"
                              className={`decision-view-btn${isActive ? ' active' : ''}`}
                              title={t('collab.switchViewTooltip', `Switch to ${vm.label} view`, {
                                value: vm.label,
                              })}
                              style={{
                                padding: '3px 8px',
                                fontSize: 'var(--font-size-caption)',
                                fontWeight: 600,
                                borderRadius: 'var(--radius-xs)',
                                cursor: 'pointer',
                                border: 'none',
                                background: isActive ? 'var(--accent)' : 'transparent',
                                color: isActive ? 'var(--text-on-accent)' : 'var(--text-muted)',
                                transition: 'all 0.15s ease',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              onClick={() => {
                                setViewMode(vm.key);
                                state.onViewModeChange(vm.key);
                              }}
                            >
                              {vm.icon}
                              <span>{vm.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className="decision-toolbar-btn-primary"
                        title={t('team.proposeDecisionTooltip', 'Add a decision to make')}
                        style={{
                          padding: '0.28rem 0.65rem',
                          fontSize: 'var(--font-size-caption)',
                          fontWeight: 600,
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        onClick={() => state.onOpenNewProposedDecision()}
                      >
                        <PlusIcon size={13} />
                        <span>{t('team.proposeDecisionBtn', 'Decision')}</span>
                      </button>
                    </div>
                  </div>

                  {viewMode === 'analytics' ? (
                    <DecisionAnalyticsView rawDecisions={state.rawProjectDecisions} />
                  ) : viewMode === 'kanban' ? (
                    <DecisionKanbanView
                      decisions={filteredDecisions}
                      onEditDecision={state.onEditDecision}
                      onPersistKanbanStatus={state.onPersistKanbanStatus}
                      onOpenNote={state.onOpenNote}
                    />
                  ) : viewMode === 'timeline' ? (
                    <DecisionTimelineView
                      decisions={filteredDecisions}
                      onEditDecision={state.onEditDecision}
                    />
                  ) : viewMode === 'compact' ? (
                    <DecisionCompactView
                      decisions={filteredDecisions}
                      onEditDecision={state.onEditDecision}
                      onCopyDecisionText={state.onCopyDecisionText}
                    />
                  ) : (
                    <DecisionCardsView
                      decisions={filteredDecisions}
                      onEditDecision={state.onEditDecision}
                      onValidateDecision={state.onValidateDecision}
                      onCreateTodoFromDecision={state.onCreateTodoFromDecision}
                      onCopyDecisionLink={state.onCopyDecisionLink}
                      onDeleteDecision={state.onDeleteDecision}
                      onOpenNote={state.onOpenNote}
                    />
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
