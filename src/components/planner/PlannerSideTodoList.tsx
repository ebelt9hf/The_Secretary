import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { PlannerSideTodoItem } from '../../types/secretary';
import { CalendarIcon } from '../ui/Icons';

interface PlannerSideTodoListProps {
  items: PlannerSideTodoItem[];
  draggable: boolean;
  hideWhenScheduled: boolean;
  rowHeight?: number;
  overscan?: number;
}

function QuadrantIcon({ quadrant }: { quadrant: string }): React.ReactElement | null {
  switch (quadrant) {
    case 'Q1':
      return (
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case 'Q2':
      return (
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
      );
    case 'Q3':
      return (
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'Q4':
      return (
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    default:
      return null;
  }
}

/**
 * Virtualized todo card list rendered inside Planner's right sidebar tabs
 * (`#planner-pane-tab-unassigned` and `#planner-pane-tab-notdone`).
 */
export function PlannerSideTodoList({
  items,
  draggable,
  hideWhenScheduled,
  rowHeight = 112,
  overscan = 8,
}: PlannerSideTodoListProps): React.ReactElement {
  const { t } = useI18n();
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState<{ scrollTop: number; viewport: number }>({
    scrollTop: 0,
    viewport: 200,
  });

  useEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;

    const updateViewport = () => {
      const nextViewport = Math.max(200, el.clientHeight || 0);
      const nextScrollTop = el.scrollTop || 0;
      setScrollState((prev) =>
        prev.scrollTop === nextScrollTop && prev.viewport === nextViewport
          ? prev
          : { scrollTop: nextScrollTop, viewport: nextViewport },
      );
    };

    updateViewport();

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateViewport);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [items.length]);

  if (items.length === 0) {
    return (
      <div className="sidebar-empty">
        {t('common.noMatchingTodos', 'No matching tasks found')}
      </div>
    );
  }

  const total = items.length;
  const start = Math.max(0, Math.floor(scrollState.scrollTop / rowHeight) - overscan);
  const end = Math.min(
    total,
    Math.ceil((scrollState.scrollTop + scrollState.viewport) / rowHeight) + overscan,
  );
  const visibleItems = items.slice(start, end);

  const quadrantLabelMap: Record<string, string> = {
    Q1: t('todo.q1Short', 'Do First'),
    Q2: t('todo.q2Short', 'Schedule'),
    Q3: t('todo.q3Short', 'Delegate'),
    Q4: t('todo.q4Short', 'Eliminate'),
  };

  return (
    <div
      ref={listRef}
      className="planner-virtual-list"
      onScroll={(e) => {
        const el = e.currentTarget;
        const nextScrollTop = el.scrollTop || 0;
        const nextViewport = Math.max(200, el.clientHeight || 0);
        setScrollState({ scrollTop: nextScrollTop, viewport: nextViewport });
      }}
    >
      <div className="planner-virtual-spacer" style={{ height: `${total * rowHeight}px` }} />
      <div
        className="planner-virtual-window"
        style={{ transform: `translateY(${start * rowHeight}px)` }}
      >
        {visibleItems.map((item) => {
          const badgeCls =
            item.quadrant === 'Q1'
              ? 'sl-badge-q1'
              : item.quadrant === 'Q2'
                ? 'sl-badge-q2'
                : item.quadrant === 'Q3'
                  ? 'sl-badge-q3'
                  : 'sl-badge-q4';
          const qLabel = quadrantLabelMap[item.quadrant] || item.quadrant;
          const cardCls = `planner-todo-card${
            item.isHighPriority ? ' todo-high-priority' : ''
          }${item.hasCommitmentRing ? ' todo-commitment-ring' : ''}${
            item.dueUrgencyClass ? ` ${item.dueUrgencyClass}` : ''
          }`;

          return (
            <div
              key={item.id}
              className={cardCls}
              draggable={draggable}
              onDragStart={
                draggable
                  ? (e) =>
                      window.handlePlannerTodoDragStart?.(
                        e.dataTransfer ? e : e.nativeEvent,
                        item.id,
                        item.title,
                      )
                  : undefined
              }
              onClick={() => window.openTodoOverlay?.(item.id)}
              onContextMenu={(e) => {
                window.showTodoCardContextMenu?.(e, item.id);
              }}
              title={t('todo.clickToOpen', 'Click to open task')}
            >
              <div className="planner-todo-card-title">
                {item.isHighPriority ? (
                  <>
                    <span
                      className="planner-star-icon"
                      title={t('todo.priority', 'Priority')}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </span>{' '}
                  </>
                ) : null}
                {item.title}
              </div>

              {item.isManagerTask ? (
                <div
                  style={{
                    fontSize: 'var(--font-size-micro)',
                    color: '#92400e',
                    fontWeight: 700,
                    marginTop: '2px',
                  }}
                >
                  {t('todo.fromManager', 'Manager Requested')}
                </div>
              ) : null}

              {item.dueDate ? (
                <div className={`planner-todo-card-due ${item.dueUrgencyClass || ''}`}>
                  <CalendarIcon size={11} /> {item.dueDate} {item.dueBracket || ''}
                </div>
              ) : null}

              <div className="planner-todo-card-footer" style={{ marginTop: '4px' }}>
                <span
                  className={`planner-todo-card-badge ${badgeCls}`}
                  style={{ fontWeight: 700 }}
                >
                  <span className="planner-side-pill-icon">
                    <QuadrantIcon quadrant={item.quadrant} />
                  </span>{' '}
                  {qLabel}
                </span>
                <div style={{ display: 'flex', gap: '3px' }}>
                  {hideWhenScheduled && item.isScheduled ? (
                    <span className="planner-todo-pill scheduled">
                      {t('planner.assigned', 'Assigned')}
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="planner-todo-card-btn btn-plan-work"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.quickScheduleTodo?.(item.id, item.title);
                        }}
                        title={t('todo.scheduleWorkSession', 'Schedule Work Session')}
                      >
                        {t('planner.shortWorkBtn', '+ Work')}
                      </button>
                      <button
                        type="button"
                        className="planner-todo-card-btn btn-plan-sync"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.openPlanSyncModalForTodo?.(item.id);
                        }}
                        title={t('todo.scheduleSyncCall', 'Schedule Sync / Call')}
                      >
                        {t('planner.shortSyncBtn', '+ Sync')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
