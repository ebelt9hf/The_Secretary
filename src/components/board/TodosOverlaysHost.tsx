import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import type {
  TodoContextMenuIcon,
  TodoContextMenuState,
  TodoQuadrantOverlayState,
  TodoQuickUpdatePopoverState,
} from '../../types/secretary';
import {
  closeTodoContextMenuStore,
  closeTodoQuadrantOverlayStore,
  closeTodoQuickUpdateStore,
  openTodoContextMenuStore,
  openTodoQuadrantOverlayStore,
  openTodoQuickUpdateStore,
  useTodosOverlaysState,
} from '../../store/todosOverlaysStore';
import {
  AlertTriangleIcon,
  BellIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  RotateCcwIcon,
  StarIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
} from '../ui/Icons';

function flushOrSync(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

function renderTodoMenuIcon(icon: TodoContextMenuIcon): React.ReactElement {
  switch (icon) {
    case 'edit':
      return <EditIcon size={13} />;
    case 'calendar':
      return <CalendarIcon size={13} />;
    case 'users':
      return <UsersIcon size={13} />;
    case 'user':
      return <UserIcon size={13} />;
    case 'star':
      return <StarIcon size={13} />;
    case 'bell':
      return <BellIcon size={13} />;
    case 'clock':
      return <ClockIcon size={13} />;
    case 'ban':
      return <AlertTriangleIcon size={13} />;
    case 'undo':
      return <RotateCcwIcon size={13} />;
    case 'check':
      return <CheckIcon size={13} />;
    case 'trash':
      return <TrashIcon size={13} />;
  }
}

function TodoContextMenuPopup({
  menu,
}: {
  menu: TodoContextMenuState;
}): React.ReactElement {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: menu.pageX, top: menu.pageY });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) {
      setCoords({ left: menu.pageX, top: menu.pageY });
      return;
    }
    const rect = el.getBoundingClientRect();
    const clampedX = Math.max(
      12,
      Math.min(menu.pageX, window.innerWidth + window.scrollX - rect.width - 12),
    );
    const clampedY = Math.max(
      12,
      Math.min(menu.pageY, window.innerHeight + window.scrollY - rect.height - 12),
    );
    setCoords({ left: clampedX, top: clampedY });
  }, [menu]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTodoContextMenuStore();
    };
    document.addEventListener('keydown', onKeyDown);

    let clickCloser: ((ev: MouseEvent) => void) | null = null;
    const timer = window.setTimeout(() => {
      clickCloser = (ev: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
          closeTodoContextMenuStore();
        }
      };
      document.addEventListener('click', clickCloser);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (clickCloser) document.removeEventListener('click', clickCloser);
    };
  }, [menu]);

  return (
    <div
      ref={menuRef}
      className="note-card-context-menu todo-card-context-menu"
      data-react-todo-context-menu="true"
      style={{
        position: 'absolute',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 2000,
      }}
    >
      {menu.items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`ctx-btn${item.danger ? ' danger' : ''}`}
          title={item.tooltip}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          onClick={async (ev) => {
            ev.stopPropagation();
            try {
              await item.onClick();
            } catch (err) {
              console.warn(err);
            }
            closeTodoContextMenuStore();
          }}
        >
          {renderTodoMenuIcon(item.icon)}
          <span>{item.text}</span>
        </button>
      ))}
    </div>
  );
}

function TodoQuickUpdatePopover({
  popover,
}: {
  popover: TodoQuickUpdatePopoverState;
}): React.ReactElement {
  const { t } = useI18n();
  const popRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const [coords, setCoords] = useState({
    left: popover.clientX + 10,
    top: popover.clientY + 10,
  });

  useLayoutEffect(() => {
    const el = popRef.current;
    let posX = popover.clientX + 10;
    let posY = popover.clientY + 10;
    if (el) {
      const popRect = el.getBoundingClientRect();
      if (posX + popRect.width > window.innerWidth - 10) {
        posX = window.innerWidth - popRect.width - 15;
      }
      if (posY + popRect.height > window.innerHeight - 10) {
        posY = window.innerHeight - popRect.height - 15;
      }
    }
    setCoords({ left: Math.max(10, posX), top: Math.max(10, posY) });
  }, [popover]);

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      textRef.current?.focus();
    }, 50);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTodoQuickUpdateStore();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [popover]);

  return (
    <div
      ref={popRef}
      key={popover.todoId}
      className="quick-update-popover"
      data-react-quick-update-popover="true"
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 5000,
        background: 'var(--card-bg)',
        border: '1px solid var(--accent)',
        borderRadius: '8px',
        padding: '12px',
        boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
        width: '300px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div
          style={{
            fontWeight: 700,
            fontSize: '0.85rem',
            color: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <BellIcon size={13} />
          <span>{t('todo.quickUpdateTitle', 'Log Checkpoint / Update')}</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ padding: '2px 6px', fontSize: '0.75rem', display: 'inline-flex' }}
          title={t('common.close', 'Close quick update popover')}
          onClick={() => closeTodoQuickUpdateStore()}
        >
          <CloseIcon size={12} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: '6px' }}>
        <input
          type="date"
          id="quick-update-date"
          name="quick-update-date"
          className="todo-edit-input"
          defaultValue={popover.defaultDate}
          style={{ fontSize: '0.78rem', padding: '2px 6px', width: '120px' }}
          title={t('todo.updateDateTooltip', 'Update date')}
        />
        <select
          id="quick-update-type"
          name="quick-update-type"
          className="todo-edit-input"
          defaultValue="general_update"
          style={{ fontSize: '0.78rem', padding: '2px 6px', flex: 1 }}
          title={t('todo.updateTypeTooltip', 'Update type')}
        >
          <option value="general_update">
            {t('todo.updateTypeGeneral', 'Progress update')}
          </option>
          <option value="feedback_received">
            {t('todo.updateTypeFeedbackReceived', 'Feedback received')}
          </option>
          <option value="awaiting_feedback">
            {t('todo.updateTypeAwaitingFeedback', 'Awaiting feedback')}
          </option>
          <option value="sync_meeting">
            {t('todo.updateTypeSyncMeeting', '1-on-1 Sync meeting')}
          </option>
        </select>
      </div>

      <textarea
        ref={textRef}
        id="quick-update-text"
        name="quick-update-text"
        className="todo-edit-input"
        placeholder={t('todo.updateTextPlaceholder', 'What was done or discussed?')}
        rows={2}
        style={{ fontSize: '0.8rem', padding: '4px 6px', resize: 'none' }}
        title={t('todo.updateTextTooltip', 'Update text')}
      />

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          title={t('common.cancel', 'Cancel update')}
          onClick={() => closeTodoQuickUpdateStore()}
        >
          {t('common.cancel', 'Cancel')}
        </button>
        <button
          type="button"
          className="btn btn-save btn-sm"
          title={t('todo.saveUpdateTooltip', 'Save update')}
          onClick={() => {
            void popover.onSave(popover.todoId);
          }}
        >
          {t('todo.saveUpdate', 'Save Update')}
        </button>
      </div>
    </div>
  );
}

function QuadrantDetailOverlay({
  overlay,
}: {
  overlay: TodoQuadrantOverlayState;
}): React.ReactElement {
  const { t } = useI18n();
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const panelMouseDownRef = useRef(false);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTodoQuadrantOverlayStore();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [overlay]);

  return (
    <div
      id="eisenhower-quadrant-overlay"
      className="eisenhower-quadrant-overlay-backdrop visible"
      data-user-opened="true"
      data-react-quadrant-overlay="true"
      style={{ display: 'flex' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !panelMouseDownRef.current) {
          closeTodoQuadrantOverlayStore();
        }
        panelMouseDownRef.current = false;
      }}
    >
      <div
        className="overlay-panel eisenhower-quadrant-panel"
        onMouseDown={() => {
          panelMouseDownRef.current = true;
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="overlay-header eisenhower-quadrant-header"
          style={{ borderLeft: `6px solid ${overlay.color}` }}
        >
          <div
            className="overlay-title-group"
            style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <span
              className="sl-badge"
              style={{
                background: overlay.color,
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.82rem',
                padding: '4px 10px',
                borderRadius: '6px',
              }}
            >
              {overlay.qKey}
            </span>
            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text)' }}>
              {overlay.actionTitle}
            </h2>
            <span
              className="sl-lane-count"
              style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}
            >
              ({overlay.count} {t('todo.tasks', 'tasks')})
            </span>
          </div>

          <div
            className="overlay-actions"
            style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <button
              type="button"
              className="btn btn-sm btn-accent"
              title={t('todo.newTodoTooltip', 'Create a new task')}
              onClick={() => overlay.onCreateInQuadrant(overlay.qKey)}
            >
              + {t('todo.newShort', 'New task')}
            </button>
            <button
              type="button"
              className="overlay-close-btn"
              title={t('todo.closeOverlay', 'Close quadrant details')}
              aria-label={t('todo.closeOverlay', 'Close quadrant details')}
              onClick={() => closeTodoQuadrantOverlayStore()}
            >
              <CloseIcon size={15} />
            </button>
          </div>
        </div>

        <div
          ref={bodyRef}
          className="overlay-body eisenhower-quadrant-body"
          id="eisenhower-quadrant-modal-body"
        >
          {overlay.cardsHtml ? (
            <div
              style={{ display: 'contents' }}
              dangerouslySetInnerHTML={{ __html: overlay.cardsHtml }}
            />
          ) : (
            <div className="eisenhower-overlay-empty">
              <div style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.6rem' }}>
                {t('todo.empty', 'No tasks in this quadrant')}
              </div>
              <button
                type="button"
                className="btn btn-sm btn-accent"
                title={t('todo.newTodoTooltip', 'Create a new task')}
                onClick={() => overlay.onCreateInQuadrant(overlay.qKey)}
              >
                + {t('todo.addFirstTask', 'Add a task')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Global host for Todos Board overlays: card context menu, quick update
 * popover, and Eisenhower quadrant detail modal.
 */
export function TodosOverlaysHost(): React.ReactElement {
  const { contextMenu, quickUpdate, quadrantOverlay } = useTodosOverlaysState();

  useLayoutEffect(() => {
    window.__secretaryTodosOverlaysBridge = {
      openContextMenu: openTodoContextMenuStore,
      closeContextMenu: closeTodoContextMenuStore,
      openQuickUpdate: (next) => flushOrSync(() => openTodoQuickUpdateStore(next)),
      closeQuickUpdate: closeTodoQuickUpdateStore,
      openQuadrantOverlay: (next) => flushOrSync(() => openTodoQuadrantOverlayStore(next)),
      closeQuadrantOverlay: closeTodoQuadrantOverlayStore,
    };

    return () => {
      delete window.__secretaryTodosOverlaysBridge;
    };
  }, []);

  return (
    <>
      {contextMenu ? <TodoContextMenuPopup menu={contextMenu} /> : null}
      {quickUpdate ? <TodoQuickUpdatePopover popover={quickUpdate} /> : null}
      {quadrantOverlay ? <QuadrantDetailOverlay overlay={quadrantOverlay} /> : null}
    </>
  );
}
