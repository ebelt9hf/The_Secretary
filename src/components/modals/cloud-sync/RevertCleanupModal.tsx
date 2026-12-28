import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  CheckCircleIcon,
  CheckIcon,
} from '../../ui/Icons';
import { ModalHeader } from '../../ui/ModalPrimitives';
import { DialogButton } from '../../ui/ConfirmModal';
import { Modal, ModalFooter } from '../../ui/Modal';
import { useCloudSyncDialog } from '../../../store/cloudSyncDialogsStore';
import { closeAppModal } from '../../../store/modalStore';

/** Local Export Verification & Cloud Data Cleanup Modal * */
export function RevertCleanupModal(): React.ReactElement {
  const { t } = useI18n();
  const { notesCount, isDeleting } = useCloudSyncDialog('revert');

  return (
    <Modal
      slotId="modal-revert-cleanup"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '620px',
          width: '94%',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
          padding: '1.5rem 1.7rem',
        }}
    >
      <ModalHeader
        alignCenter
        style={{ marginBottom: '12px' }}
        icon={<CheckCircleIcon size={20} />}
        iconVariant="success"
        title={t('sync.revertCompleteModalTitle', 'Local Export Verified & Complete')}
        titleI18n="sync.revertCompleteModalTitle"
        onClose={() => closeAppModal('modal-revert-cleanup')}
      />

      <div
        style={{
          marginBottom: '16px',
          padding: '12px 14px',
          borderRadius: 'var(--radius-md)',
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
            color: 'var(--color-success-text)',
            fontSize: 'var(--font-size-ui)',
            marginBottom: '6px',
          }}
        >
          <CheckIcon size={16} />
          <span id="revert-cleanup-count-msg" data-i18n="sync.revertVerifiedAllNotes">
            {t('sync.revertVerifiedAllNotes', 'All notes and documents verified on local disk')}
            {notesCount !== null && ` (${notesCount} ${t('sync.notesVerified', 'notes verified')})`}
          </span>
        </div>
        <div
          style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', lineHeight: 1.45 }}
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
          borderRadius: 'var(--radius-md)',
          background: 'var(--card-bg-alt)',
          border: '1px solid var(--card-border)',
        }}
      >
        <div
          style={{
            fontSize: 'var(--font-size-ui)',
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
          style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', lineHeight: 1.45 }}
          data-i18n="sync.revertDeletePromptDesc"
        >
          {t(
            'sync.revertDeletePromptDesc',
            'You can permanently delete your encrypted vault and files from Firebase to completely clear your cloud footprint, or keep them as an encrypted backup.',
          )}
        </div>
      </div>

      <ModalFooter
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
          marginTop: 0,
        }}
      >
        <DialogButton
          labelKey="sync.keepCloudDataBtn"
          label="Keep Cloud Backup"
          tooltipKey="sync.keepCloudDataTooltip"
          tooltip="Keep remote encrypted data in Firebase as backup"
          onClick={() => window.keepCloudBackupUI?.()}
        />
        <button
          type="button"
          id="btn-revert-delete-cloud"
          className="btn"
          style={{ background: '#ef4444', color: '#fff', borderColor: '#dc2626' }}
          disabled={isDeleting}
          onClick={() => window.confirmDeleteCloudDataUI?.()}
          title={t(
            'sync.deleteCloudDataTooltip',
            'Permanently delete your remote encrypted vault data from Firebase',
          )}
          data-i18n="sync.deleteCloudDataBtn"
          data-i18n-title="sync.deleteCloudDataTooltip"
        >
          {t('sync.deleteCloudDataBtn', 'Delete Cloud Data')}
        </button>
      </ModalFooter>
    </Modal>
  );
}
