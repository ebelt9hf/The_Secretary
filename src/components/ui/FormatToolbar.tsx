import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { NoteEditorFormatKey } from '../../types/secretary';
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
  /** Ref of the editor whose active formats the buttons show. */
  editorRef?: React.RefObject<HTMLElement | null>;
  onFormat: (command: string) => void;
  className?: string;
}

/**
 * Shared rich-text / proposal Markdown formatting toolbar used by the
 * Refactor Proposals modal and the Daily Review Step 4 integrated editor.
 */
export function FormatToolbar({
  id,
  editorRef,
  onFormat,
  className = 'md-format-toolbar',
}: FormatToolbarProps): React.ReactElement {
  const { t } = useI18n();
  const [activeFormats, setActiveFormats] = useState('');

  const showActiveFormats = useCallback(() => {
    const editor = editorRef?.current ?? null;
    const formats = (editor && window.getActiveFormats?.(editor)) || {};
    setActiveFormats(Object.entries(formats).filter(([, isOn]) => isOn).map(([key]) => key).join(' '));
  }, [editorRef]);

  useEffect(() => {
    document.addEventListener('selectionchange', showActiveFormats);
    return () => document.removeEventListener('selectionchange', showActiveFormats);
  }, [showActiveFormats]);

  const buttonClass = (key: NoteEditorFormatKey, extra = '') =>
    `fmt-btn${extra ? ` ${extra}` : ''}${activeFormats.split(' ').includes(key) ? ' on' : ''}`;
  // Formatting text that stays selected fires no selectionchange
  const format = (command: string) => {
    onFormat(command);
    showActiveFormats();
  };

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
        className={buttonClass('h1', 'fmt-h1')}
        title={t('editor.h1Tooltip', 'Heading 1')}
        data-i18n-title="editor.h1Tooltip"
        onClick={() => format('h1set')}
      >
        H1
      </button>
      <button
        type="button"
        className={buttonClass('h2', 'fmt-h2')}
        title={t('editor.h2Tooltip', 'Heading 2')}
        data-i18n-title="editor.h2Tooltip"
        onClick={() => format('h2set')}
      >
        H2
      </button>
      <button
        type="button"
        className={buttonClass('h3', 'fmt-h3')}
        title={t('editor.h3Tooltip', 'Heading 3')}
        data-i18n-title="editor.h3Tooltip"
        onClick={() => format('h3')}
      >
        H3
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className={buttonClass('bold', 'fmt-bold')}
        title={t('editor.boldTooltip', 'Bold')}
        data-i18n-title="editor.boldTooltip"
        onClick={() => format('bold')}
      >
        <BoldIcon />
      </button>
      <button
        type="button"
        className={buttonClass('italic', 'fmt-italic')}
        title={t('editor.italicTooltip', 'Italic')}
        data-i18n-title="editor.italicTooltip"
        onClick={() => format('italic')}
      >
        <ItalicIcon />
      </button>
      <button
        type="button"
        className={buttonClass('underline', 'fmt-underline')}
        title={t('editor.underlineTooltip', 'Underline')}
        data-i18n-title="editor.underlineTooltip"
        onClick={() => format('underline')}
      >
        <UnderlineIcon />
      </button>
      <button
        type="button"
        className={buttonClass('strike', 'fmt-strike')}
        title={t('editor.strikeTooltip', 'Strikethrough')}
        data-i18n-title="editor.strikeTooltip"
        onClick={() => format('strike')}
      >
        <StrikeIcon />
      </button>
      <button
        type="button"
        className={buttonClass('highlight', 'fmt-highlight fmt-highlight-prominent')}
        title={t('editor.highlightTooltip', 'Highlight')}
        data-i18n-title="editor.highlightTooltip"
        onClick={() => format('mark')}
      >
        <HighlightIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className={buttonClass('code', 'fmt-code')}
        title={t('editor.codeTooltip', 'Inline code')}
        data-i18n-title="editor.codeTooltip"
        onClick={() => format('code')}
      >
        `
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.codeblockTooltip', 'Code block')}
        data-i18n-title="editor.codeblockTooltip"
        onClick={() => format('codeblock')}
      >
        <CodeIcon />
      </button>
      <button
        type="button"
        className={buttonClass('quote', 'fmt-quote')}
        title={t('editor.blockquoteTooltip', 'Blockquote')}
        data-i18n-title="editor.blockquoteTooltip"
        onClick={() => format('blockquote')}
      >
        <QuoteIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-clear"
        title={t('editor.clearFormattingTooltip', 'Clear formatting')}
        data-i18n-title="editor.clearFormattingTooltip"
        onClick={() => format('clear')}
      >
        <ClearFormattingIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className={buttonClass('ul')}
        title={t('editor.ulTooltip', 'Bullet list')}
        data-i18n-title="editor.ulTooltip"
        onClick={() => format('ul')}
      >
        <BulletListIcon />
      </button>
      <button
        type="button"
        className={buttonClass('ol')}
        title={t('editor.olTooltip', 'Numbered list')}
        data-i18n-title="editor.olTooltip"
        onClick={() => format('ol')}
      >
        <NumberedListIcon />
      </button>
      <button
        type="button"
        className={buttonClass('checklist', 'fmt-checklist')}
        title={t('editor.checklistTooltip', 'Checklist')}
        data-i18n-title="editor.checklistTooltip"
        onClick={() => format('checklist')}
      >
        <ChecklistIcon />
      </button>

      <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />

      <button
        type="button"
        className="fmt-btn"
        title={t('editor.hrTooltip', 'Horizontal rule')}
        data-i18n-title="editor.hrTooltip"
        onClick={() => format('hr')}
      >
        —
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.linkTooltip', 'Insert link')}
        data-i18n-title="editor.linkTooltip"
        onClick={() => format('link')}
      >
        <LinkIcon />
      </button>
      <button
        type="button"
        className="fmt-btn"
        title={t('editor.tableTooltip', 'Table')}
        data-i18n-title="editor.tableTooltip"
        onClick={() => format('table')}
      >
        <TableIcon />
      </button>
      <button
        type="button"
        className="fmt-btn fmt-math"
        title={t('editor.mathTooltip', 'LaTeX formula')}
        data-i18n-title="editor.mathTooltip"
        onClick={() => format('math')}
      >
        <span className="fmt-math-fx">fx</span>
      </button>
    </div>
  );
}
