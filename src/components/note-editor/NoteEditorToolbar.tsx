import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { initHiddenDisplay } from './noteEditorCallbacks';

/**
 * Formatting, Zoom, Style Popover ('Aa'), and Insert Items Popover Toolbar (`#edit-toolbar`).
 */
export function NoteEditorToolbar(): React.ReactElement {
  const { t } = useI18n();

  return (
    <div className="edit-toolbar-wrapper">
      <div className="edit-toolbar edit-toolbar-modern" id="edit-toolbar">
      {/* Segment: Zoom controls */}
      <div className="toolbar-group editor-zoom-toolbar" style={{ display: 'flex', alignItems: 'center', gap: '.25rem' }}>
        <button
          type="button"
          id="editor-zoom-out-btn"
          className="fmt-btn"
          onClick={() => window.zoomEditor?.(-1)}
          title={t('editor.zoomOutTooltip', 'Zoom Out')}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
        <span
          id="editor-zoom-label"
          className="zoom-label"
          onClick={() => window.zoomEditor?.(0)}
          title={t('editor.resetZoomTooltip', 'Reset Zoom to 100%')}
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            padding: '0 4px',
            minWidth: '38px',
            textAlign: 'center',
            cursor: 'pointer',
            userSelect: 'none',
            color: 'var(--text-muted)',
          }}
        >
          100%
        </span>
        <button
          type="button"
          id="editor-zoom-in-btn"
          className="fmt-btn"
          onClick={() => window.zoomEditor?.(1)}
          title={t('editor.zoomInTooltip', 'Zoom In')}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      {/* Format group & progressive disclosure */}
      <div className="md-format-toolbar" id="md-format-toolbar">
        {/* Segment: Progressive Disclosure 'Aa' Format Trigger */}
        <div className="toolbar-group format-aa-toolbar-group">
          <button
            type="button"
            id="btn-format-aa"
            className="fmt-btn fmt-btn-aa"
            onClick={(e) => window.toggleFormatAaPopover?.(e)}
            title={t('editor.formatAaTooltip', 'Text formatting and styles')}
            aria-haspopup="true"
            aria-expanded="false"
          >
            <span className="aa-glyph">Aa</span>
            <span className="aa-chevron">▾</span>
          </button>
        </div>

        <div className="toolbar-divider" aria-hidden="true" />

        {/* Segment: Lists & Structure (High Frequency) */}
        <div className="toolbar-group">
          <button
            type="button"
            className="fmt-btn fmt-checklist"
            id="fmt-btn-checklist"
            title={t('editor.checklistTooltip', 'Checklist')}
            onClick={() => window.insertMd?.('checklist')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="9 11 12 14 22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </button>
          <button
            type="button"
            id="fmt-btn-ul"
            className="fmt-btn"
            title={t('editor.ulTooltip', 'Bullet list')}
            onClick={() => window.insertMd?.('ul')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
          </button>
          <button
            type="button"
            id="fmt-btn-ol"
            className="fmt-btn"
            title={t('editor.olTooltip', 'Numbered list')}
            onClick={() => window.insertMd?.('ol')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="10" y1="6" x2="21" y2="6" />
              <line x1="10" y1="12" x2="21" y2="12" />
              <line x1="10" y1="18" x2="21" y2="18" />
              <path d="M4 6h1v4" />
              <path d="M4 10h2" />
              <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
            </svg>
          </button>
          <button
            type="button"
            className="fmt-btn"
            id="fmt-btn-table"
            title={t('editor.tableTooltip', 'Table')}
            onClick={() => window.insertMd?.('table')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="3" y1="15" x2="21" y2="15" />
              <line x1="12" y1="3" x2="12" y2="21" />
            </svg>
          </button>
          <button
            type="button"
            className="fmt-btn"
            id="fmt-btn-link"
            title={t('editor.linkTooltip', 'Insert link')}
            onClick={() => window.insertMd?.('link')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </button>
          <button
            type="button"
            className="fmt-btn fmt-link-note"
            id="fmt-link-note-btn"
            title={t('editor.linkNoteTooltip', 'Link Note')}
            onClick={(e) => window.insertNoteLink?.(e.currentTarget)}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M10 13a2.5 2.5 0 0 0 3.54.54l1.5-1.5a2.5 2.5 0 0 0-3.54-3.54l-.7.7" />
            </svg>
          </button>
        </div>

        {/* Format Aa Popover (Progressive Disclosure) */}
        <div
          ref={initHiddenDisplay}
          id="format-aa-popover"
          className="format-aa-popover"
          role="dialog"
          aria-label="Text Formatting"
        >
          <div className="popover-section">
            <span className="popover-section-label">{t('editor.styleSection', 'Style')}</span>
            <div className="popover-heading-group">
              <button
                type="button"
                className="fmt-btn fmt-h1"
                id="fmt-btn-h1"
                title={t('editor.h1Tooltip', 'Heading 1')}
                onClick={() => window.insertMd?.('h1set')}
              >
                H1
              </button>
              <button
                type="button"
                className="fmt-btn fmt-h2"
                id="fmt-btn-h2"
                title={t('editor.h2Tooltip', 'Heading 2')}
                onClick={() => window.insertMd?.('h2set')}
              >
                H2
              </button>
              <button
                type="button"
                className="fmt-btn fmt-h3"
                id="fmt-btn-h3"
                title={t('editor.h3Tooltip', 'Heading 3')}
                onClick={() => window.insertMd?.('h3')}
              >
                H3
              </button>
              <button
                type="button"
                className="fmt-btn fmt-p"
                id="fmt-btn-p"
                title={t('editor.paragraphTooltip', 'Body text')}
                onClick={() => window.insertMd?.('p')}
              >
                ¶ Body
              </button>
            </div>
          </div>

          <div className="popover-section">
            <span className="popover-section-label">{t('editor.characterSection', 'Character')}</span>
            <div className="popover-inline-grid">
              <button
                type="button"
                className="fmt-btn fmt-bold"
                id="fmt-btn-bold"
                title={t('editor.boldTooltip', 'Bold')}
                onClick={() => window.insertMd?.('bold')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                  <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-italic"
                id="fmt-btn-italic"
                title={t('editor.italicTooltip', 'Italic')}
                onClick={() => window.insertMd?.('italic')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="19" y1="4" x2="10" y2="4" />
                  <line x1="14" y1="20" x2="5" y2="20" />
                  <line x1="15" y1="4" x2="9" y2="20" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-underline"
                id="fmt-btn-underline"
                title={t('editor.underlineTooltip', 'Underline')}
                onClick={() => window.insertMd?.('underline')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3" />
                  <line x1="4" y1="21" x2="20" y2="21" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-strike"
                id="fmt-btn-strike"
                title={t('editor.strikeTooltip', 'Strikethrough')}
                onClick={() => window.insertMd?.('strike')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M16 4H9a3 3 0 0 0-2.83 4H14a3 3 0 0 1 0 6H7" />
                  <line x1="4" y1="10" x2="20" y2="10" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-code"
                id="fmt-btn-code"
                title={t('editor.codeTooltip', 'Inline code')}
                onClick={() => window.insertMd?.('code')}
              >
                `
              </button>
            </div>
          </div>

          <div className="popover-section">
            <span className="popover-section-label">{t('editor.blocksSection', 'Blocks')}</span>
            <div className="popover-blocks-row">
              <button
                type="button"
                className="fmt-btn fmt-quote"
                id="fmt-btn-quote"
                title={t('editor.blockquoteTooltip', 'Blockquote')}
                onClick={() => window.insertMd?.('blockquote')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
                  <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
                </svg>
                <span>Quote</span>
              </button>
              <button
                type="button"
                className="fmt-btn"
                id="fmt-btn-codeblock"
                title={t('editor.codeblockTooltip', 'Code block')}
                onClick={() => window.insertMd?.('codeblock')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
                <span>Code</span>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-math"
                id="fmt-btn-math"
                title={t('editor.mathTooltip', 'LaTeX formula')}
                onClick={() => window.insertMd?.('math')}
              >
                <span
                  style={{
                    fontFamily: "'Times New Roman',serif",
                    fontStyle: 'italic',
                    fontWeight: 700,
                    fontSize: '12px',
                    letterSpacing: '-0.5px',
                  }}
                >
                  fx
                </span>
                <span>Math</span>
              </button>
              <button
                type="button"
                id="md-highlight-btn"
                className="fmt-btn fmt-highlight fmt-highlight-prominent"
                title={t('editor.highlightTooltip', 'Key idea')}
                onClick={() => window.insertMd?.('mark')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 11l-6 6v3h3l6-6" />
                  <path d="M22 6l-4.6-4.6a1 1 0 0 0-1.4 0L5 12l7 7 10-10a1 1 0 0 0 0-1.4z" />
                </svg>
                <span>{t('editor.keyIdeaBlock', 'Key Idea')}</span>
              </button>
            </div>
          </div>

          <div className="popover-footer">
            <button
              type="button"
              className="fmt-btn fmt-clear"
              id="fmt-clear-btn"
              title={t('editor.clearFormattingTooltip', 'Clear formatting')}
              onClick={() => window.insertMd?.('clear')}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <path d="M4 20h16" />
              </svg>
              <span>{t('editor.clearFormatting', 'Clear formatting')}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      {/* Insert items progressive disclosure group */}
      <div className="toolbar-group insert-items-toolbar-group" id="todo-priority-toolbar">
        <button
          type="button"
          id="btn-insert-items"
          className="fmt-btn fmt-btn-insert"
          onClick={(e) => window.toggleInsertItemsPopover?.(e)}
          title={t('editor.insertItemsTooltip', 'Insert items (tasks, decisions, links, templates)')}
          aria-haspopup="true"
          aria-expanded="false"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="16" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
          <span className="insert-label">{t('editor.insertMenu', 'Insert')}</span>
          <span className="insert-chevron">▾</span>
        </button>

        {/* Insert Items Popover (Progressive Disclosure) */}
        <div
          ref={initHiddenDisplay}
          id="insert-items-popover"
          className="format-aa-popover insert-items-popover"
          role="dialog"
          aria-label="Insert Items"
        >
          <div className="popover-section">
            <span className="popover-section-label">{t('editor.itemsSection', 'Insert Elements')}</span>
            <div className="popover-action-list">
              <button
                type="button"
                id="todo-btn-add"
                className="popover-action-item"
                onClick={() => {
                  window.toggleTodoPriority?.('Medium');
                  window.closeInsertItemsPopover?.();
                }}
                title={t('editor.insertTodoTooltip', 'Insert task checklist marker (defaults to Medium priority)')}
              >
                <div className="popover-action-icon">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="16" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                </div>
                <div className="popover-action-text">
                  <span className="popover-action-title">{t('editor.insertTodoTitle', 'Task / Todo')}</span>
                  <span className="popover-action-desc">
                    {t('editor.insertTodoDesc', 'Insert actionable task marker')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                id="decision-btn-add"
                className="popover-action-item"
                onClick={() => {
                  window.toggleDecision?.();
                  window.closeInsertItemsPopover?.();
                }}
                title={t('editor.insertDecisionTooltip', 'Insert inline Decision tag')}
              >
                <div className="popover-action-icon">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m14 13-8.3 8.3c-.9.9-2.5.9-3.4 0-.9-.9-.9-2.5 0-3.4L10.6 9.6" />
                    <path d="m16 15 4-4" />
                    <path d="m20.7 5.3-5.4 5.4-2.8-2.8 5.4-5.4c.8-.8 2-.8 2.8 0 .8.8.8 2.1 0 2.8z" />
                  </svg>
                </div>
                <div className="popover-action-text">
                  <span className="popover-action-title">{t('editor.insertDecisionTitle', 'Decision')}</span>
                  <span className="popover-action-desc">
                    {t('editor.insertDecisionDesc', 'Record an architectural or team decision')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                id="hr-btn-add"
                className="popover-action-item"
                onClick={() => {
                  window.insertMd?.('hr');
                  window.closeInsertItemsPopover?.();
                }}
                title={t('editor.hrTooltip', 'Insert horizontal dividing line separator')}
              >
                <div className="popover-action-icon">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="3" y1="12" x2="21" y2="12" />
                  </svg>
                </div>
                <div className="popover-action-text">
                  <span className="popover-action-title">{t('editor.insertLineTitle', 'Line / Divider')}</span>
                  <span className="popover-action-desc">
                    {t('editor.insertLineDesc', 'Insert a horizontal dividing line')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                id="todo-link-btn"
                className="popover-action-item"
                onClick={(e) => {
                  window.closeInsertItemsPopover?.();
                  window.showLinkTodoPicker?.(e);
                }}
                title={t('editor.linkTodoTooltip', 'Link to an existing todo at cursor position')}
              >
                <div className="popover-action-icon">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                </div>
                <div className="popover-action-text">
                  <span className="popover-action-title">{t('editor.linkTodoTitle', 'Link Existing Todo')}</span>
                  <span className="popover-action-desc">
                    {t('editor.linkTodoDesc', 'Reference an existing todo at cursor')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                id="btn-apply-template"
                className="popover-action-item"
                onClick={() => {
                  window.closeInsertItemsPopover?.();
                  window.openNoteTemplatePicker?.();
                }}
                title={t('templates.openPickerTooltip', 'Apply a structured template to this note')}
              >
                <div className="popover-action-icon">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <line x1="3" y1="9" x2="21" y2="9" />
                    <line x1="9" y1="21" x2="9" y2="9" />
                  </svg>
                </div>
                <div className="popover-action-text">
                  <span className="popover-action-title">{t('templates.templateBtn', 'Template')}</span>
                  <span className="popover-action-desc">
                    {t('templates.templateDesc', 'Apply a structured meeting or planning template')}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
      <button
        type="button"
        id="toolbar-scroll-left-btn"
        className="toolbar-scroll-btn scroll-left"
        onClick={() => document.getElementById('edit-toolbar')?.scrollBy({ left: -150, behavior: 'smooth' })}
        title={t('editor.scrollLeft', 'Scroll left')}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <button
        type="button"
        id="toolbar-scroll-right-btn"
        className="toolbar-scroll-btn scroll-right"
        onClick={() => document.getElementById('edit-toolbar')?.scrollBy({ left: 150, behavior: 'smooth' })}
        title={t('editor.scrollRight', 'Scroll right')}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>
  );
}
