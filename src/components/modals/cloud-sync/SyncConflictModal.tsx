import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  AlertTriangleIcon,
  CloudIcon,
  InfoCircleIcon,
  MonitorIcon,
} from '../../ui/Icons';
import { ModalHeader } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';
import { closeAppModal } from '../../../store/modalStore';
import { getContainerRefRegistrar } from '../../../store/noteEditorHostStore';

/** Sync Conflict Resolution Modal (A/B) * */
export function SyncConflictModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-sync-conflict"
      className="sync-conflict-modal"
      overlayStyle={{ display: 'none', zIndex: '10006' }}
      overlayRole="dialog"
      overlayAriaModal
      overlayAriaLabelledBy="sync-conflict-title"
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
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
      {/* Header */}
      <ModalHeader
        icon={<AlertTriangleIcon size={18} />}
        iconVariant="warn"
        title={t('sync.conflictModalTitle', 'Resolve Synchronization Conflict')}
        titleId="sync-conflict-title"
        titleI18n="sync.conflictModalTitle"
        subtitle={t(
          'sync.conflictModalSubtitle',
          'This note was edited on another device. Select which version you want to keep. The unselected version is automatically preserved in Note History (.history).',
        )}
        subtitleI18n="sync.conflictModalSubtitle"
        onClose={() => closeAppModal('modal-sync-conflict')}
      />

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
            borderRadius: 'var(--radius-md)',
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
                color: 'var(--accent-text)',
                fontWeight: 600,
                padding: '3px 8px',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--font-size-small)',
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
              ref={getContainerRefRegistrar('conflict-local-meta')}
              id="conflict-local-meta"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            />
          </div>
          <div
            ref={getContainerRefRegistrar('conflict-local-preview')}
            id="conflict-local-preview"
            className="sync-conflict-preview"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '10px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--font-size-ui)',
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
            borderRadius: 'var(--radius-md)',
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
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--font-size-small)',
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
              ref={getContainerRefRegistrar('conflict-remote-meta')}
              id="conflict-remote-meta"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            />
          </div>
          <div
            ref={getContainerRefRegistrar('conflict-remote-preview')}
            id="conflict-remote-preview"
            className="sync-conflict-preview"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '10px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--font-size-ui)',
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
          borderRadius: 'var(--radius-sm)',
          background: 'color-mix(in srgb, var(--text-muted) 8%, transparent)',
          fontSize: 'var(--font-size-small)',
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
          onClick={() => closeAppModal('modal-sync-conflict')}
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
