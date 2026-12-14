import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import {
  syncNoteHistoryStore,
  syncRecoveredBlocPickerStore,
  syncRecoveredNotesStore,
  syncTemplatePickerStore,
  useNoteEditorModalsState,
} from '../../store/noteEditorModalsStore';
import type {
  NoteEditorModalsBridge,
  NoteHistoryState,
  RecoveredBlocPickerState,
  RecoveredNotesModalState,
  TemplatePickerState,
} from '../../types/secretary';
import { CloseIcon, DocIcon } from '../ui/Icons';

function flushSyncCall(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

function closeRecoveryModalOverlay(modalId: string, overlayEl?: HTMLElement | null): void {
  if (typeof window.closeModal === 'function') {
    window.closeModal(modalId);
    return;
  }
  const el = overlayEl || document.getElementById(modalId);
  if (el) {
    el.style.display = 'none';
    el.classList.remove('active');
  }
}

/**
 * React grid body for #template-picker-grid inside #modal-template-picker.
 */
export function TemplatePickerGridContent(): React.ReactElement | null {
  const { templatePicker } = useNoteEditorModalsState();
  const { t } = useI18n();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!templatePicker) return null;

  const headersLabel = `${t('templates.headersPreview', 'Headers', { lang: templatePicker.activeLang })}:`;
  const applyTooltip = t('templates.openPickerTooltip', 'Apply a structured template to this note');

  return (
    <>
      {templatePicker.templates.map((tpl) => {
        const isHovered = hoveredId === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            className="template-picker-card"
            title={applyTooltip}
            onMouseEnter={() => setHoveredId(tpl.id)}
            onMouseLeave={() => setHoveredId((prev) => (prev === tpl.id ? null : prev))}
            onClick={() => {
              const mergeCheckbox = document.getElementById(
                'template-picker-merge-checkbox',
              ) as HTMLInputElement | null;
              const shouldMerge = mergeCheckbox ? mergeCheckbox.checked : false;
              templatePicker.onSelectTemplate(tpl.id, templatePicker.activeLang, shouldMerge);
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch',
              textAlign: 'left',
              gap: '6px',
              padding: '12px 14px',
              borderRadius: '8px',
              background: 'var(--card-bg-alt)',
              border: `1px solid ${isHovered ? 'var(--accent)' : 'var(--card-border)'}`,
              transform: isHovered ? 'translateY(-1px)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              fontFamily: 'inherit',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--accent)' }}
                aria-hidden="true"
              >
                <DocIcon size={16} />
              </span>
              <span style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text)' }}>
                {tpl.name}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              {tpl.description}
            </div>
            {Array.isArray(tpl.headers) && tpl.headers.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '4px',
                  marginTop: '4px',
                }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    marginRight: '2px',
                  }}
                >
                  {headersLabel}
                </span>
                {tpl.headers.map((headerText, idx) => (
                  <span
                    key={`${tpl.id}-hdr-${idx}`}
                    className="template-header-pill"
                    style={{
                      fontSize: '0.72rem',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      background: 'var(--card-bg)',
                      border: '1px solid var(--card-border)',
                      color: 'var(--text)',
                    }}
                  >
                    {headerText}
                  </span>
                ))}
              </div>
            )}
          </button>
        );
      })}
    </>
  );
}

/**
 * React list body for #note-history-list inside #modal-note-history.
 */
export function NoteHistoryListContent(): React.ReactElement | null {
  const { noteHistory } = useNoteEditorModalsState();
  const { t } = useI18n();

  if (!noteHistory || noteHistory.snapshots.length === 0) return null;

  const restoreLabel = t('history.rollbackBtn', 'Restore Version');
  const restoreTooltip = t('history.rollbackTooltip', 'Roll back note to this revision');

  return (
    <>
      {noteHistory.snapshots.map((snap) => (
        <div
          key={snap.id}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 12px',
            borderRadius: '6px',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--card-border)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text)' }}>
              {`${snap.dateStr} (${snap.localizedReason})`}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {`${snap.size || 0} bytes · ID: ${snap.id}`}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={restoreTooltip}
              onClick={() => {
                void noteHistory.onRestore(snap.id);
              }}
            >
              {restoreLabel}
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * React host for the Note Recovery modals (#recovered-notes-modal and
 * #recovered-bloc-picker-modal) and bridge registration for template/history/recovery UIs.
 */
export function NoteRecoveryModalsHost(): React.ReactElement {
  const { recoveredNotes, recoveredBlocPicker } = useNoteEditorModalsState();
  const { t } = useI18n();
  const [blocSearchQuery, setBlocSearchQuery] = useState('');

  useEffect(() => {
    setBlocSearchQuery('');
  }, [recoveredBlocPicker]);

  useEffect(() => {
    const api: NoteEditorModalsBridge = {
      syncTemplatePicker: (next: TemplatePickerState | null) =>
        flushSyncCall(() => syncTemplatePickerStore(next)),
      syncNoteHistory: (next: NoteHistoryState | null) =>
        flushSyncCall(() => syncNoteHistoryStore(next)),
      syncRecoveredNotes: (next: RecoveredNotesModalState | null) =>
        flushSyncCall(() => syncRecoveredNotesStore(next)),
      syncRecoveredBlocPicker: (next: RecoveredBlocPickerState | null) =>
        flushSyncCall(() => syncRecoveredBlocPickerStore(next)),
    };
    window.__secretaryNoteEditorModalsBridge = api;
    return () => {
      if (window.__secretaryNoteEditorModalsBridge === api) {
        delete window.__secretaryNoteEditorModalsBridge;
      }
    };
  }, []);

  const hasRemainingNonDup = Boolean(
    recoveredNotes?.items.some((item) => !item.finalized && !item.duplicateTooltip),
  );

  const sameDateLabel = t('recovery.sameDateBadge', 'Same date');
  const diffDateLabel = t('recovery.differentDateBadge', 'Different date');
  const noLinkedLabel = t('recovery.noLinkedNote', 'No note linked');
  const assignLabel = t('recovery.assignBtn', 'Assign');
  const assignTooltip = t(
    'recovery.assignBtnTooltip',
    'Link this note to the selected bloc and inherit its tags',
  );
  const noBlocsLabel = t('recovery.noBlocsAvailable', 'No calendar blocs available');

  const normalizedQuery = blocSearchQuery.trim().toLowerCase();
  const filteredBlocs = recoveredBlocPicker
    ? normalizedQuery
      ? recoveredBlocPicker.items.filter((ev) =>
          `${ev.title || ''} ${ev.date || ''} ${ev.type || ''}`
            .toLowerCase()
            .includes(normalizedQuery),
        )
      : recoveredBlocPicker.items
    : [];

  return (
    <>
      <div
        className="modal-overlay"
        id="recovered-notes-modal"
        data-react-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeRecoveryModalOverlay('recovered-notes-modal', e.currentTarget);
          }
        }}
      >
        <div className="modal recovery-modal-box">
          <div className="recovery-modal-header">
            <div className="recovery-modal-title-wrap">
              <h3 id="recovered-notes-modal-title">
                {t('recovery.modalTitle', 'Recovered Notes')}
              </h3>
              <span id="recovered-notes-modal-count" className="recovery-modal-count">
                {String(recoveredNotes?.items.length ?? 0)}
              </span>
            </div>
            <button
              type="button"
              className="recovery-modal-close-x"
              id="recovered-notes-close-x"
              onClick={() => closeRecoveryModalOverlay('recovered-notes-modal')}
              title={t('recovery.closeBtnTooltip', 'Close recovered notes dialog')}
            >
              <CloseIcon size={15} />
            </button>
          </div>
          <p id="recovered-notes-modal-desc" className="recovery-modal-desc">
            {t(
              'recovery.modalDesc',
              'The following saved notes were not registered in the index and have been recovered.',
            )}
          </p>
          <div id="recovered-notes-list" className="recovery-modal-list">
            {recoveredNotes?.items.map((item) => {
              const statusText = item.assignedBlocTitle
                ? `${t('recovery.assignedBadge', 'Linked')}: ${item.assignedBlocTitle}`
                : item.finalized
                  ? t('recovery.mergedBadge', 'Restored')
                  : '';
              return (
                <div
                  key={item.rowId}
                  id={item.rowId}
                  className={`recovered-note-row${item.finalized ? ' is-finalized' : ''}`}
                >
                  <div className="recovered-note-row-top">
                    <button
                      type="button"
                      className="recovered-note-preview-btn"
                      onClick={() => recoveredNotes.onPreview(item.path)}
                      title={t('recovery.openReadOnlyTooltip', 'Open note in read-only view')}
                    >
                      {item.title || item.path}
                    </button>
                    <div className="recovered-note-badges">
                      {item.date ? (
                        <span className="recovered-note-date">{item.date}</span>
                      ) : null}
                      <span className="recovered-pill recovered-note-source-badge">
                        {item.sourceLabel}
                      </span>
                      {item.duplicateTooltip ? (
                        <span
                          className="recovered-pill recovered-note-duplicate-badge"
                          title={item.duplicateTooltip}
                        >
                          {t('recovery.duplicateBadge', 'Possible duplicate')}
                        </span>
                      ) : null}
                      <span
                        className="recovered-pill recovered-note-status"
                        style={{ display: statusText ? 'inline-flex' : 'none' }}
                      >
                        {statusText}
                      </span>
                    </div>
                  </div>
                  {item.duplicateTooltip ? (
                    <div className="recovered-note-dup-hint">{item.duplicateTooltip}</div>
                  ) : null}
                  <div className="recovered-note-actions">
                    <button
                      type="button"
                      className="btn btn-primary recovered-note-link-bloc-btn"
                      onClick={() => recoveredNotes.onLinkBloc(item.id, item.rowId)}
                      title={t(
                        'recovery.assignBtnTooltip',
                        'Link this note to a calendar bloc and inherit its tags',
                      )}
                      disabled={!recoveredNotes.hasAssignableBlocs}
                    >
                      {t('recovery.linkBlocBtn', 'Link to Bloc…')}
                    </button>
                    <button
                      type="button"
                      className="btn recovered-note-merge-btn"
                      onClick={() => recoveredNotes.onFinalize(item.id, item.rowId)}
                      title={t(
                        'recovery.mergeBtnTooltip',
                        'Restore this recovered note into your Notes index',
                      )}
                      disabled={item.finalized}
                    >
                      {t('recovery.mergeBtn', 'Restore')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="recovery-modal-actions">
            <button
              type="button"
              className="btn btn-primary"
              id="recovered-notes-merge-all-btn"
              onClick={() => recoveredNotes?.onFinalizeAll()}
              disabled={!hasRemainingNonDup}
              title={t(
                'recovery.mergeAllBtnTooltip',
                'Restore all non-duplicate recovered notes into your Notes index',
              )}
            >
              {t('recovery.mergeAllBtn', 'Restore Non-Duplicates')}
            </button>
            <button
              type="button"
              className="btn"
              id="recovered-notes-close-btn"
              onClick={() => closeRecoveryModalOverlay('recovered-notes-modal')}
              title={t('recovery.closeBtnTooltip', 'Close recovered notes dialog')}
            >
              {t('recovery.closeBtn', 'Close')}
            </button>
          </div>
        </div>
      </div>

      <div
        className="modal-overlay"
        id="recovered-bloc-picker-modal"
        data-react-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeRecoveryModalOverlay('recovered-bloc-picker-modal', e.currentTarget);
          }
        }}
      >
        <div className="modal recovery-modal-box">
          <div className="recovery-modal-header">
            <h3 id="recovered-bloc-picker-title" style={{ margin: 0, fontSize: '1.05rem' }}>
              {t('recovery.blocPickerTitle', 'Select Calendar Bloc')}
            </h3>
            <button
              type="button"
              className="recovery-modal-close-x"
              id="recovered-bloc-picker-close-x"
              onClick={() => closeRecoveryModalOverlay('recovered-bloc-picker-modal')}
              title={t('recovery.closeBtnTooltip', 'Close dialog')}
            >
              <CloseIcon size={15} />
            </button>
          </div>
          <div id="recovered-bloc-picker-meta" className="bloc-picker-note-banner">
            {recoveredBlocPicker ? (
              <>
                <strong>{recoveredBlocPicker.noteTitle}</strong>
                <span className="recovered-note-date">
                  {t(
                    'recovery.blocPickerNoteDate',
                    `Note date: ${recoveredBlocPicker.noteDate || '—'}`,
                    { date: recoveredBlocPicker.noteDate || '—' },
                  )}
                </span>
              </>
            ) : null}
          </div>
          <input
            type="text"
            id="recovered-bloc-picker-search"
            name="recovered-bloc-picker-search"
            className="field-input bloc-picker-search"
            value={blocSearchQuery}
            onChange={(e) => setBlocSearchQuery(e.target.value)}
            placeholder={t(
              'recovery.blocPickerSearchPlaceholder',
              'Filter blocs by title or date...',
            )}
            title={t(
              'recovery.blocPickerSearchTooltip',
              'Filter calendar blocs by title or date',
            )}
          />
          <div id="recovered-bloc-picker-list" className="recovery-modal-list">
            {filteredBlocs.length === 0 ? (
              <div
                style={{
                  padding: '16px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '0.85rem',
                }}
              >
                {noBlocsLabel}
              </div>
            ) : (
              filteredBlocs.map((ev) => (
                <div
                  key={ev.id}
                  className={`recovered-bloc-picker-row${ev.isSameDate ? ' is-same-date' : ''}`}
                  data-event-id={ev.id}
                >
                  <div className="bloc-picker-row-info">
                    <div className="bloc-picker-row-title-line">
                      {ev.typeLabel ? (
                        <span className="recovered-pill">{ev.typeLabel}</span>
                      ) : null}
                      <span className="bloc-picker-row-title">{ev.title || ev.type || ''}</span>
                    </div>
                    <div className="bloc-picker-row-meta">
                      <span>{`${ev.date || '—'}${ev.timeRange ? ` · ${ev.timeRange}` : ''}`}</span>
                      {ev.hasNoteDate && ev.date ? (
                        <span
                          className={`recovered-pill bloc-picker-date-badge ${
                            ev.isSameDate ? 'same-date' : 'diff-date'
                          }`}
                        >
                          {ev.isSameDate ? sameDateLabel : diffDateLabel}
                        </span>
                      ) : null}
                      <span
                        className={`recovered-pill bloc-picker-linked-badge ${
                          ev.hasLinked ? 'has-linked' : 'no-linked'
                        }`}
                      >
                        {ev.hasLinked ? ev.linkedText : noLinkedLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary recovered-bloc-picker-select-btn"
                    onClick={() =>
                      recoveredBlocPicker?.onAssign(
                        recoveredBlocPicker.noteId,
                        ev.id,
                        recoveredBlocPicker.rowId,
                      )
                    }
                    title={assignTooltip}
                  >
                    {assignLabel}
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="recovery-modal-actions" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn"
              id="recovered-bloc-picker-close-btn"
              onClick={() => closeRecoveryModalOverlay('recovered-bloc-picker-modal')}
              title={t('recovery.closeBtnTooltip', 'Close dialog')}
            >
              {t('recovery.closeBtn', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
