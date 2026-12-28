import React, { useLayoutEffect } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { getContainerRefRegistrar } from '../../store/noteEditorHostStore';
import { refactorRepository } from '../../store/ui/refactorRepository';
import type { RefactorActionsReview as Review } from '../../types/secretary';
import { CheckSquareIcon, DocIcon, TargetIcon, UserIcon, ZapIcon } from '../ui/Icons';

const LEVELS = ['High', 'Medium', 'Low'];

type Decision = Review['decisions'][number];
type Todo = Review['todos'][number];

function updateReview(change: (review: Review) => Review): void {
  const review = refactorRepository.get('actionsReview');
  if (review) refactorRepository.set('actionsReview', change(review));
}

function updateDecision(idx: number, patch: Partial<Decision>): void {
  updateReview((review) => ({
    ...review,
    decisions: review.decisions.map((dec, i) => (i === idx ? { ...dec, ...patch } : dec)),
  }));
}

function updateTodo(idx: number, patch: Partial<Todo>): void {
  updateReview((review) => ({
    ...review,
    todos: review.todos.map((todo, i) => (i === idx ? { ...todo, ...patch } : todo)),
  }));
}

type PickerOptions = Parameters<NonNullable<Window['populateCollaboratorPicker']>>[2];

/** The shared collaborator picker of js/app-overlay.js fills this container and keeps its value. */
function OwnerPicker({ id, idx, owner }: { id: string; idx: number; owner: string }): React.ReactElement {
  const { t } = useI18n();
  useLayoutEffect(() => {
    window.populateCollaboratorPicker?.(id, owner, {
      allowEmpty: false,
      includeMe: true,
      createOnType: true,
      placeholder: t('todo.todoOwnerPlaceholder', 'Select collaborator...'),
      title: t('todo.clickToTypeOwner', 'Select collaborator'),
    } as PickerOptions);
    // Filled once per proposal tab, like the panel it belongs to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <div
      ref={getContainerRefRegistrar(id)}
      id={id}
      className="tag-input-container refactor-todo-owner-picker"
      data-idx={idx}
      style={{
        minWidth: '140px',
        fontSize: 'var(--font-size-small)',
        padding: '2px 4px',
        border: '1px solid var(--card-border)',
        borderRadius: 'var(--radius-xs)',
        background: 'var(--card-bg-alt)',
        color: 'var(--text)',
        display: 'inline-flex',
        alignItems: 'center',
      }}
    />
  );
}

const levelSelectStyle: React.CSSProperties = {
  fontSize: 'var(--font-size-small)',
  padding: '3px 6px',
  borderRadius: 'var(--radius-xs)',
  border: '1px solid var(--card-border)',
  background: 'var(--card-bg)',
  color: 'var(--text)',
};

const smallLabelStyle: React.CSSProperties = {
  fontSize: 'var(--font-size-caption)',
  color: 'var(--text-muted)',
  fontWeight: 600,
};

/**
 * Proposed decisions, todos and links under a proposal (`#refactor-actions-review-container`),
 * which the user checks and edits before applying it. State: `refactorRepository.actionsReview`.
 */
export function RefactorActionsReview({ review }: { review: Review }): React.ReactElement {
  const { t } = useI18n();
  const { tabKey, decisions, todos, colleagues, notes } = review;

  return (
    <div
      className="refactor-actions-review-panel"
      contentEditable={false}
      style={{
        background: 'var(--card-bg-alt)',
        border: '1px solid var(--card-border)',
        borderRadius: 'var(--radius-md)',
        padding: '12px 14px',
      }}
    >
      <div
        style={{
          fontWeight: 700,
          fontSize: 'var(--font-size-ui)',
          color: 'var(--accent-text)',
          marginBottom: '10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span><ZapIcon size={13} /> {t('refactor.proposedActionsHeader', 'Proposed Actions & Decisions Review')}</span>
        <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontWeight: 'normal' }}>
          {t('refactor.reviewBeforeApplying', 'Review & edit before applying')}
        </span>
      </div>

      {decisions.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--font-size-small)', color: 'var(--text)', marginBottom: '6px' }}>
            <TargetIcon size={13} /> {`${t('refactor.proposedDecisions', 'Proposed Decisions')} (${decisions.length})`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {decisions.map((dec, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '6px 10px',
                }}
              >
                <input
                  type="checkbox"
                  className="refactor-check-dec"
                  data-idx={idx}
                  id={`refactor-dec-chk-${tabKey}-${idx}`}
                  checked={dec.checked}
                  onChange={(e) => updateDecision(idx, { checked: e.currentTarget.checked })}
                  style={{ cursor: 'pointer' }}
                />
                <span className="note-decision-badge" style={{ fontSize: 'var(--font-size-micro)' }}>
                  <TargetIcon size={13} /> {t('decision.titleLabel', 'Decision')}
                </span>
                <input
                  type="text"
                  id={`refactor-dec-input-${tabKey}-${idx}`}
                  name={`refactor-dec-input-${tabKey}-${idx}`}
                  className="refactor-dec-input field-input"
                  data-idx={idx}
                  value={dec.text}
                  onChange={(e) => updateDecision(idx, { text: e.currentTarget.value })}
                  style={{
                    flex: 1,
                    fontSize: 'var(--font-size-small)',
                    padding: '2px 6px',
                    border: '1px solid var(--card-border)',
                    borderRadius: 'var(--radius-xs)',
                    background: 'var(--card-bg-alt)',
                    color: 'var(--text)',
                  }}
                  title={dec.text || t('decision.titleLabel', 'Decision')}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {todos.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--font-size-small)', color: 'var(--text)', marginBottom: '6px' }}>
            <CheckSquareIcon size={13} /> {`${t('refactor.proposedTodos', 'Proposed Todos & Action Items')} (${todos.length})`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {todos.map((todo, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '8px 10px',
                }}
              >
                <input
                  type="checkbox"
                  className="refactor-check-todo"
                  data-idx={idx}
                  id={`refactor-todo-chk-${tabKey}-${idx}`}
                  checked={todo.checked}
                  onChange={(e) => updateTodo(idx, { checked: e.currentTarget.checked })}
                  style={{ cursor: 'pointer' }}
                />
                <input
                  type="text"
                  id={`refactor-todo-title-${tabKey}-${idx}`}
                  name={`refactor-todo-title-${tabKey}-${idx}`}
                  className="refactor-todo-title field-input"
                  data-idx={idx}
                  value={todo.title}
                  onChange={(e) => updateTodo(idx, { title: e.currentTarget.value })}
                  placeholder={t('refactor.actionTitlePlaceholder', 'Task title')}
                  style={{
                    flex: 2,
                    minWidth: '180px',
                    fontSize: 'var(--font-size-small)',
                    padding: '4px 8px',
                    border: '1px solid var(--card-border)',
                    borderRadius: 'var(--radius-xs)',
                    background: 'var(--card-bg-alt)',
                    color: 'var(--text)',
                  }}
                  title={todo.title || t('refactor.actionTitlePlaceholder', 'Task title')}
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={smallLabelStyle}><UserIcon size={14} /></span>
                  <OwnerPicker id={`refactor-todo-owner-picker-${tabKey}-${idx}`} idx={idx} owner={todo.owner} />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={smallLabelStyle}>{t('refactor.importance', 'Importance')}:</span>
                  <select
                    id={`refactor-todo-imp-${tabKey}-${idx}`}
                    name={`refactor-todo-imp-${tabKey}-${idx}`}
                    className="refactor-todo-imp field-select"
                    data-idx={idx}
                    value={todo.importance}
                    onChange={(e) => updateTodo(idx, { importance: e.currentTarget.value })}
                    style={levelSelectStyle}
                    title={t('refactor.importance', 'Importance')}
                  >
                    {LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={smallLabelStyle}>{t('refactor.urgency', 'Urgency')}:</span>
                  <select
                    id={`refactor-todo-urg-${tabKey}-${idx}`}
                    name={`refactor-todo-urg-${tabKey}-${idx}`}
                    className="refactor-todo-urg field-select"
                    data-idx={idx}
                    value={todo.urgency}
                    onChange={(e) => updateTodo(idx, { urgency: e.currentTarget.value })}
                    style={levelSelectStyle}
                    title={t('refactor.urgency', 'Urgency')}
                  >
                    {LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(colleagues.length > 0 || notes.length > 0) && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
            borderTop: '1px dashed var(--card-border)',
            paddingTop: '8px',
            marginTop: '6px',
          }}
        >
          {colleagues.length > 0 && (
            <>
              <span style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}>
                <UserIcon size={13} /> {`${t('refactor.linkedColleagues', 'Colleagues')}:`}
              </span>
              {colleagues.map((name, idx) => (
                <span key={`${name}-${idx}`} className="note-todo-badge owner-tag" style={{ fontSize: 'var(--font-size-caption)' }}>
                  {`@${name}`}
                </span>
              ))}
            </>
          )}
          {notes.length > 0 && (
            <>
              <span
                style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)', marginLeft: '8px' }}
              >
                <DocIcon size={13} /> {`${t('refactor.linkedNotes', 'Notes')}:`}
              </span>
              {notes.map((title, idx) => (
                <span
                  key={`${title}-${idx}`}
                  className="badge"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '1px 7px',
                  }}
                >
                  {`[[${title}]]`}
                </span>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
