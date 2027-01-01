// Changes the urgency and the person of a task within the text.
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { changeTodo } from '../../store/domain/todosStore';
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import type { OverlayTodoRecord } from './types';

declare const todosManifest: OverlayTodoRecord[];
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function formatLocalDateValue(d: Date): string;
declare function renderBoard(): void;
declare function saveTodosManifest(): Promise<void>;
declare function getVisibleCollaboratorNames(): string[];
declare function resolveMentionRenderData(raw: string): { label: string; id?: string; isMe?: boolean; [key: string]: unknown };

// Inline urgency selection handler
window.setTodoUrgencyInline = function(optEl: HTMLElement, priority: string): void {
  const todoSpan = optEl.closest('.note-todo');
  if (!todoSpan) return;
  todoSpan.setAttribute('data-todo-priority', priority);
  const valEl = todoSpan.querySelector('.todo-urgency-value');
  if (valEl) {
    valEl.textContent = priority;
  }
  
  // Update todo in global manifest if exists
  const todoId = todoSpan.getAttribute('data-todo-id');
  if (todoId && !todoId.startsWith('temp-')) {
    const existing = todosManifest.find(item => item.id === todoId);
    if (existing) {
      changeTodo(existing, { priority, modified: formatLocalDateValue(new Date()) });
      if (typeof saveTodosManifest === 'function') {
        saveTodosManifest().then(() => {
          if (typeof renderBoard === 'function') renderBoard();
        });
      }
    }
  }

  // Trigger input to sync and save
  const ta = getMainEditorElement();
  if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
};

let _activeInlineCollabSelector: HTMLElement | null = null;

export function showInlineCollaboratorSelector(pill: Element): void {
  if (_activeInlineCollabSelector) {
    _activeInlineCollabSelector.remove();
    _activeInlineCollabSelector = null;
  }
  
  const dropdown = document.createElement('div');
  dropdown.id = 'inline-collab-selector';
  _activeInlineCollabSelector = dropdown;
  dropdown.className = 'note-card-context-menu editor-text-context-menu';
  dropdown.style.position = 'absolute';
  dropdown.style.zIndex = '3000';
  
  const collaborators = typeof getVisibleCollaboratorNames === 'function' ? getVisibleCollaboratorNames() : [];
  if (!collaborators.length) {
    _activeInlineCollabSelector = null;
    return;
  }
  
  collaborators.forEach(name => {
    const btn = document.createElement('button');
    btn.className = 'ctx-btn';
    btn.textContent = name;
    btn.addEventListener('click', (ev: MouseEvent) => {
      ev.stopPropagation();
      
      const mentionData = typeof resolveMentionRenderData === 'function' ? resolveMentionRenderData(name) : { id: '', label: name };
      const isOwnerTag = pill.classList.contains('owner-tag') || pill.classList.contains('inline-reassign-owner');
      const selectedName = mentionData.label || name;
      const ownerId = mentionData.id || selectedName;
      
      if (mentionData.id) {
        pill.setAttribute('data-colleague-id', mentionData.id);
      } else {
        pill.removeAttribute('data-colleague-id');
      }
      pill.setAttribute('data-colleague-label', selectedName);
      pill.setAttribute('data-owner', selectedName);
      
      if (isOwnerTag) {
        const badgeLabel = selectedName === 'me' ? '@me' : `@${selectedName.replace(/^@/, '')}`;
        pill.textContent = `👤 ${badgeLabel}`;
        const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';
        (pill as HTMLElement).title = reassignTooltip;

        const todoSpan = pill.closest('.note-todo');
        if (todoSpan) {
          todoSpan.setAttribute('data-owner', selectedName);
          todoSpan.setAttribute('data-owner-id', ownerId);

          const todoId = todoSpan.getAttribute('data-todo-id');
          if (todoId && typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            const existing = todosManifest.find(item => item.id === todoId);
            if (existing) {
              changeTodo(existing, { owner: selectedName, ownerId, modified: formatLocalDateValue(new Date()) });
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest().then(() => {
                  if (typeof renderBoard === 'function') renderBoard();
                });
              }
            }
          }
        }

        const wrapper = pill.closest('.inline-proposal-wrapper');
        if (wrapper) {
          wrapper.setAttribute('data-todo-owner', selectedName);
          wrapper.setAttribute('data-colleague-name', selectedName);
          wrapper.setAttribute('data-owner', selectedName);
        }
      } else {
        pill.textContent = `@${selectedName}`;
      }
      
      const ta = getMainEditorElement();
      if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
      
      if (_activeInlineCollabSelector === dropdown) _activeInlineCollabSelector = null;
      dropdown.remove();
    });
    dropdown.appendChild(btn);
  });
  
  editorDocument().body.appendChild(dropdown);

  // On the side with more room, and never larger than that room
  const rect = pill.getBoundingClientRect();
  const below = editorWindow().innerHeight - rect.bottom - 8;
  const above = rect.top - 8;
  const isBelow = below >= Math.min(dropdown.offsetHeight, above);
  dropdown.style.maxHeight = `${Math.max(80, isBelow ? below : above)}px`;
  dropdown.style.overflowY = 'auto';
  const top = isBelow ? rect.bottom : rect.top - dropdown.offsetHeight;
  const left = Math.max(8, Math.min(rect.left, editorWindow().innerWidth - dropdown.offsetWidth - 8));
  dropdown.style.top = `${editorWindow().scrollY + top}px`;
  dropdown.style.left = `${editorWindow().scrollX + left}px`;
  
  const dismiss = (ev: MouseEvent) => {
    if (!dropdown.contains(ev.target as Node | null)) {
      if (_activeInlineCollabSelector === dropdown) _activeInlineCollabSelector = null;
      dropdown.remove();
      editorDocument().removeEventListener('click', dismiss, true);
    }
  };
  setTimeout(() => {
    editorDocument().addEventListener('click', dismiss, true);
  }, 0);
}
