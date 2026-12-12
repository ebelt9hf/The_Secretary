import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initTextOnce } from '../../ui/imperativeRefs';
import {
  CheckCircleIcon,
  CheckIcon,
} from '../../ui/Icons';
import { ModalCloseButton } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Local Export Verification & Cloud Data Cleanup Modal * */
export function RevertCleanupModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-revert-cleanup"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '620px',
          width: '94%',
          borderRadius: '14px',
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
          padding: '1.5rem 1.7rem',
        }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
        }}
      >
        <h2
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            margin: 0,
            color: 'var(--text)',
            fontSize: '1.2rem',
          }}
        >
          <span className="sc-modal-icon-badge sc-modal-icon-badge--success" style={{ width: '34px', height: '34px' }}>
            <CheckCircleIcon size={20} />
          </span>
          <span data-i18n="sync.revertCompleteModalTitle">
            {t('sync.revertCompleteModalTitle', 'Local Export Verified & Complete')}
          </span>
        </h2>
        <ModalCloseButton onClick={() => window.closeModal?.('modal-revert-cleanup')} />
      </div>

      <div
        style={{
          marginBottom: '16px',
          padding: '12px 14px',
          borderRadius: '8px',
          background: 'color-mix(in srgb, #10b981 8%, var(--card-bg))',
          border: '1px solid color-mix(in srgb, #10b981 25%, transparent)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            color: '#10b981',
            fontSize: '0.92rem',
            marginBottom: '6px',
          }}
        >
          <CheckIcon size={16} />
          <span
            id="revert-cleanup-count-msg"
            ref={initTextOnce(
              t('sync.revertVerifiedAllNotes', 'All notes and documents verified on local disk'),
            )}
            data-i18n="sync.revertVerifiedAllNotes"
          />
        </div>
        <div
          style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}
          data-i18n="sync.revertCompleteModalDesc"
        >
          {t(
            'sync.revertCompleteModalDesc',
            'Your workspace is now completely active on your local folder. All files have been decrypted and verified.',
          )}
        </div>
      </div>

      <div
        style={{
          marginBottom: '16px',
          padding: '12px 14px',
          borderRadius: '8px',
          background: 'var(--card-bg-alt)',
          border: '1px solid var(--card-border)',
        }}
      >
        <div
          style={{
            fontSize: '0.86rem',
            fontWeight: 600,
            color: 'var(--text)',
            marginBottom: '4px',
          }}
          data-i18n="sync.revertDeletePromptTitle"
        >
          {t(
            'sync.revertDeletePromptTitle',
            'What would you like to do with your remote Firebase data?',
          )}
        </div>
        <div
          style={{ fontSize: '0.81rem', color: 'var(--text-muted)', lineHeight: 1.45 }}
          data-i18n="sync.revertDeletePromptDesc"
        >
          {t(
            'sync.revertDeletePromptDesc',
            'You can permanently delete your encrypted vault and files from Firebase to completely clear your cloud footprint, or keep them as an encrypted backup.',
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => window.keepCloudBackupUI?.()}
          title={t(
            'sync.keepCloudDataTooltip',
            'Keep remote encrypted data in Firebase as backup',
          )}
          data-i18n-title="sync.keepCloudDataTooltip"
          data-i18n="sync.keepCloudDataBtn"
        >
          {t('sync.keepCloudDataBtn', 'Keep Cloud Backup')}
        </button>
        <button
          type="button"
          className="btn"
          id="btn-revert-delete-cloud"
          onClick={() => window.confirmDeleteCloudDataUI?.()}
          style={{ background: '#ef4444', color: '#fff', borderColor: '#dc2626' }}
          title={t(
            'sync.deleteCloudDataTooltip',
            'Permanently delete your remote encrypted vault data from Firebase',
          )}
          data-i18n-title="sync.deleteCloudDataTooltip"
          data-i18n="sync.deleteCloudDataBtn"
        >
          {t('sync.deleteCloudDataBtn', 'Delete Cloud Data')}
        </button>
      </div>
    </Modal>
  );
}
