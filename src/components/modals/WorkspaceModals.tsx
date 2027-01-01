import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import {
  BarChartIcon,
  ClockIcon,
  CloseIcon,
  CodeIcon,
  DocIcon,
  DownloadIcon,
  LinkIcon,
  ScaleIcon,
  ShareIcon,
  TrashIcon,
} from '../ui/Icons';
import { ModalHeader } from '../ui/ModalPrimitives';
import { DialogButton } from '../ui/ConfirmModal';
import { Modal, ModalFooter } from '../ui/Modal';
import { closeAppModal } from '../../store/modalStore';
import {
  getContainerRefRegistrar,
  registerContainerElement,
} from '../../store/noteEditorHostStore';
import {
  setDecisionsExportFormat,
  useDecisionsExportFormat,
} from '../../store/collabStore';
import {
  type DecisionEditFormField,
  type DecisionNoteLink,
  getDecisionEditModalStore,
  openDecisionEditModalStore,
  openDeleteWorkstreamModalStore,
  setDecisionEditFieldStore,
  updateDecisionEditModalStore,
  useCollabOverlaysSelector,
} from '../../store/collabOverlaysStore';
import { useNotes } from '../../store/domain/notesStore';
import {
  type ShareTab,
  setShareTabStore,
  useShareTab,
} from '../../store/noteDialogsStore';
import { newNoteDraftRepository } from '../../store/ui/newNoteDraftRepository';
import { newTodoDraftRepository } from '../../store/ui/newTodoDraftRepository';
import { shareExportRepository } from '../../store/ui/shareExportRepository';
import { templatePickerRepository } from '../../store/ui/templatePickerRepository';
import { AttachContextModal } from './AttachContextModal';
import { CollabDetailsContent } from '../collab/CollabDetailsContent';
import { LabelManagerContent, LabelManagerTitle } from '../board/LabelManagerContent';
import {
  NoteHistoryListContent,
  TemplatePickerGridContent,
} from '../note-editor/NoteEditorModalsContent';

function withFlush(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

const NEW_NOTE_FIELDS = ['title', 'date', 'content', 'group', 'major', 'topic'] as const;
const NEW_TODO_FIELDS = [
  'title', 'text', 'context', 'dueDate', 'priority', 'schedule', 'owner', 'askedBy',
] as const;

function resetNewNoteDraft(): void {
  NEW_NOTE_FIELDS.forEach((field) => newNoteDraftRepository.set(field, ''));
  window.DailyReviewController?.forgetRoutedStash?.('modal-new-note');
}

function resetNewTodoDraft(): void {
  NEW_TODO_FIELDS.forEach((field) => newTodoDraftRepository.set(field, ''));
  window.updateNewTodoPinColor?.('Q2');
  window.DailyReviewController?.forgetRoutedStash?.('modal-new-todo');
}

/** Calls `onClosed` once a legacy-driven dialog has closed, whichever way (save, cancel, Escape, backdrop). */
function useOnModalClosed(
  hostRef: React.RefObject<HTMLDivElement | null>,
  onClosed: () => void,
): void {
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let wasActive = host.classList.contains('active');
    const observer = new MutationObserver(() => {
      const isActive = host.classList.contains('active');
      if (wasActive && !isActive) onClosed();
      wasActive = isActive;
    });
    observer.observe(host, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [hostRef, onClosed]);
}

type NewNoteDraftField = 'title' | 'date' | 'content' | 'group' | 'major' | 'topic';
type NewTodoDraftField = 'title' | 'text' | 'context' | 'dueDate';

interface DraftRepository<Field extends string> {
  get: (key: Field) => unknown;
  set: (key: Field, value: string) => void;
  useValue: (key: Field) => unknown;
}

/** Props of a text field rendered from a draft repository (value and change handler). */
function useDraftField<Field extends string>(repository: DraftRepository<Field>, field: Field) {
  const value = repository.useValue(field);
  const write = useCallback(
    (next: string) => {
      if (repository.get(field) !== next) repository.set(field, next);
    },
    [repository, field],
  );
  return {
    value: typeof value === 'string' ? value : '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      write(e.currentTarget.value),
  };
}

const newNoteDraft = newNoteDraftRepository as unknown as DraftRepository<NewNoteDraftField>;
const newTodoDraft = newTodoDraftRepository as unknown as DraftRepository<NewTodoDraftField>;

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

function NewNoteInput({ field, ...props }: InputProps & { field: NewNoteDraftField }): React.ReactElement {
  return <input {...props} id={props.id} name={props.name} {...useDraftField(newNoteDraft, field)} />;
}

function NewNoteContent(
  props: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>,
): React.ReactElement {
  return (
    <textarea
      ref={getContainerRefRegistrar('nn-content')}
      {...props}
      id={props.id}
      name={props.name}
      {...useDraftField(newNoteDraft, 'content')}
    />
  );
}

function NewTodoInput({
  field,
  inputRef,
  ...props
}: InputProps & {
  field: NewTodoDraftField;
  inputRef?: React.Ref<HTMLInputElement>;
}): React.ReactElement {
  return <input ref={inputRef} {...props} id={props.id} name={props.name} {...useDraftField(newTodoDraft, field)} />;
}

/** The new todo dialog shows Q2 while the draft has no priority (js/app-notes.js reads the same). */
function NewTodoPrioritySelect({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  const priority = newTodoDraftRepository.useValue('priority') || 'Q2';
  return (
    <select
      id="nt-priority"
      name="nt-priority"
      value={priority}
      title={title}
      onChange={(e) => {
        const next = e.currentTarget.value;
        newTodoDraftRepository.set('priority', next);
        window.updateNewTodoPinColor?.(next);
      }}
    >
      {children}
    </select>
  );
}

/** The new todo dialog shows "next-slot" while the draft has no schedule (js/app-notes.js reads the same). */
function NewTodoScheduleSelect({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  const schedule = newTodoDraftRepository.useValue('schedule') || 'next-slot';
  return (
    <select
      id="nt-schedule"
      name="nt-schedule"
      value={schedule}
      title={title}
      onChange={(e) => newTodoDraftRepository.set('schedule', e.currentTarget.value)}
    >
      {children}
    </select>
  );
}

const DECISION_FIELD_STYLE: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.5rem',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--card-border)',
  background: 'var(--bg)',
  color: 'var(--text)',
};

function useDecisionField(field: DecisionEditFormField) {
  const value = useCollabOverlaysSelector((s) => s.decisionEditModal?.[field] ?? '');
  return {
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setDecisionEditFieldStore(field, e.currentTarget.value),
  };
}

/** Search box and list of the notes linked to the decision (`#modal-edit-decision`). */
function DecisionNoteLinks(): React.ReactElement {
  const { t } = useI18n();
  const modal = useCollabOverlaysSelector((s) => s.decisionEditModal);
  const session = modal?.session ?? 0;
  const [query, setQuery] = useState('');
  const [isListOpen, setListOpen] = useState(false);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Each opening starts with an empty, closed search
  useEffect(() => {
    setQuery('');
    setListOpen(false);
  }, [session]);

  useEffect(() => {
    if (!isListOpen) return undefined;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setListOpen(false);
    };
    const doc = wrapRef.current?.ownerDocument ?? document;
    doc.addEventListener('click', onDocClick);
    return () => doc.removeEventListener('click', onDocClick);
  }, [isListOpen]);

  const candidates: DecisionNoteLink[] = isListOpen && modal ? modal.searchNotes(query) : [];
  const assocNotes = modal?.assocNotes ?? [];

  return (
    <div className="form-field" id="ed-assoc-notes-field">
      <label
        id="ed-assoc-notes-label"
        htmlFor="ed-linked-notes-search"
        data-i18n="decision.assocNotesLabel"
      >
        {t('decision.assocNotesLabel', 'Notes associées')}
      </label>
      <div
        id="ed-linked-notes-search-wrap"
        ref={wrapRef}
        style={{ width: '100%', position: 'relative', marginBottom: '0.4rem' }}
      >
        <input
          id="ed-linked-notes-search"
          name="ed-linked-notes-search"
          type="text"
          className="field-input"
          autoComplete="off"
          value={query}
          onFocus={() => setListOpen(true)}
          onChange={(e) => {
            setQuery(e.currentTarget.value);
            setListOpen(true);
          }}
          placeholder={t('decision.assocNotesSearchPlaceholder', 'Associer une note...')}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '0.45rem 0.6rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--card-border)',
            background: 'var(--bg)',
            color: 'var(--text)',
            fontSize: 'var(--font-size-ui)',
          }}
          title={t(
            'decision.assocNotesSearchTooltip',
            'Rechercher une note pour associer cette décision',
          )}
          data-i18n-placeholder="decision.assocNotesSearchPlaceholder"
          data-i18n-title="decision.assocNotesSearchTooltip"
        />
        <div
          id="ed-linked-notes-list"
          className="planner-dropdown-list"
          style={{
            display: isListOpen ? 'block' : 'none',
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            maxHeight: '180px',
            overflowY: 'auto',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-sm)',
            zIndex: 10000,
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {isListOpen && candidates.length === 0 ? (
            <div
              style={{
                padding: '8px 12px',
                fontSize: 'var(--font-size-small)',
                color: 'var(--text-muted)',
                textAlign: 'center',
              }}
            >
              {t('team.noNotesFound', 'Aucune note trouvée')}
            </div>
          ) : null}
          {candidates.map((note) => (
            <div
              key={note.notePath}
              className="planner-dropdown-item"
              style={{
                padding: '6px 10px',
                cursor: 'pointer',
                fontSize: 'var(--font-size-small)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                borderBottom: '1px solid var(--card-border)',
                transition: 'background 0.15s',
                background: hoveredPath === note.notePath ? 'var(--card-bg-alt)' : 'transparent',
              }}
              onMouseEnter={() => setHoveredPath(note.notePath)}
              onMouseLeave={() => setHoveredPath(null)}
              onClick={(e) => {
                e.stopPropagation();
                modal?.onAddNote(note);
                setQuery('');
                setListOpen(false);
              }}
            >
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontWeight: 500,
                  color: 'var(--text)',
                }}
              >
                <span><DocIcon size={14} /></span>
                <span>{note.noteTitle}</span>
              </span>
              <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', flexShrink: 0 }}>
                {note.date}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div
        id="ed-assoc-notes-container"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          maxHeight: '150px',
          overflowY: 'auto',
        }}
      >
        {modal && assocNotes.length === 0 ? (
          <div
            style={{
              fontSize: 'var(--font-size-small)',
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              padding: '4px 0',
            }}
          >
            {t(
              'team.noNotesAssociated',
              'Aucune note associée. Utilisez la recherche ci-dessus pour associer des notes.',
            )}
          </div>
        ) : null}
        {assocNotes.map((note, idx) => (
          <div
            key={`${note.notePath}-${idx}`}
            className="planner-bloc-box note-type assoc-note"
            title={t('planner.openNote', 'Open Note')}
            style={{ marginBottom: '2px' }}
            onClick={() => {
              if (note.notePath) modal?.onOpenNote(note.notePath);
            }}
          >
            <span className="bloc-icon"><LinkIcon size={14} /></span>
            <span className="title-text">{note.noteTitle || t('common.untitled', 'Untitled')}</span>
            <span className="meta-text">{note.date}</span>
            <button
              type="button"
              className="remove-btn"
              title={t('planner.removeToChange', 'Remove')}
              onClick={(e) => {
                e.stopPropagation();
                modal?.onRemoveNote(idx);
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function DecisionDialogTitle(): React.ReactElement {
  const { t } = useI18n();
  const isNew = useCollabOverlaysSelector((s) => Boolean(s.decisionEditModal?.isNew));
  const key = isNew ? 'team.addDecisionModalTitle' : 'team.editDecisionModalTitle';
  return (
    <span id="ed-dialog-title" data-i18n={key}>
      {isNew ? t(key, 'Ajouter une décision') : t(key, 'Modifier la décision')}
    </span>
  );
}

function DecisionIdInput(): React.ReactElement {
  const decisionId = useCollabOverlaysSelector((s) => s.decisionEditModal?.decisionId ?? '');
  return <input type="hidden" id="ed-decision-id" name="ed-decision-id" value={decisionId} />;
}

function DecisionTextInput(props: InputProps): React.ReactElement {
  return <input {...props} id={props.id} name={props.name} {...useDecisionField('text')} />;
}

function DecisionSelect({
  field,
  ...props
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  field: DecisionEditFormField;
}): React.ReactElement {
  return <select {...props} id={props.id} name={props.name} {...useDecisionField(field)} />;
}

function DecisionRationale(
  props: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>,
): React.ReactElement {
  return <textarea {...props} id={props.id} name={props.name} {...useDecisionField('rationale')} />;
}

/** Text of the workstream deletion dialog, for the workstream that js/app-collab.js chose. */
function DeleteWorkstreamMessage(): React.ReactElement {
  const { t } = useI18n();
  const topicName = useCollabOverlaysSelector((s) => s.deleteWorkstreamModal?.topicName ?? '');
  return (
    <p
      id="delete-ws-confirm-msg"
      style={{
        margin: '0.8rem 0 0.5rem 0',
        fontSize: 'var(--font-size-ui)',
        color: 'var(--text)',
        lineHeight: 1.5,
      }}
    >
      {topicName
        ? t(
            'workstream.deleteModalMessage',
            'Are you sure you want to delete the workstream "{name}"?',
            { name: topicName },
          )
        : t('workstream.deleteModalMessageUnnamed', 'Are you sure you want to delete this workstream?')}
    </p>
  );
}

function ShareTabButton({
  tab,
  id,
  labelKey,
  label,
  tooltipKey,
  tooltip,
}: {
  tab: ShareTab;
  id: string;
  labelKey: string;
  label: string;
  tooltipKey: string;
  tooltip: string;
}): React.ReactElement {
  const { t } = useI18n();
  const activeTab = useShareTab();
  return (
    <button
      type="button"
      className={activeTab === tab ? 'prefs-tab-btn active' : 'prefs-tab-btn'}
      id={id}
      onClick={() => {
        setShareTabStore(tab);
        window.switchShareTab?.(tab);
      }}
      title={t(tooltipKey, tooltip)}
      data-i18n={labelKey}
      data-i18n-title={tooltipKey}
    >
      {t(labelKey, label)}
    </button>
  );
}

/** Formatted text, or the email preview on the email tab (`#modal-note-share`). */
function ShareExportOutput(): React.ReactElement {
  const { t } = useI18n();
  const activeTab = useShareTab();
  const text = shareExportRepository.useValue('text');
  const emailPreview = shareExportRepository.useValue('emailPreview');
  const isEmail = activeTab === 'email';
  return (
    <div style={{ flex: 1, overflowY: 'auto', marginBottom: '14px' }}>
      <textarea
        id="share-export-text"
        name="share-export-text"
        readOnly
        value={text}
        title={t('share.modalTitle', 'Formatted note export text')}
        style={{
          display: isEmail ? 'none' : 'block',
          width: '100%',
          height: '220px',
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: 'var(--font-size-small)',
          padding: '10px',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--card-border)',
          background: 'var(--card-bg-alt)',
          color: 'var(--text)',
          resize: 'none',
          boxSizing: 'border-box',
        }}
      />
      <div
        id="share-export-email-preview"
        // HTML built by NoteShareFormatter.formatForEmail (js/app-overlay.js), as before
        dangerouslySetInnerHTML={{ __html: emailPreview }}
        style={{
          display: isEmail ? 'block' : 'none',
          width: '100%',
          height: '220px',
          overflowY: 'auto',
          padding: '12px',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--card-border)',
          background: 'var(--card-bg)',
          color: 'var(--text)',
          boxSizing: 'border-box',
        }}
      />
    </div>
  );
}

function ShareCopiedHint(): React.ReactElement {
  const { t } = useI18n();
  const isCopied = shareExportRepository.useValue('isCopied');
  return (
    <span
      id="share-copied-hint"
      style={{ display: isCopied ? 'inline' : 'none', fontSize: 'var(--font-size-small)', color: 'var(--accent-text)' }}
      data-i18n="share.copiedSuccess"
    >
      {t('share.copiedSuccess', 'Copied to clipboard!')}
    </span>
  );
}

function NoteHistoryEmptyHint(): React.ReactElement {
  const { t } = useI18n();
  const isHistoryEmpty = shareExportRepository.useValue('isHistoryEmpty');
  return (
    <div
      id="note-history-empty-hint"
      style={{
        display: isHistoryEmpty ? 'block' : 'none',
        padding: '2rem',
        textAlign: 'center',
        color: 'var(--text-muted)',
      }}
      data-i18n="history.empty"
    >
      {t('history.empty', 'No prior snapshots recorded for this note yet.')}
    </div>
  );
}

/** The template picker shows English while no language is chosen (`#template-picker-lang-select`). */
function TemplatePickerLanguageSelect({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  const lang = templatePickerRepository.useValue('lang') || 'en';
  return (
    <select
      id="template-picker-lang-select"
      name="template-picker-lang-select"
      className="prefs-input"
      style={{ padding: '4px 8px', fontSize: 'var(--font-size-small)', minWidth: '110px' }}
      value={lang}
      onChange={(e) => {
        const next = e.currentTarget.value;
        templatePickerRepository.set('lang', next);
        window.onTemplatePickerLanguageChange?.(next);
      }}
      title={title}
      data-i18n-title="templates.languageSelectTooltip"
    >
      {children}
    </select>
  );
}

function TemplatePickerMergeOption(): React.ReactElement {
  const { t } = useI18n();
  const isMerge = templatePickerRepository.useValue('isMerge');
  const isMergeVisible = templatePickerRepository.useValue('isMergeVisible');
  const tooltip = t(
    'templates.mergeWithExistingTooltip',
    'Merge template sections into existing note content instead of overwriting',
  );
  return (
    <label
      id="template-picker-merge-container"
      style={{
        display: isMergeVisible ? 'inline-flex' : 'none',
        alignItems: 'center',
        gap: '6px',
        fontSize: 'var(--font-size-small)',
        cursor: 'pointer',
        color: 'var(--text)',
      }}
      title={tooltip}
      data-i18n-title="templates.mergeWithExistingTooltip"
    >
      <input
        id="template-picker-merge-checkbox"
        name="template-picker-merge-checkbox"
        type="checkbox"
        checked={isMerge}
        onChange={(e) => templatePickerRepository.set('isMerge', e.currentTarget.checked)}
        title={tooltip}
      />
      <span data-i18n="templates.mergeWithExisting">
        {t('templates.mergeWithExisting', 'Merge with existing note content')}
      </span>
    </label>
  );
}

function getPriorityPinColor(priority: string): string {
  const q = String(priority || '').toUpperCase();
  if (q === 'Q1' || q === 'HIGH') return '#ef4444';
  if (q === 'Q2' || q === 'MEDIUM') return '#f59e0b';
  if (q === 'Q3' || q === 'LOW') return '#6366f1';
  if (q === 'Q4') return '#14b8a6';
  if (q === 'WIP') return '#7c3aed';
  return 'var(--color-medium, #f59e0b)';
}

function uniqueOrderedTags(
  notes: Array<{ group_tags?: readonly string[]; major_topic_tags?: readonly string[]; topic_tags?: readonly string[] }>,
  picker: (note: { group_tags?: readonly string[]; major_topic_tags?: readonly string[]; topic_tags?: readonly string[] }) => readonly string[] | undefined,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const note of notes) {
    for (const tag of picker(note) || []) {
      const clean = String(tag || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
  }
  return out;
}

/**
 * React portals for Workspace, Note Action, Decision, Collaborator, Template, Share,
 * History, Workstream Deletion, and Image Lightbox modals.
 */
export function WorkspaceModals(): React.ReactElement {
  const { t } = useI18n();
  const notes = useNotes();
  const newTodoPriority = newTodoDraftRepository.useValue('priority');
  const groupTagOptions = useMemo(() => uniqueOrderedTags(notes, (n) => n.group_tags), [notes]);
  const majorTagOptions = useMemo(() => uniqueOrderedTags(notes, (n) => n.major_topic_tags), [notes]);
  const topicTagOptions = useMemo(() => uniqueOrderedTags(notes, (n) => n.topic_tags), [notes]);

  const initLightboxHost = useCallback((el: HTMLDialogElement | null) => {
    registerContainerElement('note-image-lightbox', el);
    if (el && !el.dataset.reactLightboxInit) {
      el.dataset.reactLightboxInit = '1';
      el.setAttribute('closedby', 'any');
    }
  }, []);

  useEffect(() => {
    window.bindNoteEditorDomEvents?.();
  }, []);

  // Classic scripts fill a dialog and open it in one go, and openModal() reads the fields at once to
  // know later whether the user changed them. So a write must be on screen when `set` returns.
  // The fields subscribe before this parent does, so their updates are already waiting here.
  useEffect(() => {
    const renderNow = () => withFlush(() => {});
    const stops = [
      newNoteDraftRepository,
      newTodoDraftRepository,
      shareExportRepository,
      templatePickerRepository,
    ].map((repository) => repository.subscribe(renderNow));
    return () => stops.forEach((stop) => stop());
  }, []);

  const newNoteModalRef = useRef<HTMLDivElement | null>(null);
  const newTodoModalRef = useRef<HTMLDivElement | null>(null);
  const decisionModalRef = useRef<HTMLDivElement | null>(null);

  // Opened from the note editor overlay (z-index 1000), the decision dialog goes above it. It stays
  // below the tag-suggest dropdown (10050) and the confirm dialog (99999) so those still show on top.
  const isDecisionAboveNoteEditor = useCollabOverlaysSelector((s) =>
    Boolean(s.decisionEditModal?.isAboveNoteEditor),
  );
  useLayoutEffect(() => {
    const host = decisionModalRef.current;
    if (host) host.style.zIndex = isDecisionAboveNoteEditor ? '5000' : '';
  }, [isDecisionAboveNoteEditor]);

  const confirmDeleteWorkstream = useCollabOverlaysSelector(
    (s) => s.deleteWorkstreamModal?.onConfirm,
  );
  const decisionsExportFormat = useDecisionsExportFormat();

  // Callers prefill a draft before they open its dialog, so it is cleared on closing, never on opening
  useOnModalClosed(newNoteModalRef, resetNewNoteDraft);
  useOnModalClosed(newTodoModalRef, resetNewTodoDraft);

  const optionalText = t('todo.optional', '(optional)');

  return (
    <>
      {/* New Note Modal */}
      <Modal
        slotId="modal-new-note"
        windowButton="corner"
        overlayRef={newNoteModalRef}
        dataAttrs={{ 'data-react-modal': 'true' }}
      >
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <DocIcon className="app-icon" size={20} />{' '}
          <span data-i18n="editor.newNoteTitle">{t('editor.newNoteTitle', 'New Note')}</span>
        </h2>
        <div className="form-field">
          <label htmlFor="nn-title">{t('editor.noteTitle', 'Title')}</label>
          <NewNoteInput
            field="title"
            id="nn-title"
            name="nn-title"
            type="text"
            placeholder={t('editor.clickAndTypeTitle', 'Meeting / topic title…')}
            title={t('editor.clickAndTypeTitle', 'Click and type the note title')}
          />
        </div>
        <div className="form-field">
          <label htmlFor="nn-date">{t('editor.noteDate', 'Date')}</label>
          <NewNoteInput
            field="date"
            id="nn-date"
            name="nn-date"
            type="date"
            title={t('editor.clickAndChooseDate', 'Click to choose the note date')}
          />
        </div>
        <div className="form-field">
          <label htmlFor="nn-group">{t('editor.groupTag', 'Group tag')}</label>
          <NewNoteInput
            field="group"
            id="nn-group"
            name="nn-group"
            type="text"
            list="list-groups"
            placeholder={t('editor.clickAndTypeGroup', 'e.g. Calls')}
            title={t('editor.clickAndTypeGroup', 'Click and type a group tag')}
          />
          <datalist id="list-groups">
            {groupTagOptions.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <p className="form-hint">
            {t('editor.firstLevelFolder', 'First-level folder (e.g. Calls, Projects)')}
          </p>
        </div>
        <div className="form-field">
          <label htmlFor="nn-major">{t('editor.majorTopicTag', 'Major Topic tag')}</label>
          <NewNoteInput
            field="major"
            id="nn-major"
            name="nn-major"
            type="text"
            list="list-majors"
            placeholder={t('editor.clickAndTypeMajor', 'e.g. Strategy')}
            title={t('editor.clickAndTypeMajor', 'Click and type a major topic tag')}
          />
          <datalist id="list-majors">
            {majorTagOptions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="form-field">
          <label htmlFor="nn-topic">{t('editor.topicTag', 'Topic tag')}</label>
          <NewNoteInput
            field="topic"
            id="nn-topic"
            name="nn-topic"
            type="text"
            list="list-topics"
            placeholder={t('editor.clickAndTypeTopic', 'e.g. Leadership-Meeting')}
            title={t('editor.clickAndTypeTopic', 'Click and type a topic tag')}
          />
          <datalist id="list-topics">
            {topicTagOptions.map((topic) => (
              <option key={topic} value={topic} />
            ))}
          </datalist>
          <p className="form-hint">{t('editor.secondLevelFolder', 'Second-level folder')}</p>
        </div>
        <div className="form-field">
          <label htmlFor="nn-content">{t('editor.content', 'Content')}</label>
          <span className="md-tab-hint" style={{ marginBottom: '6px', display: 'block' }}>
            **bold** &nbsp;*italic* &nbsp;- bullet &nbsp;# heading
          </span>
          <NewNoteContent
            id="nn-content"
            name="nn-content"
            placeholder={t(
              'editor.noteContentPlaceholder',
              '# Summary\n\n**Key decisions:**\n- Decision 1\n- Decision 2\n\n**Action items:**\n- [ ] Task for someone',
            )}
            title={t('editor.clickAndTypeContent', 'Click and type the note content')}
          />
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            onClick={() => closeAppModal('modal-new-note')}
            data-i18n="common.cancel"
            data-i18n-title="editor.cancelNoteModalTooltip"
            title={t(
              'editor.cancelNoteModalTooltip',
              'Close this dialog without creating a note',
            )}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            onClick={() => window.createNewNote?.()}
            data-i18n="editor.createNote"
            data-i18n-title="editor.createNoteTooltip"
            title={t('editor.createNoteTooltip', 'Create the note')}
          >
            {t('editor.createNote', 'Create Note')}
          </button>
        </div>
      </Modal>

      {/* Label Manager Modal */}
      <Modal
        slotId="modal-label-manager"
        windowButton="corner"
        className="label-manager-modal"
        dataAttrs={{ 'data-react-modal': 'true' }}
      >
        <LabelManagerTitle />
        <div id="label-manager-body">
          <LabelManagerContent />
        </div>
      </Modal>

      {/* New Todo Modal */}
      <Modal
        slotId="modal-new-todo"
        windowButton="corner"
        overlayRef={newTodoModalRef}
        dataAttrs={{ 'data-react-modal': 'true' }}
      >
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            id="nt-priority-pin"
            style={{
              color: getPriorityPinColor(newTodoPriority),
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="17" x2="12" y2="22" />
              <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
            </svg>
          </span>{' '}
          <span id="nt-dialog-title">{t('todo.newTodo', 'New Todo')}</span>
        </h2>
        <div className="form-field">
          <label htmlFor="nt-title">
            {t('todo.title', 'Title')}{' '}
            <span style={{ color: '#bbb', fontWeight: 'normal' }}>
              {t('todo.usedAsFileName', '(used as file name)')}
            </span>
          </label>
          <NewTodoInput
            field="title"
            id="nt-title"
            name="nt-title"
            type="text"
            placeholder={t('todo.todoTitlePlaceholder', 'Short title…')}
            title={t('todo.clickToTypeTitle', 'Click and type the todo title')}
          />
        </div>
        <div className="form-field">
          <label htmlFor="nt-text">{t('todo.description', 'Description')}</label>
          <NewTodoInput
            field="text"
            inputRef={getContainerRefRegistrar('nt-text')}
            id="nt-text"
            name="nt-text"
            type="text"
            placeholder={t('todo.todoDescriptionPlaceholder', 'What needs to be done?')}
            title={t('todo.todoDescriptionPlaceholder', 'Click and type the todo description')}
          />
        </div>
        <div className="form-field">
          <label htmlFor="nt-priority">{t('todo.quadrant', 'Eisenhower Quadrant')}</label>
          <NewTodoPrioritySelect
            title={t('todo.clickToChoosePriority', 'Click to choose Eisenhower Quadrant')}
          >
            <option value="Q1">{`Q1 - ${t('todo.q1', 'Do First (Urgent & Important)')}`}</option>
            <option value="Q2">{`Q2 - ${t('todo.q2', 'Schedule (Important, Not Urgent)')}`}</option>
            <option value="Q3">{`Q3 - ${t('todo.q3', 'Delegate (Urgent, Not Important)')}`}</option>
            <option value="Q4">{`Q4 - ${t('todo.q4', 'Eliminate (Not Urgent & Not Important)')}`}</option>
          </NewTodoPrioritySelect>
        </div>
        <div className="form-field">
          <label htmlFor="nt-due-date">
            {t('todo.dueDate', 'Due date')}{' '}
            <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
          </label>
          <NewTodoInput
            field="dueDate"
            id="nt-due-date"
            name="nt-due-date"
            type="date"
            title={t('todo.todoDueDatePlaceholder', 'Click to choose a due date')}
          />
        </div>
        <div className="form-field">
          <div className="form-label">
            {t('todo.owner', 'Owner')}{' '}
            <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
          </div>
          <div
            ref={getContainerRefRegistrar('nt-owner-picker')}
            id="nt-owner-picker"
            className="tags-editor todo-owner-picker"
            data-type="topic"
            title={t('todo.clickToTypeOwner', 'Select collaborator')}
          />
        </div>
        <div className="form-field">
          <div className="form-label">
            {t('todo.requestedBy', 'Requested by')}{' '}
            <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
          </div>
          <div
            ref={getContainerRefRegistrar('nt-asked-by-picker')}
            id="nt-asked-by-picker"
            className="tags-editor todo-owner-picker"
            data-type="topic"
            title={t('todo.askedByPlaceholder', 'Select collaborator who requested this task')}
          />
        </div>
        <div className="form-field">
          <label htmlFor="nt-context">
            {t('todo.context', 'Context')}{' '}
            <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
          </label>
          <NewTodoInput
            field="context"
            id="nt-context"
            name="nt-context"
            type="text"
            placeholder={t('todo.todoContextPlaceholder', 'Additional context…')}
            title={t('todo.clickToTypeContext', 'Click and type extra context')}
          />
        </div>
        <div className="form-field" id="nt-schedule-field">
          <label id="nt-schedule-label" htmlFor="nt-schedule">
            {t('todo.scheduleLabel', 'Planifier la tâche')}
          </label>
          <NewTodoScheduleSelect
            title={t('todo.scheduleWorkSession', "Planifier cette tâche dans l'agenda")}
          >
            <option value="next-slot">
              {t('todo.scheduleNextSlot', 'Prochain créneau disponible (30 min)')}
            </option>
            <option value="open-modal">
              {t('todo.scheduleOpenModal', "Ouvrir l'éditeur de bloc")}
            </option>
            <option value="none">{t('todo.scheduleNone', 'Ne pas planifier')}</option>
          </NewTodoScheduleSelect>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (
                window.DailyReviewController &&
                typeof window.DailyReviewController.cancelRoutedTodoCreation === 'function'
              ) {
                window.DailyReviewController.cancelRoutedTodoCreation();
              }
              closeAppModal('modal-new-todo');
            }}
            data-i18n="common.cancel"
            data-i18n-title="todo.cancelTodoModalTooltip"
            title={t('todo.cancelTodoModalTooltip', 'Close this dialog without creating a todo')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            onClick={() => window.createNewTodo?.()}
            data-i18n="common.save"
            data-i18n-title="todo.saveTodoModalTooltip"
            title={t('todo.saveTodoModalTooltip', 'Create the todo')}
          >
            {t('common.save', 'Save')}
          </button>
        </div>
      </Modal>

      {/* Attach Context Modal */}
      <AttachContextModal />

      {/* Collaborator Details Modal */}
      <Modal
        slotId="modal-collab-details"
        windowButton="header"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{ width: 'min(980px, 98vw)', maxWidth: '98vw', maxHeight: '94vh' }}
      >
        <div id="collab-details-modal-content">
          <CollabDetailsContent />
        </div>
        <div
          className="modal-actions"
          style={{ marginTop: '1.2rem', display: 'flex', justifyContent: 'flex-end' }}
        >
          <button
            type="button"
            className="btn"
            onClick={() => closeAppModal('modal-collab-details')}
            data-i18n="common.close"
            data-i18n-title="team.closeCollabDetailsTooltip"
            title={t('team.closeCollabDetailsTooltip', 'Close collaborator details')}
          >
            {t('common.close', 'Close')}
          </button>
        </div>
      </Modal>

      {/* Decision Edit Modal */}
      <Modal
        slotId="modal-edit-decision"
        windowButton="corner"
        overlayRef={decisionModalRef}
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{ width: 'min(640px, 98vw)', maxWidth: '98vw', maxHeight: '94vh' }}
      >
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ScaleIcon className="app-icon" size={20} />{' '}
          <DecisionDialogTitle />
        </h2>
        <DecisionIdInput />

        <div className="form-field">
          <label htmlFor="ed-text" data-i18n="decision.titleLabel">
            {t('decision.titleLabel', 'Décision')}
          </label>
          <DecisionTextInput
            id="ed-text"
            name="ed-text"
            type="text"
            placeholder={t('decision.titlePlaceholder', 'Description de la décision…')}
            title={t('decision.titleInputTooltip', "Saisir l'intitulé de la décision")}
            data-i18n-placeholder="decision.titlePlaceholder"
            data-i18n-title="decision.titleInputTooltip"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-field">
            <label htmlFor="ed-status" data-i18n="decision.statusLabel">
              {t('decision.statusLabel', 'Statut')}
            </label>
            <DecisionSelect
              field="status"
              id="ed-status"
              name="ed-status"
              title={t('decision.statusSelectTooltip', 'Sélectionner le statut de la décision')}
              data-i18n-title="decision.statusSelectTooltip"
            >
              <option value="active" data-i18n="team.statusActive">
                {t('team.statusActive', 'Active')}
              </option>
              <option value="proposed" data-i18n="team.statusProposed">
                {t('team.statusProposed', 'Proposée / À prendre')}
              </option>
              <option value="superseded" data-i18n="team.statusSuperseded">
                {t('team.statusSuperseded', 'Remplacée')}
              </option>
            </DecisionSelect>
          </div>
          <div className="form-field">
            <label htmlFor="ed-authority" data-i18n="decision.authorityLabel">
              {t('decision.authorityLabel', 'Autorité')}
            </label>
            <DecisionSelect
              field="authority"
              id="ed-authority"
              name="ed-authority"
              title={t('decision.authoritySelectTooltip', "Sélectionner le niveau d'autorité")}
              data-i18n-title="decision.authoritySelectTooltip"
            >
              <option value="team" data-i18n="team.teamRole">
                {t('team.teamRole', 'Équipe')}
              </option>
              <option value="manager" data-i18n="team.managerBadge">
                {t('team.managerBadge', 'Manager / Direction')}
              </option>
            </DecisionSelect>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-field">
            <label htmlFor="ed-impact" data-i18n="decision.impactLabel">
              {t('decision.impactLabel', 'Impact')}
            </label>
            <DecisionSelect
              field="impact"
              id="ed-impact"
              name="ed-impact"
              title={t('decision.impactSelectTooltip', "Sélectionner le niveau d'impact")}
              data-i18n-title="decision.impactSelectTooltip"
            >
              <option value="high" data-i18n="team.impactHigh">
                {t('team.impactHigh', 'Impact Élevé')}
              </option>
              <option value="medium" data-i18n="team.impactMedium">
                {t('team.impactMedium', 'Impact Moyen')}
              </option>
              <option value="low" data-i18n="team.impactLow">
                {t('team.impactLow', 'Impact Faible')}
              </option>
            </DecisionSelect>
          </div>
          <div className="form-field">
            <div className="form-label" data-i18n="decision.majorTopicLabel">
              {t('decision.majorTopicLabel', 'Projet / Axe de travail')}
            </div>
            <div
              ref={getContainerRefRegistrar('ed-major-topic')}
              className="tags-editor"
              id="ed-major-topic"
              data-type="major"
              title={t(
                'decision.majorTopicTooltip',
                'Cliquer pour choisir un ou plusieurs projets ou axes de travail',
              )}
              data-i18n-title="decision.majorTopicTooltip"
            />
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="ed-rationale" data-i18n="decision.rationaleLabel">
            {t('decision.rationaleLabel', 'Contexte & Rationale')}
          </label>
          <DecisionRationale
            id="ed-rationale"
            name="ed-rationale"
            rows={3}
            style={DECISION_FIELD_STYLE}
            placeholder={t(
              'decision.rationalePlaceholder',
              'Notes explicatives, contexte, arbitrage...',
            )}
            title={t(
              'decision.rationaleTooltip',
              'Saisir le contexte ou les justifications de la décision',
            )}
            data-i18n-placeholder="decision.rationalePlaceholder"
            data-i18n-title="decision.rationaleTooltip"
          />
        </div>

        <DecisionNoteLinks />

        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <button
            type="button"
            className="btn btn-danger"
            id="ed-delete-btn"
            onClick={() => window.deleteDecisionFromModal?.()}
            title={t('decision.deleteTooltip', 'Supprimer cette décision')}
            data-i18n="common.delete"
            data-i18n-title="decision.deleteTooltip"
          >
            {t('common.delete', 'Supprimer')}
          </button>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn"
              onClick={() => closeAppModal('modal-edit-decision')}
              title={t('decision.cancelTooltip', 'Fermer sans enregistrer la décision')}
              data-i18n="common.cancel"
              data-i18n-title="decision.cancelTooltip"
            >
              {t('common.cancel', 'Annuler')}
            </button>
            <button
              type="button"
              className="btn btn-save btn-primary"
              onClick={() => window.saveDecisionFromModal?.()}
              title={t('decision.saveTooltip', 'Enregistrer la décision')}
              data-i18n="common.save"
              data-i18n-title="decision.saveTooltip"
            >
              {t('common.save', 'Enregistrer')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Export Decisions Modal */}
      <Modal
        slotId="modal-export-decisions"
        windowButton="corner"
        overlayRole="dialog"
        overlayAriaLabelledBy="export-dialog-title"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{
            width: 'min(520px, 98vw)',
            maxWidth: '98vw',
            maxHeight: '94vh',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
      >
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <DownloadIcon className="app-icon" size={20} />{' '}
          <span id="export-dialog-title" data-i18n="export.decisionsTitle">
            {t('export.decisionsTitle', 'Exporter le Registre des Décisions')}
          </span>
        </h2>
        <p
          style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)', margin: 0 }}
          data-i18n="export.decisionsDesc"
        >
          {t(
            'export.decisionsDesc',
            "Choisissez le format d'exportation pour enregistrer l'ensemble des décisions répertoriées.",
          )}
        </p>

        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', margin: '0.5rem 0' }}
        >
          <label
            className="decision-export-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
              padding: '0.75rem 1rem',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              background: 'var(--card-bg)',
              transition: 'all 0.15s ease',
            }}
            title={t('export.markdownTitle', 'Markdown (.md)')}
          >
            <input
              id="export-format-md"
              name="export-format"
              type="radio"
              value="md"
              checked={decisionsExportFormat === 'md'}
              onChange={() => setDecisionsExportFormat('md')}
              style={{ accentColor: 'var(--accent)' }}
              title={t('export.markdownTitle', 'Markdown (.md)')}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <strong
                style={{
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <DocIcon className="app-icon" size={15} />{' '}
                <span data-i18n="export.markdownTitle">
                  {t('export.markdownTitle', 'Markdown (.md)')}
                </span>
              </strong>
              <span
                style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}
                data-i18n="export.markdownDesc"
              >
                {t(
                  'export.markdownDesc',
                  'Format structuré textuel idéal pour la documentation et GitHub',
                )}
              </span>
            </div>
          </label>

          <label
            className="decision-export-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
              padding: '0.75rem 1rem',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              background: 'var(--card-bg)',
              transition: 'all 0.15s ease',
            }}
            title={t('export.jsonTitle', 'JSON (.json)')}
          >
            <input
              id="export-format-json"
              name="export-format"
              type="radio"
              value="json"
              checked={decisionsExportFormat === 'json'}
              onChange={() => setDecisionsExportFormat('json')}
              style={{ accentColor: 'var(--accent)' }}
              title={t('export.jsonTitle', 'JSON (.json)')}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <strong
                style={{
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CodeIcon className="app-icon" size={15} />{' '}
                <span data-i18n="export.jsonTitle">{t('export.jsonTitle', 'JSON (.json)')}</span>
              </strong>
              <span
                style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}
                data-i18n="export.jsonDesc"
              >
                {t(
                  'export.jsonDesc',
                  'Données brutes structurées avec métadonnées complètes',
                )}
              </span>
            </div>
          </label>

          <label
            className="decision-export-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
              padding: '0.75rem 1rem',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              background: 'var(--card-bg)',
              transition: 'all 0.15s ease',
            }}
            title={t('export.csvTitle', 'CSV (.csv)')}
          >
            <input
              id="export-format-csv"
              name="export-format"
              type="radio"
              value="csv"
              checked={decisionsExportFormat === 'csv'}
              onChange={() => setDecisionsExportFormat('csv')}
              style={{ accentColor: 'var(--accent)' }}
              title={t('export.csvTitle', 'CSV (.csv)')}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <strong
                style={{
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <BarChartIcon className="app-icon" size={15} />{' '}
                <span data-i18n="export.csvTitle">{t('export.csvTitle', 'CSV (.csv)')}</span>
              </strong>
              <span
                style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}
                data-i18n="export.csvDesc"
              >
                {t(
                  'export.csvDesc',
                  'Tableau de données compatible avec Excel et Google Sheets',
                )}
              </span>
            </div>
          </label>
        </div>

        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}
        >
          <button
            type="button"
            className="btn"
            onClick={() => closeAppModal('modal-export-decisions')}
            title={t('export.cancelTooltip', "Annuler l'exportation")}
            data-i18n="common.cancel"
            data-i18n-title="export.cancelTooltip"
          >
            {t('common.cancel', 'Annuler')}
          </button>
          <button
            type="button"
            className="btn btn-save btn-primary"
            onClick={() => window.confirmExportDecisions?.()}
            title={t('export.confirmTooltip', "Télécharger le fichier d'export")}
            data-i18n="team.exportBtn"
            data-i18n-title="export.confirmTooltip"
          >
            {t('team.exportBtn', 'Exporter')}
          </button>
        </div>
      </Modal>

      {/* Note Template Picker Modal */}
      <Modal
        slotId="modal-template-picker"
        windowButton="header"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{ maxWidth: '720px', width: '92%', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
      >
        <ModalHeader
          plainIcon
          alignCenter
          style={{
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
          icon={<DocIcon className="app-icon" size={20} />}
          title={t('templates.pickerTitle', 'Choose Note Template')}
          titleI18n="templates.pickerTitle"
          onClose={() => closeAppModal('modal-template-picker')}
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <p
            style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)', margin: 0 }}
            data-i18n="templates.pickerSubtitle"
          >
            {t(
              'templates.pickerSubtitle',
              'Start your note with a structured framework tailored to your meeting or project ritual.',
            )}
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label
              htmlFor="template-picker-lang-select"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
              data-i18n="templates.languageLabel"
            >
              {t('templates.languageLabel', 'Language:')}
            </label>
            <TemplatePickerLanguageSelect
              title={t('templates.languageSelectTooltip', 'Choose the language for templates')}
            >
              <option value="en">English</option>
              <option value="de">Deutsch</option>
              <option value="fr">Français</option>
              <option value="cs">Čeština</option>
              <option value="es">Español</option>
              <option value="hu">Magyar</option>
              <option value="it">Italiano</option>
              <option value="nl">Nederlands</option>
              <option value="pl">Polski</option>
              <option value="pt">Português</option>
              <option value="ro">Română</option>
              <option value="ru">Русский</option>
              <option value="sv">Svenska</option>
              <option value="tr">Türkçe</option>
              <option value="uk">Українська</option>
            </TemplatePickerLanguageSelect>
          </div>
        </div>

        <div
          id="template-picker-grid"
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '12px',
            marginBottom: '14px',
            paddingRight: '2px',
          }}
        >
          <TemplatePickerGridContent />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid var(--card-border)',
            paddingTop: '10px',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <TemplatePickerMergeOption />
          <div className="modal-actions" style={{ margin: 0 }}>
            <button
              type="button"
              className="btn"
              onClick={() => closeAppModal('modal-template-picker')}
              title={t('common.cancel', 'Cancel and close dialog')}
              data-i18n-title="common.cancel"
              data-i18n="common.cancel"
            >
              {t('common.cancel', 'Cancel')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Note Share / Export Modal */}
      <Modal
        slotId="modal-note-share"
        windowButton="header"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{
            maxWidth: '650px',
            width: '90%',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          }}
      >
        <ModalHeader
          plainIcon
          alignCenter
          style={{
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
          icon={<ShareIcon className="app-icon" size={20} />}
          title={t('share.modalTitle', 'Share & Export Note')}
          titleI18n="share.modalTitle"
          onClose={() => closeAppModal('modal-note-share')}
        />
        <div className="prefs-tabs" style={{ marginBottom: '12px' }}>
          <ShareTabButton
            tab="slack"
            id="share-tab-slack-btn"
            labelKey="share.slackTab"
            label="Slack & Teams"
            tooltipKey="share.slackTabTooltip"
            tooltip="Format for Slack and Microsoft Teams"
          />
          <ShareTabButton
            tab="email"
            id="share-tab-email-btn"
            labelKey="share.emailTab"
            label="Email (Rich Text)"
            tooltipKey="share.emailTabTooltip"
            tooltip="Format for Email"
          />
          <ShareTabButton
            tab="markdown"
            id="share-tab-md-btn"
            labelKey="share.markdownTab"
            label="Clean Markdown"
            tooltipKey="share.markdownTabTooltip"
            tooltip="Format for clean Markdown"
          />
        </div>
        <ShareExportOutput />
        <div
          className="modal-actions"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => window.NoteFileExportEngine?.downloadMarkdown?.(window._currentShareNoteData)}
              title={t('share.downloadMdTooltip', 'Download standalone .md file')}
              data-i18n-title="share.downloadMdTooltip"
              data-i18n="share.downloadMd"
            >
              {t('share.downloadMd', 'Download .md')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => window.NoteFileExportEngine?.printToPdf?.()}
              title={t('share.printPdfTooltip', 'Print or save as PDF')}
              data-i18n-title="share.printPdfTooltip"
              data-i18n="share.printPdf"
            >
              {t('share.printPdf', 'Print / PDF')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginLeft: 'auto' }}>
            <ShareCopiedHint />
            <button
              type="button"
              className="btn"
              onClick={() => closeAppModal('modal-note-share')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
              data-i18n="common.close"
            >
              {t('common.close', 'Close')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.copyFormattedShareText?.()}
              title={t('share.copyTooltip', 'Copy formatted output to clipboard')}
              data-i18n-title="share.copyTooltip"
              data-i18n="share.copyBtn"
            >
              {t('share.copyBtn', 'Copy to Clipboard')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Note Version History Modal */}
      <Modal
        slotId="modal-note-history"
        windowButton="header"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{
            maxWidth: '700px',
            width: '90%',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          }}
      >
        <ModalHeader
          plainIcon
          alignCenter
          style={{
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
          icon={<ClockIcon className="app-icon" size={20} />}
          title={t('history.modalTitle', 'Revision History')}
          titleI18n="history.modalTitle"
          onClose={() => closeAppModal('modal-note-history')}
        />
        <NoteHistoryEmptyHint />
        <div
          id="note-history-list"
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            marginBottom: '12px',
            minHeight: '140px',
          }}
        >
          <NoteHistoryListContent />
        </div>
        <div
          className="modal-actions"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid var(--card-border)',
            paddingTop: '10px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.createManualSnapshotFromUI?.()}
            title={t('history.saveSnapshotTooltip', 'Save snapshot of current note state now')}
            data-i18n-title="history.saveSnapshotTooltip"
            data-i18n="history.saveSnapshotNow"
          >
            {t('history.saveSnapshotNow', '+ Save Current Snapshot')}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => closeAppModal('modal-note-history')}
            title={t('common.close', 'Close dialog')}
            data-i18n-title="common.close"
            data-i18n="common.close"
          >
            {t('common.close', 'Close')}
          </button>
        </div>
      </Modal>

      {/* Delete Workstream Confirmation Modal */}
      <Modal
        slotId="modal-delete-workstream"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{ maxWidth: '480px', width: '90%' }}
      >
        <ModalHeader
          plainIcon
          alignCenter
          style={{ marginBottom: '12px' }}
          titleStyle={{ color: 'var(--color-high, #ef4444)' }}
          icon={<TrashIcon className="app-icon" size={20} />}
          title={t('workstream.deleteModalTitle', 'Delete Workstream')}
          titleI18n="workstream.deleteModalTitle"
          onClose={() => closeAppModal('modal-delete-workstream')}
        />
        <DeleteWorkstreamMessage />
        <p
          className="form-hint"
          style={{
            margin: '0 0 1.2rem 0',
            color: 'var(--text-muted)',
            fontSize: 'var(--font-size-small)',
            lineHeight: 1.4,
          }}
          data-i18n="workstream.deleteModalWarning"
        >
          {t(
            'workstream.deleteModalWarning',
            'This will permanently delete the workstream memory dossier and remove it from your workspace. Associated notes and decisions will remain in their respective sections.',
          )}
        </p>
        <ModalFooter style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <DialogButton
            labelKey="common.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Cancel deletion"
            onClick={() => closeAppModal('modal-delete-workstream')}
          />
          <DialogButton
            variant="danger"
            id="btn-confirm-delete-ws"
            labelKey="common.delete"
            label="Delete"
            tooltipKey="workstream.deleteConfirmBtnTooltip"
            tooltip="Confirm permanent deletion of this workstream"
            onClick={confirmDeleteWorkstream}
          />
        </ModalFooter>
      </Modal>

      {/* Note Image Lightbox Modal */}
      {typeof document !== 'undefined' && document.body
        ? createPortal(
            <dialog
              id="note-image-lightbox"
              ref={initLightboxHost}
              className="note-image-lightbox"
              aria-label={t('editor.imagePreview', 'Image preview')}
            >
              <div
                className="note-image-lightbox-container"
                data-react-modal="true"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="note-image-lightbox-close"
                  onClick={() => window.closeNoteImageLightbox?.()}
                  title={t('common.close', 'Close (ESC)')}
                  data-i18n-title="common.close"
                >
                  <CloseIcon size={18} strokeWidth={2.5} />
                </button>
                <img
                  ref={getContainerRefRegistrar('note-image-lightbox-img')}
                  id="note-image-lightbox-img"
                  className="note-image-lightbox-img"
                  alt={t('editor.imagePreview', 'Image preview')}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
