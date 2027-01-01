import { useNoteBinder } from '../../services/noteSessions';
import { isPhone } from '../../services/touch';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  AlertTriangleIcon,
  CalendarIcon,
  ChevronDownIcon,
  CloseIcon,
  LinkIcon,
} from '../ui/Icons';
import {
  getNoteContainerRefRegistrar,
  registerDecisionPickerElement,
  registerInspectorPanelElement,
  registerInspectorResizeHandleElement,
} from '../../store/noteEditorHostStore';
import {
  setNoteInspectorState,
  useNoteInspectorState,
} from '../../store/noteInspectorStore';
import type { NoteInspectorState, NoteInspectorTabId } from '../../types/secretary';

function DelegatePickerHost({
  pickerId,
  currentOwner,
  onSelect,
}: {
  pickerId: string;
  currentOwner: string;
  onSelect: (nextOwnerId: string) => void;
}): React.ReactElement {
  const bind = useNoteBinder();
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.populateCollaboratorPicker !== 'function') {
      return undefined;
    }
    let cancelled = false;
    const raf = window.requestAnimationFrame(bind(() => {
      if (cancelled) return;
      let isHydrating = true;
      window.populateCollaboratorPicker?.(pickerId, currentOwner || 'me', {
        allowEmpty: false,
        includeMe: true,
        createOnType: true,
        onChange: (nextOwnerId: string) => {
          if (isHydrating) return;
          onSelectRef.current(nextOwnerId || '');
        },
      });
      isHydrating = false;
    }));

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [bind, pickerId, currentOwner]);

  return (
    <div
      ref={bind(getNoteContainerRefRegistrar(pickerId))}
      id={pickerId}
      className="todo-owner-picker inspector-delegate-picker"
      style={{ width: '100%' }}
    />
  );
}

function InspectorTabA({ state }: { state: NoteInspectorState }): React.ReactElement {
  const { t } = useI18n();

  return (
    <>
      <div style={{ marginBottom: '1.2rem', display: 'flex', justifyContent: 'stretch' }}>
        <button
          type="button"
          className="btn link-note-btn"
          style={{
            padding: '0.4rem 0.8rem',
            fontSize: 'var(--font-size-small)',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
          }}
          title={t('editor.linkNoteTooltip', 'Link another note to this note')}
          onClick={(event) => window.openInspectorLinkNotePicker?.(event.currentTarget)}
        >
          <LinkIcon size={13} />
          <span>{t('editor.linkNoteInspector', 'Link a note...')}</span>
        </button>
      </div>

      {/* Bloc Associated Notes section */}
      {state.currentNoteId ? (
        <div className="inspector-bloc-assoc-section">
          <div className="overlay-backlinks-label inspector-bloc-assoc-title">
            {t('editor.inspectorBlocAssociationsTitle', 'Bloc Associated Notes')}
          </div>
          {state.blocAssocStatus === 'loading' ? (
            <p className="inspector-bloc-assoc-loading">
              {t('editor.loadingPlannedBlocks', 'Loading planned blocks...')}
            </p>
          ) : state.blocAssocEvents.length === 0 ? (
            <p className="inspector-bloc-assoc-empty">
              {t(
                'editor.inspectorBlocAssociationsNone',
                'This note is not a primary bloc note in planner.',
              )}
            </p>
          ) : (
            state.blocAssocEvents.map((ev) => (
              <div key={ev.id} className="inspector-bloc-assoc-card">
                <div className="inspector-bloc-assoc-header">
                  <span className="inspector-bloc-assoc-meta">{ev.headerText}</span>
                </div>
                {ev.associatedNotes.length > 0 ? (
                  <div className="inspector-bloc-assoc-list">
                    {ev.associatedNotes.map((assoc) => (
                      <div key={assoc.id} className="inspector-bloc-assoc-chip">
                        <button
                          type="button"
                          className="btn inspector-bloc-assoc-open"
                          title={t('editor.inspectorOpenAssociatedNoteTooltip', 'Open associated note')}
                          onClick={() => {
                            if (assoc.path) window.openNestedNote?.(assoc.path);
                          }}
                        >
                          {assoc.title || assoc.id}
                        </button>
                        <button
                          type="button"
                          className="btn inspector-bloc-assoc-remove"
                          title={t('editor.inspectorRemoveAssociationTooltip', 'Remove association')}
                          onClick={(event) => {
                            event.preventDefault();
                            void window.removeInspectorBlocAssocNote?.(ev.id, assoc.id);
                          }}
                        >
                          <CloseIcon size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  className="btn inspector-bloc-assoc-add-btn"
                  style={{ width: '100%', marginTop: '0.5rem' }}
                  title={t('editor.inspectorAddAssociationTooltip', 'Associate another note with this bloc')}
                  onClick={(event) => {
                    event.preventDefault();
                    window.openInspectorBlocAssocPicker?.(event.currentTarget, ev.id);
                  }}
                >
                  {t('editor.inspectorAssociateNote', '+ Associate note')}
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* Backlinks */}
      <div className="overlay-backlinks-label">
        {t('editor.backlinksHeading', 'Backlinks')} ({state.backlinks.length})
      </div>
      {state.backlinks.length > 0 ? (
        <div
          className="backlink-list"
          style={{ marginBottom: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
        >
          {state.backlinks.map((note) => (
            <button
              key={note.path}
              type="button"
              className="backlink-chip"
              title={t('editor.backlinkTooltip', 'Open note linked in: {title}', {
                title: note.title || note.path,
              })}
              onClick={() => window.openNestedNote?.(note.path)}
            >
              <LinkIcon size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
              <strong>{note.title}</strong>{' '}
              <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)' }}>({note.date})</span>
            </button>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 1.2rem 0' }}>
          {t('editor.noBacklinks', 'No backlinks.')}
        </p>
      )}

      {/* Outgoing mentions */}
      <div className="overlay-backlinks-label">
        {t('editor.outgoingMentionsHeading', 'Outgoing Mentions')} ({state.outgoingMentions.length})
      </div>
      {state.outgoingMentions.length > 0 ? (
        <div style={{ marginBottom: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {state.outgoingMentions.map((item) => (
            <button
              key={item.title}
              type="button"
              className="backlink-chip"
              title={
                item.path
                  ? t('editor.outgoingMentionTooltip', 'Open linked note {title}', {
                      title: item.title,
                    })
                  : t('editor.createMentionTooltip', 'Create note {title}', { title: item.title })
              }
              onClick={() => {
                if (item.path) {
                  window.openNestedNote?.(item.path);
                } else {
                  window.createNoteFromBacklink?.(item.title);
                }
              }}
            >
              {item.path ? (
                <>
                  <LinkIcon size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                  <strong>{item.title}</strong>
                </>
              ) : (
                <>
                  <AlertTriangleIcon size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                  <strong style={{ color: 'var(--text-muted)', textDecoration: 'dashed underline' }}>
                    {item.title}
                  </strong>
                </>
              )}
            </button>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 1.2rem 0' }}>
          {t('editor.noOutgoingMentions', 'No outgoing mentions.')}
        </p>
      )}

      {/* Unlinked mentions */}
      <div className="overlay-backlinks-label">
        {t('editor.unlinkedMentions', 'Unlinked Mentions')} ({state.unlinkedMentions.length})
      </div>
      {state.unlinkedMentions.length > 0 ? (
        <div style={{ marginBottom: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {state.unlinkedMentions.map((m) => (
            <div
              key={m.path}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                background: 'var(--card-bg-alt)',
                padding: '4px 8px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', fontSize: 'var(--font-size-caption)' }}>
                <strong
                  style={{ color: 'var(--text)', cursor: 'pointer' }}
                  title={t('editor.openNoteTitleTooltip', 'Open note {title}', { title: m.title })}
                  onClick={() => window.openNestedNote?.(m.path)}
                >
                  {m.title}
                </strong>
                <span
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: 'var(--font-size-micro)',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {m.snippet}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '2px 6px', fontSize: 'var(--font-size-caption)', whiteSpace: 'nowrap' }}
                title={t('editor.linkifyTooltip', 'Convert mention to a wikilink')}
                onClick={() => void window.linkifyInspectorUnlinkedMention?.(m.path)}
              >
                <LinkIcon size={11} style={{ marginRight: '3px', verticalAlign: 'middle' }} />
                {t('editor.linkify', 'Link')}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* Connected meeting notes */}
      <div className="overlay-backlinks-label">
        {t('editor.connectedMeetingNotesHeading', 'Connected meeting notes')} ({state.pastSeriesNotes.length})
      </div>
      {state.pastSeriesNotes.length > 0 ? (
        <div
          className="backlink-list"
          style={{ marginBottom: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
        >
          {state.pastSeriesNotes.map((note) => (
            <button
              key={note.path}
              type="button"
              className="backlink-chip"
              title={t('editor.openSeriesNoteTooltip', 'Open meeting note from series for {date}', {
                date: note.date,
              })}
              onClick={() => window.openNestedNote?.(note.path)}
            >
              <CalendarIcon size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
              <strong>{note.title}</strong>{' '}
              <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)' }}>({note.date})</span>
            </button>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 1.2rem 0' }}>
          {t('editor.noConnectedMeetingNotes', 'No connected meeting notes.')}
        </p>
      )}

      {/* Similar notes */}
      <div className="overlay-backlinks-label">
        {t('editor.similarNotesTitle', 'Similar notes ({count})', {
          count: state.similarNotes.length,
        })}
      </div>
      {state.similarNotes.length > 0 ? (
        <div
          className="backlink-list"
          style={{ marginBottom: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
        >
          {state.similarNotes.map((note) => (
            <button
              key={note.path}
              type="button"
              className="backlink-chip"
              title={t('editor.openNoteTitleTooltip', 'Open note {title}', { title: note.title })}
              onClick={() => window.openNestedNote?.(note.path)}
            >
              <strong>{note.title}</strong>{' '}
              <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)' }}>({note.date})</span>
            </button>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: 0 }}>
          {t('editor.noSimilarNotes', 'No similar notes.')}
        </p>
      )}
    </>
  );
}

function InspectorTabB({ state }: { state: NoteInspectorState }): React.ReactElement {
  const bind = useNoteBinder();
  const { t } = useI18n();

  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        style={{
          width: '100%',
          fontSize: 'var(--font-size-small)',
          marginBottom: '1rem',
          padding: '6px 12px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.25rem',
        }}
        title={t('editor.linkDecisionTooltip', 'Link an existing decision')}
        onClick={() => window.toggleDecisionPicker?.()}
      >
        <span>{t('editor.linkDecision', 'Link Decision')}</span>
      </button>

      {state.showDecisionPicker ? (
        <div
          ref={bind(registerDecisionPickerElement)}
          className="decision-picker-dropdown"
          style={{
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--card-bg-alt)',
            padding: '0.5rem',
            marginBottom: '1rem',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <input
            type="text"
            id="inspector-decision-picker-search"
            name="inspector-decision-picker-search"
            placeholder={t('editor.searchDecisionPlaceholder', 'Search decisions...')}
            title={t('editor.searchDecisionsTitle', 'Search existing decisions to filter options')}
            value={state.decisionPickerQuery}
            onChange={(event) => window.updateDecisionPickerQuery?.(event.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              marginBottom: '0.5rem',
              padding: '4px 8px',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-xs)',
              fontFamily: 'inherit',
              fontSize: 'var(--font-size-ui)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
            }}
          />
          <div
            style={{
              fontSize: 'var(--font-size-micro)',
              color: 'var(--text-muted)',
              lineHeight: 1.3,
              marginBottom: '0.6rem',
              borderBottom: '1px dashed var(--card-border)',
              paddingBottom: '0.4rem',
            }}
          >
            {t(
              'editor.decisionHelpText',
              'Select a decision to supersede or reference it.',
            )}
          </div>
          <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {state.decisionOptions.length === 0 ? (
              <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', textAlign: 'center', padding: '0.5rem' }}>
                {t('editor.noDecisionsFilter', 'No decisions match filter.')}
              </div>
            ) : (
              state.decisionOptions.map((d, idx) => (
                <div
                  key={`${d.notePath}-${d.text}-${idx}`}
                  style={{ borderBottom: '1px solid var(--card-border)', padding: '0.4rem 0', fontSize: 'var(--font-size-small)' }}
                >
                  <div style={{ fontWeight: 500, color: 'var(--text)', marginBottom: '0.25rem' }}>
                    {d.text}{' '}
                    <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)' }}>({d.noteTitle})</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{
                        fontSize: 'var(--font-size-micro)',
                        padding: '2px 6px',
                        background: '#fee2e2',
                        color: '#b91c1c',
                        borderColor: '#fca5a5',
                      }}
                      title={t('editor.replaceTooltip', 'Mark old decision as superseded and link new one here')}
                      onClick={() => void window.linkDecisionAction?.(d.notePath, d.text, 'replace')}
                    >
                      {t('editor.replaceDecision', 'Supersede')}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{
                        fontSize: 'var(--font-size-micro)',
                        padding: '2px 6px',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        borderColor: '#93c5fd',
                      }}
                      title={t('editor.referenceTooltip', 'Link decision as reference without altering its status')}
                      onClick={() => void window.linkDecisionAction?.(d.notePath, d.text, 'reference')}
                    >
                      {t('editor.referenceDecision', 'Reference')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {state.isDecisionMetadataLoading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 0.8rem 0', fontStyle: 'italic' }}>
          {t('editor.loadingDecisions', 'Loading decisions')}
          <span className="opb-loading-dots" aria-hidden="true" />
        </div>
      ) : null}

      <div className="overlay-backlinks-label">
        {t('editor.activeDecisions', 'Active Decisions')} ({state.activeDecisions.length})
      </div>
      {state.activeDecisions.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
          {state.activeDecisions.map((d, idx) => (
            <div
              key={`${d.notePath}-${d.text}-${idx}`}
              className="collab-item-card"
              style={{ padding: '0.6rem', gap: '0.25rem', fontSize: 'var(--font-size-ui)', display: 'flex', flexDirection: 'column' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span className="pill-decision pill-decision-active" style={{ margin: 0, fontSize: 'var(--font-size-caption)', padding: '1px 5px' }}>
                  !decision:active
                </span>
                <strong style={{ color: 'var(--text)' }}>{d.text}</strong>
              </div>
              <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                {t('common.note', 'Note')}:{' '}
                <a
                  style={{ cursor: 'pointer', textDecoration: 'underline' }}
                  title={t('editor.openNoteTooltip', 'Open note')}
                  onClick={() => window.openNestedNote?.(d.notePath)}
                >
                  {d.noteTitle}
                </a>{' '}
                ({d.date})
              </div>
            </div>
          ))}
        </div>
      ) : !state.isDecisionMetadataLoading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 1.5rem 0' }}>
          {t('editor.noDecisions', 'No active decisions.')}
        </p>
      ) : null}

      <div className="overlay-backlinks-label">
        {t('editor.supersededDecisions', 'Superseded Decisions')} ({state.supersededDecisions.length})
      </div>
      {state.supersededDecisions.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {state.supersededDecisions.map((d, idx) => (
            <div
              key={`${d.notePath}-${d.text}-${idx}`}
              className="collab-item-card"
              style={{
                padding: '0.6rem',
                gap: '0.25rem',
                fontSize: 'var(--font-size-ui)',
                display: 'flex',
                flexDirection: 'column',
                opacity: 0.7,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span
                  className="pill-decision pill-decision-superseded"
                  style={{ margin: 0, fontSize: 'var(--font-size-caption)', padding: '1px 5px', textDecoration: 'line-through' }}
                >
                  !decision:superseded
                </span>
                <span style={{ color: 'var(--text-muted)', textDecoration: 'line-through' }}>{d.text}</span>
              </div>
              <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                {t('common.note', 'Note')}:{' '}
                <a
                  style={{ cursor: 'pointer', textDecoration: 'underline' }}
                  title={t('editor.openNoteTooltip', 'Open note')}
                  onClick={() => window.openNestedNote?.(d.notePath)}
                >
                  {d.noteTitle}
                </a>{' '}
                ({d.date})
              </div>
            </div>
          ))}
        </div>
      ) : !state.isDecisionMetadataLoading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: 0 }}>
          {t('editor.noSupersededDecisions', 'No superseded decisions.')}
        </p>
      ) : null}
    </>
  );
}

function InspectorTabC({ state }: { state: NoteInspectorState }): React.ReactElement {
  const { t } = useI18n();

  return (
    <>
      <div style={{ marginBottom: '1.2rem', display: 'flex', justifyContent: 'stretch' }}>
        <button
          type="button"
          id="link-todo-inspector-btn"
          className="btn link-note-btn link-todo-inspector-btn"
          style={{
            padding: '0.4rem 0.8rem',
            fontSize: 'var(--font-size-small)',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
          }}
          title={t('editor.linkTodoInspectorTooltip', 'Link an existing task to this note')}
          onClick={(event) => window.showLinkTodoPicker?.(event.nativeEvent)}
        >
          <LinkIcon size={13} />
          <span>
            {(typeof window !== 'undefined' && typeof window.t === 'function'
              ? window.t('editor.linkTodoInspector')
              : '') || t('editor.linkTodoInspector', 'Link a todo...')}
          </span>
        </button>
      </div>

      <div className="overlay-backlinks-label">{t('editor.quickDelegation', 'Quick Delegation')}</div>

      <div className="inspector-delegate-subtitle">
        {t('editor.aiProposalsHeading', 'AI proposals')} ({state.aiTodoSuggestions.length})
      </div>
      {state.aiTodoSuggestions.length === 0 ? (
        <div className="inspector-delegate-empty">
          {t('editor.noAiTodoProposals', 'No AI todo proposal.')}
        </div>
      ) : (
        state.aiTodoSuggestions.map((entry) => (
          <div key={entry.idx} className="inspector-delegate-row">
            <div className="inspector-delegate-main">
              <div className="inspector-delegate-title">{entry.title}</div>
              <div className="inspector-delegate-meta">
                {entry.priority} • {entry.state}
              </div>
            </div>
            <DelegatePickerHost
              pickerId={`inspector-ai-assignee-${entry.idx}`}
              currentOwner={entry.assignee}
              onSelect={(nextAssigneeId) =>
                window.updateInspectorAiSuggestionAssignee?.(entry.idx, nextAssigneeId)
              }
            />
          </div>
        ))
      )}

      <div className="inspector-delegate-subtitle">
        {t('editor.linkedTodosHeading', 'Linked todos')} ({state.linkedTodos.length})
      </div>
      {state.linkedTodos.length === 0 ? (
        <div className="inspector-delegate-empty">
          {t('editor.noLinkedTodos', 'No active todo linked to this note.')}
        </div>
      ) : (
        state.linkedTodos.map((todo) => (
          <div
            key={todo.id}
            className="inspector-delegate-row"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <input
              type="checkbox"
              id={`inspector-todo-done-${todo.id}`}
              name={`inspector-todo-done-${todo.id}`}
              title={t('todo.markDoneTooltip', 'Mark task as done')}
              style={{ cursor: 'pointer', width: '16px', height: '16px', flexShrink: 0 }}
              onChange={(event) => {
                if (event.target.checked) {
                  void window.completeInspectorLinkedTodo?.(todo.id);
                }
              }}
            />
            <div className="inspector-delegate-main" style={{ flexGrow: 1 }}>
              <div className="inspector-delegate-title">{todo.title}</div>
              <div className="inspector-delegate-meta">
                {todo.priority} • #{todo.id}
              </div>
            </div>
            <DelegatePickerHost
              pickerId={`inspector-todo-assignee-${todo.id}`}
              currentOwner={todo.owner}
              onSelect={(nextOwnerId) =>
                void window.updateInspectorLinkedTodoOwner?.(todo.id, nextOwnerId)
              }
            />
          </div>
        ))
      )}

      {state.collaboratorGroups.length > 0 ? (
        state.collaboratorGroups.map((group) => (
          <React.Fragment key={group.name}>
            <h4
              style={{
                margin: '0.8rem 0 0.4rem 0',
                fontSize: 'var(--font-size-ui)',
                color: 'var(--accent-text)',
                textTransform: 'capitalize',
              }}
            >
              {group.name}
            </h4>
            {group.tasks.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 1rem 0' }}>
                {t('editor.noTasks', 'No active tasks.')}
              </p>
            ) : (
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: '0 0 1rem 0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                }}
              >
                {group.tasks.map((task) => (
                  <li
                    key={task.id}
                    className="collab-item-card"
                    style={{
                      padding: '0.5rem 0.75rem',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                    title={t('todo.editTodoTooltip', 'Edit task')}
                    onClick={() => window.openTodoOverlay?.(task.id)}
                  >
                    <span style={{ fontSize: 'var(--font-size-ui)', fontWeight: 500 }}>{task.title}</span>
                    <span
                      className={`sl-badge sl-badge-${task.priority.toLowerCase()}`}
                      style={{ fontSize: 'var(--font-size-micro)', padding: '1px 5px', borderRadius: 'var(--radius-xs)' }}
                    >
                      {task.priority}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </React.Fragment>
        ))
      ) : (
        <>
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--font-size-ui)',
              padding: '0.5rem',
              textAlign: 'center',
              marginBottom: '0.5rem',
            }}
          >
            {t('editor.notOneToOne', 'Not identified as a 1-on-1.')}
          </p>
          {state.knownCollaborators.length > 0 ? (
            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--card-border)', paddingTop: '0.8rem' }}>
              <span
                style={{
                  fontSize: 'var(--font-size-micro)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-muted)',
                  display: 'block',
                  marginBottom: '0.5rem',
                }}
              >
                {t('editor.defineAsSyncWith', 'Define as Sync Call with:')}
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {state.knownCollaborators.map((collab) => (
                  <button
                    key={collab.name}
                    type="button"
                    className="btn"
                    style={{
                      fontSize: 'var(--font-size-caption)',
                      padding: '4px 8px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer',
                    }}
                    title={t('editor.defineAsSyncWithTooltip', 'Define as Sync Call with {name}', {
                      name: collab.name,
                    })}
                    onClick={() => void window.convertToSyncCall?.(collab.name)}
                  >
                    <span
                      style={{
                        background: collab.bg,
                        color: collab.text,
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 'var(--font-size-micro)',
                      }}
                    >
                      {collab.name.slice(0, 2).toUpperCase()}
                    </span>{' '}
                    {collab.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

/**
 * React Right Inspector Panel (`#overlay-right-panel`) and its drag resize handle
 * (`#overlay-inspector-resize-handle`) inside NoteEditorOverlay.
 * Registers `window.__secretaryNoteInspectorBridge` for `js/app-overlay-modals.js`.
 */
export function NoteInspectorPanel(): React.ReactElement {
  const bind = useNoteBinder();
  const { t } = useI18n();
  const state = useNoteInspectorState();
  const showInspectorTabs = state.tabsVisible !== false;

  useEffect(() => {
    if (!state.synced || !state.visible || state.collapsed) return;
    bind(() => {
      window._applyInspectorPaneWidth?.();
      window._initInspectorPaneResizeHandle?.();
      window.initCardPreviews?.();
    })();
  }, [bind, state]);

  const panelClassNames = ['overlay-right-panel'];
  if (state.synced && state.visible) {
    if (state.aiEnabled) panelClassNames.push('ai-enabled');
    if (state.collapsed) panelClassNames.push('collapsed');
  }

  const tabs: Array<{ id: NoteInspectorTabId; label: string; tooltip: string }> = [
    {
      id: 'A',
      label: t('editor.inspectorTabA', 'Linked Notes'),
      tooltip: t('editor.inspectorTabATooltip', 'Backlinks, mentions and related notes'),
    },
    {
      id: 'B',
      label: t('editor.inspectorTabB', 'Decisions'),
      tooltip: t('editor.inspectorTabBTooltip', 'Active and superseded decisions'),
    },
    {
      id: 'C',
      label: t('editor.inspectorTabC', 'Tasks'),
      tooltip: t('editor.inspectorTabCTooltip', 'Linked tasks and delegation'),
    },
  ];

  const isPanelShown = state.synced && state.visible;
  const isExpanded = isPanelShown && !state.collapsed;

  return (
    <>
      <div
        ref={bind(registerInspectorResizeHandleElement)}
        id="overlay-inspector-resize-handle"
        className={`edit-resize-handle inspector-resize-handle${isExpanded ? '' : ' hidden'}`}
        title={t('editor.resizeInspectorTooltip', 'Resize inspector pane')}
      />
      <div
        ref={bind(registerInspectorPanelElement)}
        id="overlay-right-panel"
        className={panelClassNames.join(' ')}
        data-react-note-inspector="true"
        data-current-note-id={state.synced ? state.currentNoteId : undefined}
        data-active-tab={state.synced ? state.activeTab : undefined}
        data-ai-enabled={state.synced ? String(state.aiEnabled) : undefined}
        title={
          isPanelShown && state.collapsed
            ? t('editor.expandInspectorTooltip', 'Click or drag to expand inspector')
            : undefined
        }
        style={
          !isPanelShown
            ? { display: 'none' }
            : state.collapsed
              ? { width: '', minWidth: '', maxWidth: '' }
              : { minWidth: '', maxWidth: '' }
        }
        onMouseDown={
          isPanelShown && state.collapsed && !isPhone()
            ? (event) => window.expandNoteInspectorFromDrag?.(event.nativeEvent)
            : undefined
        }
      >
        {isPanelShown ? (
          <>
            <div
              className="overlay-related-notes-header"
              title={
                state.collapsed
                  ? t('editor.expandInspectorTooltip', 'Click or drag to expand inspector')
                  : t('editor.collapseInspectorTooltip', 'Collapse inspector pane')
              }
              onClick={
                !state.collapsed || isPhone()
                  ? (event) => {
                      event.stopPropagation();
                      window.toggleNoteInspectorCollapsed?.();
                    }
                  : undefined
              }
            >
              <span className="overlay-related-notes-label">
                {t('editor.inspector', 'Inspector')}
              </span>
              <span className="overlay-related-notes-chevron"><ChevronDownIcon size={14} /></span>
            </div>

            {!state.collapsed ? (
              <>
                <div
                  className="inspector-tabs"
                  style={{
                    display: showInspectorTabs ? 'flex' : 'none',
                    borderBottom: '1px solid var(--card-border)',
                    background: 'var(--card-bg)',
                  }}
                >
                  {tabs.map((tab) => {
                    const isActive = state.activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        className={`inspector-tab-btn tab-${tab.id}${isActive ? ' active' : ''}`}
                        title={tab.tooltip}
                        style={{
                          flex: 1,
                          border: 'none',
                          background: 'none',
                          padding: '8px 4px',
                          fontSize: 'var(--font-size-caption)',
                          cursor: 'pointer',
                          color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                          fontWeight: 600,
                          textAlign: 'center',
                          borderBottom: isActive
                            ? '2px solid var(--accent)'
                            : '2px solid transparent',
                          transition: 'all var(--transition)',
                        }}
                        onClick={() => window.switchInspectorTab?.(tab.id)}
                      >
                        {/* A label can hold <br> to be shown on two lines */}
                        {tab.label.split(/<br\s*\/?>/i).map((line, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 ? <br /> : null}
                            {line}
                          </React.Fragment>
                        ))}
                      </button>
                    );
                  })}
                </div>
                <div className="overlay-related-notes-body">
                  {state.activeTab === 'A' ? (
                    <InspectorTabA state={state} />
                  ) : state.activeTab === 'B' ? (
                    <InspectorTabB state={state} />
                  ) : (
                    <InspectorTabC state={state} />
                  )}
                </div>
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </>
  );
}
