import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import {
  RefreshIcon,
} from '../../ui/Icons';
import { ModalCloseButton, PasswordField } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Cloud Sync Password Rotation Modal * */
export function CloudPasswordRotateModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-cloud-sync-password-rotate"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '480px',
          width: '90%',
          borderRadius: '12px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
      <form
        id="form-cloud-sync-rotate"
        onSubmit={(e) => {
          e.preventDefault();
          window.submitCloudSyncPasswordRotate?.();
        }}
        style={{ margin: 0 }}
      >
        {/* Hidden username input for browser password managers and autofill support */}
        <input
          id="sync-rotate-username"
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
              <RefreshIcon size={18} />
            </span>
            <span data-i18n="sync.rotatePasswordTitle">
              {t('sync.rotatePasswordTitle', 'Change Master Passphrase')}
            </span>
          </h2>
          <ModalCloseButton onClick={() => window.closeModal?.('modal-cloud-sync-password-rotate')} />
        </div>
        <p
          style={{
            margin: '0.2rem 0 1rem 0',
            fontSize: '0.88rem',
            color: 'var(--text-muted)',
            lineHeight: 1.5,
          }}
          data-i18n="sync.rotatePasswordDesc"
        >
          {t(
            'sync.rotatePasswordDesc',
            'This will re-encrypt all notes in your vault with a new cryptographic key.',
          )}
        </p>
        <div className="form-field" style={{ marginBottom: '10px' }}>
          <label htmlFor="sync-rotate-current-pass" data-i18n="sync.currentPasswordLabel">
            {t('sync.currentPasswordLabel', 'Current Passphrase')}
          </label>
          <PasswordField
            id="sync-rotate-current-pass"
            name="current-password"
            autoComplete="current-password"
            placeholder={t('sync.currentPasswordTooltip', 'Current passphrase...')}
            title={t('sync.currentPasswordTooltip', 'Enter your current passphrase')}
            i18nTitle="sync.currentPasswordTooltip"
            toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
          />
        </div>
        <div className="form-field" style={{ marginBottom: '10px' }}>
          <label htmlFor="sync-rotate-new-pass" data-i18n="sync.newPasswordLabel">
            {t('sync.newPasswordLabel', 'New Passphrase')}
          </label>
          <PasswordField
            id="sync-rotate-new-pass"
            name="new-password"
            autoComplete="new-password"
            placeholder={t('sync.newPasswordTooltip', 'New strong passphrase...')}
            minLength={10}
            required
            title={t('sync.newPasswordTooltip', 'Enter your new master passphrase')}
            i18nTitle="sync.newPasswordTooltip"
            toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
          />
        </div>
        <div className="form-field" style={{ marginBottom: '12px' }}>
          <label htmlFor="sync-rotate-confirm-pass" data-i18n="sync.confirmPasswordLabel">
            {t('sync.confirmPasswordLabel', 'Confirm New Passphrase')}
          </label>
          <PasswordField
            id="sync-rotate-confirm-pass"
            name="confirm-password"
            autoComplete="new-password"
            placeholder={t('sync.confirmPasswordTooltip', 'Repeat new passphrase...')}
            minLength={10}
            required
            title={t('sync.confirmPasswordTooltip', 'Repeat your new passphrase')}
            i18nTitle="sync.confirmPasswordTooltip"
            toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
          />
          <span
            id="sync-rotate-error"
            ref={initHiddenDisplay}
            style={{
              color: 'var(--color-high, #ef4444)',
              fontSize: '0.8rem',
              marginTop: '4px',
            }}
          />
        </div>
        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.closeModal?.('modal-cloud-sync-password-rotate')}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Close dialog without changing passphrase')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            data-i18n="sync.changePasswordBtn"
            data-i18n-title="sync.changePasswordBtnTooltip"
            title={t(
              'sync.changePasswordBtnTooltip',
              'Re-encrypt entire vault with your new passphrase',
            )}
          >
            {t('sync.changePasswordBtn', 'Change & Re-encrypt')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
