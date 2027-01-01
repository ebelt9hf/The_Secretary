// The suggestions of the AI, and accepting or rejecting its corrections.
import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { sanitizeAiHtml } from '../../services/htmlSanitizer';
import { getMainEditorElement, getSummaryEditorElement } from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { convertMentionsToPills } from './cleanHtml';
import { overlayWin } from './shared';
import { getTodoMarkerTitleText } from './todoMarkers';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const AIChatController: {
  executeSuggestion?: (card: Record<string, unknown>) => void;
} | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function sanitizeHTML(html: string): string;
declare function generateTodoId(): string;
declare function cleanTaskTitleText(title: string): string;
declare function syncPlannerAssociationsFromNote(noteId: string, linkedIdsOrOpts?: string[] | Record<string, unknown>): Promise<void> | void;
declare function getNoteWorkstreamName(note: OverlayNoteRecord | null | undefined): string;
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function getAiState(note?: OverlayNoteRecord | null): {
  conversationTurns: Array<{ role: string; text: string; parsedPayload: unknown }>;
  lastPayload: Record<string, any> | null;
  proposalCards: Array<{ kind: string; action?: string; properties?: Record<string, any>; todoId?: string; body?: string }>;
  proposalStates: string[];
  activeRequest: unknown;
};

export function computeWordDiffHtml(oldStr: string, newStr: string): { redHTML: string; greenHTML: string } {
  const oldText = String(oldStr || '').trim();
  const newText = String(newStr || '').trim();
  if (!oldText) {
    return {
      redHTML: '',
      greenHTML: `<span class="diff-change-ins">${convertMentionsToPills(escH(newText))}</span>`
    };
  }
  if (!newText) {
    return {
      redHTML: `<span class="diff-change-del">${escH(oldText)}</span>`,
      greenHTML: ''
    };
  }

  const tokenize = (str: string): string[] => String(str || '').match(/\S+|\s+/g) || [];
  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);

  const n = oldTokens.length;
  const m = newTokens.length;

  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (oldTokens[i] === newTokens[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  let i = n, j = m;
  const delTokens: Array<{ type: 'same' | 'del'; text: string }> = [];
  const insTokens: Array<{ type: 'same' | 'ins'; text: string }> = [];

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldTokens[i - 1] === newTokens[j - 1]) {
      delTokens.unshift({ type: 'same', text: oldTokens[i - 1] });
      insTokens.unshift({ type: 'same', text: newTokens[j - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      insTokens.unshift({ type: 'ins', text: newTokens[j - 1] });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      delTokens.unshift({ type: 'del', text: oldTokens[i - 1] });
      i--;
    }
  }

  let redHTML = '';
  let curDel = '';
  for (const tok of delTokens) {
    if (tok.type === 'del') {
      curDel += tok.text;
    } else {
      if (curDel) {
        redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
        curDel = '';
      }
      redHTML += escH(tok.text);
    }
  }
  if (curDel) {
    redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
  }

  let greenHTML = '';
  let curIns = '';
  for (const tok of insTokens) {
    if (tok.type === 'ins') {
      curIns += tok.text;
    } else {
      if (curIns) {
        greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
        curIns = '';
      }
      greenHTML += convertMentionsToPills(escH(tok.text));
    }
  }
  if (curIns) {
    greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
  }

  return { redHTML, greenHTML };
}
window.computeWordDiffHtml = computeWordDiffHtml;

export function acceptInlineCorrection(wrapper: Element | null): void {
  if (!wrapper) return;
  const parent = wrapper.parentNode as HTMLElement | null;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
    else if (wrapper.classList.contains('inline-note-proposal') || wrapper.classList.contains('inline-proposal-note')) proposalType = 'note';
  }

  if (proposalType === 'todo') {
    const todoId = wrapper.getAttribute('data-todo-id') || (typeof generateTodoId === 'function' ? generateTodoId() : ('todo-' + Date.now() + Math.random().toString(36).slice(2, 6)));
    let title = wrapper.getAttribute('data-todo-title');
    if (!title) {
      title = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(wrapper as HTMLElement) : 'New Task';
    }
    title = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(title) : (title || 'New Task');
    const priority = wrapper.getAttribute('data-todo-priority') || wrapper.querySelector('.todo-urgency-value')?.textContent?.trim() || 'Medium';
    const ownerEl = wrapper.querySelector('.owner-tag, [data-owner]');
    const rawOwner = wrapper.getAttribute('data-todo-owner') || wrapper.getAttribute('data-owner') || (ownerEl ? (ownerEl.getAttribute('data-owner') || ownerEl.textContent || '').replace(/^[👤@\s]+/, '').trim() : '') || 'me';
    const ownerId = (typeof resolveColleagueId === 'function') ? (resolveColleagueId(rawOwner, { allowCreate: false, allowMe: true }) || 'me') : rawOwner;
    const ownerDisplayName = (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(ownerId, ownerId === 'me' ? 'me' : rawOwner) : (ownerId === 'me' ? 'me' : rawOwner);
    const ownerBadgeLabel = ownerDisplayName ? (ownerDisplayName === 'me' ? '@me' : `@${ownerDisplayName.replace(/^@/, '')}`) : '';
    const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

    const todoChipHtml = `<span class="note-todo" data-todo-id="${escA(todoId)}" data-importance="${escA(priority)}" data-urgency="Medium" data-owner="${escA(ownerDisplayName)}" data-owner-id="${escA(ownerId)}" data-todo-priority="${escA(priority)}" contenteditable="false">` +
      `<span class="note-todo-badge imp-${escA(priority.toLowerCase())}" contenteditable="false" title="Importance: ${escA(priority)}">⚡ ${escH(priority)}</span> ` +
      (ownerBadgeLabel ? `<span class="note-todo-badge owner-tag inline-reassign-owner" contenteditable="false" title="${escA(reassignTooltip)}">👤 ${escH(ownerBadgeLabel)}</span> ` : '') +
      `<span class="note-todo-text" contenteditable="true">${escH(title)}</span>` +
      `</span>`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = convertMentionsToPills(todoChipHtml);

    parent.replaceChild(containerEl, wrapper);

    if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
      const noteWs = (typeof currentNote !== 'undefined' && currentNote)
        ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
        : '';
      AIChatController.executeSuggestion({
        action: 'create_todo',
        properties: { id: todoId, title, priority, context: title, workstream: noteWs }
      });
    }
  } else if (proposalType === 'decision') {
    let title = wrapper.getAttribute('data-decision-title');
    if (!title) {
      const textEl = wrapper.querySelector('.note-decision-text, strong, .inline-proposal-body');
      title = textEl ? (textEl.textContent || '').trim() : 'New Decision';
    }
    const status = wrapper.getAttribute('data-decision-status') || 'active';
    const badgeText = `!decision:${status}`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const decisionContent = convertMentionsToPills(`<span class="note-decision-wrapper note-decision-draft" data-decision-status="${status}" data-decision-text="${escH(title)}" contenteditable="false"><strong class="pill-decision pill-decision-${status}" contenteditable="false">${escH(badgeText)}</strong> <span class="note-decision-text" contenteditable="true">${escH(title)}</span></span>`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(decisionContent) : decisionContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'colleague') {
    let name = wrapper.getAttribute('data-colleague-name');
    const task = wrapper.getAttribute('data-colleague-task') || '';
    if (!name) {
      const textEl = wrapper.querySelector('strong');
      name = textEl ? (textEl.textContent || '').replace(/^@/, '').trim() : 'Colleague';
    }

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const colleagueContent = convertMentionsToPills(`<span class="pill-delegation" data-owner="${escH(name)}" contenteditable="false">@${escH(name)}</span> ${escH(task)}`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(colleagueContent) : colleagueContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'note') {
    const noteTitle = wrapper.getAttribute('data-note-title');
    const notePath = wrapper.getAttribute('data-note-path') || '';
    const noteId = wrapper.getAttribute('data-note-id') || '';
    let noteEntry: OverlayNoteRecord | undefined;
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      noteEntry = (noteId ? manifest.find(n => n.id === noteId) : undefined) ||
                  (notePath ? manifest.find(n => n.path === notePath) : undefined) ||
                  (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === (noteTitle || '').toLowerCase()) : undefined);
    }
    const finalTitle = noteEntry?.title || noteTitle || 'Untitled';
    const finalPath = noteEntry?.path || notePath;
    const finalId = noteEntry?.id || noteId;
    const openTooltip = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open linked note' : 'Open linked note') + ': ' + finalTitle;

    const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(finalId)}" data-note-path="${escA(finalPath)}" title="${escA(openTooltip)}">📝 ${escH(finalTitle)}</a>&nbsp;`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(linkHtml) : linkHtml;

    parent.replaceChild(containerEl, wrapper);

    if (typeof currentNote !== 'undefined' && currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function' && finalId) {
      Promise.resolve(syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: finalId })).catch((err: unknown) => console.warn(err));
    }
  } else {
    const insSpan = wrapper.querySelector('.inline-correction-ins-line');
    if (insSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = insSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-del').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-ins').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode?.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = sanitizeAiHtml(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'applied';
      }
    }
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

export function rejectInlineCorrection(wrapper: Element | null): void {
  if (!wrapper) return;
  const parent = wrapper.parentNode as HTMLElement | null;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
  }

  if (proposalType === 'todo' || proposalType === 'decision' || proposalType === 'colleague') {
    wrapper.remove();
  } else {
    const delSpan = wrapper.querySelector('.inline-correction-del-line');
    if (delSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = delSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-ins').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-del').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode?.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = sanitizeAiHtml(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'dropped';
      }
    }
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

export function renderAiSuggestions(parsedData: Record<string, any> | null | undefined, _note?: OverlayNoteRecord | null): void {
  if (!parsedData || !Array.isArray(parsedData.suggested_actions)) return;

  const editor = getMainEditorElement();
  if (!editor) return;

  let blocks = Array.from(editor.querySelectorAll<HTMLElement>('p, li, blockquote, h1, h2, h3, h4, h5, h6, div.note-block'));
  if (blocks.length === 0 && editor.children.length === 0 && (editor.textContent || '').trim()) {
    const p = document.createElement('p');
    p.innerHTML = editor.innerHTML;
    editor.innerHTML = '';
    editor.appendChild(p);
    blocks = [p];
  }

  let cardIndex = Date.now() + Math.floor(Math.random() * 1000);

  const blockCorrectionsMap = new Map<HTMLElement, Array<{ act: Record<string, any>; target: string; replacement: string }>>();
  const otherActions: Array<{ act: Record<string, any>; actionType: string; props: Record<string, any>; target: string }> = [];

  (parsedData.suggested_actions as Array<Record<string, any>>).forEach(act => {
    const actionType = String(act.action || act.kind || '').toLowerCase();
    const props = (act.properties || act) as Record<string, any>;
    const target = String(props.target_string || props.target || props.original || '');

    if (actionType === 'text_correction' || actionType === 'text_mutation' || actionType === 'correction') {
      if (!target) return;
      const block = blocks.find(b => b.isConnected && !b.closest('.inline-correction-wrapper, .inline-proposal-wrapper') && (b.innerText || b.textContent || '').includes(target));
      if (block) {
        let list = blockCorrectionsMap.get(block);
        if (!list) {
          list = [];
          blockCorrectionsMap.set(block, list);
        }
        const replacement = String(props.replacement_text || props.replacement || props.corrected || target);
        list.push({ act, target, replacement });
      }
    } else {
      otherActions.push({ act, actionType, props, target });
    }
  });

  // Render merged text corrections per block
  blockCorrectionsMap.forEach((corrections, block) => {
    if (!block.parentNode) return;

    const originalTag = block.tagName ? block.tagName.toLowerCase() : 'p';
    const originalText = (block.innerText || block.textContent || '').trim();
    let updatedText = originalText;

    corrections.forEach(c => {
      if (c.target && c.replacement && c.target !== c.replacement) {
        const escaped = c.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        updatedText = updatedText.replace(new RegExp(escaped, 'g'), () => c.replacement);
      }
    });

    if (updatedText !== originalText) {
      const { redHTML, greenHTML } = computeWordDiffHtml(originalText, updatedText);

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-correction-wrapper';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-original-tag', originalTag);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-correction-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-correction-del-line" contenteditable="false">${redHTML}</div>
        <div class="inline-correction-ins-line" contenteditable="true">${greenHTML}</div>
      `;

      block.parentNode.replaceChild(wrapper, block);
    }
  });

  // Render non-correction proposal cards (todos, decisions, colleagues)
  otherActions.forEach(({ actionType, props, target }) => {
    if (actionType === 'create_todo') {
      const title = String(props.title || target || 'New Task');
      const priority = String(props.priority || 'Medium');

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const ownerName = String(props.owner || props.colleague || props.person || 'me');
      const ownerLabel = ownerName === 'me' ? '@me' : `@${ownerName.replace(/^@/, '')}`;
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-todo-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'todo');
      wrapper.setAttribute('data-todo-title', title);
      wrapper.setAttribute('data-todo-priority', priority);
      wrapper.setAttribute('data-todo-owner', ownerName);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(16,185,129,0.08)); border-left: 3px solid #10b981; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#059669;">${escH(t('editor.proposedTask'))}</span> <strong>${escH(title)}</strong> (${escH(/^(High|Medium|Low)$/.test(priority) ? t(`todo.priority${priority}`) : priority)}) <span class="note-todo-badge owner-tag inline-reassign-owner" data-owner="${escA(ownerName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer; margin-left:6px;">👤 ${escH(ownerLabel)}</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'log_decision' || actionType === 'create_decision') {
      const title = String(props.title || props.text || target || 'New Decision');
      const status = String(props.status || 'active');

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-decision-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'decision');
      wrapper.setAttribute('data-decision-title', title);
      wrapper.setAttribute('data-decision-status', status);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">${escH(t('editor.proposedDecision'))}</span> <strong>${escH(title)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'create_colleague_mention' || actionType === 'mention_colleague') {
      const colleagueName = String(props.name || props.colleague || 'Colleague');
      const taskText = String(props.context || props.title || '');
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-colleague-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'colleague');
      wrapper.setAttribute('data-colleague-name', colleagueName);
      wrapper.setAttribute('data-colleague-task', taskText);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(168,85,247,0.08)); border-left: 3px solid #a855f7; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#9333ea;">${escH(t('editor.proposedColleague'))}</span> <span class="note-todo-badge owner-tag pill-delegation inline-reassign-owner" data-owner="${escA(colleagueName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer;">@${escH(colleagueName)}</span> <span style="font-size:var(--font-size-caption); opacity:0.8;">(${escH(taskText)})</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    } else if (actionType === 'link_note' || actionType === 'note_link' || actionType === 'propose_note_link') {
      const noteTitle = String(props.title || props.note_title || target || 'Linked Note');
      const notePath = String(props.path || props.note_path || '');
      const noteId = String(props.id || props.note_id || '');
      let noteEntry: OverlayNoteRecord | undefined;
      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        noteEntry = (noteId ? manifest.find(n => n.id === noteId) : undefined) ||
                    (notePath ? manifest.find(n => n.path === notePath) : undefined) ||
                    (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === noteTitle.toLowerCase()) : undefined);
      }
      const finalTitle = noteEntry?.title || noteTitle;
      const finalPath = noteEntry?.path || notePath;
      const finalId = noteEntry?.id || noteId;

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const acceptTooltip = typeof t === 'function' ? (t('editor.acceptNoteLinkTooltip') || 'Accept note link') : 'Accept note link';
      const rejectTooltip = typeof t === 'function' ? (t('editor.rejectNoteLinkTooltip') || 'Reject note link') : 'Reject note link';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-note-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'note');
      wrapper.setAttribute('data-note-title', finalTitle);
      wrapper.setAttribute('data-note-path', finalPath);
      wrapper.setAttribute('data-note-id', finalId);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(acceptTooltip)}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(rejectTooltip)}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">${escH(t('editor.proposedNoteLink'))}</span> <strong>${escH(finalTitle)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
  });

  editor.dispatchEvent(new Event('input', { bubbles: true }));
}

overlayWin().renderAiSuggestions = renderAiSuggestions;
window.acceptInlineCorrection = acceptInlineCorrection;
window.rejectInlineCorrection = rejectInlineCorrection;

function _findInlineProposalWrapperByIndex(target: string | number): Element | null {
  const selector = `.inline-correction-wrapper[data-card-index="${target}"], .inline-proposal-wrapper[data-card-index="${target}"]`;
  return (
    getMainEditorElement()?.querySelector(selector) ||
    getSummaryEditorElement()?.querySelector(selector) ||
    null
  );
}

overlayWin().acceptInlineProposal = function(target: Element | string | number): void {
  let wrapper: Element | null = null;
  if (target && typeof target === 'object' && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = _findInlineProposalWrapperByIndex(target);
  }

  if (wrapper) {
    acceptInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    const idx = typeof target === 'number' ? target : parseInt(target, 10);
    if (!isNaN(idx) && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        const card = state.proposalCards[idx];
        if (card) {
          if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
          state.proposalStates[idx] = 'applied';
          if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
            AIChatController.executeSuggestion(card);
          }
        }
      }
    }
  }
};

overlayWin().rejectInlineProposal = function(target: Element | string | number): void {
  let wrapper: Element | null = null;
  if (target && typeof target === 'object' && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = _findInlineProposalWrapperByIndex(target);
  }

  if (wrapper) {
    rejectInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    const idx = typeof target === 'number' ? target : parseInt(target, 10);
    if (!isNaN(idx) && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'dropped';
      }
    }
  }
};

overlayWin().applyInlineProposal = overlayWin().acceptInlineProposal;

// Delegate Accept/Reject button clicks inside the editor (using capture phase for robust click handling)
export const handleInlineProposalButtonClick = (e: Event): void => {
  const targetEl = e.target as Element | null;
  const urgencyOption = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest<HTMLElement>('.todo-urgency-opt') : null;
  if (urgencyOption) {
    if (e.type === 'click') {
      e.stopPropagation();
      window.setTodoUrgencyInline?.(urgencyOption, (urgencyOption.textContent || '').trim());
    }
    return;
  }
  const btn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('.inline-hover-btn, .btn-accept, .btn-reject') : null;
  if (!btn) return;

  const wrapper = btn.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  if (!wrapper) return;

  e.preventDefault();
  e.stopPropagation();

  if (btn.classList.contains('btn-accept')) {
    acceptInlineCorrection(wrapper);
  } else if (btn.classList.contains('btn-reject')) {
    rejectInlineCorrection(wrapper);
  }
};

if (typeof document !== 'undefined') {
  listenInNoteDocuments('click', handleInlineProposalButtonClick, true);
  listenInNoteDocuments('mousedown', handleInlineProposalButtonClick, true);

  // Cmd+Enter / Ctrl+Enter shortcut to accept inline line-level correction or proposal
  listenInNoteDocuments('keydown', (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      let wrapper: Element | null = null;
      const sel = editorWindow().getSelection();
      if (sel && sel.rangeCount > 0) {
        const container = sel.getRangeAt(0).commonAncestorContainer;
        const node = container && container.nodeType === 1 ? (container as Element) : (container ? container.parentElement : null);
        wrapper = node ? node.closest('.inline-correction-wrapper, .inline-proposal-wrapper') : null;
      }
      if (!wrapper) {
        wrapper = editorDocument().activeElement?.closest('.inline-correction-wrapper, .inline-proposal-wrapper') ?? null;
      }
      if (wrapper) {
        e.preventDefault();
        e.stopPropagation();
        acceptInlineCorrection(wrapper);
      }
    }
  }, true);
}
