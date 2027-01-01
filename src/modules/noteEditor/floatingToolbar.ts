// The small toolbar beside selected text.
import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { formatRichTextInEditor } from './richText';
import { toggleTodoPriority } from './todoMarkers';

declare function t(key: string, params?: Record<string, unknown> | string): string;

export let _floatingFormatToolbar: HTMLElement | null = null;

export function hideFloatingFormatToolbar(): void {
  if (_floatingFormatToolbar) {
    _floatingFormatToolbar.style.opacity = '0';
    _floatingFormatToolbar.style.pointerEvents = 'none';
    setTimeout(() => {
      if (_floatingFormatToolbar && _floatingFormatToolbar.style.opacity === '0') {
        _floatingFormatToolbar.remove();
        _floatingFormatToolbar = null;
      }
    }, 150);
  }
}

export function updateFloatingFormatToolbarPosition(_targetEditor?: HTMLElement | null): void {
  if (!_floatingFormatToolbar) return;
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) {
    hideFloatingFormatToolbar();
    return;
  }
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hideFloatingFormatToolbar();
    return;
  }

  const tbRect = _floatingFormatToolbar.getBoundingClientRect();
  let top = rect.top + editorWindow().scrollY - tbRect.height - 8;
  let left = rect.left + editorWindow().scrollX + (rect.width / 2) - (tbRect.width / 2);

  // If top is offscreen above viewport, position below selection
  if (top < editorWindow().scrollY + 8) {
    top = rect.bottom + editorWindow().scrollY + 8;
  }

  // Horizontal screen boundary safety
  if (left < 8) left = 8;
  if (left + tbRect.width > editorWindow().innerWidth - 8) {
    left = editorWindow().innerWidth - tbRect.width - 8;
  }

  _floatingFormatToolbar.style.top = `${top}px`;
  _floatingFormatToolbar.style.left = `${left}px`;
  _floatingFormatToolbar.style.opacity = '1';
  _floatingFormatToolbar.style.pointerEvents = 'auto';
}

export function showFloatingFormatToolbarForSelection(targetEditor: HTMLElement | null): void {
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) {
    hideFloatingFormatToolbar();
    return;
  }

  const text = selection.toString().trim();
  if (!text) {
    hideFloatingFormatToolbar();
    return;
  }

  const range = selection.getRangeAt(0);
  if (!targetEditor || !targetEditor.contains(range.commonAncestorContainer)) {
    hideFloatingFormatToolbar();
    return;
  }

  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hideFloatingFormatToolbar();
    return;
  }

  if (!_floatingFormatToolbar) {
    _floatingFormatToolbar = document.createElement('div');
    _floatingFormatToolbar.className = 'floating-format-toolbar';
    _floatingFormatToolbar.setAttribute('contenteditable', 'false');
  }
  if (_floatingFormatToolbar.parentNode !== editorDocument().body) editorDocument().body.appendChild(_floatingFormatToolbar);

  const makeBtn = (icon: string, labelKey: string, fallbackTitle: string, action: () => void): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'floating-fmt-btn';
    btn.innerHTML = icon;
    const titleText = (typeof t === 'function' ? t(labelKey) : '') || fallbackTitle;
    btn.title = titleText;
    btn.setAttribute('aria-label', titleText);
    btn.addEventListener('mousedown', (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      action();
      updateFloatingFormatToolbarPosition(targetEditor);
    });
    return btn;
  };

  const svgHighlight = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h3l6-6"/><path d="m22 6-4.6-4.6a1 1 0 0 0-1.4 0L5 12l7 7 10-10a1 1 0 0 0 0-1.4z"/></svg>`;
  const svgTodo = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
  const svgLink = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
  const svgChecklist = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
  const svgQuote = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></svg>`;
  const svgClear = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><path d="M4 20h16"/></svg>`;

  _floatingFormatToolbar.innerHTML = '';
  _floatingFormatToolbar.appendChild(makeBtn('<b>B</b>', 'editor.boldTooltip', 'Bold', () => formatRichTextInEditor(targetEditor, 'bold')));
  _floatingFormatToolbar.appendChild(makeBtn('<i>I</i>', 'editor.italicTooltip', 'Italic', () => formatRichTextInEditor(targetEditor, 'italic')));
  _floatingFormatToolbar.appendChild(makeBtn('<u>U</u>', 'editor.underlineTooltip', 'Underline', () => formatRichTextInEditor(targetEditor, 'underline')));
  _floatingFormatToolbar.appendChild(makeBtn('<s>S</s>', 'editor.strikeTooltip', 'Strikethrough', () => formatRichTextInEditor(targetEditor, 'strike')));
  _floatingFormatToolbar.appendChild(makeBtn(svgHighlight, 'editor.highlightTextTooltip', 'Highlight', () => formatRichTextInEditor(targetEditor, 'mark')));
  _floatingFormatToolbar.appendChild(makeBtn('<span style="font-family:monospace;font-size:12px;font-weight:700;">`</span>', 'editor.codeTooltip', 'Code', () => formatRichTextInEditor(targetEditor, 'code')));
  _floatingFormatToolbar.appendChild(makeBtn(svgTodo, 'editor.addTodoBtn', 'Create Todo', () => toggleTodoPriority('Medium')));
  _floatingFormatToolbar.appendChild(makeBtn('<i>fx</i>', 'editor.mathTooltip', 'Formula', () => formatRichTextInEditor(targetEditor, 'math')));
  _floatingFormatToolbar.appendChild(makeBtn(svgLink, 'editor.linkTooltip', 'Link', () => formatRichTextInEditor(targetEditor, 'link')));

  const sep1 = document.createElement('span');
  sep1.className = 'floating-fmt-sep';
  _floatingFormatToolbar.appendChild(sep1);

  _floatingFormatToolbar.appendChild(makeBtn('H1', 'editor.h1Tooltip', 'Heading 1', () => formatRichTextInEditor(targetEditor, 'h1')));
  _floatingFormatToolbar.appendChild(makeBtn('H2', 'editor.h2Tooltip', 'Heading 2', () => formatRichTextInEditor(targetEditor, 'h2')));
  _floatingFormatToolbar.appendChild(makeBtn('H3', 'editor.h3Tooltip', 'Heading 3', () => formatRichTextInEditor(targetEditor, 'h3')));
  _floatingFormatToolbar.appendChild(makeBtn(svgChecklist, 'editor.checklistTooltip', 'Checklist', () => formatRichTextInEditor(targetEditor, 'checklist')));
  _floatingFormatToolbar.appendChild(makeBtn('•', 'editor.ulTooltip', 'Bullet List', () => formatRichTextInEditor(targetEditor, 'ul')));
  _floatingFormatToolbar.appendChild(makeBtn('1.', 'editor.olTooltip', 'Numbered List', () => formatRichTextInEditor(targetEditor, 'ol')));
  _floatingFormatToolbar.appendChild(makeBtn(svgQuote, 'editor.blockquoteTooltip', 'Quote', () => formatRichTextInEditor(targetEditor, 'blockquote')));

  const sep2 = document.createElement('span');
  sep2.className = 'floating-fmt-sep';
  _floatingFormatToolbar.appendChild(sep2);

  _floatingFormatToolbar.appendChild(makeBtn(svgClear, 'editor.clearFormattingTooltip', 'Clear Formatting', () => formatRichTextInEditor(targetEditor, 'clear')));

  updateFloatingFormatToolbarPosition(targetEditor);
}

listenInNoteDocuments('mousedown', (e: MouseEvent) => {
  if (_floatingFormatToolbar && !_floatingFormatToolbar.contains(e.target as Node | null)) {
    const selection = editorWindow().getSelection();
    if (!selection || selection.isCollapsed) {
      hideFloatingFormatToolbar();
    }
  }
});

// The toolbar stays beside the selected text while the page scrolls
listenInNoteDocuments('scroll', () => {
  if (_floatingFormatToolbar) updateFloatingFormatToolbarPosition();
}, { capture: true, passive: true });
