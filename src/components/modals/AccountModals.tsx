import React from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';
import { initDisabled } from '../ui/imperativeRefs';
import {
  CloudIcon,
  InfoCircleIcon,
  LogOutIcon,
  ShieldIcon,
  TrashIcon,
} from '../ui/Icons';
import { ModalAlertBanner, ModalHeader } from '../ui/ModalPrimitives';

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

  const handleCloseExit = () => {
    if (typeof window.resolveCloudExitDialog === 'function') {
      window.resolveCloudExitDialog('cancel');
    } else {
      window.closeModal?.('modal-cloud-exit-confirm');
    }
  };

  return (
    <>
      {/* Cloud Mode Exit Confirmation Modal */}
      <PortalSlot targetId="modal-cloud-exit-confirm" clearOnMount>
        <div
          className="modal cloud-exit-modal"
          data-react-modal="true"
          style={{
            width: 'min(560px, 92vw)',
            maxWidth: '92vw',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.4rem 1.6rem',
            boxSizing: 'border-box',
            borderRadius: '12px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.4)',
          }}
        >
          <ModalHeader
            icon={<CloudIcon size={18} />}
            title={t('confirm.cloudExitTitle', 'Close Secretary (Cloud Mode)')}
            titleId="cloud-exit-title"
            titleI18n="confirm.cloudExitTitle"
            subtitle={t(
              'confirm.cloudExitSubtitle',
              'All changes will be securely synchronized to your cloud vault. Choose how to handle local working copies on this device:',
            )}
            subtitleI18n="confirm.cloudExitSubtitle"
            onClose={handleCloseExit}
            closeTitle={t('confirm.closeAppCancelTooltip', 'Cancel and stay in Secretary')}
            closeI18nTitle="confirm.closeAppCancelTooltip"
          />

          <div className="sc-modal-stack">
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

          <div className="modal-actions sc-modal-actions-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCloseExit}
              data-i18n="confirm.closeAppCancel"
              data-i18n-title="confirm.closeAppCancelTooltip"
              title={t('confirm.closeAppCancelTooltip', 'Cancel and keep Secretary open')}
            >
              {t('confirm.closeAppCancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => window.resolveCloudExitDialog?.('close_and_delete')}
              data-i18n="confirm.cloudExitPurgeBtn"
              data-i18n-title="confirm.cloudExitPurgeBtnTooltip"
              title={t(
                'confirm.cloudExitPurgeBtnTooltip',
                'Flush all changes to cloud, delete local copies and close application',
              )}
            >
              {t('confirm.cloudExitPurgeBtn', 'Close & Delete Local Copies')}
            </button>
            <button
              type="button"
              className="btn btn-save"
              onClick={() => window.resolveCloudExitDialog?.('close')}
              data-i18n="confirm.cloudExitKeepBtn"
              data-i18n-title="confirm.cloudExitKeepBtnTooltip"
              title={t(
                'confirm.cloudExitKeepBtnTooltip',
                'Synchronize changes and close while keeping fast local cache',
              )}
            >
              {t('confirm.cloudExitKeepBtn', 'Close')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Local Storage Log Off Warning Modal */}
      <PortalSlot targetId="modal-logoff-local-warning" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            width: 'min(520px, 92vw)',
            maxWidth: '92vw',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.4rem 1.6rem',
            boxSizing: 'border-box',
            borderRadius: '12px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.4)',
          }}
        >
          <ModalHeader
            icon={<InfoCircleIcon size={18} />}
            iconVariant="danger"
            title={t('confirm.logOffNotPossibleTitle', 'Log Off Not Possible')}
            titleId="logoff-local-warning-title"
            titleI18n="confirm.logOffNotPossibleTitle"
            subtitle={t(
              'confirm.logOffNotPossibleMessage',
              "Logging off is not possible because your workspace data is saved locally on this machine. Local storage operates directly on your computer's disk without a cloud session.",
            )}
            subtitleI18n="confirm.logOffNotPossibleMessage"
            onClose={() => window.closeModal?.('modal-logoff-local-warning')}
          />

          <ModalAlertBanner
            variant="warn"
            icon={<ShieldIcon size={15} style={{ color: '#f59e0b' }} />}
          >
            <span data-i18n="sync.localEnvMachineWarning">
              {t(
                'sync.localEnvMachineWarning',
                'The local environment should only be used on machines that you know and trust.',
              )}
            </span>
          </ModalAlertBanner>

          <div className="modal-actions sc-modal-actions-end" style={{ marginTop: '4px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.closeModal?.('modal-logoff-local-warning')}
              data-i18n="common.cancel"
              data-i18n-title="common.cancelTooltip"
              title={t('common.cancelTooltip', 'Cancel')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.closeModal?.('modal-logoff-local-warning')}
              data-i18n="common.understood"
              data-i18n-title="common.understoodTooltip"
              title={t('common.understoodTooltip', 'Dismiss this notice')}
            >
              {t('common.understood', 'Understood')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              id="btn-logoff-wipe-local"
              onClick={() => window.confirmLogOffWithLocalWipeUI?.()}
              data-i18n="confirm.logOffWipeLocalBtn"
              data-i18n-title="confirm.logOffWipeLocalTooltip"
              title={t('confirm.logOffWipeLocalTooltip', 'Log Off & Delete Local Data')}
            >
              {t('confirm.logOffWipeLocalBtn', 'Log Off & Delete Local Data')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Unified Log Off Confirmation Modal */}
      <PortalSlot targetId="modal-logoff-confirm" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            width: 'min(520px, 92vw)',
            maxWidth: '92vw',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.4rem 1.6rem',
            boxSizing: 'border-box',
            borderRadius: '12px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.4)',
          }}
        >
          <ModalHeader
            icon={<LogOutIcon size={18} />}
            iconVariant="danger"
            title={t('confirm.logOffModalTitle', 'Log Off')}
            titleId="logoff-confirm-title"
            titleI18n="confirm.logOffModalTitle"
            subtitle={t(
              'confirm.logOffModalDesc',
              'Choose how you want to log off from this device:',
            )}
            subtitleI18n="confirm.logOffModalDesc"
            onClose={() => window.closeModal?.('modal-logoff-confirm')}
          />

          <div className="sc-modal-stack">
            <div id="logoff-keep-cache-card" className="sc-modal-card">
              <div
                className="sc-modal-card-title"
                style={{ fontSize: '0.86rem' }}
                data-i18n="confirm.cloudExitKeepOptionTitle"
              >
                {t('confirm.cloudExitKeepOptionTitle', 'Keep Local Working Copies (Fast Startup)')}
              </div>
              <div
                className="sc-modal-card-desc"
                style={{ fontSize: '0.79rem' }}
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
                style={{ fontSize: '0.86rem' }}
                data-i18n="confirm.logOffWipeLocalBtn"
              >
                {t('confirm.logOffWipeLocalBtn', 'Log Off & Delete Local Data')}
              </div>
              <div
                className="sc-modal-card-desc"
                style={{ fontSize: '0.79rem' }}
                data-i18n="confirm.logOffWipeLocalTooltip"
              >
                {t(
                  'confirm.logOffWipeLocalTooltip',
                  'Sign out, wipe local IndexedDB, clear stored credentials, and reset this device.',
                )}
              </div>
            </div>
          </div>

          <div className="modal-actions sc-modal-actions-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.closeModal?.('modal-logoff-confirm')}
              data-i18n="common.cancel"
              data-i18n-title="common.cancelTooltip"
              title={t('common.cancelTooltip', 'Cancel')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-logoff-keep-cache"
              onClick={() => window.confirmStandardSignOutUI?.()}
              data-i18n="confirm.logOffKeepCacheBtn"
              data-i18n-title="confirm.logOffKeepCacheTooltip"
              title={t(
                'confirm.logOffKeepCacheTooltip',
                'Sign out from cloud session while keeping local offline cache on this device',
              )}
            >
              {t('confirm.logOffKeepCacheBtn', 'Log Off (Keep Local Cache)')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              id="btn-logoff-wipe-local-main"
              onClick={() => window.confirmLogOffWithLocalWipeUI?.()}
              data-i18n="confirm.logOffWipeLocalBtn"
              data-i18n-title="confirm.logOffWipeLocalTooltip"
              title={t(
                'confirm.logOffWipeLocalTooltip',
                'Sign out, wipe local IndexedDB, clear stored credentials, and reset this device',
              )}
            >
              {t('confirm.logOffWipeLocalBtn', 'Log Off & Delete Local Data')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Delete User Account & Data Confirmation Modal */}
      <PortalSlot targetId="modal-delete-user-confirm" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            width: 'min(540px, 92vw)',
            maxWidth: '92vw',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.4rem 1.6rem',
            boxSizing: 'border-box',
            borderRadius: '12px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.4)',
            border: '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 40%, transparent)',
          }}
        >
          <ModalHeader
            icon={<TrashIcon size={18} />}
            iconVariant="danger"
            title={t('confirm.deleteUserTitle', 'Delete User Account and Data')}
            titleId="delete-user-confirm-title"
            titleI18n="confirm.deleteUserTitle"
            subtitle={t(
              'confirm.deleteUserWarning',
              'This action is permanent and cannot be undone. All notes, documents, and cloud synchronization data will be permanently destroyed.',
            )}
            subtitleI18n="confirm.deleteUserWarning"
            onClose={() => window.closeModal?.('modal-delete-user-confirm')}
          />

          <ModalAlertBanner variant="danger" style={{ flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserCloudNotice">
                {t(
                  'confirm.deleteUserCloudNotice',
                  'Your cloud account and remote database records will be deleted immediately.',
                )}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserLocalNotice">
                {t(
                  'confirm.deleteUserLocalNotice',
                  'All local IndexedDB stores, cached files, and preferences will be wiped completely.',
                )}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text)' }}>
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserEmailNotice">
                {t(
                  'confirm.deleteUserEmailNotice',
                  'Your email sign-in link and authentication credentials will be completely severed and removed from Firebase.',
                )}
              </span>
            </div>
          </ModalAlertBanner>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
            <label
              htmlFor="delete-user-confirm-input"
              style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)' }}
              data-i18n="confirm.deleteUserTypePrompt"
            >
              {t('confirm.deleteUserTypePrompt', 'To confirm, type DELETE in the box below:')}
            </label>
            <input
              id="delete-user-confirm-input"
              name="delete-user-confirm-input"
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
              onInput={(e) => window.onDeleteUserConfirmInputChange?.(e.currentTarget.value)}
            />
          </div>

          <div className="modal-actions sc-modal-actions-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.closeModal?.('modal-delete-user-confirm')}
              data-i18n="common.cancel"
              data-i18n-title="common.cancelTooltip"
              title={t('common.cancelTooltip', 'Cancel')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              ref={initDisabled}
              className="btn btn-danger"
              id="btn-confirm-delete-user"
              onClick={() => window.confirmDeleteUserAndDataUI?.()}
              data-i18n="confirm.deleteUserConfirmBtn"
              data-i18n-title="confirm.deleteUserConfirmTooltip"
              title={t(
                'confirm.deleteUserConfirmTooltip',
                'Confirm permanent deletion of account and all data',
              )}
            >
              {t('confirm.deleteUserConfirmBtn', 'Permanently Delete User & All Data')}
            </button>
          </div>
        </div>
      </PortalSlot>
    </>
  );
}
