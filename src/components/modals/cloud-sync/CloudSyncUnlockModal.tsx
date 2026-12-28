import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { LockIcon } from '../../ui/Icons';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';
import {
  getCloudDialogElementRef,
  updateCloudSyncDialog,
  useCloudSyncDialog,
} from '../../../store/cloudSyncDialogsStore';
import { RememberPassphraseCheckbox, SecretField, useSecretField, VaultUsernameField } from './SecretField';

/** Cloud Sync Unlock Modal * */
export function CloudSyncUnlockModal(): React.ReactElement {
  const { t } = useI18n();
  const dialog = useCloudSyncDialog('unlock');
  const passphrase = useSecretField(dialog.closeCount);
  const unlock = (isRemembered: boolean) =>
    window.submitCloudSyncUnlock?.({ passphrase: passphrase.value, isRemembered });

  return (
    <FormModal
      slotId="modal-cloud-sync-unlock"
      header={{
        alignCenter: true,
        style: { marginBottom: '12px' },
        icon: <LockIcon size={18} />,
        title: t('sync.unlockTitle', 'Unlock Encrypted Vault'),
        titleI18n: 'sync.unlockTitle',
        onClose: () => window.cancelCloudSyncUnlock?.(),
        closeTitle: t(
          'sync.switchWorkspaceTooltip',
          'Exit this locked vault and choose another workspace or local folder',
        ),
        closeI18nTitle: 'sync.switchWorkspaceTooltip',
      }}
      description={t(
        'sync.unlockDesc',
        'Please enter your master passphrase to unlock and synchronize your encrypted notes.',
      )}
      descriptionI18n="sync.unlockDesc"
      descriptionStyle={{ margin: '0.2rem 0 1rem 0', fontSize: 'var(--font-size-ui)', lineHeight: 1.5 }}
      formId="form-cloud-sync-unlock"
      onSubmit={() => unlock(dialog.isRemembered)}
      actions={
        <>
          <DialogButton
            id="btn-sync-unlock-cancel"
            labelKey="sync.switchWorkspaceBtn"
            label="Switch Workspace"
            tooltipKey="sync.switchWorkspaceTooltip"
            tooltip="Exit this locked vault and choose another workspace or local folder"
            onClick={() => window.cancelCloudSyncUnlock?.()}
          />
          <DialogButton
            id="btn-sync-unlock-save"
            labelKey="sync.saveAndUnlockBtn"
            label="Save & Unlock"
            tooltipKey="sync.saveAndUnlockTooltip"
            tooltip="Unlock and remember passphrase on this device"
            onClick={() => unlock(true)}
            style={dialog.isPassphraseStorageAvailable ? undefined : { display: 'none' }}
          />
          <DialogButton
            variant="primary"
            type="submit"
            id="btn-sync-unlock-submit"
            labelKey="sync.unlockBtn"
            label="Unlock Vault"
            tooltipKey="sync.unlockBtnTooltip"
            tooltip="Unlock your encrypted vault and sync notes"
          />
        </>
      }
    >
      <VaultUsernameField id="sync-unlock-username" username={dialog.username} />
      <div className="form-field" style={{ marginBottom: '14px' }}>
        <label htmlFor="sync-unlock-passphrase" data-i18n="sync.masterPasswordLabel">
          {t('sync.masterPasswordLabel', 'Master Passphrase')}
        </label>
        <SecretField
          field={passphrase}
          id="sync-unlock-passphrase"
          name="password"
          inputRef={getCloudDialogElementRef('sync-unlock-passphrase')}
          autoComplete="current-password"
          placeholder={t('sync.passphrasePlaceholder', 'Enter passphrase...')}
          title={t('sync.passphrasePlaceholder', 'Enter your master passphrase to decrypt notes')}
          i18nTitle="sync.passphrasePlaceholder"
          i18nPlaceholder="sync.passphrasePlaceholder"
          toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
        />
        <span
          id="sync-unlock-error"
          style={{
            display: dialog.error ? 'block' : 'none',
            color: 'var(--color-high, #ef4444)',
            fontSize: 'var(--font-size-small)',
            marginTop: '4px',
          }}
        >
          {dialog.error}
        </span>
        <RememberPassphraseCheckbox
          id="sync-unlock-remember-pass"
          isRemembered={dialog.isRemembered}
          isAvailable={dialog.isPassphraseStorageAvailable}
          onChange={(isRemembered) => updateCloudSyncDialog('unlock', { isRemembered })}
          size="16px"
          labelStyle={{ fontSize: 'var(--font-size-small)', marginTop: '10px' }}
        />
      </div>
    </FormModal>
  );
}
