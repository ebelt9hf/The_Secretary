import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import { RefreshIcon } from '../../ui/Icons';
import { PasswordField } from '../../ui/ModalPrimitives';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import { closeAppModal } from '../../../store/modalStore';

/** Cloud Sync Password Rotation Modal * */
export function CloudPasswordRotateModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <FormModal
      slotId="modal-cloud-sync-password-rotate"
      width={480}
      header={{
        alignCenter: true,
        style: { marginBottom: '12px' },
        icon: <RefreshIcon size={18} />,
        title: t('sync.rotatePasswordTitle', 'Change Master Passphrase'),
        titleI18n: 'sync.rotatePasswordTitle',
        onClose: () => closeAppModal('modal-cloud-sync-password-rotate'),
      }}
      description={t(
        'sync.rotatePasswordDesc',
        'Your vault will then open only with the new passphrase. Your other devices will ask for it and need the current version of Secretary. The data itself is not encrypted again.',
      )}
      descriptionI18n="sync.rotatePasswordDesc"
      descriptionStyle={{ margin: '0.2rem 0 1rem 0', fontSize: '0.88rem', lineHeight: 1.5 }}
      formId="form-cloud-sync-rotate"
      onSubmit={() => window.submitCloudSyncPasswordRotate?.()}
      actions={
        <>
          <DialogButton
            labelKey="common.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Close dialog without changing passphrase"
            onClick={() => closeAppModal('modal-cloud-sync-password-rotate')}
          />
          <DialogButton
            variant="primary"
            type="submit"
            id="btn-sync-rotate-submit"
            labelKey="sync.changePasswordBtn"
            label="Change Passphrase"
            tooltipKey="sync.changePasswordBtnTooltip"
            tooltip="Change the passphrase of your vault"
          />
        </>
      }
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
    </FormModal>
  );
}
