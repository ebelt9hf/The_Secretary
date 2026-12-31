import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountCloudDialogsForTest } from '../helpers/mount-cloud-dialogs.tsx';
import { cloudSyncRepository } from '../../src/store/ui/cloudSyncRepository';

const SECRET = 'my-very-secret-passphrase';
const byId = (id) => document.getElementById(id);
const type = (id, value) => fireEvent.change(byId(id), { target: { value } });
const visibleSteps = () => ['invite', 'config', 'intent', 'auth'].filter((step) => byId(`sync-step-${step}`).style.display !== 'none');
const pressEscape = () => act(async () => { fireEvent.keyDown(document, { key: 'Escape' }); });
/** Everything that scripts and React share. */
const sharedState = () => JSON.stringify([
  ['setup', 'unlock', 'rotate', 'linkEmail'].map((name) => window.__secretaryCloudSyncDialogs.get(name)),
  ['setupEmail', 'customConfigJson'].map((key) => cloudSyncRepository.get(key)),
  Object.entries(localStorage),
]);

let sync;
let unmount;
let isStorageAvailable;

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal(['js/translations.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-overlay.js', 'js/app-init.js']);
});

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
  isStorageAvailable = true;
  let count = 0;
  sync = window.FirebaseSyncService = {
    state: { engine: 'filesystem', isUnlocked: false },
    getSyncCode: () => null,
    generateSyncCode: () => `SEC-${++count}`,
    generateDefaultPassphrase: () => `generated-passphrase-${++count}`,
    isPassphraseStorageAvailable: async () => isStorageAvailable,
    getAuthUser: () => null,
    getStatus: () => ({ engine: 'filesystem', status: 'idle' }),
    clearSavedPassphrase: async () => true,
    savePassphraseLocally: async () => true,
  };
  window.StorageAPI = globalThis.StorageAPI = {
    getStorageEngine: () => 'filesystem',
    getConnectorStatus: () => ({ engine: 'filesystem', status: 'idle' }),
  };
  window.showToast = globalThis.showToast = vi.fn();
  unmount = mountCloudDialogsForTest();
});

afterEach(() => unmount());

describe('Passphrases and passwords', () => {
  it.each([
    ['modal-cloud-sync-setup', ['sync-setup-passphrase', 'sync-setup-auth-password']],
    ['modal-cloud-sync-unlock', ['sync-unlock-passphrase']],
    ['modal-cloud-sync-password-rotate', ['sync-rotate-current-pass', 'sync-rotate-new-pass', 'sync-rotate-confirm-pass']],
    ['modal-cloud-link-email', ['link-password-input']],
  ])('of %s are not shared, and are gone and hidden again once it closes', async (modalId, fieldIds) => {
    for (const close of [() => act(async () => closeModal(modalId)), pressEscape]) {
      await act(async () => openModal(modalId));
      for (const id of fieldIds) {
        type(id, SECRET);
        if (byId(id).type === 'password') fireEvent.click(byId(id).nextElementSibling);
        expect([byId(id).value, byId(id).type]).toEqual([SECRET, 'text']);
      }
      expect(sharedState()).not.toContain(SECRET);
      await close();
      for (const id of fieldIds) expect([byId(id).value, byId(id).type]).toEqual(['', 'password']);
      await vi.waitFor(() => expect(byId(modalId).classList.contains('active')).toBe(false));
    }
  });
});

describe('The setup dialog', () => {
  it('starts with the choice between an existing and a new account', async () => {
    expect(visibleSteps()).toEqual([]);
    await act(async () => openModal('modal-cloud-sync-setup'));
    expect(visibleSteps()).toEqual(['intent']);
    expect(byId('sync-active-backend-bar').style.display).toBe('flex');
  });

  it('shows the form for an own project when it is asked for', async () => {
    await act(async () => { openModal('modal-cloud-sync-setup'); toggleCustomFirebaseSetupUI(); });
    expect(visibleSteps()).toEqual(['config']);
    expect(byId('sync-custom-firebase-body').style.display).toBe('block');
  });

  it('proposes a passphrase for a new vault, and none for an existing one', async () => {
    const passphrase = () => byId('sync-setup-passphrase');
    await act(async () => { openModal('modal-cloud-sync-setup'); setCloudSyncStep('create'); });
    expect(passphrase().value).toMatch(/^generated-passphrase/);
    expect(passphrase().type).toBe('text');
    expect(sharedState()).not.toContain('generated-passphrase');

    const first = passphrase().value;
    fireEvent.click(byId('btn-sync-setup-pass-regen'));
    expect(passphrase().value).toMatch(/^generated-passphrase/);
    expect(passphrase().value).not.toBe(first);

    type('sync-setup-passphrase', SECRET);
    fireEvent.click(byId('tab-sync-guest'));
    expect(passphrase().value).toBe(SECRET);

    fireEvent.click(byId('btn-sync-step-back'));
    fireEvent.click(byId('card-intent-existing'));
    expect(passphrase().value).toBe('');
    expect(passphrase().type).toBe('password');

    type('sync-setup-passphrase', SECRET);
    act(() => setCloudSyncStep('create'));
    expect(passphrase().value).toMatch(/^generated-passphrase/);
  });

  it('empties the sync code for linking, and makes a new one for a new vault', async () => {
    await act(async () => { openModal('modal-cloud-sync-setup'); setCloudSyncStep('connect', { tab: 'link' }); });
    expect(byId('sync-setup-sync-code').value).toBe('');
    type('sync-setup-sync-code', 'SEC-OF-OTHER-VAULT');
    act(() => setCloudSyncStep('create', { tab: 'guest' }));
    expect(byId('sync-setup-sync-code').value).toMatch(/^SEC-\d+$/);
  });

  it('cannot be submitted twice', async () => {
    let finish;
    sync.signInWithEmail = vi.fn(() => new Promise((_, reject) => { finish = reject; }));
    await act(async () => { openModal('modal-cloud-sync-setup'); setCloudSyncStep('connect'); });
    type('sync-setup-email', 'test@example.com');
    type('sync-setup-auth-password', 'account-password');
    type('sync-setup-passphrase', SECRET);
    const button = byId('btn-submit-cloud-sync');
    await act(async () => fireEvent.submit(byId('form-cloud-sync-setup')));
    expect(button.disabled).toBe(true);
    await act(async () => fireEvent.submit(byId('form-cloud-sync-setup')));
    expect(sync.signInWithEmail.mock.calls).toEqual([['test@example.com', 'account-password']]);
    await act(async () => finish(new Error('network down')));
    expect(button.disabled).toBe(false);
    expect(byId('sync-connect-error-alert').style.display).toBe('block');
    expect(byId('sync-setup-passphrase').value).toBe(SECRET);
  });
});

describe('Remembering the passphrase', () => {
  it.each([true, false])('is offered only if the device can store it (%s)', async (isAvailable) => {
    isStorageAvailable = isAvailable;
    settings.rememberPassphrase = true;
    await act(async () => openModal('modal-cloud-sync-unlock'));
    const box = byId('sync-unlock-remember-pass');
    expect(box.checked).toBe(isAvailable);
    expect(box.closest('label').style.display !== 'none').toBe(isAvailable);
    expect(byId('btn-sync-unlock-save').style.display !== 'none').toBe(isAvailable);
  });
});

describe('Closing a dialog that something waits for', () => {
  it('with Escape cancels the sign-in that waits for the passphrase', async () => {
    let answer;
    await act(async () => { answer = unlockVaultWithDialog({ salt: 'x' }, true); });
    expect(byId('sync-unlock-error').textContent).toBe(t('sync.incorrectPassphrase'));
    await pressEscape();
    expect(await answer).toBeNull();

    // The next unlock has nothing to do with that sign-in
    sync.unlockVault = vi.fn(async () => false);
    await act(() => submitCloudSyncUnlock({ passphrase: SECRET }));
    expect(sync.unlockVault).toHaveBeenCalledWith(SECRET);
  });

  it('after unlocking hands over the passphrase', async () => {
    sync.unlockVault = async () => true;
    let answer;
    await act(async () => { answer = unlockVaultWithDialog({ salt: 'x' }, false); });
    type('sync-unlock-passphrase', SECRET);
    await act(async () => fireEvent.submit(byId('form-cloud-sync-unlock')));
    expect(await answer).toBe(SECRET);
    expect(byId('sync-unlock-passphrase').value).toBe('');
  });

  const conflict = { local: { noteCount: 1, todoCount: 2, plannerCount: 3 }, remote: { noteCount: 4, todoCount: 5, plannerCount: 6 } };

  it('with Escape cancels the merge', async () => {
    let answer;
    await act(async () => { answer = showSyncConflictModalUI(conflict); });
    await pressEscape();
    expect(await answer).toEqual({ cancelled: true });
  });

  it.each([
    [[], 'merge_local_priority'],
    [['priority-remote'], 'merge_remote_priority'],
    [['strategy-radio-overwrite-cloud'], 'overwrite_cloud'],
    [['strategy-radio-overwrite-local'], 'overwrite_local'],
    [['sync-conflict-skip-duplicates'], 'merge_local_priority', true],
    [['sync-conflict-skip-duplicates', 'strategy-radio-overwrite-cloud'], 'overwrite_cloud'],
  ])('with "Apply" passes on the choice (%s)', async (clicks, strategy, skipDuplicates = false) => {
    let answer;
    await act(async () => { answer = showSyncConflictModalUI(conflict); });
    for (const id of clicks) fireEvent.click(byId(id));
    await act(async () => fireEvent.click(byId('btn-submit-sync-conflict')));
    expect(await answer).toEqual({ cancelled: false, strategy, skipDuplicates });
  });
});
