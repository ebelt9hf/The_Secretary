import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { RefreshIcon } from '../../ui/Icons';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import { getCloudDialogElementRef, useCloudSyncDialog } from '../../../store/cloudSyncDialogsStore';
import { closeAppModal } from '../../../store/modalStore';
import { SecretField, useSecretField, VaultUsernameField } from './SecretField';

/** Cloud Sync Password Rotation Modal * */
export function CloudPasswordRotateModal(): React.ReactElement {
  const { t } = useI18n();
  const dialog = useCloudSyncDialog('rotate');
  const current = useSecretField(dialog.closeCount);
  const next = useSecretField(dialog.closeCount);
  const confirmed = useSecretField(dialog.closeCount);
  const [isNewKey, setIsNewKey] = React.useState(true);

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
        'Your vault will then open only with the new passphrase. Your other devices will ask for it and need the current version of Secretary.',
      )}
      descriptionI18n="sync.rotatePasswordDesc"
      descriptionStyle={{ margin: '0.2rem 0 1rem 0', fontSize: 'var(--font-size-ui)', lineHeight: 1.5 }}
      formId="form-cloud-sync-rotate"
      onSubmit={() =>
        window.submitCloudSyncPasswordRotate?.({
          currentPassphrase: current.value,
          newPassphrase: next.value,
          confirmedPassphrase: confirmed.value,
          isNewKey,
        })
      }
      actions={
        <>
          <DialogButton
            labelKey="common.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Close dialog without changing passphrase"
            onClick={() => closeAppModal('modal-cloud-sync-password-rotate')}
          />
          <button
            type="submit"
            id="btn-sync-rotate-submit"
            className="btn btn-primary"
            disabled={dialog.isBusy}
            title={t('sync.changePasswordBtnTooltip', 'Change the passphrase of your vault')}
            data-i18n="sync.changePasswordBtn"
            data-i18n-title="sync.changePasswordBtnTooltip"
          >
            {t('sync.changePasswordBtn', 'Change Passphrase')}
          </button>
        </>
      }
    >
      <VaultUsernameField id="sync-rotate-username" username={dialog.username} />
      <div className="form-field" style={{ marginBottom: '10px' }}>
        <label htmlFor="sync-rotate-current-pass" data-i18n="sync.currentPasswordLabel">
          {t('sync.currentPasswordLabel', 'Current Passphrase')}
        </label>
        <SecretField
          field={current}
          id="sync-rotate-current-pass"
          name="current-password"
          inputRef={getCloudDialogElementRef('sync-rotate-current-pass')}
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
        <SecretField
          field={next}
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
        <SecretField
          field={confirmed}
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
          style={{
            display: dialog.error ? 'block' : 'none',
            color: 'var(--color-high, #ef4444)',
            fontSize: 'var(--font-size-small)',
            marginTop: '4px',
          }}
        >
          {dialog.error}
        </span>
      </div>
      <div style={{ marginBottom: '12px' }}>
        <label
          htmlFor="sync-rotate-new-key"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'pointer',
            fontSize: 'var(--font-size-ui)',
          }}
        >
          <input
            type="checkbox"
            id="sync-rotate-new-key"
            name="new-key"
            checked={isNewKey}
            aria-describedby="sync-rotate-new-key-hint"
            onChange={(e) => setIsNewKey(e.target.checked)}
          />
          <span data-i18n="sync.newKeyLabel">{t('sync.newKeyLabel', 'Encrypt all data again with a new key')}</span>
        </label>
        <p
          id="sync-rotate-new-key-hint"
          data-i18n="sync.newKeyHint"
          style={{ margin: '4px 0 0 24px', fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', lineHeight: 1.5 }}
        >
          {t(
            'sync.newKeyHint',
            'Recommended if someone may know the old passphrase. It runs in the background, and first needs the current version of Secretary on all your devices.',
          )}
        </p>
      </div>
    </FormModal>
  );
}
