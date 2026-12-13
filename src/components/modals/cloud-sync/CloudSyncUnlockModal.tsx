import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import { LockIcon } from '../../ui/Icons';
import { PasswordField } from '../../ui/ModalPrimitives';
import { DialogButton } from '../../ui/ConfirmModal';
import { FormModal } from '../../ui/FormModal';

/** Cloud Sync Unlock Modal * */
export function CloudSyncUnlockModal(): React.ReactElement {
  const { t } = useI18n();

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
      descriptionStyle={{ margin: '0.2rem 0 1rem 0', fontSize: '0.88rem', lineHeight: 1.5 }}
      formId="form-cloud-sync-unlock"
      onSubmit={() => window.submitCloudSyncUnlock?.()}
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
            onClick={() => window.submitCloudSyncUnlock?.(true)}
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
    </FormModal>
  );
}
