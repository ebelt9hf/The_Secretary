import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useLoadedState } from '../../hooks/useLoadedState';
import { registerContainerElement } from '../../store/noteEditorHostStore';
import { storedTextToHtml } from '../../services/richText';
import type {
  CollabRegisterViewState,
  WorkstreamOverviewState,
  WorkstreamPointKind,
  WorkstreamSynthesisProgress,
  WorkstreamTagGroupItem,
  WorkstreamTagType,
} from '../../types/secretary';
import {
  BrainIcon,
  DocIcon,
  FlagIcon,
  GlobeIcon,
  HelpCircleIcon,
  MessageSquareIcon,
  PinIcon,
  TagIcon,
  TargetIcon,
  TerminalIcon,
  UsersIcon,
} from '../ui/Icons';

const SUMMARY_SAVE_DELAY_MS = 800;

const CARD_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  border: '1px solid var(--card-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 12px',
  background: 'var(--card-bg)',
  flex: 1,
};

const CARD_HEADER_STYLE: React.CSSProperties = {
  fontWeight: 700,
  fontSize: 'var(--font-size-small)',
  color: 'var(--accent-text)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  borderBottom: '1px solid var(--card-border)',
  paddingBottom: '6px',
};

const INLINE_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
};

const EMPTY_LIST_STYLE: React.CSSProperties = {
  color: 'var(--text-muted)',
  fontStyle: 'italic',
  fontSize: 'var(--font-size-caption)',
  padding: '4px 6px',
};

const TAG_ICONS: Record<WorkstreamTagType, typeof TagIcon> = {
  group: UsersIcon,
  major: BrainIcon,
  topic: TagIcon,
};

function CountBadge({
  count,
  rgb,
  color,
}: {
  count: number;
  rgb: string;
  color: string;
}): React.ReactElement {
  return (
    <span
      className="badge"
      style={{
        fontSize: 'var(--font-size-micro)',
        padding: '1px 6px',
        borderRadius: 'var(--radius-md)',
        background: `rgba(${rgb},0.12)`,
        color,
      }}
    >
      {count}
    </span>
  );
}

/** Follows live AI synthesis progress for one topic; null when nothing is running. */
function useSynthesisProgress(
  topicName: string,
  initial: WorkstreamSynthesisProgress | null,
  onCompleted: () => void,
): WorkstreamSynthesisProgress | null {
  const [live, setLive] = useState<WorkstreamSynthesisProgress | null>(null);
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  useEffect(() => {
    const onProgress = (event: Event) => {
      const { detail } = event as CustomEvent<{
        topicName?: string;
        state?: WorkstreamSynthesisProgress;
      }>;
      if (detail?.topicName !== topicName || !detail.state) return;
      setLive(detail.state);
      if (detail.state.status === 'completed') onCompletedRef.current();
    };
    window.addEventListener('workstream-synthesis-progress', onProgress);
    return () => window.removeEventListener('workstream-synthesis-progress', onProgress);
  }, [topicName]);

  const progress = live ?? initial;
  return progress?.status === 'running' ? progress : null;
}

function SynthesisBanner({
  progress,
}: {
  progress: WorkstreamSynthesisProgress;
}): React.ReactElement {
  const { t } = useI18n();
  const consoleRef = useRef<HTMLDivElement | null>(null);
  const percent = `${progress.percent || 15}%`;
  const logs = progress.logs ?? [];

  useEffect(() => {
    if (consoleRef.current) consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }, [logs.length]);

  return (
    <div
      className="ws-overview-synthesis-banner"
      id="ws-overview-synthesis-banner"
      style={{
        border: '1px solid var(--accent)',
        background: 'rgba(99, 102, 241, 0.06)',
        padding: '12px 14px',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        marginBottom: '4px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span
          style={{
            fontWeight: 700,
            fontSize: 'var(--font-size-ui)',
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span
            className="ws-synthesis-spinner"
            style={{
              width: '14px',
              height: '14px',
              border: '2px solid var(--accent)',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              display: 'inline-block',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <span id="ws-overview-progress-label">
            {progress.label || t('workstream.scopeSynthesizing', 'Synthesizing...')}
          </span>
        </span>
        <span
          id="ws-overview-progress-percent"
          style={{ fontWeight: 700, fontSize: 'var(--font-size-small)', color: 'var(--accent-text)' }}
        >
          {percent}
        </span>
      </div>
      <div
        style={{
          height: '6px',
          background: 'var(--card-border)',
          borderRadius: 'var(--radius-xs)',
          overflow: 'hidden',
        }}
      >
        <div
          id="ws-overview-progress-fill"
          style={{
            height: '100%',
            background: 'var(--accent)',
            width: percent,
            transition: 'width 0.3s ease',
          }}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div
          style={{
            fontSize: 'var(--font-size-caption)',
            fontWeight: 700,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <TerminalIcon size={13} />{' '}
          <span>{t('workstream.consoleLogTitle', 'Console Activity Log')}</span>
        </div>
        <div
          id="ws-overview-console-stream"
          ref={consoleRef}
          className="ws-synthesis-console-box"
          style={{
            maxHeight: '140px',
            overflowY: 'auto',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: 'var(--font-size-caption)',
            background: 'rgba(0,0,0,0.2)',
            padding: '8px 10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--card-border)',
          }}
        >
          {logs.map((log, idx) => (
            <div key={idx} className="ws-console-line">
              <span className="ws-console-text">{log}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Rich-text scope field. The browser owns its content while it is being edited; incoming values
 * are applied only when the field has no focus and no unsaved change.
 */
function ScopeEditor({
  summary,
  onSave,
}: {
  summary: string;
  onSave: (html: string, plainText: string) => Promise<void> | void;
}): React.ReactElement {
  const { t } = useI18n();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedHtmlRef = useRef('');
  const isOutdatedRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);
  const latestRef = useRef({ summary, onSave });
  latestRef.current = { summary, onSave };

  const showStoredSummary = (editor: HTMLDivElement) => {
    editor.innerHTML = storedTextToHtml(latestRef.current.summary);
    savedHtmlRef.current = editor.innerHTML.trim();
    isOutdatedRef.current = false;
  };

  const saveIfChanged = (editor: HTMLDivElement): boolean => {
    window.clearTimeout(timerRef.current);
    const html = editor.innerHTML.trim();
    if (html === savedHtmlRef.current) return false;
    savedHtmlRef.current = html;
    isOutdatedRef.current = false;
    void latestRef.current.onSave(html, (editor.textContent ?? '').trim());
    return true;
  };

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (document.activeElement === editor || editor.innerHTML.trim() !== savedHtmlRef.current) {
      isOutdatedRef.current = true;
      return;
    }
    showStoredSummary(editor);
  }, [summary]);

  useEffect(() => {
    const editor = editorRef.current;
    registerContainerElement('ws-dossier-summary', editor);
    if (!editor) return undefined;
    window.attachRichTextShortcutsAndToolbar?.(editor);
    // Leaving the tab within the save delay must not drop the last keystrokes
    return () => {
      registerContainerElement('ws-dossier-summary', null);
      saveIfChanged(editor);
    };
  }, []);

  return (
    <div
      id="ws-dossier-summary"
      ref={editorRef}
      className="field-input workstream-scope-editable"
      contentEditable
      suppressContentEditableWarning
      onInput={(e) => {
        const editor = e.currentTarget;
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => saveIfChanged(editor), SUMMARY_SAVE_DELAY_MS);
      }}
      onBlur={(e) => {
        if (!saveIfChanged(e.currentTarget) && isOutdatedRef.current) {
          showStoredSummary(e.currentTarget);
        }
      }}
      style={{
        width: '100%',
        minHeight: '56px',
        maxHeight: '220px',
        overflowY: 'auto',
        fontSize: 'var(--font-size-small)',
        padding: '8px 12px',
        borderRadius: 'var(--radius-sm)',
        border: '1px solid var(--card-border)',
        background: 'var(--card-bg)',
        color: 'var(--text)',
        lineHeight: 1.5,
        outline: 'none',
        boxSizing: 'border-box',
      }}
      title={t('workstream.summaryInputTooltip', 'Edit scope and boundaries for this workstream')}
      data-placeholder={t(
        'workstream.summaryPlaceholder',
        '1-sentence explanation of the workstream, then bullet points defining in-scope and out-of-scope if needed...',
      )}
    />
  );
}

function TagGroupChip({
  group,
  onOpen,
  onRemove,
  index,
}: {
  group: WorkstreamTagGroupItem;
  index: number;
  onOpen: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const editHint = t('workstream.clickToEditSelection', 'Click to edit selection group');
  const parts = (['group', 'major', 'topic'] as const).filter((type) => group[type]);

  return (
    <div
      className={`workstream-selection-chip ${group.isActiveMatch ? 'is-active-match' : ''}`}
      data-index={index}
      onClick={onOpen}
      title={
        group.isActiveMatch
          ? `${t('workstream.activeSelectionGroupMatch', 'Active selection group match')} - ${editHint}`
          : editHint
      }
    >
      {group.isActiveMatch && (
        <span
          style={{ color: 'var(--accent-text)', fontWeight: 700, marginRight: '2px' }}
          title={t('workstream.matchedSelectionGroup', 'Matched')}
        >
          ✓
        </span>
      )}
      {parts.map((type, idx) => {
        const Icon = TAG_ICONS[type];
        return (
          <React.Fragment key={type}>
            {idx > 0 && <span style={{ opacity: 0.4 }}>·</span>}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ opacity: 0.85 }}>
                <Icon size={11} />
              </span>{' '}
              <strong>{group[type]}</strong>
            </span>
          </React.Fragment>
        );
      })}
      {parts.length === 0 && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          <GlobeIcon size={12} /> {t('workstream.allMatching', 'All matching')}
        </span>
      )}
      {group.relation && (
        <span
          className="workstream-hierarchy-chip-hint"
          style={{
            fontSize: 'var(--font-size-micro)',
            opacity: 0.85,
            marginLeft: '4px',
            padding: '1px 5px',
            borderRadius: 'var(--radius-xs)',
            background: 'rgba(0,0,0,0.06)',
            fontWeight: 500,
          }}
          title={group.relation.summary}
        >
          {group.relation.text}
        </span>
      )}
      <button
        type="button"
        className="workstream-selection-remove"
        data-index={index}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        title={t('workstream.deleteSelectionGroup', 'Delete selection')}
      >
        ✕
      </button>
    </div>
  );
}

function SelectionGroups({ state }: { state: WorkstreamOverviewState }): React.ReactElement {
  const { t } = useI18n();
  const removeTagTitle = t('workstream.deassociateTooltip', 'Remove tag');

  return (
    <div
      style={{ ...CARD_STYLE, gap: '6px', padding: '8px 10px', flex: undefined }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <div style={{ fontWeight: 600, fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
          <TagIcon size={14} /> {t('workstream.selectionGroups', 'Assigned Selection Groups:')}
        </div>
        <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {t(
            'workstream.selectionGroupsDesc',
            'Selection groups define which notes, tasks, and decisions belong to this workstream based on combinations of tags.',
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          minHeight: '26px',
          alignItems: 'center',
        }}
      >
        {state.tagGroups.map((group, idx) => (
          <TagGroupChip
            key={idx}
            group={group}
            index={idx}
            onOpen={() => state.onOpenTagGroup(idx)}
            onRemove={() => state.onRemoveTagGroup(idx)}
          />
        ))}

        {state.matchesEverything && (
          <span
            className="tag-pill"
            id="btn-wildcard-chip"
            onClick={() => state.onOpenTagGroup(-1)}
            style={{
              cursor: 'pointer',
              fontWeight: 600,
              background: 'rgba(99, 102, 241, 0.12)',
              color: 'var(--accent-text)',
              border: '1px dashed var(--accent)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            title={t(
              'workstream.wildcardChipTooltip',
              'Matches all content. Click to configure specific tags.',
            )}
          >
            <span>
              <GlobeIcon size={12} /> {t('workstream.allMatching', 'All matching')}
            </span>
            <button
              type="button"
              className="rm workstream-wildcard-remove"
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                padding: '0 2px',
                lineHeight: 1,
              }}
              title={t('workstream.configureTags', 'Configure tags')}
            >
              ✕
            </button>
          </span>
        )}

        {state.looseTags.map(({ type, tag }) => {
          const Icon = TAG_ICONS[type];
          return (
            <span key={`${type}:${tag}`} className={`tag-pill ${type}-tag`} title={removeTagTitle}>
              <span>
                <Icon size={11} /> {tag}
              </span>
              <button
                type="button"
                className="rm workstream-tag-remove"
                data-tag-type={type}
                data-tag={tag}
                onClick={() => state.onRemoveTag(type, tag)}
                title={removeTagTitle}
              >
                ✕
              </button>
            </span>
          );
        })}

        <button
          type="button"
          className="workstream-tag-add-btn"
          id="btn-assign-tag-modal"
          onClick={() => state.onOpenTagGroup(-1)}
          title={t('workstream.addSelectionGroup', '+ New Selection Group')}
        >
          <span style={{ fontSize: 'var(--font-size-ui)', fontWeight: 700, lineHeight: 1 }}>+</span>{' '}
          <span>{t('workstream.addSelectionGroupShort', 'Add')}</span>
        </button>
      </div>
    </div>
  );
}

/** A fact, milestone or question: click the text to edit it in place, Enter or blur saves. */
function PointItem({
  kind,
  index,
  text,
  state,
}: {
  kind: WorkstreamPointKind;
  index: number;
  text: string;
  state: WorkstreamOverviewState;
}): React.ReactElement {
  const { t } = useI18n();
  const [isEditing, setIsEditing] = useState(false);
  const isFinishedRef = useRef(false);

  const editTitle =
    kind === 'thread'
      ? t('workstream.clickToEditThread', 'Click to edit this question')
      : t('workstream.clickToEditPoint', 'Click to edit this point');
  const removeTitle = {
    fact: t('workstream.removeMainPoint', 'Remove bullet point'),
    milestone: t('workstream.removeMilestone', 'Remove milestone'),
    thread: t('workstream.removeOpenTopic', 'Remove open topic'),
  }[kind];

  const finishEdit = async (nextText: string | null) => {
    if (isFinishedRef.current) return;
    isFinishedRef.current = true;
    const value = nextText?.trim();
    // Close the field only once saved, so the old text does not flash back
    if (value && value !== text) await state.onEditPoint(kind, index, value);
    setIsEditing(false);
  };

  return (
    <div className="ws-point-item" data-point-type={kind} data-point-idx={index}>
      <div
        className="ws-point-content"
        style={kind === 'milestone' ? { fontWeight: 600 } : undefined}
      >
        {kind === 'fact' ? (
          <span style={{ color: 'var(--accent-text)', fontWeight: 700, flexShrink: 0 }}>•</span>
        ) : (
          <span style={{ color: kind === 'milestone' ? '#f59e0b' : 'var(--color-danger-text)', flexShrink: 0 }}>
            {kind === 'milestone' ? <FlagIcon size={13} /> : <HelpCircleIcon size={13} />}
          </span>
        )}
        <span
          className={`ws-point-text ws-point-${kind}-text`}
          style={{ cursor: 'pointer', flex: 1 }}
          title={editTitle}
          onClick={() => {
            if (isEditing) return;
            isFinishedRef.current = false;
            setIsEditing(true);
          }}
        >
          {isEditing ? (
            <input
              type="text"
              className="ws-point-inline-edit"
              name="ws-point-inline-edit"
              defaultValue={text}
              title={editTitle}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => void finishEdit(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== 'Escape') return;
                e.preventDefault();
                void finishEdit(e.key === 'Enter' ? e.currentTarget.value : null);
              }}
              style={{
                width: '100%',
                font: 'inherit',
                color: 'inherit',
                background: 'transparent',
                border: '1px solid var(--accent)',
                borderRadius: 'var(--radius-xs)',
                padding: '1px 5px',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          ) : (
            text
          )}
        </span>
      </div>
      <button
        type="button"
        className={`ws-point-remove-btn ws-btn-rm-${kind}`}
        onClick={() => state.onRemovePoint(kind, index)}
        title={removeTitle}
      >
        ✕
      </button>
    </div>
  );
}

function AddPointForm({
  id,
  inputId,
  placeholder,
  title,
  onAdd,
  children,
}: {
  id: string;
  inputId: string;
  placeholder: string;
  title: string;
  onAdd: (text: string) => Promise<void> | void;
  children?: React.ReactNode;
}): React.ReactElement {
  const [text, setText] = useState('');

  return (
    <form
      className="ws-inline-add-form"
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        const value = text.trim();
        if (!value) return;
        setText('');
        void onAdd(value);
      }}
    >
      {children}
      <input
        type="text"
        className="ws-inline-input"
        id={inputId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        title={title}
        autoComplete="off"
      />
      <button type="submit" className="btn btn-secondary ws-inline-add-btn" title={title}>
        +
      </button>
    </form>
  );
}

function MainPointsCard({ state }: { state: WorkstreamOverviewState }): React.ReactElement {
  const { t } = useI18n();
  const [newKind, setNewKind] = useState<'fact' | 'milestone'>('fact');

  return (
    <div style={CARD_STYLE}>
      <div style={CARD_HEADER_STYLE}>
        <span style={INLINE_STYLE}>
          <span>
            <PinIcon size={14} /> {t('workstream.mainPoints', 'Main Points')}
          </span>
          <CountBadge count={state.keyFacts.length} rgb="99,102,241" color="var(--accent-text)" />
        </span>
        <span style={INLINE_STYLE}>
          <span>
            <FlagIcon size={14} /> {t('workstream.activeMilestones', 'Milestones')}
          </span>
          <CountBadge count={state.milestones.length} rgb="245,158,11" color="var(--color-warning-text)" />
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          minHeight: '105px',
          maxHeight: '220px',
          overflowY: 'auto',
          paddingRight: '4px',
        }}
      >
        {state.keyFacts.length > 0 ? (
          state.keyFacts.map((text, idx) => (
            <PointItem key={`${idx}:${text}`} kind="fact" index={idx} text={text} state={state} />
          ))
        ) : (
          <div style={EMPTY_LIST_STYLE}>
            {t('workstream.noKeyFacts', 'No key facts recorded yet')}
          </div>
        )}

        {state.milestones.length > 0 && (
          <div
            style={{
              marginTop: '6px',
              paddingTop: '6px',
              borderTop: '1px dashed var(--card-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            {state.milestones.map((text, idx) => (
              <PointItem
                key={`${idx}:${text}`}
                kind="milestone"
                index={idx}
                text={text}
                state={state}
              />
            ))}
          </div>
        )}
      </div>

      <AddPointForm
        id="form-add-main-point"
        inputId="ws-main-point-input"
        placeholder={t('workstream.addMainPointPlaceholder', 'Add bullet point or milestone...')}
        title={t('workstream.addMainPointTooltip', 'Add bullet point or milestone')}
        onAdd={(text) => state.onAddPoint(newKind, text)}
      >
        <select
          className="ws-inline-select"
          id="ws-main-point-type"
          value={newKind}
          onChange={(e) => setNewKind(e.target.value === 'milestone' ? 'milestone' : 'fact')}
          title={t('workstream.pointType', 'Type')}
        >
          <option value="fact">{t('workstream.bulletPoint', 'Bullet Point')}</option>
          <option value="milestone">{t('workstream.milestone', 'Milestone')}</option>
        </select>
      </AddPointForm>
    </div>
  );
}

function OpenThreadsCard({ state }: { state: WorkstreamOverviewState }): React.ReactElement {
  const { t } = useI18n();

  return (
    <div style={CARD_STYLE}>
      <div style={CARD_HEADER_STYLE}>
        <span style={INLINE_STYLE}>
          <span>
            <MessageSquareIcon size={14} />{' '}
            {t('workstream.openThreads', 'Open Threads / Questions')}
          </span>
          <CountBadge count={state.openThreads.length} rgb="239,68,68" color="var(--color-danger-text)" />
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          minHeight: '85px',
          maxHeight: '180px',
          overflowY: 'auto',
          paddingRight: '4px',
        }}
      >
        {state.openThreads.length > 0 ? (
          state.openThreads.map((text, idx) => (
            <PointItem key={`${idx}:${text}`} kind="thread" index={idx} text={text} state={state} />
          ))
        ) : (
          <div style={EMPTY_LIST_STYLE}>
            {t('workstream.noOpenThreads', 'No open topics or questions recorded yet')}
          </div>
        )}
      </div>

      <AddPointForm
        id="form-add-open-topic"
        inputId="ws-open-topic-input"
        placeholder={t('workstream.addOpenTopicPlaceholder', 'Add an open topic or question...')}
        title={t('workstream.addOpenTopicTooltip', 'Add open topic or question')}
        onAdd={(text) => state.onAddPoint('thread', text)}
      />
    </div>
  );
}

function ScratchpadPreview({ state }: { state: WorkstreamOverviewState }): React.ReactElement {
  const { t } = useI18n();
  const html = useMemo(() => storedTextToHtml(state.scratchpad), [state.scratchpad]);

  return (
    <div
      id="ws-scratchpad-preview-box"
      className="workstream-scratchpad-box"
      onClick={state.onEditScratchpad}
      style={{ ...CARD_STYLE, gap: '6px', cursor: 'pointer', transition: 'all 0.15s ease' }}
      title={
        html
          ? t('workstream.clickToModify', 'Click to modify')
          : t('workstream.editScratchpadTooltip', 'Click to view & edit agent memory scratchpad')
      }
    >
      <div
        style={{
          fontWeight: 700,
          fontSize: 'var(--font-size-small)',
          color: 'var(--accent-text)',
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <span style={INLINE_STYLE}>
          <span>
            <DocIcon size={14} />
          </span>{' '}
          <span>{t('workstream.scratchpadPreview', 'Scratchpad (Agent Memory)')}</span>
        </span>
      </div>

      <div className="workstream-scratchpad-container" style={{ flex: 1 }}>
        {html ? (
          <div
            className="workstream-scratchpad-html-body"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <div
            style={{
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              fontSize: 'var(--font-size-small)',
              padding: '20px 12px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              minHeight: '180px',
            }}
          >
            <span style={{ fontSize: 'var(--font-size-xl)', opacity: 0.6 }}>
              <DocIcon size={24} />
            </span>
            <span>
              {t(
                'workstream.emptyScratchpad',
                'No agent memory notes recorded yet. Click to view or edit...',
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Dossier tab of a workstream: scope, selection groups, points, open questions and scratchpad. */
export function WorkstreamOverview({
  load,
}: {
  load: CollabRegisterViewState['loadWorkstreamOverview'];
}): React.ReactElement | null {
  const state = useLoadedState(load);
  return state ? <WorkstreamOverviewContent state={state} /> : null;
}

function WorkstreamOverviewContent({
  state,
}: {
  state: WorkstreamOverviewState;
}): React.ReactElement {
  const { t } = useI18n();
  const synthesis = useSynthesisProgress(
    state.topicName,
    state.synthesis,
    state.onSynthesisCompleted,
  );

  return (
    <div
      className="workstream-overview-tab"
      style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}
    >
      {synthesis && <SynthesisBanner progress={synthesis} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div
          style={{
            fontSize: 'var(--font-size-small)',
            fontWeight: 600,
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <TargetIcon size={14} /> {t('workstream.summaryLabel', 'Workstream Scope:')}
          {synthesis && (
            <span
              style={{
                fontSize: 'var(--font-size-caption)',
                color: 'var(--accent-text)',
                fontWeight: 600,
                fontStyle: 'italic',
              }}
            >
              ({t('workstream.scopeSynthesizing', 'Synthesizing...')})
            </span>
          )}
        </div>
        <ScopeEditor summary={state.summary} onSave={state.onSaveSummary} />
      </div>

      <SelectionGroups state={state} />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '12px',
          fontSize: 'var(--font-size-small)',
          alignItems: 'stretch',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <MainPointsCard state={state} />
          <OpenThreadsCard state={state} />
        </div>
        <ScratchpadPreview state={state} />
      </div>
    </div>
  );
}
