import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  AssignTagGroupModalState,
  CreateWorkstreamModalState,
  WorkstreamHierarchyNotice,
  WorkstreamMatchedNoteItem,
  WorkstreamTagRuleValue,
  WorkstreamTagSuggestionOption,
} from '../../types/secretary';
import {
  AlertTriangleIcon,
  BrainIcon,
  BriefcaseIcon,
  CheckIcon,
  CloseIcon,
  DocIcon,
  InfoCircleIcon,
  LayersIcon,
  ScaleIcon,
  SparklesIcon,
  TagIcon,
  TrashIcon,
  UsersIcon,
} from '../ui/Icons';
import { PickerList } from '../ui/SearchableCombobox';
import { TabBar, type TabBarItem } from '../ui/TabBar';
import { TagChip } from '../ui/TagChip';
import { CollabModalBackdrop } from './CollabModals';
import { DialogWindowButton } from '../ui/DialogHost';

type TagDimension = 'group' | 'major' | 'topic';

const TAG_PALETTE: Record<
  TagDimension,
  { css: string; bg: string; fg: string }
> = {
  group: { css: 'group-tag', bg: '#bfdbfe', fg: '#1d4ed8' },
  major: { css: 'major-tag', bg: '#fde68a', fg: '#9a3412' },
  topic: { css: 'topic-tag', bg: '#bbf7d0', fg: '#166534' },
};

function renderTagTypeIcon(type: TagDimension, isWildcard: boolean, size = 11): React.ReactNode {
  if (isWildcard) return <LayersIcon size={size} />;
  if (type === 'group') return <UsersIcon size={size} />;
  if (type === 'major') return <BrainIcon size={size} />;
  return <TagIcon size={size} />;
}

interface WorkstreamEntityTagPillsProps {
  groupTag?: string;
  majorTag?: string;
  topicTag?: string;
}

function WorkstreamEntityTagPills({
  groupTag,
  majorTag,
  topicTag,
}: WorkstreamEntityTagPillsProps): React.ReactElement {
  return (
    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
      {groupTag ? (
        <span
          className="tag-pill group-tag"
          style={{ fontSize: 'var(--font-size-micro)', padding: '1px 5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
        >
          <UsersIcon size={11} />
          <span>{groupTag}</span>
        </span>
      ) : null}
      {majorTag ? (
        <span
          className="tag-pill major-tag"
          style={{ fontSize: 'var(--font-size-micro)', padding: '1px 5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
        >
          <BrainIcon size={11} />
          <span>{majorTag}</span>
        </span>
      ) : null}
      {topicTag ? (
        <span
          className="tag-pill topic-tag"
          style={{ fontSize: 'var(--font-size-micro)', padding: '1px 5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
        >
          <TagIcon size={11} />
          <span>{topicTag}</span>
        </span>
      ) : null}
    </div>
  );
}

interface WorkstreamMatchedNoteCardProps {
  note: WorkstreamMatchedNoteItem;
  tooltip: string;
  onOpenNote?: (path: string) => void;
}

function WorkstreamMatchedNoteCard({
  note,
  tooltip,
  onOpenNote,
}: WorkstreamMatchedNoteCardProps): React.ReactElement {
  return (
    <div
      className="workstream-note-card"
      style={{ padding: '8px 10px', cursor: 'pointer', background: 'var(--card-bg)' }}
      title={tooltip}
      onDoubleClick={() => {
        if (note.path && onOpenNote) {
          onOpenNote(note.path);
        }
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <span
          style={{
            fontWeight: 700,
            fontSize: 'var(--font-size-ui)',
            color: 'var(--text)',
            lineHeight: 1.3,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 1,
            WebkitBoxOrient: 'vertical',
          }}
        >
          <DocIcon size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
          <span>{note.title}</span>
        </span>
        <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)', flexShrink: 0 }}>
          {note.date || ''}
        </span>
      </div>
      {note.summaryText ? (
        <div
          className="workstream-note-summary"
          style={{
            maxHeight: '44px',
            overflow: 'hidden',
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
            margin: '4px 0',
          }}
        >
          {note.summaryText}
        </div>
      ) : null}
      <WorkstreamEntityTagPills
        groupTag={note.groupTag}
        majorTag={note.majorTag}
        topicTag={note.topicTag}
      />
    </div>
  );
}

interface WorkstreamHierarchyBannerProps {
  id: string;
  hierarchy: WorkstreamHierarchyNotice | null;
}

function WorkstreamHierarchyBanner({
  id,
  hierarchy,
}: WorkstreamHierarchyBannerProps): React.ReactElement {
  let background = 'rgba(16, 185, 129, 0.1)';
  let border = '1px solid rgba(16, 185, 129, 0.3)';
  let color = '#059669';

  if (hierarchy?.type === 'part_of') {
    background = 'rgba(59, 130, 246, 0.1)';
    border = '1px solid rgba(59, 130, 246, 0.3)';
    color = '#2563eb';
  } else if (hierarchy?.type === 'contains') {
    background = 'rgba(245, 158, 11, 0.1)';
    border = '1px solid rgba(245, 158, 11, 0.3)';
    color = '#d97706';
  }

  return (
    <div
      id={id}
      style={{
        display: hierarchy ? 'flex' : 'none',
        borderRadius: 'var(--radius-md)',
        padding: '8px 12px',
        fontSize: 'var(--font-size-small)',
        lineHeight: 1.4,
        alignItems: 'center',
        gap: '8px',
        background,
        border,
        color,
      }}
    >
      {hierarchy ? (
        <>
          <InfoCircleIcon size={14} style={{ flexShrink: 0 }} />
          <span>{hierarchy.msg}</span>
        </>
      ) : null}
    </div>
  );
}

interface WorkstreamTagSelectorProps {
  containerId: string;
  type: TagDimension;
  label: string;
  value: string;
  context: WorkstreamTagRuleValue;
  getKnownTags: (
    type: TagDimension,
    query: string,
    context: WorkstreamTagRuleValue,
  ) => WorkstreamTagSuggestionOption[];
  onChange: (nextVal: string) => void;
}

function WorkstreamTagSelector({
  containerId,
  type,
  label,
  value,
  context,
  getKnownTags,
  onChange,
}: WorkstreamTagSelectorProps): React.ReactElement {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const palette = TAG_PALETTE[type];

  useEffect(() => {
    if (!isOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const doc = rootRef.current?.ownerDocument ?? document;
    doc.addEventListener('mousedown', onDocMouseDown);
    return () => doc.removeEventListener('mousedown', onDocMouseDown);
  }, [isOpen]);

  const suggestions = useMemo(() => {
    if (!isOpen) return [];
    const options = getKnownTags(type, query, context);
    return options.filter((opt) => opt.tag.toLowerCase() !== value.toLowerCase());
  }, [isOpen, getKnownTags, type, query, context, value]);

  const selectTag = (nextTag: string): void => {
    onChange(nextTag);
    setQuery('');
    if (inputRef.current) inputRef.current.value = '';
    setIsOpen(false);
  };

  const tagName = (tag: string): string => (tag === '*' ? t('workstream.wildcardLabel', '* (all content)') : tag);

  const trimmedQuery = query.trim();
  const hasExactKnown =
    trimmedQuery.toLowerCase() === value.toLowerCase() ||
    suggestions.some((opt) => opt.tag.toLowerCase() === trimmedQuery.toLowerCase());

  return (
    <div
      ref={rootRef}
      style={{ position: 'relative', flex: 1, minWidth: 0 }}
    >
      <div
        className="tags-editor"
        id={containerId}
        data-type={type}
        title={label}
        onClick={() => inputRef.current?.focus()}
      >
        {value ? (
          <TagChip
            variant={type}
            className={`tag-pill ${value === '*' ? 'extra-tag' : palette.css}`}
            icon={renderTagTypeIcon(type, value === '*', 11)}
            label={value}
            tooltip={t('common.clickToRemoveTag', 'Remove {tag}', { tag: tagName(value) })}
            removeTooltip={t('common.clickToRemoveTag', 'Remove {tag}', { tag: tagName(value) })}
            removeClassName="rm"
            onRemove={() => {
              onChange('');
              setQuery('');
              inputRef.current?.focus();
            }}
          />
        ) : null}
        <input
          ref={inputRef}
          id={`${containerId}-input`}
          name={`${containerId}-input`}
          type="text"
          className="tag-add"
          value={query}
          placeholder={value ? '' : t('common.addTagPlaceholder', '+ Add tag...')}
          title={t('common.clickAndTypeToAddTag', 'Click to choose tag')}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              const rawVal = (e.currentTarget.value || query).trim();
              if (rawVal) {
                selectTag(rawVal);
              } else if (suggestions.length > 0) {
                selectTag(suggestions[0].tag);
              }
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              setIsOpen(false);
            }
          }}
        />
      </div>

      {isOpen ? (
        <div
          className="tag-suggest-dropdown"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 10050,
            background: 'var(--card-bg)',
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
            padding: '8px',
            maxHeight: '220px',
            overflowY: 'auto',
          }}
        >
          {value && (!trimmedQuery || value.toLowerCase().includes(trimmedQuery.toLowerCase())) ? (
            <div style={{ marginBottom: '6px' }}>
              <div className="tag-suggest-section">{t('common.assigned', 'Assigned')}</div>
              <div className="tag-suggest-chips">
                <button
                  type="button"
                  className="tag-suggest-chip assigned"
                  style={{ background: 'var(--accent)', color: 'var(--text-on-accent)' }}
                  title={t('common.clickToRemoveTag', 'Remove {tag}', { tag: tagName(value) })}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange('');
                    setIsOpen(false);
                  }}
                >
                  <CheckIcon size={11} />
                  <span>{tagName(value)}</span>
                </button>
              </div>
            </div>
          ) : null}

          <PickerList
            items={suggestions}
            getItemKey={(opt) => opt.tag}
            listClassName="tag-suggest-chips"
            emptyMessage={
              !value && !trimmedQuery ? (
                <div className="tag-suggest-empty">
                  {t('common.noExistingTagsYet', 'No existing tags found')}
                </div>
              ) : null
            }
            renderItem={(opt) => (
              <button
                type="button"
                className={`tag-suggest-chip suggestion${opt.isCoOccurring ? ' matching-highlight' : ''}`}
                style={{
                  background: palette.bg,
                  color: palette.fg,
                  fontWeight: opt.isCoOccurring ? 700 : undefined,
                  opacity: opt.isCoOccurring ? 1 : undefined,
                }}
                title={t('common.clickToAddTag', 'Add {tag}', { tag: tagName(opt.tag) })}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectTag(opt.tag);
                }}
              >
                {tagName(opt.tag)}
              </button>
            )}
          />

          {trimmedQuery && !hasExactKnown ? (
            <button
              type="button"
              className="tag-suggest-chip suggestion"
              style={{ marginTop: '6px', background: 'var(--accent)', color: '#fff' }}
              title={t('common.clickToAddTag', 'Add {tag}', { tag: trimmedQuery })}
              onMouseDown={(e) => {
                e.preventDefault();
                selectTag(trimmedQuery);
              }}
            >
              + {trimmedQuery}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Wizard dialog for creating a new workstream with tag selection group and live matching note preview.
 */
export function CreateWorkstreamModal({
  modal,
  onClose,
}: {
  modal: CreateWorkstreamModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [topicName, setTopicName] = useState(modal.initialTopicName || '');
  const [prompt, setPrompt] = useState(modal.initialPrompt || '');
  const [tags, setTags] = useState<WorkstreamTagRuleValue>(() => ({
    group: modal.initialTags?.group || '',
    major: modal.initialTags?.major || '',
    topic: modal.initialTags?.topic || '',
  }));
  const [submitting, setSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (modal.initialTopicName) {
      promptInputRef.current?.focus();
    } else {
      nameInputRef.current?.focus();
    }
  }, [modal.initialTopicName]);

  const effectiveName = (nameInputRef.current?.value ?? topicName).trim();
  const evalResult = useMemo(
    () => modal.evaluateSelection(tags, effectiveName),
    [modal, tags, effectiveName],
  );

  const runAction = async (mode: 'empty' | 'ai'): Promise<void> => {
    if (submitting) return;
    const currentName = (nameInputRef.current?.value ?? topicName).trim();
    const currentPrompt = (promptInputRef.current?.value ?? prompt).trim();
    setSubmitting(true);
    try {
      const outcome =
        mode === 'empty'
          ? await modal.onCreateEmpty({ name: currentName, prompt: currentPrompt, tags })
          : await modal.onCreateAndSynthesize({ name: currentName, prompt: currentPrompt, tags });
      if (outcome === 'focus-name') {
        nameInputRef.current?.focus();
      } else if (outcome === 'close') {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CollabModalBackdrop
      id="modal-create-workstream"
      maxWidth="760px"
      maxHeight="88vh"
      ariaLabelledBy="ws-create-modal-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '18px 22px 14px 22px',
          borderBottom: '1px solid var(--card-border)',
          flexShrink: 0,
        }}
      >
        <h3
          id="ws-create-modal-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-lg)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <BriefcaseIcon size={18} />
          <span>{t('workstream.createModalTitle', 'Create New Workstream')}</span>
        </h3>
        <DialogWindowButton iconSize={16} />
        <button
          type="button"
          className="btn-icon"
          id="close-ws-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px',
          }}
          onClick={onClose}
          title={t('common.closeTooltip', 'Close dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <form
        id="form-create-workstream"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void runAction('ai');
        }}
        style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, margin: 0 }}
      >
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '18px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label
              htmlFor="ws-modal-topic-name"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              {t('workstream.topicNameLabel', 'Workstream / Topic Name:')}{' '}
              <span style={{ color: 'var(--color-danger-text)' }}>*</span>
            </label>
            <input
              ref={nameInputRef}
              type="text"
              id="ws-modal-topic-name"
              name="ws-modal-topic-name"
              className="field-input"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: 'var(--font-size-ui)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--field-border)',
                background: 'var(--field-bg)',
                color: 'var(--field-text)',
              }}
              placeholder={t(
                'workstream.topicNamePlaceholder',
                'e.g. Q3 Marketing Launch, API V2 Migration...',
              )}
              title={t('workstream.topicNameTooltip', 'Enter unique name for this workstream')}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label
              htmlFor="ws-modal-prompt"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              {t('workstream.promptLabel', 'Initial Context / Focus Instructions (Optional):')}
            </label>
            <textarea
              ref={promptInputRef}
              id="ws-modal-prompt"
              name="ws-modal-prompt"
              className="field-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              style={{
                width: '100%',
                minHeight: '54px',
                padding: '8px 10px',
                fontSize: 'var(--font-size-ui)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--field-border)',
                background: 'var(--field-bg)',
                color: 'var(--field-text)',
                lineHeight: 1.4,
              }}
              placeholder={t(
                'workstream.promptPlaceholder',
                'Describe goals, key focus areas, or instructions for Secretary AI agent...',
              )}
              title={t('workstream.promptTooltip', 'Optional prompt to guide Secretary AI synthesis')}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div
                style={{
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <TagIcon size={15} />
                <span>
                  {t('workstream.addSelectionGroup', 'Define Tag Selection Group')}{' '}
                  <span style={{ color: 'var(--color-danger-text)' }}>*</span>
                </span>
              </div>
              <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
                {t(
                  'workstream.assignTagDesc',
                  'Route matching decisions, tasks, and notes into this workstream.',
                )}
              </span>
            </div>

            <div
              className="edit-fields"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-md)',
                padding: '12px',
              }}
            >
              <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                <span
                  className="field-label"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    width: '110px',
                    flexShrink: 0,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {t('workstream.groupFieldLabel', 'Group:')}
                </span>
                <WorkstreamTagSelector
                  containerId="ws-create-tag-group"
                  type="group"
                  label={t('workstream.groupFieldLabel', 'Group')}
                  value={tags.group}
                  context={tags}
                  getKnownTags={modal.getKnownTags}
                  onChange={(group) => setTags((prev) => ({ ...prev, group }))}
                />
              </div>

              <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                <span
                  className="field-label"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    width: '110px',
                    flexShrink: 0,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {t('workstream.majorFieldLabel', 'Major Topic:')}
                </span>
                <WorkstreamTagSelector
                  containerId="ws-create-tag-major"
                  type="major"
                  label={t('workstream.majorFieldLabel', 'Major Topic')}
                  value={tags.major}
                  context={tags}
                  getKnownTags={modal.getKnownTags}
                  onChange={(major) => setTags((prev) => ({ ...prev, major }))}
                />
              </div>

              <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                <span
                  className="field-label"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    width: '110px',
                    flexShrink: 0,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {t('workstream.topicFieldLabel', 'Topic:')}
                </span>
                <WorkstreamTagSelector
                  containerId="ws-create-tag-topic"
                  type="topic"
                  label={t('workstream.topicFieldLabel', 'Topic')}
                  value={tags.topic}
                  context={tags}
                  getKnownTags={modal.getKnownTags}
                  onChange={(topic) => setTags((prev) => ({ ...prev, topic }))}
                />
              </div>
            </div>

            <WorkstreamHierarchyBanner
              id="ws-create-tag-hierarchy-box"
              hierarchy={evalResult.hierarchy}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <DocIcon size={15} />
                <span>
                  {t(
                    'workstream.matchingNotesPreviewTitle',
                    'Matching Notes Preview (Last 10 notes):',
                  )}
                </span>
              </span>
              <span
                id="ws-create-matching-badge"
                style={{
                  fontSize: 'var(--font-size-caption)',
                  background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                  color: 'var(--accent-text)',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 600,
                }}
              >
                {t('workstream.notesCount', `${evalResult.totalMatchedNotes} notes`, {
                  count: evalResult.totalMatchedNotes,
                })}
              </span>
            </div>

            <PickerList
              items={evalResult.matchingNotes}
              getItemKey={(note, idx) => note.path || `${note.title}-${idx}`}
              listId="ws-create-matching-notes-list"
              maxHeight={220}
              listStyle={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '6px',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--card-bg-alt)',
              }}
              emptyMessage={t(
                'workstream.noMatchingNotes',
                'No matching notes found for current selection.',
              )}
              emptyStyle={{
                color: 'var(--text-muted)',
                fontSize: 'var(--font-size-small)',
                textAlign: 'center',
                padding: '16px',
                fontStyle: 'italic',
              }}
              renderItem={(note) => (
                <WorkstreamMatchedNoteCard
                  note={note}
                  tooltip={t(
                    'workstream.doubleClickToOpenNote',
                    'Click or double-click to open note',
                  )}
                  onOpenNote={modal.onOpenNote}
                />
              )}
            />
            {evalResult.totalMatchedNotes > 10 ? (
              <div
                style={{
                  textAlign: 'center',
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  padding: '2px 0',
                  fontStyle: 'italic',
                }}
              >
                {t(
                  'workstream.moreNotesOmitted',
                  `(and ${evalResult.totalMatchedNotes - 10} more notes omitted from preview)`,
                  { count: evalResult.totalMatchedNotes - 10 },
                )}
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 22px',
            borderTop: '1px solid var(--card-border)',
            flexShrink: 0,
            background: 'var(--card-bg)',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-ws-cancel"
            style={{ fontSize: 'var(--font-size-small)', padding: '6px 14px' }}
            onClick={onClose}
            title={t('common.cancelTooltip', 'Cancel and discard')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-ws-create-empty"
              disabled={submitting}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px 14px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
              onClick={() => void runAction('empty')}
              title={t('workstream.createEmptyTooltip', 'Create empty workstream memory dossier')}
            >
              <DocIcon size={14} />
              <span>{t('workstream.createEmpty', 'Create Empty')}</span>
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              id="btn-ws-create-ai"
              disabled={submitting}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px 16px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
              title={t(
                'workstream.createAndFillTooltip',
                'Define scope and synthesize memory dossier with Secretary AI Agent',
              )}
            >
              <SparklesIcon size={14} />
              <span>{t('workstream.wizardNextToSynthesis', 'Next: AI Synthesis & Scope')}</span>
            </button>
          </div>
        </div>
      </form>
    </CollabModalBackdrop>
  );
}

/**
 * Modal for editing or adding a tag selection group rule on a workstream with multi-entity live preview.
 */
export function AssignTagGroupModal({
  modal,
  onClose,
}: {
  modal: AssignTagGroupModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [tags, setTags] = useState<WorkstreamTagRuleValue>(() => ({
    group: modal.initialTags?.group || '',
    major: modal.initialTags?.major || '',
    topic: modal.initialTags?.topic || '',
  }));
  const [activeTab, setActiveTab] = useState<'notes' | 'decisions' | 'tasks'>('notes');
  const [submitting, setSubmitting] = useState(false);

  const evalResult = useMemo(() => modal.evaluateSelection(tags), [modal, tags]);

  const previewTabs: TabBarItem<'notes' | 'decisions' | 'tasks'>[] = useMemo(
    () => [
      {
        id: 'notes',
        dataTab: 'notes',
        icon: <DocIcon size={13} />,
        label: t('workstream.matchingNotes', 'Notes'),
        tooltip: t('workstream.matchingNotes', 'Preview matching notes'),
        badge: (
          <span
            className="badge"
            id="ws-assign-notes-badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(99,102,241,0.12)',
              color: 'var(--accent-text)',
            }}
          >
            {evalResult.notesCount}
          </span>
        ),
      },
      {
        id: 'decisions',
        dataTab: 'decisions',
        icon: <ScaleIcon size={13} />,
        label: t('workstream.matchingDecisions', 'Decisions'),
        tooltip: t('workstream.matchingDecisions', 'Preview matching decisions'),
        badge: (
          <span
            className="badge"
            id="ws-assign-decisions-badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16,185,129,0.12)',
              color: 'var(--color-success-text)',
            }}
          >
            {evalResult.decisionsCount}
          </span>
        ),
      },
      {
        id: 'tasks',
        dataTab: 'tasks',
        icon: <CheckIcon size={13} />,
        label: t('workstream.matchingTasks', 'Tasks'),
        tooltip: t('workstream.matchingTasks', 'Preview matching tasks'),
        badge: (
          <span
            className="badge"
            id="ws-assign-tasks-badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245,158,11,0.12)',
              color: 'var(--color-warning-text)',
            }}
          >
            {evalResult.tasksCount}
          </span>
        ),
      },
    ],
    [t, evalResult.notesCount, evalResult.decisionsCount, evalResult.tasksCount],
  );

  const handleSave = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const closed = await modal.onSave({
        group: tags.group.trim(),
        major: tags.major.trim(),
        topic: tags.topic.trim(),
      });
      if (closed) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!modal.onDelete || submitting) return;
    setSubmitting(true);
    try {
      const closed = await modal.onDelete();
      if (closed) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CollabModalBackdrop
      id="modal-assign-tag"
      maxWidth="760px"
      maxHeight="88vh"
      ariaLabelledBy="ws-assign-modal-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '18px 22px 14px 22px',
          borderBottom: '1px solid var(--card-border)',
          flexShrink: 0,
        }}
      >
        <h3
          id="ws-assign-modal-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-lg)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <TagIcon size={17} />
          <span>
            {modal.isEditMode
              ? t('workstream.editSelectionGroup', 'Edit Selection Group')
              : t('workstream.addSelectionGroup', '+ New Selection Group')}
          </span>
        </h3>
        <DialogWindowButton iconSize={16} />
        <button
          type="button"
          className="btn-icon"
          id="close-assign-tag-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px',
          }}
          onClick={onClose}
          title={t('common.closeTooltip', 'Close dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <form
        id="form-assign-tag-group"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, margin: 0 }}
      >
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '18px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {t(
              'workstream.selectionGroupsDesc',
              'Selection groups define which notes, tasks, and decisions belong to this workstream based on combinations of tags.',
            )}
          </div>

          <div
            className="edit-fields"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              padding: '12px',
            }}
          >
            <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <span
                className="field-label"
                style={{
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  width: '110px',
                  flexShrink: 0,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                {t('workstream.groupFieldLabel', 'Group:')}
              </span>
              <WorkstreamTagSelector
                containerId="ws-tag-group"
                type="group"
                label={t('workstream.groupFieldLabel', 'Group')}
                value={tags.group}
                context={tags}
                getKnownTags={modal.getKnownTags}
                onChange={(group) => setTags((prev) => ({ ...prev, group }))}
              />
            </div>

            <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <span
                className="field-label"
                style={{
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  width: '110px',
                  flexShrink: 0,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                {t('workstream.majorFieldLabel', 'Major Topic:')}
              </span>
              <WorkstreamTagSelector
                containerId="ws-tag-major"
                type="major"
                label={t('workstream.majorFieldLabel', 'Major Topic')}
                value={tags.major}
                context={tags}
                getKnownTags={modal.getKnownTags}
                onChange={(major) => setTags((prev) => ({ ...prev, major }))}
              />
            </div>

            <div className="field-row" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <span
                className="field-label"
                style={{
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  width: '110px',
                  flexShrink: 0,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                {t('workstream.topicFieldLabel', 'Topic:')}
              </span>
              <WorkstreamTagSelector
                containerId="ws-tag-topic"
                type="topic"
                label={t('workstream.topicFieldLabel', 'Topic')}
                value={tags.topic}
                context={tags}
                getKnownTags={modal.getKnownTags}
                onChange={(topic) => setTags((prev) => ({ ...prev, topic }))}
              />
            </div>
          </div>

          <WorkstreamHierarchyBanner
            id="ws-assign-tag-hierarchy-box"
            hierarchy={evalResult.hierarchy}
          />

          <div
            id="ws-wildcard-warning-box"
            style={{
              display: evalResult.isWildcardAll ? 'flex' : 'none',
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid #f59e0b',
              borderRadius: 'var(--radius-md)',
              padding: '10px 12px',
              fontSize: 'var(--font-size-small)',
              color: '#d97706',
              lineHeight: 1.4,
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <AlertTriangleIcon size={16} style={{ flexShrink: 0 }} />
            <span id="ws-wildcard-warning-text">
              {t(
                'workstream.wildcardWarning',
                'Warning: This wildcard rule matches all notes, decisions, and tasks across your entire workspace.',
              )}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              <TabBar
                tabs={previewTabs}
                activeTab={activeTab}
                onSelect={setActiveTab}
                className="ws-preview-segmented-tabs"
                tabClassName="ws-preview-segmented-tab"
                activeClassName="active"
                ariaLabel={t('workstream.matchingNotes', 'Matching entities')}
              />
              <span
                id="ws-assign-matching-badge"
                style={{
                  fontSize: 'var(--font-size-caption)',
                  background: 'color-mix(in srgb, var(--accent) 12%, transparent)',
                  color: 'var(--accent-text)',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 600,
                }}
              >
                {t('workstream.coveredCount', `${evalResult.totalCovered} covered`, {
                  count: evalResult.totalCovered,
                })}
              </span>
            </div>

            {activeTab === 'notes' ? (
              <PickerList
                items={evalResult.previewNotes}
                getItemKey={(n, idx) => n.path || `${n.title}-${idx}`}
                listId="ws-assign-matching-content-list"
                maxHeight={220}
                listStyle={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  padding: '6px',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--card-bg-alt)',
                }}
                emptyMessage={t(
                  'workstream.noMatchingNotes',
                  'No matching notes found for current selection.',
                )}
                emptyStyle={{
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-small)',
                  textAlign: 'center',
                  padding: '16px',
                  fontStyle: 'italic',
                }}
                renderItem={(note) => (
                  <WorkstreamMatchedNoteCard
                    note={note}
                    tooltip={t(
                      'workstream.doubleClickToOpenNote',
                      'Double-click to open note',
                    )}
                    onOpenNote={modal.onOpenNote}
                  />
                )}
              />
            ) : activeTab === 'decisions' ? (
              <PickerList
                items={evalResult.previewDecisions}
                getItemKey={(d, idx) => `${d.text}-${idx}`}
                listId="ws-assign-matching-content-list"
                maxHeight={220}
                listStyle={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  padding: '6px',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--card-bg-alt)',
                }}
                emptyMessage={t(
                  'workstream.noMatchingDecisions',
                  'No matching decisions found for current selection.',
                )}
                emptyStyle={{
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-small)',
                  textAlign: 'center',
                  padding: '16px',
                  fontStyle: 'italic',
                }}
                renderItem={(d) => (
                  <div
                    className="workstream-note-card"
                    style={{ padding: '8px 10px', background: 'var(--card-bg)' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: 'var(--font-size-small)',
                          color: 'var(--text)',
                          lineHeight: 1.3,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                        }}
                      >
                        <ScaleIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                        <span>{d.text}</span>
                      </span>
                      <span
                        className="badge"
                        style={{
                          fontSize: 'var(--font-size-micro)',
                          padding: '1px 6px',
                          borderRadius: 'var(--radius-md)',
                          background: 'rgba(16,185,129,0.12)',
                          color: 'var(--color-success-text)',
                          flexShrink: 0,
                        }}
                      >
                        {d.status}
                      </span>
                    </div>
                    <WorkstreamEntityTagPills
                      groupTag={d.groupTag}
                      majorTag={d.majorTag}
                      topicTag={d.topicTag}
                    />
                  </div>
                )}
              />
            ) : (
              <PickerList
                items={evalResult.previewTasks}
                getItemKey={(tItem, idx) => `${tItem.title}-${idx}`}
                listId="ws-assign-matching-content-list"
                maxHeight={220}
                listStyle={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  padding: '6px',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--card-bg-alt)',
                }}
                emptyMessage={t(
                  'workstream.noMatchingTasks',
                  'No matching tasks found for current selection.',
                )}
                emptyStyle={{
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-small)',
                  textAlign: 'center',
                  padding: '16px',
                  fontStyle: 'italic',
                }}
                renderItem={(tItem) => (
                  <div
                    className="workstream-note-card"
                    style={{ padding: '8px 10px', background: 'var(--card-bg)' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: 'var(--font-size-small)',
                          color: 'var(--text)',
                          lineHeight: 1.3,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          textDecoration: tItem.isDone ? 'line-through' : undefined,
                          opacity: tItem.isDone ? 0.7 : undefined,
                        }}
                      >
                        <CheckIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                        <span>{tItem.title}</span>
                      </span>
                      <span style={{ fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)', flexShrink: 0 }}>
                        {tItem.dueDate || ''}
                      </span>
                    </div>
                    <WorkstreamEntityTagPills
                      groupTag={tItem.groupTag}
                      majorTag={tItem.majorTag}
                      topicTag={tItem.topicTag}
                    />
                  </div>
                )}
              />
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 22px',
            borderTop: '1px solid var(--card-border)',
            flexShrink: 0,
            background: 'var(--card-bg)',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {modal.isEditMode && modal.onDelete ? (
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-delete-selection-group"
                disabled={submitting}
                style={{
                  fontSize: 'var(--font-size-small)',
                  padding: '6px 14px',
                  color: 'var(--color-danger-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
                onClick={() => void handleDelete()}
                title={t('workstream.deleteSelectionConfirm', 'Delete this selection group')}
              >
                <TrashIcon size={13} />
                <span>{t('workstream.deleteSelectionGroup', 'Delete')}</span>
              </button>
            ) : null}
            <div
              id="ws-modal-matching-count"
              style={{
                fontSize: 'var(--font-size-small)',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <DocIcon size={13} />
                <strong id="ws-matching-notes-num" style={{ color: 'var(--accent-text)' }}>
                  {evalResult.notesCount}
                </strong>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ScaleIcon size={13} />
                <strong id="ws-matching-decisions-num" style={{ color: 'var(--color-success-text)' }}>
                  {evalResult.decisionsCount}
                </strong>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckIcon size={13} />
                <strong id="ws-matching-tasks-num" style={{ color: 'var(--color-warning-text)' }}>
                  {evalResult.tasksCount}
                </strong>
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-assign-tag-close"
              style={{ fontSize: 'var(--font-size-small)', padding: '6px 14px' }}
              onClick={onClose}
              title={t('common.cancelTooltip', 'Cancel and close')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              id="btn-assign-group-submit"
              disabled={submitting}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px 18px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                background: evalResult.isWildcardAll ? '#d97706' : 'var(--accent)',
                borderColor: evalResult.isWildcardAll ? '#d97706' : 'var(--accent)',
                color: evalResult.isWildcardAll ? '#ffffff' : 'var(--btn-text, #ffffff)',
              }}
              title={
                evalResult.isWildcardAll
                  ? t(
                      'workstream.saveWildcardSelectionTooltip',
                      'Save selection group that matches all notes across workspace',
                    )
                  : t('workstream.assignTagDesc', 'Save tag selection group to workstream')
              }
            >
              {evalResult.isWildcardAll ? (
                <>
                  <AlertTriangleIcon size={14} />
                  <span>
                    {t('workstream.saveWildcardSelection', 'Match All Content (Wildcard)')}
                  </span>
                </>
              ) : (
                <>
                  <CheckIcon size={14} />
                  <span>{t('workstream.saveSelectionGroup', 'Save Selection')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </CollabModalBackdrop>
  );
}
