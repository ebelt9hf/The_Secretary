import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { MailIcon } from '../../ui/Icons';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import { updateCloudSyncDialog, useCloudSyncDialog } from '../../../store/cloudSyncDialogsStore';
import { closeAppModal } from '../../../store/modalStore';
import { SecretField, useSecretField } from './SecretField';

/** Link Email & Password Modal * */
export function CloudLinkEmailModal(): React.ReactElement {
  const { t } = useI18n();
  const { email, closeCount } = useCloudSyncDialog('linkEmail');
  const password = useSecretField(closeCount);

  return (
    <FormModal
      slotId="modal-cloud-link-email"
      header={{
        alignCenter: true,
        style: { marginBottom: '12px' },
        icon: <MailIcon size={18} />,
        iconStyle: { background: 'rgba(168,85,247,0.15)', color: '#a855f7' },
        title: t('sync.linkEmailModalTitle', 'Link Email & Password'),
        titleI18n: 'sync.linkEmailModalTitle',
        onClose: () => closeAppModal('modal-cloud-link-email'),
      }}
      description={t(
        'sync.linkEmailModalDesc',
        'Add an email address and password to your existing cloud vault. You will be able to authenticate on other devices using these credentials in addition to your passphrase.',
      )}
      descriptionI18n="sync.linkEmailModalDesc"
      formId="form-cloud-link-email"
      onSubmit={() => window.submitLinkEmailUI?.({ email, password: password.value })}
      actions={
        <>
          <DialogButton
            labelKey="common.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Cancel"
            onClick={() => closeAppModal('modal-cloud-link-email')}
          />
          <DialogButton
            variant="primary"
            type="submit"
            id="btn-submit-link-email"
            labelKey="sync.linkEmailBtn"
            label="Link Email"
            tooltipKey="sync.linkEmailBtnTooltip"
            tooltip="Link this email and password to your vault"
          />
        </>
      }
    >
      <div className="form-field" style={{ marginBottom: '10px' }}>
        <label
          htmlFor="link-email-input"
          data-i18n="sync.emailLabel"
          style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600 }}
        >
          {t('sync.emailLabel', 'Email Address')}
        </label>
        <input
          id="link-email-input"
          name="link-email"
          type="email"
          value={email}
          onChange={(e) => updateCloudSyncDialog('linkEmail', { email: e.target.value })}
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
          style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600 }}
        >
          {t('sync.accountPasswordLabel', 'Account Password')}
        </label>
        <SecretField
          field={password}
          id="link-password-input"
          name="link-password"
          autoComplete="new-password"
          placeholder={t('sync.accountPasswordPlaceholder', 'Minimum 6 characters')}
          title={t('sync.accountPasswordTooltip', 'Account password (minimum 6 characters)')}
          i18nTitle="sync.accountPasswordTooltip"
          toggleTitle={t('common.togglePasswordVisibility', 'Toggle password visibility')}
        />
      </div>
    </FormModal>
  );
}
