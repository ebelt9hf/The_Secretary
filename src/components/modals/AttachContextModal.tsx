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
import { SearchableCombobox } from '../ui/SearchableCombobox';
import { TabBar } from '../ui/TabBar';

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

  const handleSearchChange = (val: string) => {
    updateAttachContextState({ searchQuery: val });
    if (window.AIChatController && typeof window.AIChatController === 'object') {
      (window.AIChatController as { modalSearchQuery?: string }).modalSearchQuery = val;
    }
  };

  type AttachListItem =
    | { kind: 'notes'; key: string; note: (typeof filteredNotes)[number] }
    | { kind: 'tasks'; key: string; todo: (typeof filteredTasks)[number] }
    | { kind: 'events'; key: string; ev: (typeof filteredEvents)[number] }
    | { kind: 'decisions'; key: string; item: (typeof decisionItems)[number]; idx: number };

  const activeItems = useMemo<AttachListItem[]>(() => {
    if (state.tab === 'notes') {
      return filteredNotes.map((note) => ({ kind: 'notes', key: note.path, note }));
    }
    if (state.tab === 'tasks') {
      return filteredTasks.map((todo) => ({ kind: 'tasks', key: todo.id, todo }));
    }
    if (state.tab === 'events') {
      return filteredEvents.map((ev) => ({ kind: 'events', key: ev.id, ev }));
    }
    return decisionItems.map((item, idx) => ({
      kind: 'decisions',
      key: `${item.notePath}-${idx}`,
      item,
      idx,
    }));
  }, [state.tab, filteredNotes, filteredTasks, filteredEvents, decisionItems]);

  const emptyMessage =
    state.tab === 'notes'
      ? t('chat.noNotesFound', 'No notes found')
      : state.tab === 'tasks'
        ? t('chat.noTasksFound', 'No tasks found')
        : state.tab === 'events'
          ? t('chat.noEventsFound', 'No events found')
          : t('chat.noDecisionsFound', 'No decisions found');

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

        <TabBar
          tabs={tabs.map((tabItem) => ({
            id: tabItem.id,
            label: `${tabItem.icon} ${tabItem.label}`,
            tooltip: tabItem.label,
          }))}
          activeTab={state.tab}
          onSelect={switchTab}
          className="md-tabs"
          tabClassName="md-tab"
          style={{ marginBottom: 'var(--space-1)', display: 'flex', flexWrap: 'wrap', gap: '4px' }}
        />

        <SearchableCombobox
          items={activeItems}
          getItemKey={(entry) => entry.key}
          query={state.searchQuery}
          onQueryChange={handleSearchChange}
          inputRef={searchInputRef}
          inputId="attach-modal-search"
          inputName="attach-modal-search"
          inputType="text"
          inputClassName="prefs-input"
          placeholder={searchPlaceholder}
          inputTitle={searchPlaceholder}
          inputStyle={{ width: '100%', maxWidth: 'none' }}
          containerStyle={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minHeight: 0 }}
          listId="attach-modal-results-list"
          listStyle={{
            maxHeight: '300px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
          emptyMessage={emptyMessage}
          onSelect={(entry) => {
            if (entry.kind === 'notes') window.AIChatController?.toggleAttachNote?.(entry.note.path);
            else if (entry.kind === 'tasks') window.AIChatController?.toggleAttachTask?.(entry.todo.id);
            else if (entry.kind === 'events') window.AIChatController?.toggleAttachEvent?.(entry.ev.id);
            else window.AIChatController?.toggleAttachNote?.(entry.item.notePath);
          }}
          renderItem={(entry) => {
            if (entry.kind === 'notes') {
              const { note } = entry;
              const isAttached = state.attachedNotes.includes(note.path);
              return (
                <div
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
            }
            if (entry.kind === 'tasks') {
              const { todo } = entry;
              const isAttached = state.attachedTasks.includes(todo.id);
              return (
                <div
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
            }
            if (entry.kind === 'events') {
              const { ev } = entry;
              const isAttached = state.attachedEvents.includes(ev.id);
              return (
                <div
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
            }
            const { item, idx } = entry;
            const isAttached = state.attachedNotes.includes(item.notePath);
            return (
              <div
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
          }}
        />
      </div>
    </Modal>
  );
}
