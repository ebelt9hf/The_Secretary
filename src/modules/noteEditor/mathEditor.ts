// The dialog for formulas.
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { editorState } from './state';

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function sanitizeHTML(html: string): string;
declare function renderLatexToString(tex: string, displayMode?: boolean): string;

let _activeMathPopover: HTMLElement | null = null;
let _mathSavedRange: Range | null = null;
let _mathTargetEditor: HTMLElement | null = null;
let _editingMathNode: Element | null = null;

export function openMathFormulaEditor(targetNode: Element | null = null, editorEl: HTMLElement | null = null): void {
  const targetEditor = editorEl || editorState._lastFocusedEditor || getMainEditorElement();
  if (!targetEditor) return;
  _mathTargetEditor = targetEditor;
  _editingMathNode = targetNode && (targetNode.classList.contains('note-math') || targetNode.classList.contains('note-math-block')) ? targetNode : null;

  if (!_editingMathNode) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      _mathSavedRange = sel.getRangeAt(0).cloneRange();
    } else {
      _mathSavedRange = null;
    }
  }

  // Remove existing popover if any
  if (_activeMathPopover) {
    _activeMathPopover.remove();
    _activeMathPopover = null;
  }

  let initialLatex = '';
  let isBlock = false;
  if (_editingMathNode) {
    initialLatex = _editingMathNode.getAttribute('data-latex') || (_editingMathNode.textContent || '').replace(/^\$\$?|\$\$?$/g, '').trim();
    isBlock = _editingMathNode.classList.contains('note-math-block') || _editingMathNode.getAttribute('data-math-mode') === 'block';
  } else if (_mathSavedRange && !_mathSavedRange.collapsed) {
    initialLatex = _mathSavedRange.toString().trim();
  }

  const popover = document.createElement('div');
  popover.className = 'math-editor-popover';
  popover.id = 'math-formula-editor-popover';

  const modalTitle = typeof t === 'function' ? (t('editor.mathModalTitle') || 'LaTeX Formula') : 'LaTeX Formula';
  const typeInlineLabel = typeof t === 'function' ? (t('editor.mathTypeInline') || 'Inline ($...$)') : 'Inline ($...$)';
  const typeBlockLabel = typeof t === 'function' ? (t('editor.mathTypeBlock') || 'Display Block ($$...$$)') : 'Display Block ($$...$$)';
  const placeholderText = typeof t === 'function' ? (t('editor.mathPlaceholder') || 'e.g. \\frac{a}{b}, x^2 + y^2 = z^2') : 'e.g. \\frac{a}{b}, x^2 + y^2 = z^2';
  const insertLabel = _editingMathNode ? (typeof t === 'function' ? (t('editor.mathUpdate') || 'Update') : 'Update') : (typeof t === 'function' ? (t('editor.mathInsert') || 'Insert') : 'Insert');
  const cancelLabel = typeof t === 'function' ? (t('common.cancel') || 'Cancel') : 'Cancel';
  const previewLabel = typeof t === 'function' ? (t('editor.mathPreview') || 'Preview') : 'Preview';

  popover.innerHTML = `
    <div class="math-editor-header">
      <div style="display:flex;align-items:center;gap:6px;">
        <span style="font-family:'Times New Roman',serif;font-style:italic;font-weight:700;font-size:14px;color:var(--accent);">fx</span>
        <span>${escH(modalTitle)}</span>
      </div>
      <button type="button" class="btn btn-sm btn-ghost math-close-btn" style="padding:2px 6px;line-height:1;" title="${escA(cancelLabel)}">✕</button>
    </div>
    <div class="math-editor-types">
      <button type="button" class="math-type-btn ${!isBlock ? 'active' : ''}" data-mode="inline" title="${escA(t('editor.mathTypeInlineTooltip'))}">${escH(typeInlineLabel)}</button>
      <button type="button" class="math-type-btn ${isBlock ? 'active' : ''}" data-mode="block" title="${escA(t('editor.mathTypeBlockTooltip'))}">${escH(typeBlockLabel)}</button>
    </div>
    <div class="math-quick-symbols">
      <button type="button" class="math-sym-btn" data-insert="\\frac{a}{b}" title="${escA(t('editor.mathFraction'))}">\\frac{a}{b}</button>
      <button type="button" class="math-sym-btn" data-insert="\\sqrt{x}" title="${escA(t('editor.mathSquareRoot'))}">\\sqrt{x}</button>
      <button type="button" class="math-sym-btn" data-insert="x^{2}" title="${escA(t('editor.mathSuperscript'))}">x^{2}</button>
      <button type="button" class="math-sym-btn" data-insert="x_{i}" title="${escA(t('editor.mathSubscript'))}">x_{i}</button>
      <button type="button" class="math-sym-btn" data-insert="\\sum_{i=1}^{n} " title="${escA(t('editor.mathSum'))}">\\sum</button>
      <button type="button" class="math-sym-btn" data-insert="\\int_{a}^{b} " title="${escA(t('editor.mathIntegral'))}">\\int</button>
      <button type="button" class="math-sym-btn" data-insert="\\pm " title="${escA(t('editor.mathPlusMinus'))}">\\pm</button>
      <button type="button" class="math-sym-btn" data-insert="\\alpha " title="Alpha">\\alpha</button>
      <button type="button" class="math-sym-btn" data-insert="\\beta " title="Beta">\\beta</button>
      <button type="button" class="math-sym-btn" data-insert="\\theta " title="Theta">\\theta</button>
      <button type="button" class="math-sym-btn" data-insert="\\infty " title="${escA(t('editor.mathInfinity'))}">\\infty</button>
      <button type="button" class="math-sym-btn" data-insert="\\rightarrow " title="${escA(t('editor.mathRightArrow'))}">\\rightarrow</button>
    </div>
    <textarea id="math-editor-textarea" name="math-editor-textarea" class="math-editor-textarea" placeholder="${escA(placeholderText)}" rows="2" spellcheck="false" title="${escA(t('editor.mathInputLabel'))}">${escH(initialLatex)}</textarea>
    <div style="display:flex;flex-direction:column;gap:4px;">
      <div style="font-size:var(--font-size-caption);color:var(--text-muted);font-weight:600;">${escH(previewLabel)}</div>
      <div class="math-preview-box" id="math-preview-output"></div>
    </div>
    <div class="math-editor-actions">
      <button type="button" class="btn btn-sm btn-secondary math-btn-cancel">${escH(cancelLabel)}</button>
      <button type="button" class="btn btn-sm btn-primary math-btn-apply">${escH(insertLabel)}</button>
    </div>
  `;

  document.body.appendChild(popover);
  _activeMathPopover = popover;

  const textarea = popover.querySelector<HTMLTextAreaElement>('.math-editor-textarea');
  const previewBox = popover.querySelector<HTMLElement>('#math-preview-output');
  const typeBtns = popover.querySelectorAll<HTMLButtonElement>('.math-type-btn');
  let currentMode = isBlock ? 'block' : 'inline';
  if (!textarea || !previewBox) return;

  function updatePreview(): void {
    if (!textarea || !previewBox) return;
    const val = textarea.value.trim();
    if (!val) {
      previewBox.innerHTML = `<span style="color:var(--text-muted);font-size:var(--font-size-small);font-style:italic;">${escH(placeholderText)}</span>`;
      return;
    }
    const rendered = typeof renderLatexToString === 'function' ? renderLatexToString(val, currentMode === 'block') : escH(val);
    previewBox.innerHTML = (typeof sanitizeHTML === 'function' ? sanitizeHTML(rendered) : rendered) || `<span style="color:var(--danger,#ef4444);font-size:var(--font-size-small);">${escH(typeof t === 'function' ? t('editor.mathInvalid') || 'Syntax error' : 'Syntax error')}</span>`;
  }

  typeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      typeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentMode = btn.getAttribute('data-mode') || 'inline';
      updatePreview();
    });
  });

  popover.querySelectorAll<HTMLElement>('.math-sym-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const snippet = btn.getAttribute('data-insert') || '';
      const start = textarea.selectionStart || 0;
      const end = textarea.selectionEnd || 0;
      const val = textarea.value;
      textarea.value = val.substring(0, start) + snippet + val.substring(end);
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + snippet.length;
      updatePreview();
    });
  });

  textarea.addEventListener('input', updatePreview);
  textarea.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.key === 'Enter' && (e.ctrlKey || e.metaKey)) || (e.key === 'Enter' && currentMode === 'inline' && !e.shiftKey)) {
      e.preventDefault();
      applyFormula();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMathFormulaEditor();
    }
  });

  function closeMathFormulaEditor(): void {
    if (_activeMathPopover) {
      if (window.PopoverManager) window.PopoverManager.unregister('math-formula-editor');
      _activeMathPopover.remove();
      _activeMathPopover = null;
    }
  }

  function applyFormula(): void {
    if (!textarea || !_mathTargetEditor) return;
    const rawLatex = textarea.value.trim();
    if (!rawLatex) {
      if (_editingMathNode) {
        _editingMathNode.remove();
        _mathTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      closeMathFormulaEditor();
      return;
    }

    const isBlockMode = currentMode === 'block';
    const rawRendered = typeof renderLatexToString === 'function' ? renderLatexToString(rawLatex, isBlockMode) : escH(rawLatex);
    const rendered = (typeof sanitizeHTML === 'function') ? sanitizeHTML(rawRendered) : rawRendered;
    const safeLatex = typeof escA === 'function' ? escA(rawLatex) : rawLatex.replace(/"/g, '&quot;');

    if (_editingMathNode) {
      if (isBlockMode && _editingMathNode.tagName.toLowerCase() !== 'div') {
        const replacement = document.createElement('div');
        replacement.className = 'note-math-block';
        replacement.setAttribute('data-math-mode', 'block');
        replacement.setAttribute('data-latex', rawLatex);
        replacement.setAttribute('contenteditable', 'false');
        replacement.setAttribute('title', `LaTeX: ${safeLatex} (Block)`);
        replacement.innerHTML = rendered;
        _editingMathNode.parentNode?.replaceChild(replacement, _editingMathNode);
        _editingMathNode = replacement;
      } else if (!isBlockMode && _editingMathNode.tagName.toLowerCase() !== 'span') {
        const replacement = document.createElement('span');
        replacement.className = 'note-math';
        replacement.removeAttribute('data-math-mode');
        replacement.setAttribute('data-latex', rawLatex);
        replacement.setAttribute('contenteditable', 'false');
        replacement.setAttribute('title', `LaTeX: ${safeLatex} (Inline)`);
        replacement.innerHTML = rendered;
        _editingMathNode.parentNode?.replaceChild(replacement, _editingMathNode);
        _editingMathNode = replacement;
      } else {
        _editingMathNode.className = isBlockMode ? 'note-math-block' : 'note-math';
        if (isBlockMode) _editingMathNode.setAttribute('data-math-mode', 'block');
        else _editingMathNode.removeAttribute('data-math-mode');
        _editingMathNode.setAttribute('data-latex', rawLatex);
        _editingMathNode.setAttribute('contenteditable', 'false');
        _editingMathNode.setAttribute('title', `LaTeX: ${safeLatex} (${isBlockMode ? 'Block' : 'Inline'})`);
        _editingMathNode.innerHTML = rendered;
      }
    } else {
      _mathTargetEditor.focus();
      const node = document.createElement(isBlockMode ? 'div' : 'span');
      node.className = isBlockMode ? 'note-math-block' : 'note-math';
      if (isBlockMode) node.setAttribute('data-math-mode', 'block');
      node.setAttribute('data-latex', rawLatex);
      node.setAttribute('contenteditable', 'false');
      node.setAttribute('title', `LaTeX: ${safeLatex} (${isBlockMode ? 'Block' : 'Inline'})`);
      node.innerHTML = rendered;

      const sel = window.getSelection();
      if (_mathSavedRange && sel) {
        sel.removeAllRanges();
        sel.addRange(_mathSavedRange);
      }
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(node);
        range.setStartAfter(node);
        range.setEndAfter(node);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        _mathTargetEditor.appendChild(node);
      }
    }

    _mathTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    closeMathFormulaEditor();
  }

  popover.querySelector('.math-close-btn')?.addEventListener('click', closeMathFormulaEditor);
  popover.querySelector('.math-btn-cancel')?.addEventListener('click', closeMathFormulaEditor);
  popover.querySelector('.math-btn-apply')?.addEventListener('click', applyFormula);

  let targetRect: DOMRect | null = null;
  if (_editingMathNode) {
    targetRect = _editingMathNode.getBoundingClientRect();
  } else if (_mathSavedRange) {
    targetRect = _mathSavedRange.getBoundingClientRect();
  }

  if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
    let top = targetRect.bottom + 8;
    let left = targetRect.left;
    const popoverWidth = 380;
    const popoverHeight = 280;
    if (left + popoverWidth > window.innerWidth - 16) {
      left = Math.max(16, window.innerWidth - popoverWidth - 16);
    }
    if (top + popoverHeight > window.innerHeight - 16) {
      top = Math.max(16, targetRect.top - popoverHeight - 10);
    }
    top = Math.max(16, Math.min(top, window.innerHeight - popoverHeight - 16));
    left = Math.max(16, Math.min(left, window.innerWidth - popoverWidth - 16));
    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
  } else {
    popover.style.top = '50%';
    popover.style.left = '50%';
    popover.style.transform = 'translate(-50%, -50%)';
  }

  if (window.PopoverManager) {
    window.PopoverManager.register('math-formula-editor', popover, {
      onClose: () => {
        if (_activeMathPopover) {
          _activeMathPopover.remove();
          _activeMathPopover = null;
        }
      }
    });
  }

  updatePreview();
  setTimeout(() => textarea.focus(), 50);
}
window.openMathFormulaEditor = openMathFormulaEditor;
