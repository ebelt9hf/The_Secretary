import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  getDelegatedGanttSection,
  registerClusterGroupElement,
  registerEisenhowerRefs,
  registerScatterDotElement,
} from '../../store/workspaceBoardStore';
import { getTutorialTargetRefRegistrar } from '../../store/tutorialStore';
import type {
  TodoQuadrantId,
  TodoScatterClusterData,
  TodoScatterDotData,
  TodosBoardViewState,
} from '../../types/secretary';
import {
  AlertTriangleIcon,
  CheckIcon,
  GitBranchIcon,
  InfoCircleIcon,
  LockIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
  UsersIcon,
  ZapIcon,
} from '../ui/Icons';
import { StatusBanner } from '../ui/StatusBanner';

export interface EisenhowerMatrixViewProps {
  state: TodosBoardViewState;
}

function ScatterDotNode({
  dot,
  isRadial,
  offsetX,
  offsetY,
  displayTitle,
  callbacks,
}: {
  dot: TodoScatterDotData;
  isRadial?: boolean;
  offsetX?: number;
  offsetY?: number;
  displayTitle: string;
  callbacks: TodosBoardViewState['callbacks'];
}): React.ReactElement {
  const { t } = useI18n();
  const dotRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = dotRef.current;
    registerScatterDotElement(dot.todoId, el);
    return () => {
      registerScatterDotElement(dot.todoId, null, el);
    };
  }, [dot.todoId]);
  const classes = [
    'eisenhower-task-text',
    isRadial ? 'eisenhower-radial-dot' : '',
    dot.isHighStar ? 'is-starred' : '',
    !isRadial && dot.isWip ? 'is-wip' : '',
    dot.isWontDo ? 'is-wontdo' : '',
    !isRadial && dot.isOverdue ? 'is-overdue' : '',
    dot.isBlocked ? 'is-blocked' : '',
    dot.isCritical ? 'is-critical-path' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const style: React.CSSProperties = isRadial
    ? ({
        '--tx': `${(offsetX ?? 0).toFixed(1)}px`,
        '--ty': `${(offsetY ?? 0).toFixed(1)}px`,
        '--task-accent': dot.color,
        color: dot.color,
      } as React.CSSProperties)
    : ({
        position: 'absolute',
        left: `${dot.x.toFixed(2)}%`,
        top: `${dot.y.toFixed(2)}%`,
        '--task-accent': dot.color,
        color: dot.color,
        zIndex: 10,
      } as React.CSSProperties);

  return (
    <div
      ref={dotRef}
      className={classes}
      role="button"
      tabIndex={0}
      data-todo-id={dot.todoId}
      data-base-x={dot.x.toFixed(2)}
      data-base-y={dot.y.toFixed(2)}
      style={style}
      onMouseEnter={(e) => callbacks.onScatterDotMouseEnter(e, dot.todoId)}
      onMouseLeave={(e) => callbacks.onScatterDotMouseLeave(e, dot.todoId)}
      onContextMenu={(e) => {
        e.preventDefault();
        callbacks.onScatterDotContextMenu(e, dot.todoId);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        callbacks.onOpenTodo(dot.todoId);
      }}
      onKeyDown={(e) => callbacks.onScatterDotKeyDown(e, dot.todoId)}
    >
      <span className="eisenhower-task-bullet" style={{ backgroundColor: dot.color }} />
      {dot.isBlocked ? (
        <span
          className="eisenhower-task-lock-badge"
          title={t('todo.blockedBadgeTitle', 'Blocked by unresolved prerequisites')}
        >
          <LockIcon size={10} />
        </span>
      ) : null}
      {dot.isHighStar ? (
        <span
          className="eisenhower-task-star"
          title={t('todo.starPriority', 'High Priority')}
        >
          <StarIcon size={10} />
        </span>
      ) : null}
      <span className="eisenhower-task-title-text">{displayTitle}</span>
    </div>
  );
}

function ScatterClusterGroup({
  cluster,
  callbacks,
}: {
  cluster: TodoScatterClusterData;
  callbacks: TodosBoardViewState['callbacks'];
}): React.ReactElement {
  const { t } = useI18n();
  const groupRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = groupRef.current;
    registerClusterGroupElement(cluster.id, el);
    return () => {
      registerClusterGroupElement(cluster.id, null, el);
    };
  }, [cluster.id]);
  const count = cluster.items.length;
  const displayItems = cluster.items.slice(0, 3);
  const remainingCount = Math.max(0, count - 3);
  const svgPad = 55;
  const svgD = (cluster.fanoutRadius + svgPad) * 2;
  const scx = svgD / 2;
  const scy = svgD / 2;

  return (
    <div
      ref={groupRef}
      className="eisenhower-cluster-group"
      id={`cluster-group-${cluster.id}`}
      data-cluster-id={cluster.id}
      style={
        {
          position: 'absolute',
          left: `${cluster.cx.toFixed(2)}%`,
          top: `${cluster.cy.toFixed(2)}%`,
          '--fanout-radius': `${cluster.fanoutRadius}px`,
          '--dot-accent': cluster.color,
        } as React.CSSProperties
      }
      onMouseEnter={(e) => callbacks.onClusterMouseEnter(e.currentTarget, cluster.id)}
      onMouseLeave={(e) => callbacks.onClusterMouseLeave(e.currentTarget, cluster.id)}
    >
      <svg
        className="eis-cluster-ring"
        width={svgD}
        height={svgD}
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%,-50%)',
          pointerEvents: 'none',
          zIndex: 3,
          overflow: 'visible',
        }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx={scx.toFixed(1)}
          cy={scy.toFixed(1)}
          r={cluster.fanoutRadius + 18}
          fill={cluster.color}
          fillOpacity={0.1}
          stroke={cluster.color}
          strokeWidth={1.2}
          strokeDasharray="5 5"
          strokeOpacity={0.32}
        />
        {cluster.radialPositions.map((pos) => (
          <line
            key={`line-${pos.dot.todoId}`}
            x1={scx.toFixed(1)}
            y1={scy.toFixed(1)}
            x2={(scx + pos.offsetX).toFixed(1)}
            y2={(scy + pos.offsetY).toFixed(1)}
            stroke={cluster.color}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            strokeOpacity={0.55}
          />
        ))}
      </svg>

      <div
        className="eisenhower-task-text eisenhower-cluster-dot"
        role="button"
        tabIndex={0}
        data-cluster-id={cluster.id}
        data-base-x={cluster.cx.toFixed(2)}
        data-base-y={cluster.cy.toFixed(2)}
        title={t('todo.clusterGroupTooltip', `Cluster of ${count} tasks. Click to expand`, {
          count,
        })}
        style={
          {
            position: 'absolute',
            left: '50%',
            top: '50%',
            '--task-accent': cluster.color,
            color: cluster.color,
            zIndex: 15,
          } as React.CSSProperties
        }
        onClick={(e) => callbacks.onClusterClick(e, cluster.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            callbacks.onClusterClick(e as unknown as React.MouseEvent, cluster.id);
          }
        }}
      >
        <div className="eisenhower-cluster-titles-stacked">
          {displayItems.map((it) => (
            <span
              key={`cl-lbl-${it.todoId}`}
              className="eisenhower-cluster-item-title"
              title={it.fullTitle}
            >
              <span className="eisenhower-task-bullet" style={{ backgroundColor: it.color }} />
              <span className="eisenhower-cluster-item-text">{it.displayTitle}</span>
            </span>
          ))}
        </div>
        {remainingCount > 0 ? (
          <span
            className="eisenhower-cluster-badge"
            title={t('todo.clusterMoreTasksTooltip', `+${remainingCount} more in cluster`, {
              count: remainingCount,
            })}
          >
            {`+${remainingCount}`}
          </span>
        ) : null}
      </div>

      <div className="eisenhower-radial-fanout">
        {cluster.radialPositions.map((pos) => (
          <ScatterDotNode
            key={`rad-${pos.dot.todoId}`}
            dot={pos.dot}
            isRadial
            offsetX={pos.offsetX}
            offsetY={pos.offsetY}
            displayTitle={pos.displayTitle}
            callbacks={callbacks}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Declarative Eisenhower Matrix toolbar, filters, banners, and interactive scatterplot canvas.
 */
export function EisenhowerMatrixView({ state }: EisenhowerMatrixViewProps): React.ReactElement {
  const { t } = useI18n();
  const { callbacks } = state;
  const [searchValue, setSearchValue] = useState(state.searchQuery);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const guideXRef = useRef<HTMLDivElement | null>(null);
  const guideYRef = useRef<HTMLDivElement | null>(null);
  const pillPctUrgentRef = useRef<HTMLSpanElement | null>(null);
  const pillPctNotUrgentRef = useRef<HTMLSpanElement | null>(null);
  const pillPctImportantRef = useRef<HTMLSpanElement | null>(null);
  const pillPctNotImportantRef = useRef<HTMLSpanElement | null>(null);
  const rectQ1Ref = useRef<SVGRectElement | null>(null);
  const rectQ2Ref = useRef<SVGRectElement | null>(null);
  const rectQ3Ref = useRef<SVGRectElement | null>(null);
  const rectQ4Ref = useRef<SVGRectElement | null>(null);

  useLayoutEffect(() => {
    registerEisenhowerRefs({
      canvasEl: canvasRef.current,
      searchInputEl: searchInputRef.current,
      guideXEl: guideXRef.current,
      guideYEl: guideYRef.current,
      pillPctUrgentEl: pillPctUrgentRef.current,
      pillPctNotUrgentEl: pillPctNotUrgentRef.current,
      pillPctImportantEl: pillPctImportantRef.current,
      pillPctNotImportantEl: pillPctNotImportantRef.current,
      rectQ1El: rectQ1Ref.current,
      rectQ2El: rectQ2Ref.current,
      rectQ3El: rectQ3Ref.current,
      rectQ4El: rectQ4Ref.current,
    });
    return () => {
      registerEisenhowerRefs({
        canvasEl: null,
        searchInputEl: null,
        guideXEl: null,
        guideYEl: null,
        pillPctUrgentEl: null,
        pillPctNotUrgentEl: null,
        pillPctImportantEl: null,
        pillPctNotImportantEl: null,
        rectQ1El: null,
        rectQ2El: null,
        rectQ3El: null,
        rectQ4El: null,
      });
    };
  }, []);

  useEffect(() => {
    setSearchValue(state.searchQuery);
  }, [state.searchQuery]);

  const quadrantCorners: Array<{
    qKey: TodoQuadrantId;
    style: React.CSSProperties;
    alignRight?: boolean;
  }> = [
    { qKey: 'Q1', style: { position: 'absolute', top: '18px', left: '20px' } },
    { qKey: 'Q2', style: { position: 'absolute', top: '18px', right: '20px', textAlign: 'right' }, alignRight: true },
    { qKey: 'Q3', style: { position: 'absolute', bottom: '18px', left: '20px' } },
    { qKey: 'Q4', style: { position: 'absolute', bottom: '18px', right: '20px', textAlign: 'right' }, alignRight: true },
  ];

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('.eisenhower-task-text') || target?.closest('.eisenhower-quadrant-bg-title')) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const pctX = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
    const pctY = Math.max(6, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
    callbacks.onCanvasDoubleClick(pctX, pctY);
  };

  return (
    <>
      <div className="eisenhower-header-toolbar">
        <div
          className="eisenhower-toolbar-title"
          style={{ fontWeight: 700, fontSize: 'var(--font-size-body)', display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <span
            className="ui-icon-wrap"
            style={{ color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center' }}
          >
            <svg
              width={16}
              height={16}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M3 12h18" />
              <path d="M12 3v18" />
            </svg>
          </span>
          <span>{t('todo.quadrant', 'Eisenhower Matrix')}</span>
        </div>

        <div className="eisenhower-toolbar-actions">
          <div className="eisenhower-search-box">
            <span className="eisenhower-search-icon" aria-hidden="true">
              <SearchIcon size={13} />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              id="todos-board-search"
              name="todos-board-search"
              className="eisenhower-search-input"
              placeholder={t('todo.searchPlaceholder', 'Search tasks...')}
              title={t('todo.searchTooltip', 'Search tasks by title, owner, or subtask')}
              value={searchValue}
              onChange={(e) => {
                const next = e.target.value;
                setSearchValue(next);
                callbacks.onSearchInput(next);
              }}
            />
          </div>

          <button
            type="button"
            className="eisenhower-toggle-done-btn"
            title={t('todo.delegatedMatrixSubtitle', 'Jump to Delegated Tasks')}
            onClick={() => {
              getDelegatedGanttSection()?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <span className="ui-icon-wrap">
              <UsersIcon size={13} />
            </span>
            <span>{t('todo.delegatedMatrixTitle', 'Delegated Tasks')}</span>
          </button>

          <button
            type="button"
            className={`eisenhower-toggle-done-btn${state.showEisenhowerCriticalPath ? ' active' : ''}`}
            title={t('todo.criticalPathTooltip', 'Highlight bottleneck dependency chain')}
            onClick={callbacks.onToggleCriticalPath}
          >
            <span className="ui-icon-wrap">
              <GitBranchIcon size={13} />
            </span>
            <span>{t('todo.criticalPath', 'Critical Path')}</span>
          </button>

          <button
            type="button"
            className={`eisenhower-toggle-done-btn${state.showDoneTodos ? ' active' : ''}`}
            title={
              state.showDoneTodos
                ? t('board.hideDoneTooltip', 'Hide completed tasks')
                : t('board.showDoneTooltip', 'Show completed tasks')
            }
            onClick={callbacks.onToggleShowDone}
          >
            <span className="ui-icon-wrap">
              <CheckIcon size={13} strokeWidth={2.5} />
            </span>
            <span>
              {state.showDoneTodos
                ? t('board.hideDone', 'Hide Completed')
                : t('board.showDone', 'Show Completed')}
            </span>
          </button>

          <button
            type="button"
            className="eisenhower-clear-done-btn"
            title={t('subrow.clearDoneTooltip', 'Delete all done todos')}
            onClick={callbacks.onConfirmClearDone}
          >
            <span className="ui-icon-wrap">
              <TrashIcon size={13} />
            </span>
            <span>{t('subrow.clearDone', 'Clear Done')}</span>
          </button>

          <button
            type="button"
            ref={getTutorialTargetRefRegistrar('.eisenhower-add-btn')}
            className="eisenhower-add-btn"
            title={t('todo.newTodoTooltip', 'Create a new task')}
            onClick={() => callbacks.onOpenNewTodo()}
          >
            {`+ ${t('todo.newShort', 'New task')}`}
          </button>
        </div>
      </div>

      {state.definedWorkstreams.length > 0 ? (
        <div className="eisenhower-workstream-filter-bar">
          <span className="eisenhower-ws-label">
            <GitBranchIcon size={12} />
            <span>{`${t('todo.filterWorkstreamLabel', 'Workstream')}:`}</span>
          </span>
          <button
            type="button"
            className={`eisenhower-ws-chip${!state.activeWorkstreamFilter ? ' active' : ''}`}
            title={t('todo.filterWorkstreamAllTooltip', 'Show tasks from all workstreams')}
            onClick={() => callbacks.onSelectWorkstreamFilter(null)}
          >
            {t('todo.filterWorkstreamAll', 'All Workstreams')}
          </button>
          {state.definedWorkstreams.map((ws) => {
            const isActive =
              Boolean(state.activeWorkstreamFilter) &&
              state.activeWorkstreamFilter!.toLowerCase() === ws.toLowerCase();
            return (
              <button
                key={ws}
                type="button"
                className={`eisenhower-ws-chip${isActive ? ' active' : ''}`}
                title={t('todo.filterWorkstreamTooltip', `Filter tasks by workstream: ${ws}`, {
                  value: ws,
                })}
                onClick={() => callbacks.onSelectWorkstreamFilter(ws)}
              >
                <GitBranchIcon size={12} />
                <span>{ws}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {state.priorityInversion ? (
        <StatusBanner
          variant="danger"
          className="eisenhower-inversion-banner"
          icon={<AlertTriangleIcon size={16} />}
          style={{ marginBottom: '10px', fontSize: 'var(--font-size-ui)' }}
          action={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={t('todo.promoteBlockerTooltip', 'Promote blocker to Q1')}
              onClick={() => callbacks.onPromoteBlocker(state.priorityInversion!.blockerId)}
            >
              <ZapIcon size={12} /> <span>{t('todo.promoteBlocker', 'Promote Blocker')}</span>
            </button>
          }
        >
          <span>
            <strong>{t('todo.priorityInversionTitle', 'Priority Inversion:')}</strong>{' '}
            {t(
              'todo.priorityInversionDesc',
              `Important task "${state.priorityInversion.taskTitle}" is blocked by lower-priority "${state.priorityInversion.blockerTitle}"`,
              {
                task: state.priorityInversion.taskTitle,
                blocker: state.priorityInversion.blockerTitle,
              },
            )}
          </span>
        </StatusBanner>
      ) : null}

      <div className="eisenhower-help-banner">
        <span
          className="ui-icon-wrap"
          style={{ color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
        >
          <InfoCircleIcon size={15} />
        </span>
        <span>
          {t(
            'todo.eisenhowerHelpBanner',
            'Prioritize your actions: Urgency increases right-to-left, importance bottom-to-top. Drag tasks to adjust priority or click a quadrant for details.',
          )}
        </span>
      </div>

      <div className="eisenhower-map-container">
        <div
          ref={canvasRef}
          className="eisenhower-map-canvas"
          id="eisenhower-map-canvas"
          tabIndex={0}
          aria-label={t('todo.matrixLabel', 'Eisenhower matrix')}
          style={{
            position: 'relative',
            width: '100%',
            height: 'min(580px, 65vh)',
            minHeight: '440px',
            userSelect: 'none',
            touchAction: 'none',
          }}
          onDoubleClick={handleCanvasDoubleClick}
        >
          <svg
            className="eisenhower-svg-grid"
            width="100%"
            height="100%"
            xmlns="http://www.w3.org/2000/svg"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          >
            <defs>
              <radialGradient id="q1-ambient-grad" cx="25%" cy="25%" r="65%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
              </radialGradient>
              <radialGradient id="q2-ambient-grad" cx="75%" cy="25%" r="65%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.02} />
              </radialGradient>
              <radialGradient id="q3-ambient-grad" cx="25%" cy="75%" r="65%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
              </radialGradient>
              <radialGradient id="q4-ambient-grad" cx="75%" cy="75%" r="65%">
                <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.02} />
              </radialGradient>
              <marker
                id="eis-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--text-muted)" opacity={0.6} />
              </marker>
              <marker
                id="eis-arrow-crit"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f59e0b" />
              </marker>
            </defs>

            <rect ref={rectQ1Ref} x="0" y="0" width="50%" height="50%" fill="url(#q1-ambient-grad)" id="rect-q1" />
            <rect ref={rectQ2Ref} x="50%" y="0" width="50%" height="50%" fill="url(#q2-ambient-grad)" id="rect-q2" />
            <rect ref={rectQ3Ref} x="0" y="50%" width="50%" height="50%" fill="url(#q3-ambient-grad)" id="rect-q3" />
            <rect ref={rectQ4Ref} x="50%" y="50%" width="50%" height="50%" fill="url(#q4-ambient-grad)" id="rect-q4" />

            <line x1="50%" y1="0" x2="50%" y2="100%" stroke="var(--card-border)" strokeWidth={1.5} opacity={0.6} />
            <line x1="0" y1="50%" x2="100%" y2="50%" stroke="var(--card-border)" strokeWidth={1.5} opacity={0.6} />

            {state.depVectors.map((vec) => (
              <path
                key={`${vec.fromId}->${vec.toId}`}
                className={`eis-dep-vector${vec.isCritical ? ' is-critical' : ''}`}
                data-from-id={vec.fromId}
                data-to-id={vec.toId}
                d={vec.pathD}
                fill="none"
                stroke={vec.isCritical ? '#f59e0b' : 'var(--card-border)'}
                strokeWidth={vec.isCritical ? 2.5 : 1.5}
                strokeDasharray={vec.isCritical ? '6 3' : '4 4'}
                strokeOpacity={vec.isCritical ? 0.95 : 0.45}
                markerEnd={`url(#eis-arrow${vec.isCritical ? '-crit' : ''})`}
              />
            ))}
          </svg>

          {quadrantCorners.map(({ qKey, style, alignRight }) => {
            const meta = state.quadrantMeta[qKey];
            const count = state.quadrantCounts[qKey];
            return (
              <div
                key={qKey}
                className="eisenhower-quadrant-bg-title"
                role="button"
                tabIndex={0}
                style={{ ...style, color: meta.color }}
                title={t(
                  'todo.clickToOpenQuadrantOverlay',
                  `${meta.actionTitle} - ${meta.desc}`,
                  { quadrant: meta.actionTitle },
                )}
                onClick={() => callbacks.onOpenQuadrantOverlay(qKey)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    callbacks.onOpenQuadrantOverlay(qKey);
                  }
                }}
              >
                <div
                  className="q-title-header"
                  style={alignRight ? { justifyContent: 'flex-end' } : undefined}
                >
                  <span className="q-title-action">{meta.actionTitle}</span>
                  <span className="q-title-count">{`(${count})`}</span>
                </div>
                <div className="q-title-motto">{meta.motto}</div>
              </div>
            );
          })}

          <div ref={guideXRef} className="eisenhower-guide-line eisenhower-guide-x" id="eisenhower-guide-x" />
          <div ref={guideYRef} className="eisenhower-guide-line eisenhower-guide-y" id="eisenhower-guide-y" />

          <div className="eisenhower-axis-pill-left" id="axis-pill-left">
            <span>{t('todo.urgentAxis', 'URGENT ←')}</span>
            <span ref={pillPctUrgentRef} className="axis-pill-pct" id="axis-pill-pct-urgent" />
          </div>
          <div className="eisenhower-axis-pill-right" id="axis-pill-right">
            <span>{t('todo.notUrgentAxis', 'NOT URGENT →')}</span>
            <span ref={pillPctNotUrgentRef} className="axis-pill-pct" id="axis-pill-pct-not-urgent" />
          </div>
          <div className="eisenhower-axis-pill-top" id="axis-pill-top">
            <span>{t('todo.importantAxisTop', 'IMPORTANT ↑')}</span>
            <span ref={pillPctImportantRef} className="axis-pill-pct" id="axis-pill-pct-important" />
          </div>
          <div className="eisenhower-axis-pill-bottom" id="axis-pill-bottom">
            <span>{t('todo.notImportantAxisBottom', 'NOT IMPORTANT ↓')}</span>
            <span ref={pillPctNotImportantRef} className="axis-pill-pct" id="axis-pill-pct-not-important" />
          </div>

          {state.clusters.map((cluster) =>
            cluster.items.length === 1 ? (
              <ScatterDotNode
                key={cluster.items[0].todoId}
                dot={cluster.items[0]}
                displayTitle={cluster.items[0].displayTitle}
                callbacks={callbacks}
              />
            ) : (
              <ScatterClusterGroup key={cluster.id} cluster={cluster} callbacks={callbacks} />
            ),
          )}
        </div>
      </div>
    </>
  );
}
