import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay } from '../../ui/imperativeRefs';
import {
  LockIcon,
} from '../../ui/Icons';
import { ModalCloseButton } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Cloud Password Reset Modal * */
export function CloudPasswordResetModal(): React.ReactElement {
  const { t } = useI18n();

  return (
    <Modal
      slotId="modal-cloud-password-reset"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '440px',
          width: '90%',
          borderRadius: '12px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
        }}
    >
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
            fontSize: '1.15rem',
          }}
        >
          <span className="sc-modal-icon-badge">
            <LockIcon size={18} />
          </span>
          <span data-i18n="sync.resetPasswordModalTitle">
            {t('sync.resetPasswordModalTitle', 'Reset Cloud Account Password')}
          </span>
        </h2>
        <ModalCloseButton onClick={() => window.closeModal?.('modal-cloud-password-reset')} />
      </div>

      <p
        style={{
          margin: '0.2rem 0 0.8rem 0',
          fontSize: '0.85rem',
          color: 'var(--text-muted)',
          lineHeight: 1.45,
        }}
        data-i18n="sync.resetPasswordModalDesc"
      >
        {t(
          'sync.resetPasswordModalDesc',
          'Enter your account email address and we will send you a password reset link.',
        )}
      </p>

      <form
        id="form-cloud-password-reset"
        onSubmit={(e) => {
          e.preventDefault();
          window.submitPasswordResetUI?.();
        }}
        style={{ margin: 0 }}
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
        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.closeModal?.('modal-cloud-password-reset')}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Cancel')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            id="btn-submit-password-reset"
            data-i18n="sync.sendResetLinkBtn"
            data-i18n-title="sync.sendResetLinkBtnTooltip"
            title={t(
              'sync.sendResetLinkBtnTooltip',
              'Send password reset email to the address above',
            )}
          >
            {t('sync.sendResetLinkBtn', 'Send Reset Link')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
