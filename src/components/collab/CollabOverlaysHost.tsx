import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import type {
  CollabContextMenuState,
  CollabMergeModalState,
  CollabProgressState,
  EditorAutocompleteState,
} from '../../types/secretary';
import {
  closeAssociateNoteModalStore,
  closeCollabContextMenuStore,
  closeCollabDynamicModalStore,
  closeCollabMergeModalStore,
  closeEditorAutocompleteStore,
  closeTeamAssignModalStore,
  closeTeamSettingsModalStore,
  closeWorkstreamScratchpadModalStore,
  hideCollabProgressStore,
  openAssociateNoteModalStore,
  openCollabContextMenuStore,
  openCollabDynamicModalStore,
  openCollabMergeModalStore,
  openTeamAssignModalStore,
  openTeamSettingsModalStore,
  openWorkstreamScratchpadModalStore,
  showCollabProgressStore,
  showEditorAutocompleteStore,
  syncCollabDetailsStore,
  updateCollabProgressStore,
  updateEditorAutocompleteSelectionStore,
  useCollabOverlaysState,
} from '../../store/collabOverlaysStore';
import { CheckIcon } from '../ui/Icons';
import {
  AssociateNoteModal,
  CollabDynamicModal,
  TeamAssignModal,
  TeamSettingsModal,
  WorkstreamScratchpadModal,
} from './CollabModals';

function withFlush(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

function EditorAutocompleteDropdown({
  autocomplete,
}: {
  autocomplete: EditorAutocompleteState;
}): React.ReactElement {
  const { t } = useI18n();
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: Math.round(autocomplete.anchorLeft),
    top: Math.round(autocomplete.anchorTop + 20),
  });

  useLayoutEffect(() => {
    const el = dropdownRef.current;
    if (!el) return;
    const dropdownHeight = el.offsetHeight || 150;
    const dropdownWidth = el.offsetWidth || 220;
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;

    const clampedLeft = Math.max(
      10,
      Math.min(viewportWidth - dropdownWidth - 10, Math.round(autocomplete.anchorLeft)),
    );
    const spaceBelow = viewportHeight - (autocomplete.anchorTop + 20);
    const clampedTop =
      spaceBelow < dropdownHeight && autocomplete.anchorTop > dropdownHeight
        ? Math.max(10, Math.round(autocomplete.anchorTop - dropdownHeight - 4))
        : Math.max(
            10,
            Math.min(viewportHeight - dropdownHeight - 10, Math.round(autocomplete.anchorTop + 20)),
          );

    setPos({ left: clampedLeft, top: clampedTop });
  }, [autocomplete.anchorLeft, autocomplete.anchorTop, autocomplete.items.length]);

  const itemTooltip = t('editor.insertAutocompleteTooltip', 'Insert selected suggestion');

  return (
    <div
      ref={dropdownRef}
      id="editor-autocomplete-list"
      data-react-autocomplete="true"
      className="editor-autocomplete-dropdown"
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
    >
      {autocomplete.items.map((item, idx) => (
        <button
          key={`${idx}-${item.label}`}
          type="button"
          className={`editor-autocomplete-item${idx === autocomplete.selectedIndex ? ' selected' : ''}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            window.selectAutocompleteItem?.(idx);
          }}
          title={itemTooltip}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function CollabProgressModal({ progress }: { progress: CollabProgressState }): React.ReactElement {
  const clampedPct = Math.max(0, Math.min(100, Number(progress.percent) || 0));
  return (
    <div id="progress-modal-overlay" className="dialog-overlay" style={{ zIndex: 4000 }}>
      <div className="dialog-box" style={{ width: '350px' }}>
        <div
          id="progress-modal-title"
          style={{ fontWeight: 'bold', fontSize: '1.1rem' }}
        >
          {progress.title}
        </div>
        <div
          id="progress-modal-status"
          style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}
        >
          {progress.status}
        </div>
        <div
          style={{
            width: '100%',
            height: '8px',
            background: 'var(--card-border)',
            borderRadius: '4px',
            overflow: 'hidden',
          }}
        >
          <div
            id="progress-modal-bar"
            style={{
              width: `${clampedPct}%`,
              height: '100%',
              background: 'var(--accent)',
              transition: 'width 0.1s ease-out',
            }}
          />
        </div>
      </div>
    </div>
  );
}

function CollabMergeModal({
  mergeModal,
  onClose,
}: {
  mergeModal: CollabMergeModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const normalizedQuery = searchQuery.toLowerCase().trim();
  const visibleCandidates = useMemo(() => {
    return mergeModal.candidates.filter(
      (c) => selectedIds.has(c.id) || c.label.toLowerCase().includes(normalizedQuery),
    );
  }, [mergeModal.candidates, normalizedQuery, selectedIds]);

  const selectedCandidates = useMemo(
    () => mergeModal.candidates.filter((c) => selectedIds.has(c.id)),
    [mergeModal.candidates, selectedIds],
  );

  const toggleCandidate = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await mergeModal.onConfirm(selectedCandidates);
    } finally {
      setIsSubmitting(false);
    }
  };

  const meSuffix = t('team.meTab', 'Me');

  return (
    <div
      id="collab-merge-modal"
      className="dialog-overlay"
      style={{ zIndex: 3000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-box" style={{ width: '400px' }}>
        <div
          className="dialog-message"
          style={{ fontWeight: 'bold', marginBottom: '10px' }}
        >
          {t('team.mergeIntoTitle', `Merge into ${mergeModal.primaryName}`, {
            name: mergeModal.primaryName,
          })}
        </div>

        <div
          style={{
            fontSize: '0.8rem',
            background: 'var(--card-bg-alt)',
            borderLeft: '4px solid var(--accent)',
            padding: '8px',
            marginBottom: '12px',
            color: 'var(--text-muted)',
            lineHeight: 1.4,
          }}
        >
          {t(
            'team.mergeIntoDescription',
            `Select colleagues to merge into "${mergeModal.primaryName}". All their tasks, planner events, team management, and note mentions will be remapped to "${mergeModal.primaryName}", and they will be deleted.`,
            { name: mergeModal.primaryName },
          )}
        </div>

        <input
          id="merge-colleague-search"
          name="merge-colleague-search"
          type="search"
          className="dialog-input"
          placeholder={t('team.searchPlaceholderColleague', 'Search colleague...')}
          title={t('team.searchPlaceholderColleague', 'Search colleague...')}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            padding: '8px',
            boxSizing: 'border-box',
            marginBottom: '8px',
            background: 'var(--card-bg)',
            color: 'var(--text)',
            border: '1px solid var(--card-border)',
            borderRadius: '4px',
          }}
        />

        <div
          id="merge-selected-summary"
          style={{
            fontSize: '0.8rem',
            color: 'var(--accent)',
            fontWeight: 600,
            marginBottom: '10px',
            display: selectedCandidates.length > 0 ? 'block' : 'none',
            maxHeight: '40px',
            overflowY: 'auto',
          }}
        >
          {selectedCandidates.length > 0
            ? `${t('team.selectedColleaguesLabel', 'Selected:')} ${selectedCandidates.map((c) => c.label).join(', ')}`
            : ''}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            maxHeight: '200px',
            overflowY: 'auto',
            border: '1px solid var(--card-border)',
            padding: '8px',
            borderRadius: '4px',
            marginBottom: '20px',
            background: 'var(--card-bg)',
          }}
        >
          {visibleCandidates.map((candidate) => {
            const isChecked = selectedIds.has(candidate.id);
            const checkboxId = `merge-colleague-${candidate.id}`;
            return (
              <label
                key={candidate.id}
                htmlFor={checkboxId}
                className="merge-colleague-row"
                data-colleague-name={candidate.label.toLowerCase()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  color: 'var(--text)',
                  padding: '4px',
                  borderRadius: '3px',
                }}
              >
                <input
                  id={checkboxId}
                  name="merge-colleague-ids"
                  type="checkbox"
                  value={candidate.id}
                  checked={isChecked}
                  onChange={() => toggleCandidate(candidate.id)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <span>
                  {candidate.isMe ? `${candidate.label} (${meSuffix})` : candidate.label}
                </span>
              </label>
            );
          })}
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={onClose}
            title={t('team.cancelMergeTooltip', 'Cancel colleague merge and close dialog')}
          >
            {t('editor.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            disabled={isSubmitting}
            onClick={handleConfirm}
            title={t('team.mergeColleagueTooltip', 'Merge selected colleagues into this profile')}
          >
            {t('team.mergeColleague', 'Merge')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Colleague / Team Group Context Menu migrated from app-collab.js.
 */
function CollabContextMenuPopup({
  contextMenu,
  onClose,
}: {
  contextMenu: CollabContextMenuState;
  onClose: () => void;
}): React.ReactElement {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: Math.round(contextMenu.anchorX),
    top: Math.round(contextMenu.anchorY),
  });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const width = el.offsetWidth || 200;
    const height = el.offsetHeight || 220;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const clampedLeft = Math.max(8, Math.min(vw - width - 8, Math.round(contextMenu.anchorX)));
    const clampedTop = Math.max(8, Math.min(vh - height - 8, Math.round(contextMenu.anchorY)));
    setPos({ left: clampedLeft, top: clampedTop });
  }, [contextMenu.anchorX, contextMenu.anchorY, contextMenu.items.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const el = menuRef.current;
        if (!el) return;
        const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
        if (!buttons.length) return;
        e.preventDefault();
        const activeIdx = buttons.findIndex((b) => b === document.activeElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          activeIdx < 0
            ? delta > 0
              ? 0
              : buttons.length - 1
            : (activeIdx + delta + buttons.length) % buttons.length;
        buttons[nextIdx]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let onDocClick: ((ev: MouseEvent) => void) | null = null;
    const timer = window.setTimeout(() => {
      onDocClick = (ev: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
          onClose();
        }
      };
      document.addEventListener('click', onDocClick);
    }, 0);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
      if (onDocClick) {
        document.removeEventListener('click', onDocClick);
      }
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      id="collab-card-context-menu"
      className="note-card-context-menu collab-card-context-menu"
      role="menu"
      style={{
        position: 'fixed',
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        zIndex: 2100,
      }}
    >
      {contextMenu.items.map((item) => {
        if (item.kind === 'separator') {
          return (
            <div
              key={item.id}
              style={{ height: '1px', background: 'var(--card-border)', margin: '4px 0' }}
            />
          );
        }
        if (item.kind === 'label') {
          return (
            <div
              key={item.id}
              style={{
                fontSize: '0.7rem',
                color: 'var(--text-muted)',
                padding: '3px 8px',
                textTransform: 'uppercase',
                letterSpacing: '.05em',
              }}
            >
              {item.text}
            </div>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className={`ctx-btn${item.danger ? ' danger' : ''}`}
            title={item.tooltip}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              Promise.resolve(item.onSelect()).catch((err) => {
                console.warn('Collab context menu action failed:', err);
              });
            }}
          >
            {item.checked ? (
              <>
                <CheckIcon size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                {item.label}
              </>
            ) : (
              item.label
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Portal host for Collab/Link overlays in app-collab-links.js & app-collab.js:
 * - #editor-autocomplete-list (mention/tag/todo/note-link autocomplete)
 * - #progress-modal-overlay (colleague batch update progress bar)
 * - #collab-merge-modal (global colleague merge modal)
 * - #collab-card-context-menu (colleague card & team group context menus)
 * - #collab-team-assign-modal, #collab-team-settings-modal, #modal-associate-note
 */
export function CollabOverlaysHost(): React.ReactElement | null {
  const {
    autocomplete,
    progress,
    mergeModal,
    contextMenu,
    teamAssignModal,
    teamSettingsModal,
    associateNoteModal,
    scratchpadModal,
    dynamicModal,
  } = useCollabOverlaysState();

  useLayoutEffect(() => {
    window.__secretaryCollabOverlaysBridge = {
      showAutocomplete: (next) => withFlush(() => showEditorAutocompleteStore(next)),
      updateAutocompleteSelection: (idx) =>
        withFlush(() => updateEditorAutocompleteSelectionStore(idx)),
      closeAutocomplete: () => withFlush(() => closeEditorAutocompleteStore()),
      showProgress: (next) => withFlush(() => showCollabProgressStore(next)),
      updateProgress: (status, percent) =>
        withFlush(() => updateCollabProgressStore(status, percent)),
      hideProgress: () => withFlush(() => hideCollabProgressStore()),
      openMergeModal: (next) => withFlush(() => openCollabMergeModalStore(next)),
      closeMergeModal: () => withFlush(() => closeCollabMergeModalStore()),
      openContextMenu: (next) => withFlush(() => openCollabContextMenuStore(next)),
      closeContextMenu: () => withFlush(() => closeCollabContextMenuStore()),
      syncCollabDetails: (next) => withFlush(() => syncCollabDetailsStore(next)),
      openTeamAssignModal: (next) => withFlush(() => openTeamAssignModalStore(next)),
      closeTeamAssignModal: () => withFlush(() => closeTeamAssignModalStore()),
      openTeamSettingsModal: (next) => withFlush(() => openTeamSettingsModalStore(next)),
      closeTeamSettingsModal: () => withFlush(() => closeTeamSettingsModalStore()),
      openAssociateNoteModal: (next) => withFlush(() => openAssociateNoteModalStore(next)),
      closeAssociateNoteModal: () => withFlush(() => closeAssociateNoteModalStore()),
      openScratchpadModal: (next) => withFlush(() => openWorkstreamScratchpadModalStore(next)),
      closeScratchpadModal: () => withFlush(() => closeWorkstreamScratchpadModalStore()),
      openDynamicModal: (next) => {
        withFlush(() => openCollabDynamicModalStore(next));
        return document.getElementById(next.id);
      },
      closeDynamicModal: (id) => withFlush(() => closeCollabDynamicModalStore(id)),
    };

    return () => {
      delete window.__secretaryCollabOverlaysBridge;
    };
  }, []);

  if (
    !autocomplete &&
    !progress &&
    !mergeModal &&
    !contextMenu &&
    !teamAssignModal &&
    !teamSettingsModal &&
    !associateNoteModal &&
    !scratchpadModal &&
    !dynamicModal
  ) {
    return null;
  }

  return createPortal(
    <>
      {autocomplete && <EditorAutocompleteDropdown autocomplete={autocomplete} />}
      {progress && <CollabProgressModal progress={progress} />}
      {mergeModal && (
        <CollabMergeModal
          key={mergeModal.primaryName}
          mergeModal={mergeModal}
          onClose={() => withFlush(() => closeCollabMergeModalStore())}
        />
      )}
      {contextMenu && (
        <CollabContextMenuPopup
          contextMenu={contextMenu}
          onClose={() => withFlush(() => closeCollabContextMenuStore())}
        />
      )}
      {teamAssignModal && (
        <TeamAssignModal
          key={teamAssignModal.cleanName}
          modal={teamAssignModal}
          onClose={() => {
            teamAssignModal.onCancel();
            withFlush(() => closeTeamAssignModalStore());
          }}
          onDismissWithoutCancel={() => withFlush(() => closeTeamAssignModalStore())}
        />
      )}
      {teamSettingsModal && (
        <TeamSettingsModal
          key={teamSettingsModal.teamId}
          modal={teamSettingsModal}
          onClose={() => withFlush(() => closeTeamSettingsModalStore())}
        />
      )}
      {associateNoteModal && (
        <AssociateNoteModal
          key={associateNoteModal.topicName}
          modal={associateNoteModal}
          onClose={() => withFlush(() => closeAssociateNoteModalStore())}
        />
      )}
      {scratchpadModal && (
        <WorkstreamScratchpadModal
          key={scratchpadModal.topicName}
          modal={scratchpadModal}
          onClose={() => withFlush(() => closeWorkstreamScratchpadModalStore())}
        />
      )}
      {dynamicModal && (
        <CollabDynamicModal
          key={dynamicModal.id}
          modal={dynamicModal}
          onClose={() => withFlush(() => closeCollabDynamicModalStore(dynamicModal.id))}
        />
      )}
    </>,
    document.body,
  );
}
