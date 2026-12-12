import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  BoldIcon,
  BulletListIcon,
  ChecklistIcon,
  ClearFormattingIcon,
  CodeIcon,
  HighlightIcon,
  ItalicIcon,
  LinkIcon,
  NumberedListIcon,
  QuoteIcon,
  StrikeIcon,
  TableIcon,
  UnderlineIcon,
} from './Icons';

export interface FormatToolbarProps {
  id: string;
  onFormat: (command: string) => void;
  className?: string;
}

/**
 * Shared rich-text / proposal Markdown formatting toolbar used by the
 * Refactor Proposals modal and the Daily Review Step 4 integrated editor.
 */
export function FormatToolbar({
  id,
  onFormat,
  className = 'md-format-toolbar',
}: FormatToolbarProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      className={className}
      id={id}
      style={{ display: 'flex', alignItems: 'center', gap: '2px', flexWrap: 'nowrap' }}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement | null)?.closest('button')) e.preventDefault();
      }}
    >
      <button
        type="button"
        className="fmt-btn fmt-h1"
        title={t('editor.h1Tooltip', 'Heading 1')}
        data-i18n-title="editor.h1Tooltip"
        onClick={() => onFormat('h1set')}
      >
        H1
      </button>
      <button
        type="button"
        className="fmt-btn fmt-h2"
        title={t('editor.h2Tooltip', 'Heading 2')}
        data-i18n-title="editor.h2Tooltip"
        onClick={() => onFormat('h2set')}
      >
        H2
      </button>
      <button
        type="button"
        className="fmt-btn fmt-h3"
        title={t('editor.h3Tooltip', 'Heading 3')}
        data-i18n-title="editor.h3Tooltip"
        onClick={() => onFormat('h3')}
      >
        H3
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className="fmt-btn fmt-bold"
        title={t('editor.boldTooltip', 'Bold')}
        data-i18n-title="editor.boldTooltip"
        onClick={() => onFormat('bold')}
      >
        <BoldIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-italic"
        title={t('editor.italicTooltip', 'Italic')}
        data-i18n-title="editor.italicTooltip"
        onClick={() => onFormat('italic')}
      >
        <ItalicIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-underline"
        title={t('editor.underlineTooltip', 'Underline')}
        data-i18n-title="editor.underlineTooltip"
        onClick={() => onFormat('underline')}
      >
        <UnderlineIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-strike"
        title={t('editor.strikeTooltip', 'Strikethrough')}
        data-i18n-title="editor.strikeTooltip"
        onClick={() => onFormat('strike')}
      >
        <StrikeIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-highlight fmt-highlight-prominent"
        title={t('editor.highlightTooltip', 'Highlight')}
        data-i18n-title="editor.highlightTooltip"
        onClick={() => onFormat('mark')}
      >
        <HighlightIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className="fmt-btn fmt-code"
        title={t('editor.codeTooltip', 'Inline code')}
        data-i18n-title="editor.codeTooltip"
        onClick={() => onFormat('code')}
      >
        `
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.codeblockTooltip', 'Code block')}
        data-i18n-title="editor.codeblockTooltip"
        onClick={() => onFormat('codeblock')}
      >
        <CodeIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-quote"
        title={t('editor.blockquoteTooltip', 'Blockquote')}
        data-i18n-title="editor.blockquoteTooltip"
        onClick={() => onFormat('blockquote')}
      >
        <QuoteIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-clear"
        title={t('editor.clearFormattingTooltip', 'Clear formatting')}
        data-i18n-title="editor.clearFormattingTooltip"
        onClick={() => onFormat('clear')}
      >
        <ClearFormattingIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className="fmt-btn"
        title={t('editor.ulTooltip', 'Bullet list')}
        data-i18n-title="editor.ulTooltip"
        onClick={() => onFormat('ul')}
      >
        <BulletListIcon />
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.olTooltip', 'Numbered list')}
        data-i18n-title="editor.olTooltip"
        onClick={() => onFormat('ol')}
      >
        <NumberedListIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-checklist"
        title={t('editor.checklistTooltip', 'Checklist')}
        data-i18n-title="editor.checklistTooltip"
        onClick={() => onFormat('checklist')}
      >
        <ChecklistIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className="fmt-btn"
        title={t('editor.hrTooltip', 'Horizontal rule')}
        data-i18n-title="editor.hrTooltip"
        onClick={() => onFormat('hr')}
      >
        —
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.linkTooltip', 'Insert link')}
        data-i18n-title="editor.linkTooltip"
        onClick={() => onFormat('link')}
      >
        <LinkIcon />
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.tableTooltip', 'Table')}
        data-i18n-title="editor.tableTooltip"
        onClick={() => onFormat('table')}
      >
        <TableIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-math"
        title={t('editor.mathTooltip', 'LaTeX formula')}
        data-i18n-title="editor.mathTooltip"
        onClick={() => onFormat('math')}
      >
        <span className="fmt-math-fx">fx</span>
      </button>
    </div>
  );
}
