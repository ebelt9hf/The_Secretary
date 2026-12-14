import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import { LockIcon } from '../../ui/Icons';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import { closeAppModal } from '../../../store/modalStore';

/** Cloud Password Reset Modal * */
export function CloudPasswordResetModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <FormModal
      slotId="modal-cloud-password-reset"
      header={{
        alignCenter: true,
        style: { marginBottom: '12px' },
        icon: <LockIcon size={18} />,
        title: t('sync.resetPasswordModalTitle', 'Reset Cloud Account Password'),
        titleI18n: 'sync.resetPasswordModalTitle',
        onClose: () => closeAppModal('modal-cloud-password-reset'),
      }}
      description={t(
        'sync.resetPasswordModalDesc',
        'Enter your account email address and we will send you a password reset link.',
      )}
      descriptionI18n="sync.resetPasswordModalDesc"
      formId="form-cloud-password-reset"
      onSubmit={() => window.submitPasswordResetUI?.()}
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
        ref={initHiddenDisplay}
        style={{
          fontSize: '0.8rem',
          padding: '8px 10px',
          borderRadius: '6px',
          marginBottom: '12px',
        }}
      />
    </FormModal>
  );
}
