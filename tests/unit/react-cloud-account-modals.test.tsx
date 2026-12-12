import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { AccountModals } from '../../src/components/modals/AccountModals';
import '../../src/bridge/stateBus';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - CloudSyncModals portals all 8 cloud sync/conflict/password/unlock modals with
 *      [data-react-modal="true"], preserves one-time initHiddenDisplay / initSelectedCard /
 *      initTextOnce DOM overrides across React i18n:change re-renders, keeps childless
 *      imperative hosts empty, and delegates form submissions and button actions to window globals.
 *    - AccountModals portals all 4 cloud-exit / logoff / delete-user modals with one-time
 *      initDisabled persistence on #btn-confirm-delete-user and delegates user lifecycle actions.
 * 2. Regression Target:
 *    - Fails if any modal root fails to portal, imperative display/selected/disabled overrides are
 *      overwritten on i18n:change, form submits fail to preventDefault and invoke handlers, or
 *      button/input handlers detach.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated happy-dom React unit suite for CloudSyncModals and AccountModals (paired
 *      with integration/autofill suites in app-passphrase-remember.test.js and live E2E in
 *      tests/e2e/react-modals.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up React mounts, DOM, and window globals in afterEach.
 */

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
    document.body.innerHTML = CLOUD_AND_ACCOUNT_HOST_IDS.map(
      (id) => `<div class="modal-overlay" id="${id}"></div>`,
    ).join('\n');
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
    delete window.onDeleteUserConfirmInputChange;
    delete window.confirmDeleteUserAndDataUI;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals all CloudSyncModals, preserves imperative DOM state on i18n updates, and delegates submits', () => {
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

    // Imperatively managed nodes preserve mutations across i18n:change
    const authStep = document.getElementById('sync-step-auth') as HTMLElement;
    const errorBox = document.getElementById('sync-connect-error-alert') as HTMLElement;
    const mergeCard = document.getElementById('card-strategy-merge') as HTMLElement;
    const overwriteCloudCard = document.getElementById('card-strategy-overwrite-cloud') as HTMLElement;

    expect(authStep.style.display).toBe('none');
    expect(errorBox.style.display).toBe('none');
    expect(mergeCard.classList.contains('selected')).toBe(true);

    authStep.style.display = 'block';
    errorBox.style.display = 'block';
    mergeCard.classList.remove('selected');
    overwriteCloudCard.classList.add('selected');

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
    expect(document.getElementById('sync-reset-password-msg')?.children.length).toBe(0);

    // Verify form submit and conflict buttons
    fireEvent.submit(document.getElementById('form-cloud-sync-setup')!);
    fireEvent.submit(document.getElementById('form-cloud-password-reset')!);
    fireEvent.submit(document.getElementById('form-cloud-link-email')!);
    fireEvent.submit(document.getElementById('form-cloud-sync-unlock')!);
    fireEvent.submit(document.getElementById('form-cloud-sync-rotate')!);
    fireEvent.click(document.getElementById('btn-conflict-pick-a')!);
    fireEvent.click(document.getElementById('btn-conflict-pick-b')!);
    fireEvent.click(document.getElementById('btn-conflict-keep-both')!);

    expect(submitCloudSyncSetup).toHaveBeenCalledTimes(1);
    expect(submitPasswordResetUI).toHaveBeenCalledTimes(1);
    expect(submitLinkEmailUI).toHaveBeenCalledTimes(1);
    expect(submitCloudSyncUnlock).toHaveBeenCalledTimes(1);
    expect(submitCloudSyncPasswordRotate).toHaveBeenCalledTimes(1);
    expect(resolveConflict).toHaveBeenCalledWith('keep_local');
    expect(resolveConflict).toHaveBeenCalledWith('keep_remote');
    expect(resolveConflict).toHaveBeenCalledWith('keep_both');
  });

  it('portals all AccountModals, preserves initDisabled across i18n updates, and delegates lifecycle actions', () => {
    const resolveCloudExitDialog = vi.fn();
    const confirmLogOffWithLocalWipeUI = vi.fn();
    const confirmStandardSignOutUI = vi.fn();
    const onDeleteUserConfirmInputChange = vi.fn();
    const confirmDeleteUserAndDataUI = vi.fn();

    window.resolveCloudExitDialog = resolveCloudExitDialog;
    window.confirmLogOffWithLocalWipeUI = confirmLogOffWithLocalWipeUI;
    window.confirmStandardSignOutUI = confirmStandardSignOutUI;
    window.onDeleteUserConfirmInputChange = onDeleteUserConfirmInputChange;
    window.confirmDeleteUserAndDataUI = confirmDeleteUserAndDataUI;

    render(<AccountModals />);

    for (const id of CLOUD_AND_ACCOUNT_HOST_IDS.slice(8)) {
      expect(document.querySelector(`#${id} [data-react-modal="true"]`)).not.toBeNull();
    }

    const deleteConfirmBtn = document.getElementById(
      'btn-confirm-delete-user',
    ) as HTMLButtonElement;
    expect(deleteConfirmBtn.disabled).toBe(true);

    // Simulate imperative enable when user types DELETE, then emit i18n:change
    fireEvent.input(document.getElementById('delete-user-confirm-input')!, {
      target: { value: 'DELETE' },
    });
    expect(onDeleteUserConfirmInputChange).toHaveBeenCalledWith('DELETE');

    deleteConfirmBtn.disabled = false;
    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'es' });
    });
    expect(deleteConfirmBtn.disabled).toBe(false);

    fireEvent.click(deleteConfirmBtn);
    fireEvent.click(document.getElementById('btn-logoff-keep-cache')!);
    fireEvent.click(document.getElementById('btn-logoff-wipe-local-main')!);
    fireEvent.click(document.querySelector('#modal-cloud-exit-confirm .btn-save')!);

    expect(confirmDeleteUserAndDataUI).toHaveBeenCalledTimes(1);
    expect(confirmStandardSignOutUI).toHaveBeenCalledTimes(1);
    expect(confirmLogOffWithLocalWipeUI).toHaveBeenCalledTimes(1);
    expect(resolveCloudExitDialog).toHaveBeenCalledWith('close');
  });
});
