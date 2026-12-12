import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import {
  LockIcon,
} from '../../ui/Icons';
import { ModalCloseButton, PasswordField } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Cloud Sync Unlock Modal * */
export function CloudSyncUnlockModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-cloud-sync-unlock"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '440px',
          width: '90%',
          borderRadius: '12px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
      <form
        id="form-cloud-sync-unlock"
        onSubmit={(e) => {
          e.preventDefault();
          window.submitCloudSyncUnlock?.();
        }}
        style={{ margin: 0 }}
      >
        {/* Hidden username input for browser password managers and autofill support */}
        <input
          id="sync-unlock-username"
          name="username"
          type="text"
          autoComplete="username"
          defaultValue="Secretary Vault"
          style={{
            position: 'absolute',
            width: '1px',
            height: '1px',
            padding: 0,
            margin: '-1px',
            overflow: 'hidden',
            clip: 'rect(0,0,0,0)',
            border: 0,
          }}
          tabIndex={-1}
          aria-hidden="true"
        />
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
            <span className="sc-modal-icon-badge">
              <LockIcon size={18} />
            </span>
            <span data-i18n="sync.unlockTitle">
              {t('sync.unlockTitle', 'Unlock Encrypted Vault')}
            </span>
          </h2>
          <ModalCloseButton
            onClick={() => window.cancelCloudSyncUnlock?.()}
            title={t(
              'sync.switchWorkspaceTooltip',
              'Exit this locked vault and choose another workspace or local folder',
            )}
            i18nTitle="sync.switchWorkspaceTooltip"
          />
        </div>
        <p
          style={{
            margin: '0.2rem 0 1rem 0',
            fontSize: '0.88rem',
            color: 'var(--text-muted)',
            lineHeight: 1.5,
          }}
          data-i18n="sync.unlockDesc"
        >
          {t(
            'sync.unlockDesc',
            'Please enter your master passphrase to unlock and synchronize your encrypted notes.',
          )}
        </p>
        <div className="form-field" style={{ marginBottom: '14px' }}>
          <label htmlFor="sync-unlock-passphrase" data-i18n="sync.masterPasswordLabel">
            {t('sync.masterPasswordLabel', 'Master Passphrase')}
          </label>
          <PasswordField
            id="sync-unlock-passphrase"
            name="password"
            autoComplete="current-password"
            placeholder={t('sync.passphrasePlaceholder', 'Enter passphrase...')}
            title={t('sync.passphrasePlaceholder', 'Enter your master passphrase to decrypt notes')}
            i18nTitle="sync.passphrasePlaceholder"
            i18nPlaceholder="sync.passphrasePlaceholder"
            toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
          />
          <span
            id="sync-unlock-error"
            ref={initHiddenDisplay}
            style={{
              color: 'var(--color-high, #ef4444)',
              fontSize: '0.8rem',
              marginTop: '4px',
            }}
          />
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              fontSize: '0.83rem',
              fontWeight: 'normal',
              textTransform: 'none',
              color: 'var(--text)',
              marginTop: '10px',
            }}
            title={t(
              'sync.rememberPassphraseTooltip',
              'Save passphrase locally to automatically unlock vault on startup',
            )}
            data-i18n-title="sync.rememberPassphraseTooltip"
          >
            <input
              id="sync-unlock-remember-pass"
              name="sync-unlock-remember-pass"
              type="checkbox"
              style={{
                width: '16px',
                height: '16px',
                margin: 0,
                flexShrink: 0,
                accentColor: 'var(--accent)',
              }}
              title={t(
                'sync.rememberPassphraseTooltip',
                'Save passphrase locally to automatically unlock vault on startup',
              )}
            />
            <span data-i18n="sync.rememberPassphraseLabel">
              {t('sync.rememberPassphraseLabel', 'Remember passphrase on this device')}
            </span>
          </label>
        </div>
        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-sync-unlock-cancel"
            onClick={() => window.cancelCloudSyncUnlock?.()}
            data-i18n="sync.switchWorkspaceBtn"
            data-i18n-title="sync.switchWorkspaceTooltip"
            title={t(
              'sync.switchWorkspaceTooltip',
              'Exit this locked vault and choose another workspace or local folder',
            )}
          >
            {t('sync.switchWorkspaceBtn', 'Switch Workspace')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-sync-unlock-save"
            onClick={() => window.submitCloudSyncUnlock?.(true)}
            data-i18n="sync.saveAndUnlockBtn"
            data-i18n-title="sync.saveAndUnlockTooltip"
            title={t(
              'sync.saveAndUnlockTooltip',
              'Unlock and remember passphrase on this device',
            )}
          >
            {t('sync.saveAndUnlockBtn', 'Save & Unlock')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            id="btn-sync-unlock-submit"
            data-i18n="sync.unlockBtn"
            data-i18n-title="sync.unlockBtnTooltip"
            title={t('sync.unlockBtnTooltip', 'Unlock your encrypted vault and sync notes')}
          >
            {t('sync.unlockBtn', 'Unlock Vault')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
