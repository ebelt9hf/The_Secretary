import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  AlertTriangleIcon,
  CloudIcon,
  InfoCircleIcon,
  MonitorIcon,
} from '../../ui/Icons';
import { ModalCloseButton } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Sync Conflict Resolution Modal (A/B) * */
export function SyncConflictModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-sync-conflict"
      className="sync-conflict-modal"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          width: 'min(960px, 94vw)',
          maxWidth: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
          padding: '1.2rem 1.5rem',
          boxSizing: 'border-box',
          borderRadius: '12px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexShrink: 0,
        }}
      >
        <div>
          <h2
            id="sync-conflict-title"
            style={{
              margin: 0,
              fontSize: '1.25rem',
              fontWeight: 700,
              color: 'var(--text)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span className="sc-modal-icon-badge sc-modal-icon-badge--warn">
              <AlertTriangleIcon size={18} />
            </span>
            <span data-i18n="sync.conflictModalTitle">
              {t('sync.conflictModalTitle', 'Resolve Synchronization Conflict')}
            </span>
          </h2>
          <p
            style={{
              margin: '4px 0 0 0',
              fontSize: '0.86rem',
              color: 'var(--text-muted)',
              lineHeight: 1.4,
            }}
            data-i18n="sync.conflictModalSubtitle"
          >
            {t(
              'sync.conflictModalSubtitle',
              'This note was edited on another device. Select which version you want to keep. The unselected version is automatically preserved in Note History (.history).',
            )}
          </p>
        </div>
        <ModalCloseButton onClick={() => window.closeModal?.('modal-sync-conflict')} />
      </div>

      {/* A/B Comparison Grid */}
      <div
        className="sync-conflict-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '16px',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <div
          className="sync-conflict-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--accent)',
            borderRadius: '10px',
            padding: '12px',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              flexShrink: 0,
            }}
          >
            <span
              className="badge"
              style={{
                background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                color: 'var(--accent)',
                fontWeight: 600,
                padding: '3px 8px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <MonitorIcon size={13} />
              <span data-i18n="sync.conflictOptionALabel">
                {t('sync.conflictOptionALabel', 'Option A: This Device (Local)')}
              </span>
            </span>
            <span
              id="conflict-local-meta"
              style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
            />
          </div>
          <div
            id="conflict-local-preview"
            className="sync-conflict-preview"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '10px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
              fontSize: '0.88rem',
              lineHeight: 1.5,
              color: 'var(--text)',
              minHeight: '180px',
              maxHeight: '360px',
            }}
          />
          <div
            style={{
              marginTop: '10px',
              display: 'flex',
              justifyContent: 'stretch',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              id="btn-conflict-pick-a"
              onClick={() => window.ConflictResolverController?.resolve?.('keep_local')}
              style={{ width: '100%', justifyContent: 'center' }}
              title={t(
                'sync.keepATooltip',
                'Keep local version and archive remote version in Note History',
              )}
              data-i18n-title="sync.keepATooltip"
              data-i18n="sync.keepA"
            >
              {t('sync.keepA', 'Keep Option A (This Device)')}
            </button>
          </div>
        </div>

        <div
          className="sync-conflict-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--card-bg-alt)',
            border:
              '1px solid color-mix(in srgb, var(--color-medium-text, #f59e0b) 60%, transparent)',
            borderRadius: '10px',
            padding: '12px',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              flexShrink: 0,
            }}
          >
            <span
              className="badge"
              style={{
                background:
                  'color-mix(in srgb, var(--color-medium-text, #f59e0b) 15%, transparent)',
                color: 'var(--color-medium-text, #f59e0b)',
                fontWeight: 600,
                padding: '3px 8px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <CloudIcon size={13} />
              <span data-i18n="sync.conflictOptionBLabel">
                {t('sync.conflictOptionBLabel', 'Option B: Other Device (Remote)')}
              </span>
            </span>
            <span
              id="conflict-remote-meta"
              style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
            />
          </div>
          <div
            id="conflict-remote-preview"
            className="sync-conflict-preview"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '10px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
              fontSize: '0.88rem',
              lineHeight: 1.5,
              color: 'var(--text)',
              minHeight: '180px',
              maxHeight: '360px',
            }}
          />
          <div
            style={{
              marginTop: '10px',
              display: 'flex',
              justifyContent: 'stretch',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              id="btn-conflict-pick-b"
              onClick={() => window.ConflictResolverController?.resolve?.('keep_remote')}
              style={{ width: '100%', justifyContent: 'center' }}
              title={t(
                'sync.keepBTooltip',
                'Keep remote version and archive local version in Note History',
              )}
              data-i18n-title="sync.keepBTooltip"
              data-i18n="sync.keepB"
            >
              {t('sync.keepB', 'Keep Option B (Other Device)')}
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 10px',
          borderRadius: '6px',
          background: 'color-mix(in srgb, var(--text-muted) 8%, transparent)',
          fontSize: '0.78rem',
          color: 'var(--text-muted)',
          flexShrink: 0,
        }}
      >
        <InfoCircleIcon size={14} style={{ flexShrink: 0 }} />
        <span data-i18n="sync.conflictHistoryNotice">
          {t(
            'sync.conflictHistoryNotice',
            'The unselected version is automatically preserved as a timestamped snapshot in Note History (.history) and can be restored at any time.',
          )}
        </span>
      </div>

      <div
        className="modal-actions"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '4px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-conflict-keep-both"
          onClick={() => window.ConflictResolverController?.resolve?.('keep_both')}
          title={t(
            'sync.keepBothTooltip',
            'Save both versions by creating a separate conflict copy',
          )}
          data-i18n-title="sync.keepBothTooltip"
          data-i18n="sync.keepBoth"
        >
          {t('sync.keepBoth', 'Keep Both (Save Copy)')}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => window.closeModal?.('modal-sync-conflict')}
          title={t('common.cancelTooltip', 'Close dialog and review conflict later')}
          data-i18n-title="common.cancelTooltip"
          data-i18n="common.cancel"
        >
          {t('common.cancel', 'Cancel')}
        </button>
      </div>
    </Modal>
  );
}
