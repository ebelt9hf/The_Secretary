import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  type AttachContextTab,
  closeAttachContextModal,
  openAttachContextModal,
  updateAttachContextState,
  useAttachContextState,
} from '../../store/attachContextStore';
import { Modal } from '../ui/Modal';
import { ModalHeader } from '../ui/ModalPrimitives';

/**
 * React Attach Context Modal portaled into `#modal-attach-context`.
 * Registers `window.__secretaryAttachContextBridge` so `AIChatController.openAttachModal()`
 * and friends drive the modal declaratively through React.
 */
export function AttachContextModal(): React.ReactElement {
  const state = useAttachContextState();
  const { t } = useI18n();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handleClose = useCallback(() => {
    closeAttachContextModal();
  }, []);

  useEffect(() => {
    window.__secretaryAttachContextBridge = {
      open: openAttachContextModal,
      update: updateAttachContextState,
      close: handleClose,
    };

    return () => {
      delete window.__secretaryAttachContextBridge;
    };
  }, [handleClose]);

  useEffect(() => {
    if (!state.isOpen) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(focusTimer);
  }, [state.isOpen, state.openSeq]);

  const query = state.searchQuery.toLowerCase().trim();

  const filteredNotes = useMemo(
    () =>
      state.notes.filter(
        (n) =>
          (n.title && n.title.toLowerCase().includes(query)) ||
          (Array.isArray(n.group_tags) &&
            n.group_tags.some((tag) => tag.toLowerCase().includes(query))),
      ),
    [state.notes, query],
  );

  const filteredTasks = useMemo(
    () =>
      state.tasks.filter(
        (task) =>
          (task.title && task.title.toLowerCase().includes(query)) ||
          (task.owner && task.owner.toLowerCase().includes(query)),
      ),
    [state.tasks, query],
  );

  const filteredEvents = useMemo(
    () =>
      state.events.filter(
        (ev) =>
          (ev.title && ev.title.toLowerCase().includes(query)) ||
          (ev.date && ev.date.toLowerCase().includes(query)) ||
          (Array.isArray(ev.collaborators) &&
            ev.collaborators.some((c) => String(c).toLowerCase().includes(query))),
      ),
    [state.events, query],
  );

  const decisionItems = useMemo(() => {
    const items: Array<{ text: string; notePath: string; noteTitle?: string }> = [];
    state.notes.forEach((n) => {
      if (Array.isArray(n.decisions)) {
        n.decisions.forEach((d) => {
          const decStr = String(d || '').trim();
          if (
            decStr &&
            (!query ||
              decStr.toLowerCase().includes(query) ||
              (n.title && n.title.toLowerCase().includes(query)))
          ) {
            items.push({ text: decStr, notePath: n.path, noteTitle: n.title });
          }
        });
      }
    });
    return items;
  }, [state.notes, query]);

  const switchTab = (tab: AttachContextTab) => {
    updateAttachContextState({ tab });
    if (window.AIChatController && typeof window.AIChatController === 'object') {
      (window.AIChatController as { modalTab?: AttachContextTab }).modalTab = tab;
    }
  };

  const tabs: Array<{ id: AttachContextTab; icon: string; label: string }> = [
    { id: 'notes', icon: '📝', label: t('chat.notesTab', 'Notes') },
    { id: 'tasks', icon: '📋', label: t('chat.tasksTab', 'Tasks') },
    { id: 'events', icon: '📅', label: t('chat.eventsTab', 'Events') },
    { id: 'decisions', icon: '⚖️', label: t('chat.decisionsTab', 'Decisions') },
  ];

  const searchPlaceholder = t('chat.searchPlaceholder', 'Search notes, tasks, events, decisions...');

  return (
    <Modal
      slotId="modal-attach-context"
      isOpen={state.isOpen}
      onClose={handleClose}
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
        width: 'min(580px, 98vw)',
        maxWidth: '98vw',
        maxHeight: '94vh',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
      }}
    >
      <div id="attach-modal-content" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minHeight: 0 }}>
        <ModalHeader
          plainIcon
          alignCenter
          style={{ marginBottom: 'var(--space-1)' }}
          title={t('chat.modalTitle', 'Attach Context to Chat')}
          titleI18n="chat.modalTitle"
          onClose={handleClose}
        />

        <div
          className="md-tabs"
          style={{ marginBottom: 'var(--space-1)', display: 'flex', flexWrap: 'wrap', gap: '4px' }}
        >
          {tabs.map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              className={`md-tab${state.tab === tabItem.id ? ' active' : ''}`}
              title={tabItem.label}
              onClick={() => switchTab(tabItem.id)}
            >
              {`${tabItem.icon} ${tabItem.label}`}
            </button>
          ))}
        </div>

        <div>
          <input
            ref={searchInputRef}
            type="text"
            id="attach-modal-search"
            name="attach-modal-search"
            className="prefs-input"
            placeholder={searchPlaceholder}
            title={searchPlaceholder}
            value={state.searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              updateAttachContextState({ searchQuery: val });
              if (window.AIChatController && typeof window.AIChatController === 'object') {
                (window.AIChatController as { modalSearchQuery?: string }).modalSearchQuery = val;
              }
            }}
            style={{ width: '100%', maxWidth: 'none' }}
          />
        </div>

        <div
          id="attach-modal-results-list"
          style={{
            maxHeight: '300px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          {state.tab === 'notes' &&
            (filteredNotes.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--space-4)' }}>
                {t('chat.noNotesFound', 'No notes found')}
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isAttached = state.attachedNotes.includes(note.path);
                return (
                  <div
                    key={note.path}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-2) var(--space-3)',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => window.AIChatController?.toggleAttachNote?.(note.path)}
                  >
                    <div>
                      <strong style={{ fontSize: 'var(--font-size-ui)' }}>{note.title}</strong>
                      <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {`${note.date || ''} - ${(note.group_tags || []).join(', ')}`}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      id={`chat-attach-note-${note.path}`}
                      name="chat-attach-note"
                      checked={isAttached}
                      readOnly
                      style={{ pointerEvents: 'none' }}
                      title={note.title || note.path}
                    />
                  </div>
                );
              })
            ))}

          {state.tab === 'tasks' &&
            (filteredTasks.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--space-4)' }}>
                {t('chat.noTasksFound', 'No tasks found')}
              </div>
            ) : (
              filteredTasks.map((todo) => {
                const isAttached = state.attachedTasks.includes(todo.id);
                return (
                  <div
                    key={todo.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-2) var(--space-3)',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => window.AIChatController?.toggleAttachTask?.(todo.id)}
                  >
                    <div>
                      <strong style={{ fontSize: 'var(--font-size-ui)' }}>{todo.title}</strong>
                      <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {`${todo.priority} - ${todo.owner || ''}`}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      id={`chat-attach-task-${todo.id}`}
                      name="chat-attach-task"
                      checked={isAttached}
                      readOnly
                      style={{ pointerEvents: 'none' }}
                      title={todo.title}
                    />
                  </div>
                );
              })
            ))}

          {state.tab === 'events' &&
            (filteredEvents.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--space-4)' }}>
                {t('chat.noEventsFound', 'No events found')}
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isAttached = state.attachedEvents.includes(ev.id);
                return (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-2) var(--space-3)',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => window.AIChatController?.toggleAttachEvent?.(ev.id)}
                  >
                    <div>
                      <strong style={{ fontSize: 'var(--font-size-ui)' }}>{ev.title}</strong>
                      <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {`${ev.date || ''} ${ev.startTime || ''} - ${ev.type || 'call'}`}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      id={`chat-attach-event-${ev.id}`}
                      name="chat-attach-event"
                      checked={isAttached}
                      readOnly
                      style={{ pointerEvents: 'none' }}
                      title={ev.title || ev.id}
                    />
                  </div>
                );
              })
            ))}

          {state.tab === 'decisions' &&
            (decisionItems.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--space-4)' }}>
                {t('chat.noDecisionsFound', 'No decisions found')}
              </div>
            ) : (
              decisionItems.map((item, idx) => {
                const isAttached = state.attachedNotes.includes(item.notePath);
                return (
                  <div
                    key={`${item.notePath}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-2) var(--space-3)',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => window.AIChatController?.toggleAttachNote?.(item.notePath)}
                  >
                    <div>
                      <strong style={{ fontSize: 'var(--font-size-ui)' }}>{`⚖️ ${item.text}`}</strong>
                      <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                        {`📝 ${item.noteTitle || item.notePath}`}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      id={`chat-attach-decision-${item.notePath}-${idx}`}
                      name="chat-attach-decision"
                      checked={isAttached}
                      readOnly
                      style={{ pointerEvents: 'none' }}
                      title={item.text}
                    />
                  </div>
                );
              })
            ))}
        </div>
      </div>
    </Modal>
  );
}
