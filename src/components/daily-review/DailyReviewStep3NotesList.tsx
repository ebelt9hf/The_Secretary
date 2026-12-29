import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useDrStep3NotesList } from '../../store/dailyReviewStore';
import { DocIcon, LinkIcon, MonitorIcon, SparklesIcon, TargetIcon } from '../ui/Icons';
import { isPhone } from '../../services/touch.js';

/**
 * Renders `#dr-notes-to-review-list` (today's reviewable notes + unassociated planner blocks)
 * declaratively for Daily Review Step 3 when synced via `__secretaryDailyReviewBridge.syncStep3NotesList`.
 */
export function DailyReviewStep3NotesList(): React.ReactElement | null {
  const step3Notes = useDrStep3NotesList();
  const { t } = useI18n();

  if (step3Notes === null) {
    return null;
  }

  if (step3Notes.emptyAll) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        {t('dailyreview.noNotesToReview', 'No notes to review for this day.')}
      </div>
    );
  }

  const noteOpenTooltip = t(
    'dailyreview.noteOpenInWindowBadgeTooltip',
    'This note is open in a dedicated window',
  );
  const noteOpenLabel = t('dailyreview.noteOpenInWindowBadge', 'Open in window');
  const openNoteBtnTooltipPrefix = t('editor.openNoteTooltip', 'Open this note');

  return (
    <>
      {step3Notes.notes.length > 0 ? (
        step3Notes.notes.map((note) => {
          const status = note.proposalStatus;
          return (
            <button
              key={note.path}
              type="button"
              data-note-path={note.path}
              className={`dr-note-item-btn${note.active ? ' active' : ''}${note.reviewed ? ' reviewed' : ''}${note.finalizing ? ' finalizing' : ''}${note.isOpenInWindow ? ' has-open-window' : ''}`}
              title={`${openNoteBtnTooltipPrefix}: ${note.displayTitle}`}
              onClick={() => {
                void window.DailyReviewController?.selectNoteForReview?.(note.path);
                // On a phone the list covers the note
                if (isPhone()) window.DailyReviewController?.toggleStep3EditorPane?.(false);
              }}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1,
                }}
              >
                {note.displayTitle}
              </span>
              {note.hasSummary && (
                <span
                  className="dr-note-has-summary-badge"
                  title={t('dailyreview.hasSummaryTooltip', 'This note has a summary')}
                >
                  <DocIcon size={13} /> {t('dailyreview.hasSummaryBadge', 'Summary')}
                </span>
              )}
              {note.isOpenInWindow && (
                <span className="dr-note-open-window-badge" title={noteOpenTooltip}>
                  <MonitorIcon size={13} /> {noteOpenLabel}
                </span>
              )}
              {status && status !== 'idle' && (
                <span
                  className={`dr-batch-badge status-${status}`}
                  title={
                    status === 'queued'
                      ? t('dailyreview.statusQueued', 'Queued')
                      : status === 'processing'
                        ? t('dailyreview.statusProcessing', 'Processing...')
                        : status === 'ready'
                          ? t('dailyreview.viewProposalTooltip', 'Perfect Note ready')
                          : t('dailyreview.aiConversionFailedTooltip', 'AI conversion failed')
                  }
                >
                  {status === 'queued' ? (
                    t('dailyreview.statusQueued', 'Queued')
                  ) : status === 'processing' ? (
                    <>
                      <span
                        className="spinner"
                        style={{
                          display: 'inline-block',
                          width: '10px',
                          height: '10px',
                          border: '2px solid currentColor',
                          borderRightColor: 'transparent',
                          borderRadius: '50%',
                          animation: 'spin 0.8s linear infinite',
                          marginRight: '3px',
                        }}
                      />{' '}
                      {t('dailyreview.statusProcessing', 'Processing...')}
                    </>
                  ) : status === 'ready' ? (
                    <><SparklesIcon size={13} /> {t('dailyreview.statusReady', 'Ready')}</>
                  ) : (
                    t('common.error', 'Error')
                  )}
                </span>
              )}
              <span
                className="dr-note-checkbox-indicator"
                title={
                  note.reviewed
                    ? t('dailyreview.reviewedState', 'Note reviewed')
                    : t('dailyreview.markReviewed', 'Mark as reviewed')
                }
                onClick={(e) => {
                  e.stopPropagation();
                  void window.DailyReviewController?.toggleNoteReviewed?.(
                    note.path,
                    !note.reviewed,
                  );
                }}
              />
            </button>
          );
        })
      ) : step3Notes.emptyNotesMessage ? (
        <div
          style={{
            padding: '16px 8px',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: 'var(--font-size-ui)',
          }}
        >
          {t('dailyreview.noNotesToReview', 'No notes to review for this day.')}
        </div>
      ) : null}

      {step3Notes.unassociatedEvents.length > 0 && (
        <>
          <h4
            className="dr-unassociated-blocks-heading"
            style={{
              margin: '16px 0 8px 0',
              padding: '0 8px',
              fontSize: 'var(--font-size-ui)',
              fontWeight: 600,
              color: 'var(--text-muted)',
            }}
          >
            {t('dailyreview.unassociatedBlocksTitle', 'Blocks without notes')}
          </h4>
          {step3Notes.unassociatedEvents.map((ev) => {
            const isResolved = ev.isAssociated || ev.isIgnored;
            return (
              <div
                key={ev.id}
                className={`dr-unassociated-block-card${isResolved ? ' resolved' : ''}${ev.isIgnored ? ' ignored' : ''}${ev.isAssociated ? ' associated' : ''}`}
              >
                <div className="dr-unassociated-card-header">
                  <div className="dr-unassociated-card-title">
                    <span>{`${ev.title} (${ev.timeRange})`}</span>
                    {ev.context && (
                      <div
                        style={{
                          fontSize: 'var(--font-size-caption)',
                          color: 'var(--text-muted)',
                          marginTop: '2px',
                          lineHeight: 1.3,
                          fontWeight: 'normal',
                        }}
                      >
                        <TargetIcon size={13} /> {ev.context}
                      </div>
                    )}
                  </div>
                  <span
                    className={`dr-block-checkbox-indicator${isResolved ? ' checked' : ''}${ev.isIgnored ? ' ignored' : ''}`}
                    title={
                      ev.isIgnored
                        ? t('dailyreview.blockIgnoredLabel', 'Ignored (No note needed)')
                        : t('dailyreview.ignoreBtnTooltip', 'Mark this calendar block as needing no note')
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      window.DailyReviewController?.toggleBlockIgnored?.(ev.id);
                    }}
                  />
                </div>
                <div className="dr-unassociated-card-actions">
                  {ev.isAssociated ? (
                    <>
                      <span
                        style={{
                          fontSize: 'var(--font-size-caption)',
                          color: 'var(--accent-text)',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          fontWeight: 500,
                          flex: 1,
                        }}
                        title={t('editor.openNoteTooltip', 'Open this note')}
                        onClick={() =>
                          void window.DailyReviewController?.openAssociatedBlockNote?.(ev.id)
                        }
                      >
                        <LinkIcon size={13} /> {ev.linkedNoteTitle || t('planner.noteLinked', 'Note linked')}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '2px 8px', fontSize: 'var(--font-size-micro)', marginLeft: '8px' }}
                        title={t('planner.unlinkNote', 'Unlink note')}
                        onClick={() =>
                          void window.DailyReviewController?.associateNoteToBlock?.(ev.id, '')
                        }
                      >
                        ×
                      </button>
                    </>
                  ) : ev.isIgnored ? (
                    <>
                      <span
                        style={{
                          fontSize: 'var(--font-size-caption)',
                          color: 'var(--text-muted)',
                          fontStyle: 'italic',
                          flex: 1,
                        }}
                      >
                        {t('dailyreview.blockIgnoredLabel', 'Ignored (No note needed)')}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '2px 8px', fontSize: 'var(--font-size-micro)' }}
                        title={t('dailyreview.changeBtnTooltip', 'Re-enable note linking for this block')}
                        onClick={() => window.DailyReviewController?.toggleBlockIgnored?.(ev.id)}
                      >
                        {t('dailyreview.changeBtn', 'Change')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn"
                        style={{
                          padding: '4px 10px',
                          fontSize: 'var(--font-size-caption)',
                          fontWeight: 600,
                          flex: 1,
                        }}
                        title={t(
                          'dailyreview.linkOrCreateNoteTooltip',
                          'Link an existing note or create a new one for this block',
                        )}
                        onClick={() =>
                          window.DailyReviewController?.openBlockAssociationModal?.(ev.id)
                        }
                      >
                        {t('dailyreview.linkOrCreateNoteBtn', 'Link / Create Note')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-dr-direct-ignore"
                        title={t(
                          'dailyreview.ignoreBtnTooltip',
                          'Mark this calendar block as needing no note',
                        )}
                        onClick={() => window.DailyReviewController?.toggleBlockIgnored?.(ev.id)}
                      >
                        {t('dailyreview.ignoreBtn', 'Ignore')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}
    </>
  );
}
