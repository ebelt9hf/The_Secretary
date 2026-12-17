import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  AssociateNoteCandidate,
  AssociateNoteModalState,
  TeamAssignModalState,
  TeamSettingsLeaderOption,
  TeamSettingsModalState,
  WorkstreamScratchpadModalState,
} from '../../types/secretary';
import { CheckIcon, CloseIcon, CodeIcon, DocIcon, EyeIcon, PlusIcon, UserIcon, UsersIcon } from '../ui/Icons';
import { SearchableCombobox } from '../ui/SearchableCombobox';

export function TeamAssignModal({
  modal,
  onClose,
  onDismissWithoutCancel,
}: {
  modal: TeamAssignModalState;
  onClose: () => void;
  onDismissWithoutCancel: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const comboMountRef = useRef<HTMLDivElement | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState(modal.initialTeamId);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setSelectedTeamId(modal.initialTeamId);
  }, [modal.initialTeamId, modal.cleanName]);

  useEffect(() => {
    const el = comboMountRef.current;
    if (!el) return;
    const cleanup = modal.onMountCombobox(el, (nextId) => {
      setSelectedTeamId(nextId);
    });
    return () => {
      if (typeof cleanup === 'function') cleanup();
      el.innerHTML = '';
    };
  }, [modal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const preview = modal.getPreview(selectedTeamId);
  const membersText =
    preview.memberCount === 1
      ? t('team.memberCountSingle', '1 member')
      : t('team.membersCount', `${preview.memberCount} members`, {
          count: String(preview.memberCount),
        });

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await modal.onSave(selectedTeamId);
      onDismissWithoutCancel();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      id="collab-team-assign-modal"
      className="dialog-overlay"
      style={{ zIndex: 3000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-box" style={{ width: '380px' }}>
        <div
          className="dialog-message"
          style={{ fontWeight: 'bold', marginBottom: '12px' }}
        >
          {t('team.assignToTeamTitle', `Assign ${modal.cleanName} to a team`, {
            name: modal.cleanName,
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '4px 0' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
            }}
          >
            <span
              className="swatch"
              style={{
                background: modal.colorBg,
                color: modal.colorText,
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.1rem',
                flexShrink: 0,
              }}
            >
              {modal.initials}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '1rem',
                  color: 'var(--text)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {modal.cleanName}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                <span>{t('team.teamRole', 'Team')}: </span>
                <span style={{ fontWeight: 600, color: 'var(--accent)' }}>
                  {modal.currentTeamName || t('team.otherColleagues', 'Other')}
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '-8px',
            }}
          >
            {t('team.teamRole', 'Team')}
          </div>

          <div ref={comboMountRef} id="collab-team-assign-combobox-mount" style={{ position: 'relative' }} />

          <div
            id="collab-team-assign-preview"
            style={{
              padding: '10px 14px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              lineHeight: 1.4,
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontWeight: 700,
                  color: 'var(--text)',
                  fontSize: '0.88rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <UsersIcon size={13} />
                <span>{preview.teamName}</span>
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  background: 'var(--card-bg-alt)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}
              >
                {membersText}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <UserIcon size={12} />
              <span>{t('team.bossPrefix', 'Boss: ', { name: '' })}</span>
              <span
                style={{
                  fontWeight: 600,
                  color: preview.hasBoss ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {preview.hasBoss
                  ? preview.bossLabel
                  : t('team.noLeaderAssigned', 'No leader assigned')}
              </span>
            </div>
          </div>
        </div>

        <div className="dialog-actions" style={{ marginTop: '14px' }}>
          <button
            type="button"
            className="btn"
            onClick={onClose}
            title={t('common.cancelTooltip', 'Cancel')}
          >
            {t('editor.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            disabled={isSaving}
            onClick={handleSave}
            title={t('common.saveTooltip', 'Save')}
          >
            {t('todo.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TeamSettingsModal({
  modal,
  onClose,
}: {
  modal: TeamSettingsModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [teamName, setTeamName] = useState(modal.initialName);
  const [managerId, setManagerId] = useState(modal.initialManagerId);
  const [leaderOptions, setLeaderOptions] = useState<TeamSettingsLeaderOption[]>(modal.leaderOptions);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setTeamName(modal.initialName);
    setManagerId(modal.initialManagerId);
    setLeaderOptions(modal.leaderOptions);
  }, [modal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleAddColleague = async () => {
    const result = await modal.onAddColleague();
    if (result) {
      setLeaderOptions(result.leaderOptions);
      setManagerId(result.newId);
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await modal.onSave(teamName.trim(), managerId);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      id="collab-team-settings-modal"
      className="dialog-overlay"
      style={{ zIndex: 3000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-box" style={{ width: '350px' }}>
        <div
          className="dialog-message"
          style={{ fontWeight: 'bold', marginBottom: '15px' }}
        >
          {t('team.settingsTitle', `Team Settings: ${modal.initialName}`, {
            name: modal.initialName,
          })}
        </div>

        <label
          htmlFor="team-settings-name-input"
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
            display: 'block',
            marginBottom: '4px',
          }}
        >
          {t('team.renameLabel', 'Team Name')}
        </label>
        <input
          type="text"
          id="team-settings-name-input"
          name="team-settings-name-input"
          className="dialog-input"
          value={teamName}
          onChange={(e) => setTeamName(e.target.value)}
          title={t('team.renameLabel', 'Team Name')}
          style={{
            width: '100%',
            padding: '8px',
            boxSizing: 'border-box',
            marginBottom: '15px',
            background: 'var(--card-bg)',
            color: 'var(--text)',
            border: '1px solid var(--card-border)',
            borderRadius: '4px',
          }}
        />

        <label
          htmlFor="team-settings-leader-select"
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
            display: 'block',
            marginBottom: '4px',
          }}
        >
          {t('team.leaderLabel', 'Team Leader / Manager')}
        </label>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '20px' }}>
          <select
            id="team-settings-leader-select"
            name="team-settings-leader-select"
            className="dialog-input"
            value={managerId}
            onChange={(e) => setManagerId(e.target.value)}
            title={t('team.leaderLabel', 'Team Leader / Manager')}
            style={{
              flex: 1,
              padding: '8px',
              boxSizing: 'border-box',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              border: '1px solid var(--card-border)',
              borderRadius: '4px',
            }}
          >
            {leaderOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            id="team-settings-add-colleague-btn"
            className="btn btn-secondary"
            style={{ padding: '2px 10px', display: 'inline-flex', alignItems: 'center' }}
            onClick={handleAddColleague}
            title={t('team.addColleague', 'Add Colleague')}
            aria-label={t('team.addColleague', 'Add Colleague')}
          >
            <PlusIcon size={14} />
          </button>
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={onClose}
            title={t('common.cancelTooltip', 'Cancel')}
          >
            {t('editor.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            disabled={isSaving}
            onClick={handleSave}
            title={t('common.saveTooltip', 'Save')}
          >
            {t('todo.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AssociateNoteModal({
  modal,
  onClose,
}: {
  modal: AssociateNoteModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  useEffect(() => {
    setQuery('');
  }, [modal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filteredNotes = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return modal.notes;
    return modal.notes.filter(
      (n) => (n.title || '').toLowerCase().includes(q) || (n.path || '').toLowerCase().includes(q),
    );
  }, [modal.notes, query]);

  const closeTooltip = t('workstream.closeAssociateNoteTooltip', 'Close associate note dialog');
  const addTooltip = t('workstream.addNoteToWorkstreamTooltip', 'Associate this note with the workstream');
  const searchPlaceholder = t('workstream.searchNoteTitlePlaceholder', 'Search note title...');

  const handleSelect = async (note: AssociateNoteCandidate) => {
    onClose();
    await modal.onSelectNote(note);
  };

  return (
    <div
      id="modal-associate-note"
      className="modal-backdrop"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        style={{
          background: 'var(--card-bg)',
          color: 'var(--text)',
          border: '1px solid var(--card-border)',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '560px',
          padding: '20px',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          maxHeight: '85vh',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3
            style={{
              margin: 0,
              fontSize: '1.1rem',
              fontWeight: 700,
              color: 'var(--text)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <DocIcon size={16} />
            <span>
              {t('workstream.associateNote', '+ Associate Note')}: &quot;{modal.topicName}&quot;
            </span>
          </h3>
          <button
            type="button"
            className="btn-icon"
            id="close-assoc-note-modal"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
            onClick={onClose}
            title={closeTooltip}
            aria-label={closeTooltip}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <SearchableCombobox
          items={filteredNotes}
          getItemKey={(note, idx) => note.path || note.id || String(idx)}
          query={query}
          onQueryChange={setQuery}
          inputId="search-assoc-note-input"
          inputName="search-assoc-note-input"
          inputType="search"
          inputClassName="field-input"
          placeholder={searchPlaceholder}
          inputTitle={searchPlaceholder}
          inputStyle={{
            width: '100%',
            padding: '8px 12px',
            fontSize: '0.85rem',
            borderRadius: '6px',
            border: '1px solid var(--field-border)',
            background: 'var(--field-bg)',
            color: 'var(--field-text)',
          }}
          containerStyle={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            minHeight: 0,
            flex: 1,
          }}
          listId="assoc-notes-picker-list"
          listStyle={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            overflowY: 'auto',
            flex: 1,
            minHeight: '160px',
            maxHeight: '340px',
          }}
          emptyMessage={t('workstream.noMatchingNotes', 'No matching notes found')}
          emptyStyle={{
            textAlign: 'center',
            color: 'var(--text-muted)',
            padding: '2rem',
            fontStyle: 'italic',
          }}
          onEscape={onClose}
          onSelect={(note) => {
            void handleSelect(note);
          }}
          renderItem={(note) => (
            <div
              className="assoc-note-picker-item"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 10px',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                background: 'var(--card-bg)',
                cursor: 'pointer',
              }}
              onClick={() => handleSelect(note)}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  minWidth: 0,
                  flex: 1,
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    color: 'var(--text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <DocIcon size={14} />
                  <span>{note.title || t('board.newNoteShort', 'Untitled Note')}</span>
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {note.path}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: '0.75rem', padding: '3px 10px', flexShrink: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(note);
                }}
                title={addTooltip}
              >
                + {t('todo.addChecklistBtn', 'Add')}
              </button>
            </div>
          )}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-assoc-note-close"
            style={{ fontSize: '0.82rem', padding: '6px 14px' }}
            onClick={onClose}
            title={closeTooltip}
          >
            {t('common.close', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WorkstreamScratchpadModal({
  modal,
  onClose,
}: {
  modal: WorkstreamScratchpadModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [mode, setMode] = useState<'visual' | 'code'>('visual');
  const [codeText, setCodeText] = useState(modal.initialHtml || '');
  const [isSaving, setIsSaving] = useState(false);

  const visualEditorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const attachedRichTextRef = useRef(false);
  const pendingCaretRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const editor = visualEditorRef.current;
    if (!editor) return;
    editor.innerHTML = modal.sanitizeHtml(modal.initialHtml || '');
    setCodeText(modal.initialHtml || '');
    setMode('visual');
    if (!attachedRichTextRef.current) {
      attachedRichTextRef.current = true;
      modal.onAttachRichText?.(editor);
    }
  }, [modal]);

  useLayoutEffect(() => {
    if (mode === 'code' && pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.selectionStart = pos;
      textareaRef.current.selectionEnd = pos;
    }
  }, [mode, codeText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSwitchMode = (nextMode: 'visual' | 'code') => {
    if (nextMode === mode) return;
    if (nextMode === 'code') {
      const html = visualEditorRef.current?.innerHTML ?? codeText;
      setCodeText(html);
      setMode('code');
      queueMicrotask(() => textareaRef.current?.focus());
    } else {
      const editor = visualEditorRef.current;
      if (editor) {
        editor.innerHTML = modal.sanitizeHtml(codeText || '');
      }
      setMode('visual');
      queueMicrotask(() => visualEditorRef.current?.focus());
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const finalContent =
        mode === 'visual' ? (visualEditorRef.current?.innerHTML ?? codeText) : codeText;
      onClose();
      await modal.onSave(finalContent);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleTooltip = t(
    'workstream.toggleEditorMode',
    'Switch between visual and HTML source editing modes',
  );
  const activeStyle: React.CSSProperties = {
    fontSize: '0.75rem',
    padding: '3px 10px',
    height: '24px',
    fontWeight: 600,
    lineHeight: 1,
    borderRadius: '4px',
    background: 'var(--accent)',
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
  };
  const inactiveStyle: React.CSSProperties = {
    fontSize: '0.75rem',
    padding: '3px 10px',
    height: '24px',
    fontWeight: 600,
    lineHeight: 1,
    borderRadius: '4px',
    background: 'none',
    color: 'var(--text)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
  };

  return (
    <div
      id="modal-edit-scratchpad"
      className="modal-backdrop"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ws-scratchpad-title"
        style={{
          background: 'var(--card-bg)',
          color: 'var(--text)',
          border: '1px solid var(--card-border)',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '960px',
          maxHeight: '90vh',
          padding: 0,
          boxShadow: 'var(--shadow-lg)',
          opacity: 1,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 24px 12px 24px',
            borderBottom: '1px solid var(--card-border)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h3
              id="ws-scratchpad-title"
              style={{
                margin: 0,
                fontSize: '1.15rem',
                fontWeight: 700,
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <DocIcon size={16} />
              <span>
                {t('workstream.scratchpadTitle', 'Agent Scratchpad Memory')}:{' '}
                <strong style={{ color: 'var(--accent)' }}>&quot;{modal.topicName}&quot;</strong>
              </span>
            </h3>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                padding: '2px',
                gap: '2px',
              }}
            >
              <button
                type="button"
                className={`btn btn-secondary${mode === 'visual' ? ' active' : ''}`}
                id="btn-scratchpad-mode-visual"
                style={mode === 'visual' ? activeStyle : inactiveStyle}
                title={toggleTooltip}
                onClick={() => handleSwitchMode('visual')}
              >
                <EyeIcon size={13} />
                <span>{t('workstream.visualEditor', 'Visual')}</span>
              </button>
              <button
                type="button"
                className={`btn btn-secondary${mode === 'code' ? ' active' : ''}`}
                id="btn-scratchpad-mode-code"
                style={mode === 'code' ? activeStyle : inactiveStyle}
                title={toggleTooltip}
                onClick={() => handleSwitchMode('code')}
              >
                <CodeIcon size={13} />
                <span>{t('workstream.codeEditor', 'HTML Source')}</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            id="close-scratchpad-modal"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
            onClick={onClose}
            title={t('workstream.closeTooltip', 'Close this dialog')}
            aria-label={t('workstream.closeTooltip', 'Close this dialog')}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {t(
              'workstream.editScratchpadDesc',
              'This scratchpad stores persistent contextual notes and instructions utilized by the Secretary AI Agent when scanning and synthesizing this workstream.',
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
            <div
              id="scratchpad-visual-container"
              className="workstream-scratchpad-container"
              style={{
                display: mode === 'visual' ? 'block' : 'none',
                minHeight: '480px',
                height: '500px',
                padding: '16px',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                background: '#ffffff',
                color: '#1e293b',
                overflowY: 'auto',
              }}
            >
              <div
                ref={visualEditorRef}
                id="scratchpad-modal-editor"
                className="workstream-scratchpad-html-body"
                contentEditable
                suppressContentEditableWarning
                style={{ outline: 'none', minHeight: '450px' }}
              />
            </div>

            <div
              id="scratchpad-code-container"
              style={{
                display: mode === 'code' ? 'flex' : 'none',
                flexDirection: 'column',
                flex: 1,
              }}
            >
              <textarea
                ref={textareaRef}
                id="scratchpad-modal-content"
                name="scratchpad-modal-content"
                className="field-input"
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart ?? 0;
                    const end = el.selectionEnd ?? 0;
                    pendingCaretRef.current = start + 2;
                    setCodeText(
                      `${el.value.substring(0, start)}  ${el.value.substring(end)}`,
                    );
                  }
                }}
                placeholder={t(
                  'workstream.scratchpadPlaceholder',
                  'Enter persistent agent memory HTML or scratchpad instructions for this workstream...',
                )}
                title={t('workstream.editScratchpadTooltip', 'Agent memory scratchpad content')}
                style={{
                  width: '100%',
                  height: '500px',
                  minHeight: '480px',
                  fontSize: '0.88rem',
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
                  padding: '14px',
                  borderRadius: '8px',
                  border: '1px solid var(--card-border)',
                  background: 'var(--field-bg)',
                  color: 'var(--field-text)',
                  lineHeight: 1.55,
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.06)',
                  resize: 'vertical',
                }}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            padding: '14px 24px',
            borderTop: '1px solid var(--card-border)',
            flexShrink: 0,
            background: 'var(--card-bg)',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-scratchpad-cancel"
            style={{ fontSize: '0.82rem', padding: '6px 16px' }}
            onClick={onClose}
            title={t('common.cancelTooltip', 'Cancel')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            id="btn-scratchpad-save"
            disabled={isSaving}
            style={{
              fontSize: '0.82rem',
              padding: '6px 20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            onClick={handleSave}
            title={t('workstream.saveScratchpadTooltip', 'Save changes to agent scratchpad memory')}
          >
            <CheckIcon size={14} />
            <span>{t('common.save', 'Save')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface CollabModalBackdropProps {
  id: string;
  onClose: () => void;
  maxWidth?: string;
  maxHeight?: string;
  ariaLabelledBy?: string;
  children: React.ReactNode;
}

/**
 * Shared synchronous React portal backdrop shell backing workstream and team dialog cards.
 */
export function CollabModalBackdrop({
  id,
  onClose,
  maxWidth = '760px',
  maxHeight = '88vh',
  ariaLabelledBy,
  children,
}: CollabModalBackdropProps): React.ReactElement {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      id={id}
      data-react-collab-modal="true"
      className="modal-backdrop"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        style={{
          background: 'var(--card-bg)',
          color: 'var(--text)',
          border: '1px solid var(--card-border)',
          borderRadius: '14px',
          width: '100%',
          maxWidth,
          maxHeight,
          boxShadow: 'var(--shadow-lg)',
          opacity: 1,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}
