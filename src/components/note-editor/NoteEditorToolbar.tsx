import React, { useEffect, useRef, useState } from 'react';
import { useNoteBinder } from '../../services/noteSessions';
import { useI18n } from '../../bridge/useI18n';
import {
  registerFormatAaButtonElement,
  registerFormatAaPopoverElement,
  registerInsertItemsButtonElement,
  registerInsertItemsPopoverElement,
  registerLinkNoteButtonElement,
  registerTodoLinkButtonElement,
} from '../../store/noteEditorHostStore';
import { pickImages } from '../../modules/noteEditor/insertImages';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import type { NoteEditorFormatKey } from '../../types/secretary';
import {
  BoldIcon,
  BulletListIcon,
  ChecklistIcon,
  ChevronDownIcon,
  ClearFormattingIcon,
  CodeIcon,
  HighlightIcon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  MinusIcon,
  NumberedListIcon,
  PlusIcon,
  QuoteIcon,
  StrikeIcon,
  TableIcon,
  UnderlineIcon,
} from '../ui/Icons';

const RESTRICTED_STYLE: React.CSSProperties = { opacity: 0.4, pointerEvents: 'none' };

function popoverStyle(position: { top: number; left: number } | null): React.CSSProperties {
  return position
    ? { display: 'flex', position: 'fixed', top: `${position.top}px`, left: `${position.left}px` }
    : { display: 'none' };
}

/** Which scroll arrows show, and horizontal scrolling with the mouse wheel. */
function useToolbarScroll(toolbarRef: React.RefObject<HTMLDivElement | null>): { left: boolean; right: boolean } {
  const [arrows, setArrows] = useState({ left: false, right: false });

  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return undefined;
    const update = (): void => {
      const { scrollLeft, scrollWidth, clientWidth } = toolbar;
      const left = scrollWidth > clientWidth && scrollLeft > 2;
      const right = scrollWidth > clientWidth && scrollLeft < scrollWidth - clientWidth - 2;
      setArrows((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    const onWheel = (e: WheelEvent): void => {
      if (e.deltaY === 0) return;
      e.preventDefault();
      toolbar.scrollLeft += e.deltaY;
    };
    // Not passive: React's onWheel could not prevent the page from scrolling.
    toolbar.addEventListener('wheel', onWheel, { passive: false });
    toolbar.addEventListener('scroll', update);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    if (observer) observer.observe(toolbar);
    else window.addEventListener('resize', update);
    update();
    return () => {
      toolbar.removeEventListener('wheel', onWheel);
      toolbar.removeEventListener('scroll', update);
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [toolbarRef]);

  return arrows;
}

/**
 * Formatting, Zoom, Style Popover ('Aa'), and Insert Items Popover Toolbar (`#edit-toolbar`).
 */
export function NoteEditorToolbar(): React.ReactElement {
  const bind = useNoteBinder();
  const { t } = useI18n();
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const arrows = useToolbarScroll(toolbarRef);
  const isViewMode = noteEditorRepository.useValue('isViewMode');
  const zoomLabel = noteEditorRepository.useValue('zoomLabel');
  const formatStates = noteEditorRepository.useValue('formatStates');
  const hasTodoTag = noteEditorRepository.useValue('hasTodoTag');
  const isSummaryFocused = noteEditorRepository.useValue('isSummaryFocused');
  const formatPopover = noteEditorRepository.useValue('formatPopover');
  const insertPopover = noteEditorRepository.useValue('insertPopover');

  const fmtClass = (key: NoteEditorFormatKey, extra = ''): string =>
    `fmt-btn${extra ? ` ${extra}` : ''}${formatStates[key] ? ' on' : ''}`;
  // Not available in the summary field.
  const restricted = { disabled: isSummaryFocused, style: isSummaryFocused ? RESTRICTED_STYLE : undefined };
  const viewModeStyle: React.CSSProperties | undefined = isViewMode ? { display: 'none' } : undefined;

  return (
    <div className="edit-toolbar-wrapper" style={viewModeStyle}>
      <div ref={toolbarRef} className="edit-toolbar edit-toolbar-modern" id="edit-toolbar" style={viewModeStyle}>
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
          <MinusIcon size={12} strokeWidth={2.2} />
        </button>
        <span
          id="editor-zoom-label"
          className="zoom-label"
          onClick={() => window.zoomEditor?.(0)}
          title={t('editor.resetZoomTooltip', 'Reset Zoom to 100%')}
          style={{
            fontSize: 'var(--font-size-caption)',
            fontWeight: 700,
            padding: '0 4px',
            minWidth: '38px',
            textAlign: 'center',
            cursor: 'pointer',
            userSelect: 'none',
            color: 'var(--text-muted)',
          }}
        >
          {zoomLabel}
        </span>
        <button
          type="button"
          id="editor-zoom-in-btn"
          className="fmt-btn"
          onClick={() => window.zoomEditor?.(1)}
          title={t('editor.zoomInTooltip', 'Zoom In')}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <PlusIcon size={12} strokeWidth={2.2} />
        </button>
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      {/* Format group & progressive disclosure */}
      <div className="md-format-toolbar" id="md-format-toolbar">
        {/* Segment: Progressive Disclosure 'Aa' Format Trigger */}
        <div className="toolbar-group format-aa-toolbar-group">
          <button
            ref={bind(registerFormatAaButtonElement)}
            type="button"
            id="btn-format-aa"
            className={`fmt-btn fmt-btn-aa${formatPopover ? ' active' : ''}${formatStates.hasActiveStyle ? ' has-active-style' : ''}`}
            onClick={(e) => window.toggleFormatAaPopover?.(e)}
            title={t('editor.formatAaTooltip', 'Text formatting and styles')}
            aria-haspopup="true"
            aria-expanded={formatPopover ? 'true' : 'false'}
          >
            <span className="aa-glyph">Aa</span>
            <span className="aa-chevron"><ChevronDownIcon size={12} /></span>
          </button>
        </div>

        <div className="toolbar-divider" aria-hidden="true" />

        {/* Segment: Lists & Structure (High Frequency) */}
        <div className="toolbar-group">
          <button
            type="button"
            className={fmtClass('checklist', 'fmt-checklist')}
            {...restricted}
            id="fmt-btn-checklist"
            title={t('editor.checklistTooltip', 'Checklist')}
            onClick={() => window.insertMd?.('checklist')}
          >
            <ChecklistIcon />
          </button>
          <button
            type="button"
            id="fmt-btn-ul"
            className={fmtClass('ul')}
            title={t('editor.ulTooltip', 'Bullet list')}
            onClick={() => window.insertMd?.('ul')}
          >
            <BulletListIcon />
          </button>
          <button
            type="button"
            id="fmt-btn-ol"
            className={fmtClass('ol')}
            title={t('editor.olTooltip', 'Numbered list')}
            onClick={() => window.insertMd?.('ol')}
          >
            <NumberedListIcon />
          </button>
          <button
            type="button"
            className="fmt-btn"
            {...restricted}
            id="fmt-btn-table"
            title={t('editor.tableTooltip', 'Table')}
            onClick={() => window.insertMd?.('table')}
          >
            <TableIcon />
          </button>
          <button
            type="button"
            className="fmt-btn"
            {...restricted}
            id="fmt-btn-image"
            title={t('editor.insertImage', 'Insert image')}
            aria-label={t('editor.insertImage', 'Insert image')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={pickImages}
          >
            <ImageIcon />
          </button>
          <button
            type="button"
            className="fmt-btn"
            {...restricted}
            id="fmt-btn-link"
            title={t('editor.linkTooltip', 'Insert link')}
            onClick={() => window.insertMd?.('link')}
          >
            <LinkIcon />
          </button>
          <button
            ref={bind(registerLinkNoteButtonElement)}
            type="button"
            className="fmt-btn fmt-link-note"
            {...restricted}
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
          ref={bind(registerFormatAaPopoverElement)}
          style={popoverStyle(formatPopover)}
          id="format-aa-popover"
          className="format-aa-popover"
          role="dialog"
          aria-label={t('editor.textFormatting', 'Text formatting')}
        >
          <div className="popover-section">
            <span className="popover-section-label">{t('editor.styleSection', 'Style')}</span>
            <div className="popover-heading-group">
              <button
                type="button"
                className={fmtClass('h1', 'fmt-h1')}
                id="fmt-btn-h1"
                title={t('editor.h1Tooltip', 'Heading 1')}
                onClick={() => window.insertMd?.('h1set')}
              >
                H1
              </button>
              <button
                type="button"
                className={fmtClass('h2', 'fmt-h2')}
                id="fmt-btn-h2"
                title={t('editor.h2Tooltip', 'Heading 2')}
                onClick={() => window.insertMd?.('h2set')}
              >
                H2
              </button>
              <button
                type="button"
                className={fmtClass('h3', 'fmt-h3')}
                {...restricted}
                id="fmt-btn-h3"
                title={t('editor.h3Tooltip', 'Heading 3')}
                onClick={() => window.insertMd?.('h3')}
              >
                H3
              </button>
              <button
                type="button"
                className={fmtClass('p', 'fmt-p')}
                id="fmt-btn-p"
                title={t('editor.paragraphTooltip', 'Body text')}
                onClick={() => window.insertMd?.('p')}
              >
                ¶ {t('editor.paragraph', 'Body text')}
              </button>
            </div>
          </div>

          <div className="popover-section">
            <span className="popover-section-label">{t('editor.characterSection', 'Character')}</span>
            <div className="popover-inline-grid">
              <button
                type="button"
                className={fmtClass('bold', 'fmt-bold')}
                id="fmt-btn-bold"
                title={t('editor.boldTooltip', 'Bold')}
                onClick={() => window.insertMd?.('bold')}
              >
                <BoldIcon />
              </button>
              <button
                type="button"
                className={fmtClass('italic', 'fmt-italic')}
                id="fmt-btn-italic"
                title={t('editor.italicTooltip', 'Italic')}
                onClick={() => window.insertMd?.('italic')}
              >
                <ItalicIcon />
              </button>
              <button
                type="button"
                className={fmtClass('underline', 'fmt-underline')}
                id="fmt-btn-underline"
                title={t('editor.underlineTooltip', 'Underline')}
                onClick={() => window.insertMd?.('underline')}
              >
                <UnderlineIcon />
              </button>
              <button
                type="button"
                className={fmtClass('strike', 'fmt-strike')}
                id="fmt-btn-strike"
                title={t('editor.strikeTooltip', 'Strikethrough')}
                onClick={() => window.insertMd?.('strike')}
              >
                <StrikeIcon />
              </button>
              <button
                type="button"
                className={fmtClass('code', 'fmt-code')}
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
                className={fmtClass('quote', 'fmt-quote')}
                id="fmt-btn-quote"
                title={t('editor.blockquoteTooltip', 'Blockquote')}
                onClick={() => window.insertMd?.('blockquote')}
              >
                <QuoteIcon />
                <span>{t('editor.blockquote', 'Quote')}</span>
              </button>
              <button
                type="button"
                className="fmt-btn"
                id="fmt-btn-codeblock"
                title={t('editor.codeblockTooltip', 'Code block')}
                onClick={() => window.insertMd?.('codeblock')}
              >
                <CodeIcon />
                <span>{t('editor.code', 'Inline Code')}</span>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-math"
                id="fmt-btn-math"
                title={t('editor.mathTooltip', 'LaTeX formula')}
                onClick={() => window.insertMd?.('math')}
              >
                <span className="fmt-math-fx">fx</span>
                <span>{t('editor.math', 'Formula')}</span>
              </button>
              <button
                type="button"
                id="md-highlight-btn"
                className={fmtClass('highlight', 'fmt-highlight fmt-highlight-prominent')}
                title={t('editor.highlightTooltip', 'Key idea')}
                onClick={() => window.insertMd?.('mark')}
              >
                <HighlightIcon />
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
              <ClearFormattingIcon />
              <span>{t('editor.clearFormatting', 'Clear formatting')}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      {/* Insert items progressive disclosure group */}
      <div className="toolbar-group insert-items-toolbar-group" id="todo-priority-toolbar" style={isSummaryFocused ? RESTRICTED_STYLE : undefined}>
        <button
          ref={bind(registerInsertItemsButtonElement)}
          type="button"
          id="btn-insert-items"
          className={`fmt-btn fmt-btn-insert${insertPopover ? ' active' : ''}`}
          disabled={isSummaryFocused}
          onClick={(e) => window.toggleInsertItemsPopover?.(e)}
          title={t('editor.insertItemsTooltip', 'Insert items (tasks, decisions, links, templates)')}
          aria-haspopup="true"
          aria-expanded={insertPopover ? 'true' : 'false'}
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
          <span className="insert-chevron"><ChevronDownIcon size={12} /></span>
        </button>

        {/* Insert Items Popover (Progressive Disclosure) */}
        <div
          ref={bind(registerInsertItemsPopoverElement)}
          style={popoverStyle(insertPopover)}
          id="insert-items-popover"
          className="format-aa-popover insert-items-popover"
          role="dialog"
          aria-label={t('editor.insertMenu', 'Insert')}
        >
          <div className="popover-section">
            <span className="popover-section-label">{t('editor.itemsSection', 'Insert Elements')}</span>
            <div className="popover-action-list">
              <button
                type="button"
                id="todo-btn-add"
                className={`popover-action-item${hasTodoTag ? ' active' : ''}`}
                disabled={isSummaryFocused}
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
                disabled={isSummaryFocused}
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
                disabled={isSummaryFocused}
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
                ref={bind(registerTodoLinkButtonElement)}
                type="button"
                id="todo-link-btn"
                className="popover-action-item"
                disabled={isSummaryFocused}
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
                disabled={isSummaryFocused}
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
        className={`toolbar-scroll-btn scroll-left${arrows.left ? ' visible' : ''}`}
        onClick={() => toolbarRef.current?.scrollBy({ left: -150, behavior: 'smooth' })}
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
        className={`toolbar-scroll-btn scroll-right${arrows.right ? ' visible' : ''}`}
        onClick={() => toolbarRef.current?.scrollBy({ left: 150, behavior: 'smooth' })}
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
