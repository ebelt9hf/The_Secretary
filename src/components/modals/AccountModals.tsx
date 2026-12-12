import React, { useCallback } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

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

  const initDisabled = useCallback((el: HTMLButtonElement | null) => {
    if (el && !el.dataset.reactDisabledInit) {
      el.dataset.reactDisabledInit = '1';
      el.disabled = true;
    }
  }, []);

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
                id="cloud-exit-title"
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--accent, #3b82f6) 15%, transparent)',
                    color: 'var(--accent, #3b82f6)',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                  </svg>
                </span>
                <span data-i18n="confirm.cloudExitTitle">
                  {t('confirm.cloudExitTitle', 'Close Secretary (Cloud Mode)')}
                </span>
              </h2>
              <p
                style={{
                  margin: '6px 0 0 0',
                  fontSize: '0.88rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                }}
                data-i18n="confirm.cloudExitSubtitle"
              >
                {t(
                  'confirm.cloudExitSubtitle',
                  'All changes will be securely synchronized to your cloud vault. Choose how to handle local working copies on this device:',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={handleCloseExit}
              title={t('confirm.closeAppCancelTooltip', 'Cancel and stay in Secretary')}
              data-i18n-title="confirm.closeAppCancelTooltip"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  color: 'var(--text)',
                  marginBottom: '2px',
                }}
                data-i18n="confirm.cloudExitKeepOptionTitle"
              >
                {t('confirm.cloudExitKeepOptionTitle', 'Keep Local Working Copies (Fast Startup)')}
              </div>
              <div
                style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.4 }}
                data-i18n="confirm.cloudExitKeepOptionDesc"
              >
                {t(
                  'confirm.cloudExitKeepOptionDesc',
                  'Leaves local cache in IndexedDB on this private computer for instant offline access and rapid search next time you launch.',
                )}
              </div>
            </div>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--card-bg-alt)',
                border:
                  '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 30%, transparent)',
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  color: 'var(--color-danger, #ef4444)',
                  marginBottom: '2px',
                }}
                data-i18n="confirm.cloudExitPurgeOptionTitle"
              >
                {t(
                  'confirm.cloudExitPurgeOptionTitle',
                  'Delete Local Copies (Shared & Work Computers)',
                )}
              </div>
              <div
                style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.4 }}
                data-i18n="confirm.cloudExitPurgeOptionDesc"
              >
                {t(
                  'confirm.cloudExitPurgeOptionDesc',
                  'Flushes all writes to Firebase, wipes local IndexedDB and memory cache, and locks vault. Zero traces left on this device.',
                )}
              </div>
            </div>
          </div>

          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '8px',
              marginTop: '6px',
              flexWrap: 'wrap',
            }}
          >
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2
                id="logoff-local-warning-title"
                style={{
                  margin: 0,
                  fontSize: '1.2rem',
                  fontWeight: 700,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#ef4444',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </span>
                <span data-i18n="confirm.logOffNotPossibleTitle">
                  {t('confirm.logOffNotPossibleTitle', 'Log Off Not Possible')}
                </span>
              </h2>
              <p
                style={{
                  margin: '8px 0 0 0',
                  fontSize: '0.88rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                }}
                data-i18n="confirm.logOffNotPossibleMessage"
              >
                {t(
                  'confirm.logOffNotPossibleMessage',
                  "Logging off is not possible because your workspace data is saved locally on this machine. Local storage operates directly on your computer's disk without a cloud session.",
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-logoff-local-warning')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}
          >
            <span
              style={{
                color: '#f59e0b',
                display: 'inline-flex',
                alignItems: 'center',
                marginTop: '2px',
              }}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <span
              style={{ fontSize: '0.8rem', color: 'var(--text)', lineHeight: 1.45 }}
              data-i18n="sync.localEnvMachineWarning"
            >
              {t(
                'sync.localEnvMachineWarning',
                'The local environment should only be used on machines that you know and trust.',
              )}
            </span>
          </div>

          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '8px',
              marginTop: '4px',
              flexWrap: 'wrap',
            }}
          >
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2
                id="logoff-confirm-title"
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#ef4444',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                </span>
                <span data-i18n="confirm.logOffModalTitle">
                  {t('confirm.logOffModalTitle', 'Log Off')}
                </span>
              </h2>
              <p
                style={{
                  margin: '6px 0 0 0',
                  fontSize: '0.88rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                }}
                data-i18n="confirm.logOffModalDesc"
              >
                {t(
                  'confirm.logOffModalDesc',
                  'Choose how you want to log off from this device:',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-logoff-confirm')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              id="logoff-keep-cache-card"
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: '0.86rem',
                  color: 'var(--text)',
                  marginBottom: '2px',
                }}
                data-i18n="confirm.cloudExitKeepOptionTitle"
              >
                {t('confirm.cloudExitKeepOptionTitle', 'Keep Local Working Copies (Fast Startup)')}
              </div>
              <div
                style={{ fontSize: '0.79rem', color: 'var(--text-muted)', lineHeight: 1.4 }}
                data-i18n="confirm.logOffKeepCacheTooltip"
              >
                {t(
                  'confirm.logOffKeepCacheTooltip',
                  'Sign out from cloud session while keeping local offline cache on this device.',
                )}
              </div>
            </div>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--card-bg-alt)',
                border:
                  '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 30%, transparent)',
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: '0.86rem',
                  color: 'var(--color-danger, #ef4444)',
                  marginBottom: '2px',
                }}
                data-i18n="confirm.logOffWipeLocalBtn"
              >
                {t('confirm.logOffWipeLocalBtn', 'Log Off & Delete Local Data')}
              </div>
              <div
                style={{ fontSize: '0.79rem', color: 'var(--text-muted)', lineHeight: 1.4 }}
                data-i18n="confirm.logOffWipeLocalTooltip"
              >
                {t(
                  'confirm.logOffWipeLocalTooltip',
                  'Sign out, wipe local IndexedDB, clear stored credentials, and reset this device.',
                )}
              </div>
            </div>
          </div>

          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '8px',
              marginTop: '6px',
              flexWrap: 'wrap',
            }}
          >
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2
                id="delete-user-confirm-title"
                style={{
                  margin: 0,
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: 'var(--color-danger, #ef4444)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#ef4444',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                </span>
                <span data-i18n="confirm.deleteUserTitle">
                  {t('confirm.deleteUserTitle', 'Delete User Account and Data')}
                </span>
              </h2>
              <p
                style={{
                  margin: '6px 0 0 0',
                  fontSize: '0.88rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                }}
                data-i18n="confirm.deleteUserWarning"
              >
                {t(
                  'confirm.deleteUserWarning',
                  'This action is permanent and cannot be undone. All notes, documents, and cloud synchronization data will be permanently destroyed.',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-delete-user-confirm')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
            }}
          >
            <div
              style={{
                fontSize: '0.8rem',
                color: 'var(--text)',
                lineHeight: 1.45,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px',
              }}
            >
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserCloudNotice">
                {t(
                  'confirm.deleteUserCloudNotice',
                  'Your cloud account and remote database records will be deleted immediately.',
                )}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.8rem',
                color: 'var(--text)',
                lineHeight: 1.45,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px',
              }}
            >
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserLocalNotice">
                {t(
                  'confirm.deleteUserLocalNotice',
                  'All local IndexedDB stores, cached files, and preferences will be wiped completely.',
                )}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.8rem',
                color: 'var(--text)',
                lineHeight: 1.45,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px',
              }}
            >
              <span style={{ color: '#ef4444', fontWeight: 700 }}>•</span>
              <span data-i18n="confirm.deleteUserEmailNotice">
                {t(
                  'confirm.deleteUserEmailNotice',
                  'Your email sign-in link and authentication credentials will be completely severed and removed from Firebase.',
                )}
              </span>
            </div>
          </div>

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

          <div
            className="modal-actions"
            style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}
          >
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
