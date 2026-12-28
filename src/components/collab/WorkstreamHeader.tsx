import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useLoadedState } from '../../hooks/useLoadedState';
import type { CollabRegisterViewState } from '../../types/secretary';
import {
  ArchiveIcon,
  FolderOpenIcon,
  SparklesIcon,
  StarFilledIcon,
  StarIcon,
  TrashIcon,
  WorkstreamIcon,
} from '../ui/Icons';

const ACTION_STYLE: React.CSSProperties = {
  fontSize: 'var(--font-size-caption)',
  padding: '4px 8px',
  height: '28px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  lineHeight: 1,
};

/** Title bar of the selected workstream: pin, status, AI synthesis, archive and delete. */
export function WorkstreamHeader({
  load,
}: {
  load: CollabRegisterViewState['loadWorkstreamHeader'];
}): React.ReactElement | null {
  const { t } = useI18n();
  const state = useLoadedState(load);
  if (!state) return null;

  const { topicName, isPinned, isArchived } = state;
  const statusRgb = isArchived ? '239,68,68' : '16,185,129';

  return (
    <div
      className="workstream-dossier-header-bar"
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'nowrap',
        padding: '8px 12px',
        margin: '0 0 6px 0',
        border: '1px solid var(--card-border)',
        background: 'var(--card-bg-alt)',
        borderRadius: 'var(--radius-md)',
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
        <span
          style={{
            fontSize: 'var(--font-size-body)',
            fontWeight: 700,
            color: 'var(--accent-text)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <WorkstreamIcon size={18} /> {topicName}
        </span>
        <button
          type="button"
          className="btn-icon"
          id="btn-pin-ws"
          onClick={state.onTogglePin}
          title={
            isPinned
              ? t('workstream.unpinTooltip', 'Unpin workstream')
              : t('workstream.pinTooltip', 'Pin workstream to top')
          }
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 'var(--font-size-body)',
            opacity: isPinned ? 1 : 0.4,
          }}
        >
          {isPinned ? <StarFilledIcon size={16} /> : <StarIcon size={16} />}
        </button>
        <span
          className="badge"
          style={{
            fontSize: 'var(--font-size-micro)',
            padding: '1px 6px',
            borderRadius: 'var(--radius-md)',
            background: `rgba(${statusRgb},0.15)`,
            color: `rgb(${statusRgb})`,
            border: `1px solid rgba(${statusRgb},0.3)`,
          }}
        >
          {isArchived
            ? t('workstream.statusArchived', 'Archived (>30d)')
            : t('workstream.statusActive', 'Active')}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-generate-ai-ws"
          onClick={state.onOpenSynthesis}
          style={{ ...ACTION_STYLE, padding: '4px 10px', fontWeight: 600 }}
          title={t(
            'workstream.generateWithAITooltip',
            'Synthesize memory dossier using Secretary AI Agent',
          )}
        >
          <SparklesIcon size={14} /> {t('workstream.aiSynthBtn', 'AI Synth')}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-toggle-archive-ws"
          onClick={state.onToggleArchive}
          style={{ ...ACTION_STYLE, fontWeight: 500 }}
          title={
            isArchived
              ? t('workstream.reactivateTooltip', 'Reactivate workstream memory')
              : t('workstream.archiveTooltip', 'Archive workstream memory')
          }
        >
          {isArchived ? <FolderOpenIcon size={14} /> : <ArchiveIcon size={14} />}{' '}
          {isArchived
            ? t('workstream.reactivate', 'Reactivate')
            : t('workstream.archive', 'Archive')}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-delete-ws"
          onClick={state.onDelete}
          style={{ ...ACTION_STYLE, color: 'var(--color-danger-text)', justifyContent: 'center' }}
          title={t('workstream.deleteTooltip', 'Delete this workstream memory file')}
        >
          <TrashIcon size={14} />
        </button>
      </div>
    </div>
  );
}
