import React from 'react';
import { openNotesWarning } from '../../modules/appExit';
import { useNoteSessions } from '../../services/noteSessions';
import { useI18n } from '../../bridge/useI18n';
import { closeAppModal } from '../../store/modalStore';
import {
  getCloudDialogElementRef,
  updateCloudSyncDialog,
  useCloudSyncDialog,
} from '../../store/cloudSyncDialogsStore';
import {
  CloudIcon,
  InfoCircleIcon,
  LogOutIcon,
  ShieldIcon,
  TrashIcon,
} from '../ui/Icons';
import { ModalAlertBanner } from '../ui/ModalPrimitives';
import { ConfirmModal, DialogButton } from '../ui/ConfirmModal';

/**
 * React portals for Account Lifecycle, Session Security, Log Off, and Permanent Data
 * Deletion Confirmation modals:
 * - #modal-cloud-exit-confirm
 * - #modal-logoff-local-warning
 * - #modal-logoff-confirm
 * - #modal-delete-user-confirm
 */
export function AccountModals(): React.ReactElement {
  const { t } = useI18n();
  useNoteSessions(); // the warning counts the note windows
  const notesWarning = openNotesWarning();
  const logOff = useCloudSyncDialog('logOff');
  const deleteUser = useCloudSyncDialog('deleteUser');

  const handleCloseExit = () => {
    if (typeof window.resolveCloudExitDialog === 'function') {
      window.resolveCloudExitDialog('cancel');
    } else {
      closeAppModal('modal-cloud-exit-confirm');
    }
  };

  const closeLocalWarning = () => closeAppModal('modal-logoff-local-warning');
  const closeLogoff = () => closeAppModal('modal-logoff-confirm');
  const closeDeleteUser = () => closeAppModal('modal-delete-user-confirm');
  const cancelButton = (onClick: () => void) => (
    <DialogButton
      labelKey="common.cancel"
      label="Cancel"
      tooltipKey="common.cancelTooltip"
      tooltip="Cancel"
      onClick={onClick}
    />
  );

  return (
    <>
      {/* Cloud Mode Exit Confirmation Modal */}
      <ConfirmModal
        slotId="modal-cloud-exit-confirm"
        className="cloud-exit-modal"
        overlayStyle={{ display: 'none', zIndex: '10007' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="cloud-exit-title"
        width={560}
        header={{
          icon: <CloudIcon size={18} />,
          title: t('confirm.cloudExitTitle', 'Close Secretary (Cloud Mode)'),
          titleId: 'cloud-exit-title',
          titleI18n: 'confirm.cloudExitTitle',
          subtitle: t(
            'confirm.cloudExitSubtitle',
            'All changes will be securely synchronized to your cloud vault. Choose how to handle local working copies on this device:',
          ),
          subtitleI18n: 'confirm.cloudExitSubtitle',
          onClose: handleCloseExit,
          closeTitle: t('confirm.closeAppCancelTooltip', 'Cancel and stay in Secretary'),
          closeI18nTitle: 'confirm.closeAppCancelTooltip',
        }}
        actions={
          <>
            <DialogButton
              labelKey="confirm.closeAppCancel"
              label="Cancel"
              tooltipKey="confirm.closeAppCancelTooltip"
              tooltip="Cancel and keep Secretary open"
              onClick={handleCloseExit}
            />
            <DialogButton
              variant="danger"
              labelKey="confirm.cloudExitPurgeBtn"
              label="Close & Delete Local Copies"
              tooltipKey="confirm.cloudExitPurgeBtnTooltip"
              tooltip="Flush all changes to cloud, delete local copies and close application"
              onClick={() => window.resolveCloudExitDialog?.('close_and_delete')}
            />
            <DialogButton
              variant="save"
              labelKey="confirm.cloudExitKeepBtn"
              label="Close"
              tooltipKey="confirm.cloudExitKeepBtnTooltip"
              tooltip="Synchronize changes and close while keeping fast local cache"
              onClick={() => window.resolveCloudExitDialog?.('close')}
            />
          </>
        }
      >
        <div className="sc-modal-stack">
          {notesWarning ? <div className="sc-modal-card-desc">{notesWarning}</div> : null}
          <div className="sc-modal-card">
            <div className="sc-modal-card-title" data-i18n="confirm.cloudExitKeepOptionTitle">
              {t('confirm.cloudExitKeepOptionTitle', 'Keep Local Working Copies (Fast Startup)')}
            </div>
            <div className="sc-modal-card-desc" data-i18n="confirm.cloudExitKeepOptionDesc">
              {t(
                'confirm.cloudExitKeepOptionDesc',
                'Leaves local cache in IndexedDB on this private computer for instant offline access and rapid search next time you launch.',
              )}
            </div>
          </div>
          <div className="sc-modal-card sc-modal-card--danger">
            <div
              className="sc-modal-card-title sc-modal-card-title--danger"
              data-i18n="confirm.cloudExitPurgeOptionTitle"
            >
              {t(
                'confirm.cloudExitPurgeOptionTitle',
                'Delete Local Copies (Shared & Work Computers)',
              )}
            </div>
            <div className="sc-modal-card-desc" data-i18n="confirm.cloudExitPurgeOptionDesc">
              {t(
                'confirm.cloudExitPurgeOptionDesc',
                'Flushes all writes to Firebase, wipes local IndexedDB and memory cache, and locks vault. Zero traces left on this device.',
              )}
            </div>
          </div>
        </div>
      </ConfirmModal>

      {/* Local Storage Log Off Warning Modal */}
      <ConfirmModal
        slotId="modal-logoff-local-warning"
        overlayStyle={{ display: 'none', zIndex: '10008' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="logoff-local-warning-title"
        header={{
          icon: <InfoCircleIcon size={18} />,
          iconVariant: 'danger',
          title: t('confirm.logOffNotPossibleTitle', 'Log Off Not Possible'),
          titleId: 'logoff-local-warning-title',
          titleI18n: 'confirm.logOffNotPossibleTitle',
          subtitle: t(
            'confirm.logOffNotPossibleMessage',
            "Logging off is not possible because your workspace data is saved locally on this machine. Local storage operates directly on your computer's disk without a cloud session.",
          ),
          subtitleI18n: 'confirm.logOffNotPossibleMessage',
          onClose: closeLocalWarning,
        }}
        actionsStyle={{ marginTop: '4px' }}
        actions={
          <>
            {cancelButton(closeLocalWarning)}
            <DialogButton
              variant="primary"
              labelKey="common.understood"
              label="Understood"
              tooltipKey="common.understoodTooltip"
              tooltip="Dismiss this notice"
              onClick={closeLocalWarning}
            />
            <DialogButton
              variant="danger"
              id="btn-logoff-wipe-local"
              labelKey="confirm.logOffWipeLocalBtn"
              label="Log Off & Delete Local Data"
              tooltipKey="confirm.logOffWipeLocalTooltip"
              tooltip="Log Off & Delete Local Data"
              onClick={() => window.confirmLogOffWithLocalWipeUI?.()}
            />
          </>
        }
      >
        <ModalAlertBanner
          variant="warn"
          icon={<ShieldIcon size={15} style={{ color: 'var(--color-warning-text)' }} />}
        >
          <span data-i18n="sync.localEnvMachineWarning">
            {t(
              'sync.localEnvMachineWarning',
              'The local environment should only be used on machines that you know and trust.',
            )}
          </span>
        </ModalAlertBanner>
      </ConfirmModal>

      {/* Unified Log Off Confirmation Modal */}
      <ConfirmModal
        slotId="modal-logoff-confirm"
        overlayStyle={{ display: 'none', zIndex: '10008' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="logoff-confirm-title"
        header={{
          icon: <LogOutIcon size={18} />,
          iconVariant: 'danger',
          title: t('confirm.logOffModalTitle', 'Log Off'),
          titleId: 'logoff-confirm-title',
          titleI18n: 'confirm.logOffModalTitle',
          subtitle: t('confirm.logOffModalDesc', 'Choose how you want to log off from this device:'),
          subtitleI18n: 'confirm.logOffModalDesc',
          onClose: closeLogoff,
        }}
        actions={
          <>
            {cancelButton(closeLogoff)}
            <DialogButton
              id="btn-logoff-keep-cache"
              labelKey="confirm.logOffKeepCacheBtn"
              label="Log Off (Keep Local Cache)"
              tooltipKey="confirm.logOffKeepCacheTooltip"
              tooltip="Sign out from cloud session while keeping local offline cache on this device"
              onClick={() => window.confirmStandardSignOutUI?.()}
              style={logOff.isKeepCacheVisible ? undefined : { display: 'none' }}
            />
            <DialogButton
              variant="danger"
              id="btn-logoff-wipe-local-main"
              labelKey="confirm.logOffWipeLocalBtn"
              label="Log Off & Delete Local Data"
              tooltipKey="confirm.logOffWipeLocalTooltip"
              tooltip="Sign out, wipe local IndexedDB, clear stored credentials, and reset this device"
              onClick={() => window.confirmLogOffWithLocalWipeUI?.()}
            />
          </>
        }
      >
        <div className="sc-modal-stack">
          <div
            id="logoff-keep-cache-card"
            className="sc-modal-card"
            style={logOff.isKeepCacheVisible ? undefined : { display: 'none' }}
          >
            <div
              className="sc-modal-card-title"
              style={{ fontSize: 'var(--font-size-ui)' }}
              data-i18n="confirm.cloudExitKeepOptionTitle"
            >
              {t('confirm.cloudExitKeepOptionTitle', 'Keep Local Working Copies (Fast Startup)')}
            </div>
            <div
              className="sc-modal-card-desc"
              style={{ fontSize: 'var(--font-size-small)' }}
              data-i18n="confirm.logOffKeepCacheTooltip"
            >
              {t(
                'confirm.logOffKeepCacheTooltip',
                'Sign out from cloud session while keeping local offline cache on this device.',
              )}
            </div>
          </div>
          <div className="sc-modal-card sc-modal-card--danger">
            <div
              className="sc-modal-card-title sc-modal-card-title--danger"
              style={{ fontSize: 'var(--font-size-ui)' }}
              data-i18n="confirm.logOffWipeLocalBtn"
            >
              {t('confirm.logOffWipeLocalBtn', 'Log Off & Delete Local Data')}
            </div>
            <div
              className="sc-modal-card-desc"
              style={{ fontSize: 'var(--font-size-small)' }}
              data-i18n="confirm.logOffWipeLocalTooltip"
            >
              {t(
                'confirm.logOffWipeLocalTooltip',
                'Sign out, wipe local IndexedDB, clear stored credentials, and reset this device.',
              )}
            </div>
            <div
              id="logoff-folder-note"
              className="sc-modal-card-desc"
              style={{ fontSize: 'var(--font-size-small)', display: logOff.isFolderNoteVisible ? undefined : 'none' }}
              data-i18n="confirm.folderFilesStay"
            >
              {t('confirm.folderFilesStay', 'The files in your folder are not deleted.')}
            </div>
          </div>
        </div>
      </ConfirmModal>

      {/* Delete User Account & Data Confirmation Modal */}
      <ConfirmModal
        slotId="modal-delete-user-confirm"
        overlayStyle={{ display: 'none', zIndex: '10009' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="delete-user-confirm-title"
        width={540}
        style={{
          border: '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 40%, transparent)',
        }}
        header={{
          icon: <TrashIcon size={18} />,
          iconVariant: 'danger',
          title: t('confirm.deleteUserTitle', 'Delete User Account and Data'),
          titleId: 'delete-user-confirm-title',
          titleI18n: 'confirm.deleteUserTitle',
          subtitle: t(
            'confirm.deleteUserWarning',
            'This action is permanent and cannot be undone. All notes, documents, and cloud synchronization data will be permanently destroyed.',
          ),
          subtitleI18n: 'confirm.deleteUserWarning',
          onClose: closeDeleteUser,
        }}
        actions={
          <>
            {cancelButton(closeDeleteUser)}
            <button
              type="button"
              id="btn-confirm-delete-user"
              className="btn btn-danger"
              disabled={deleteUser.isDeleting || deleteUser.confirmation.trim() !== 'DELETE'}
              onClick={() =>
                window.confirmDeleteUserAndDataUI?.({ confirmation: deleteUser.confirmation })
              }
              title={t(
                'confirm.deleteUserConfirmTooltip',
                'Confirm permanent deletion of account and all data',
              )}
              data-i18n="confirm.deleteUserConfirmBtn"
              data-i18n-title="confirm.deleteUserConfirmTooltip"
            >
              {t('confirm.deleteUserConfirmBtn', 'Permanently Delete User & All Data')}
            </button>
          </>
        }
      >
        <ModalAlertBanner variant="danger" style={{ flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
            <span style={{ color: 'var(--color-danger-text)', fontWeight: 700 }}>•</span>
            <span data-i18n="confirm.deleteUserCloudNotice">
              {t(
                'confirm.deleteUserCloudNotice',
                'Your cloud account and remote database records will be deleted immediately.',
              )}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
            <span style={{ color: 'var(--color-danger-text)', fontWeight: 700 }}>•</span>
            <span data-i18n="confirm.deleteUserLocalNotice">
              {t(
                'confirm.deleteUserLocalNotice',
                'The local data of this account and the preferences on this device will be deleted. Data of other accounts on this device stays.',
              )}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
            <span style={{ color: 'var(--color-danger-text)', fontWeight: 700 }}>•</span>
            <span data-i18n="confirm.deleteUserEmailNotice">
              {t(
                'confirm.deleteUserEmailNotice',
                'Your email sign-in link and authentication credentials will be completely severed and removed from Firebase.',
              )}
            </span>
          </div>
          <div
            id="delete-user-folder-note"
            style={{
              display: deleteUser.isFolderNoteVisible ? 'flex' : 'none',
              alignItems: 'flex-start',
              gap: '6px',
              color: 'var(--text)',
            }}
          >
            <span style={{ fontWeight: 700 }}>•</span>
            <span data-i18n="confirm.folderFilesStay">
              {t('confirm.folderFilesStay', 'The files in your folder are not deleted.')}
            </span>
          </div>
        </ModalAlertBanner>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
          <label
            htmlFor="delete-user-confirm-input"
            style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text)' }}
            data-i18n="confirm.deleteUserTypePrompt"
          >
            {t('confirm.deleteUserTypePrompt', 'To confirm, type DELETE in the box below:')}
          </label>
          <input
            id="delete-user-confirm-input"
            name="delete-user-confirm-input"
            ref={getCloudDialogElementRef('delete-user-confirm-input')}
            type="text"
            className="prefs-input"
            placeholder="DELETE"
            autoComplete="off"
            style={{ width: '100%', borderColor: 'rgba(239, 68, 68, 0.4)' }}
            title={t(
              'confirm.deleteUserTypePrompt',
              'Type DELETE to enable permanent deletion',
            )}
            data-i18n-title="confirm.deleteUserTypePrompt"
            value={deleteUser.confirmation}
            onChange={(e) => updateCloudSyncDialog('deleteUser', { confirmation: e.target.value })}
          />
        </div>
      </ConfirmModal>
    </>
  );
}
