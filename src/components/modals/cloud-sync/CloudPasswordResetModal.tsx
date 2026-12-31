import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { LockIcon } from '../../ui/Icons';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import { updateCloudSyncDialog, useCloudSyncDialog } from '../../../store/cloudSyncDialogsStore';
import { closeAppModal } from '../../../store/modalStore';

/** Cloud Password Reset Modal * */
export function CloudPasswordResetModal(): React.ReactElement {
  const { t } = useI18n();
  const { email, message } = useCloudSyncDialog('passwordReset');

  return (
    <FormModal
      slotId="modal-cloud-password-reset"
      header={{
        alignCenter: true,
        style: { marginBottom: '12px' },
        icon: <LockIcon size={18} />,
        title: t('sync.resetPasswordModalTitle', 'Reset Cloud Account Password'),
        titleI18n: 'sync.resetPasswordModalTitle',
        titleStyle: { margin: 0 },
        onClose: () => closeAppModal('modal-cloud-password-reset'),
      }}
      description={t(
        'sync.resetPasswordModalDesc',
        'Enter your account email address and we will send you a password reset link.',
      )}
      descriptionI18n="sync.resetPasswordModalDesc"
      formId="form-cloud-password-reset"
      onSubmit={() => window.submitPasswordResetUI?.({ email })}
      actions={
        <>
          <DialogButton
            labelKey="common.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Cancel"
            onClick={() => closeAppModal('modal-cloud-password-reset')}
          />
          <DialogButton
            variant="primary"
            type="submit"
            id="btn-submit-password-reset"
            labelKey="sync.sendResetLinkBtn"
            label="Send Reset Link"
            tooltipKey="sync.sendResetLinkBtnTooltip"
            tooltip="Send password reset email to the address above"
          />
        </>
      }
    >
      <div className="form-field" style={{ marginBottom: '12px' }}>
        <label htmlFor="sync-reset-password-email" data-i18n="sync.emailLabel">
          {t('sync.emailLabel', 'Email Address')}
        </label>
        <input
          id="sync-reset-password-email"
          name="reset-email"
          type="email"
          value={email}
          onChange={(e) => updateCloudSyncDialog('passwordReset', { email: e.target.value })}
          autoComplete="email"
          placeholder={t('sync.emailPlaceholder', 'you@example.com')}
          className="prefs-input"
          style={{ width: '100%' }}
          required
          title={t('sync.emailTooltip', 'Enter your account email address')}
          data-i18n-title="sync.emailTooltip"
          data-i18n-placeholder="sync.emailPlaceholder"
        />
      </div>
      <div
        id="sync-reset-password-msg"
        style={{
          display: message ? 'block' : 'none',
          background: message?.isError ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)',
          color: message?.isError ? '#ef4444' : 'var(--color-success-text)',
          fontSize: 'var(--font-size-small)',
          padding: '8px 10px',
          borderRadius: 'var(--radius-sm)',
          marginBottom: '12px',
        }}
      >
        {message?.text}
      </div>
    </FormModal>
  );
}
