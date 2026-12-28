import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { AccountModals } from '../../src/components/modals/AccountModals';
import {
  resetCloudSyncDialogsStore,
  updateCloudSyncDialog,
} from '../../src/store/cloudSyncDialogsStore';
import '../../src/bridge/stateBus';
import '../helpers/load-app-state.js';

const CLOUD_AND_ACCOUNT_HOST_IDS = [
  'modal-cloud-sync-setup',
  'modal-sync-conflict-resolution',
  'modal-cloud-password-reset',
  'modal-cloud-link-email',
  'modal-cloud-sync-unlock',
  'modal-revert-cleanup',
  'modal-cloud-sync-password-rotate',
  'modal-sync-conflict',
  'modal-cloud-exit-confirm',
  'modal-logoff-local-warning',
  'modal-logoff-confirm',
  'modal-delete-user-confirm',
];

describe('CloudSyncModals & AccountModals React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetCloudSyncDialogsStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.closeModal;
    delete window.submitCloudSyncSetup;
    delete window.submitPasswordResetUI;
    delete window.submitLinkEmailUI;
    delete window.submitCloudSyncUnlock;
    delete window.submitCloudSyncPasswordRotate;
    delete window.ConflictResolverController;
    delete window.resolveCloudExitDialog;
    delete window.confirmLogOffWithLocalWipeUI;
    delete window.confirmStandardSignOutUI;
    delete window.confirmDeleteUserAndDataUI;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals all CloudSyncModals, keeps their state on i18n updates, and passes what was entered to the scripts', () => {
    const submitCloudSyncSetup = vi.fn();
    const submitPasswordResetUI = vi.fn();
    const submitLinkEmailUI = vi.fn();
    const submitCloudSyncUnlock = vi.fn();
    const submitCloudSyncPasswordRotate = vi.fn();
    const resolveConflict = vi.fn();

    window.submitCloudSyncSetup = submitCloudSyncSetup;
    window.submitPasswordResetUI = submitPasswordResetUI;
    window.submitLinkEmailUI = submitLinkEmailUI;
    window.submitCloudSyncUnlock = submitCloudSyncUnlock;
    window.submitCloudSyncPasswordRotate = submitCloudSyncPasswordRotate;
    window.ConflictResolverController = { resolve: resolveConflict };

    render(<CloudSyncModals />);

    for (const id of CLOUD_AND_ACCOUNT_HOST_IDS.slice(0, 8)) {
      expect(document.querySelector(`#${id} [data-react-modal="true"]`)).not.toBeNull();
    }

    const authStep = document.getElementById('sync-step-auth') as HTMLElement;
    const errorBox = document.getElementById('sync-connect-error-alert') as HTMLElement;
    const mergeCard = document.getElementById('card-strategy-merge') as HTMLElement;
    const overwriteCloudCard = document.getElementById('card-strategy-overwrite-cloud') as HTMLElement;

    expect(authStep.style.display).toBe('none');
    expect(errorBox.style.display).toBe('none');
    expect(mergeCard.classList.contains('selected')).toBe(true);

    act(() => {
      updateCloudSyncDialog('setup', { step: 'auth', error: { type: 'network', detail: '' } });
      updateCloudSyncDialog('conflict', { strategy: 'overwrite_cloud' });
    });
    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'de' });
    });

    expect(authStep.style.display).toBe('block');
    expect(errorBox.style.display).toBe('block');
    expect(mergeCard.classList.contains('selected')).toBe(false);
    expect(overwriteCloudCard.classList.contains('selected')).toBe(true);

    // Verify childless hosts
    expect(document.getElementById('conflict-local-preview')?.children.length).toBe(0);
    expect(document.getElementById('conflict-remote-preview')?.children.length).toBe(0);

    const type = (id: string, value: string) =>
      fireEvent.change(document.getElementById(id)!, { target: { value } });
    type('sync-setup-email', 'setup@example.com');
    type('sync-setup-auth-password', 'account-password');
    type('sync-setup-passphrase', 'setup-passphrase');
    type('sync-setup-sync-code', 'SEC-1');
    type('sync-reset-password-email', 'reset@example.com');
    type('link-email-input', 'link@example.com');
    type('link-password-input', 'link-password');
    type('sync-unlock-passphrase', 'unlock-passphrase');
    type('sync-rotate-current-pass', 'old');
    type('sync-rotate-new-pass', 'new');
    type('sync-rotate-confirm-pass', 'confirmed');

    // Verify form submit and conflict buttons
    fireEvent.submit(document.getElementById('form-cloud-sync-setup')!);
    fireEvent.submit(document.getElementById('form-cloud-password-reset')!);
    fireEvent.submit(document.getElementById('form-cloud-link-email')!);
    fireEvent.submit(document.getElementById('form-cloud-sync-unlock')!);
    fireEvent.submit(document.getElementById('form-cloud-sync-rotate')!);
    fireEvent.click(document.getElementById('btn-conflict-pick-a')!);
    fireEvent.click(document.getElementById('btn-conflict-pick-b')!);
    fireEvent.click(document.getElementById('btn-conflict-keep-both')!);

    expect(submitCloudSyncSetup.mock.calls).toEqual([[{
      mode: 'signin',
      email: 'setup@example.com',
      accountPassword: 'account-password',
      passphrase: 'setup-passphrase',
      syncCode: 'SEC-1',
      customConfigJson: '',
      isRemembered: false,
      isNotShownAgain: false,
    }]]);
    expect(submitPasswordResetUI.mock.calls).toEqual([[{ email: 'reset@example.com' }]]);
    expect(submitLinkEmailUI.mock.calls).toEqual([[{ email: 'link@example.com', password: 'link-password' }]]);
    expect(submitCloudSyncUnlock.mock.calls).toEqual([[{ passphrase: 'unlock-passphrase', isRemembered: false }]]);
    expect(submitCloudSyncPasswordRotate.mock.calls).toEqual([
      [{ currentPassphrase: 'old', newPassphrase: 'new', confirmedPassphrase: 'confirmed', isNewKey: true }],
    ]);
    expect(resolveConflict).toHaveBeenCalledWith('keep_local');
    expect(resolveConflict).toHaveBeenCalledWith('keep_remote');
    expect(resolveConflict).toHaveBeenCalledWith('keep_both');
  });

  it('portals all AccountModals, deletes the account only after DELETE was typed, and delegates lifecycle actions', () => {
    const resolveCloudExitDialog = vi.fn();
    const confirmLogOffWithLocalWipeUI = vi.fn();
    const confirmStandardSignOutUI = vi.fn();
    const confirmDeleteUserAndDataUI = vi.fn();

    window.resolveCloudExitDialog = resolveCloudExitDialog;
    window.confirmLogOffWithLocalWipeUI = confirmLogOffWithLocalWipeUI;
    window.confirmStandardSignOutUI = confirmStandardSignOutUI;
    window.confirmDeleteUserAndDataUI = confirmDeleteUserAndDataUI;

    render(<AccountModals />);

    for (const id of CLOUD_AND_ACCOUNT_HOST_IDS.slice(8)) {
      expect(document.querySelector(`#${id} [data-react-modal="true"]`)).not.toBeNull();
    }

    const deleteConfirmBtn = document.getElementById(
      'btn-confirm-delete-user',
    ) as HTMLButtonElement;
    expect(deleteConfirmBtn.disabled).toBe(true);

    const typeConfirmation = (value: string) =>
      fireEvent.change(document.getElementById('delete-user-confirm-input')!, { target: { value } });
    for (const [value, isDisabled] of [['del', true], ['delete', true], ['other', true], ['DELETE ', false]] as const) {
      typeConfirmation(value);
      expect(deleteConfirmBtn.disabled).toBe(isDisabled);
    }
    act(() => updateCloudSyncDialog('deleteUser', { isDeleting: true }));
    expect(deleteConfirmBtn.disabled).toBe(true);
    act(() => updateCloudSyncDialog('deleteUser', { isDeleting: false }));

    fireEvent.click(deleteConfirmBtn);
    fireEvent.click(document.getElementById('btn-logoff-keep-cache')!);
    fireEvent.click(document.getElementById('btn-logoff-wipe-local-main')!);
    fireEvent.click(document.querySelector('#modal-cloud-exit-confirm .btn-save')!);

    expect(confirmDeleteUserAndDataUI.mock.calls).toEqual([[{ confirmation: 'DELETE ' }]]);
    expect(confirmStandardSignOutUI).toHaveBeenCalledTimes(1);
    expect(confirmLogOffWithLocalWipeUI).toHaveBeenCalledTimes(1);
    expect(resolveCloudExitDialog).toHaveBeenCalledWith('close');
  });
});
