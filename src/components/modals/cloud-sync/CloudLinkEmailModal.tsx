import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  MailIcon,
} from '../../ui/Icons';
import { ModalHeader, PasswordField } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Link Email & Password Modal * */
export function CloudLinkEmailModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-cloud-link-email"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '440px',
          width: '90%',
          borderRadius: '12px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
      <ModalHeader
        alignCenter
        style={{ marginBottom: '12px' }}
        icon={<MailIcon size={18} />}
        iconStyle={{ background: 'rgba(168,85,247,0.15)', color: '#a855f7' }}
        title={t('sync.linkEmailModalTitle', 'Link Email & Password')}
        titleI18n="sync.linkEmailModalTitle"
        onClose={() => window.closeModal?.('modal-cloud-link-email')}
      />

      <p
        style={{
          margin: '0.2rem 0 0.8rem 0',
          fontSize: '0.85rem',
          color: 'var(--text-muted)',
          lineHeight: 1.45,
        }}
        data-i18n="sync.linkEmailModalDesc"
      >
        {t(
          'sync.linkEmailModalDesc',
          'Add an email address and password to your existing cloud vault. You will be able to authenticate on other devices using these credentials in addition to your passphrase.',
        )}
      </p>

      <form
        id="form-cloud-link-email"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          window.submitLinkEmailUI?.();
        }}
        style={{ margin: 0 }}
      >
        <div className="form-field" style={{ marginBottom: '10px' }}>
          <label
            htmlFor="link-email-input"
            data-i18n="sync.emailLabel"
            style={{ fontSize: '0.85rem', fontWeight: 600 }}
          >
            {t('sync.emailLabel', 'Email Address')}
          </label>
          <input
            id="link-email-input"
            name="link-email"
            type="email"
            autoComplete="username"
            placeholder={t('sync.emailPlaceholder', 'you@example.com')}
            className="prefs-input"
            style={{ width: '100%' }}
            title={t('sync.emailTooltip', 'Email address to link to this account')}
            data-i18n-title="sync.emailTooltip"
            data-i18n-placeholder="sync.emailPlaceholder"
          />
        </div>
        <div className="form-field" style={{ marginBottom: '16px' }}>
          <label
            htmlFor="link-password-input"
            data-i18n="sync.accountPasswordLabel"
            style={{ fontSize: '0.85rem', fontWeight: 600 }}
          >
            {t('sync.accountPasswordLabel', 'Account Password')}
          </label>
          <PasswordField
            id="link-password-input"
            name="link-password"
            autoComplete="new-password"
            placeholder={t('sync.accountPasswordPlaceholder', 'Minimum 6 characters')}
            title={t('sync.accountPasswordTooltip', 'Account password (minimum 6 characters)')}
            i18nTitle="sync.accountPasswordTooltip"
            toggleTitle={t('common.togglePasswordVisibility', 'Toggle password visibility')}
          />
        </div>
        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.closeModal?.('modal-cloud-link-email')}
            title={t('common.cancelTooltip', 'Cancel')}
            data-i18n-title="common.cancelTooltip"
            data-i18n="common.cancel"
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            id="btn-submit-link-email"
            title={t(
              'sync.linkEmailBtnTooltip',
              'Link this email and password to your vault',
            )}
            data-i18n-title="sync.linkEmailBtnTooltip"
            data-i18n="sync.linkEmailBtn"
          >
            {t('sync.linkEmailBtn', 'Link Email')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
