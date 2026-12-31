import { createExternalStore } from './createExternalStore';

// js/app-cloud-setup.js and js/app-cloud-account.js write the state of the cloud and account dialogs
// through `window.__secretaryCloudSyncDialogs`, and React renders it. Passphrases and passwords are
// never in here: each dialog keeps them in its own React state (`useSecretField`) and passes them as
// arguments.

export type CloudSetupStep = 'invite' | 'config' | 'intent' | 'auth';
export type CloudSetupTab = 'signin' | 'signup' | 'link' | 'guest';
export type SyncConflictStrategy = 'merge' | 'overwrite_cloud' | 'overwrite_local';
export type SyncConflictPriority = 'local' | 'remote';

export interface SyncConflictCounts {
  noteCount: number;
  todoCount: number;
  plannerCount: number;
}

export interface SyncConflictInfo {
  local: SyncConflictCounts;
  remote: SyncConflictCounts;
  sharedNotesCount?: number;
  onlyLocalNotesCount?: number;
  onlyRemoteNotesCount?: number;
  differingNotesCount?: number;
}

/** Dialogs with a passphrase or password field empty it whenever `closeCount` changes. */
interface DialogWithSecrets {
  closeCount: number;
}

export interface CloudSetupDialogState extends DialogWithSecrets {
  /** Null until the dialog was opened for the first time. */
  step: CloudSetupStep | null;
  subMode: 'connect' | 'create' | null;
  canGoBack: boolean;
  tab: CloudSetupTab;
  /** Counts the changes of `tab`, also to the same one: each decides anew what the passphrase field shows. */
  tabSwitches: number;
  /** The Firebase project in use. `invite` is null if it needs no invite code. */
  backend: { isCustom: boolean; projectId: string; invite: 'verified' | 'required' | null };
  inviteCode: string;
  /** Why the invite code was refused, or null. */
  inviteCodeErrorKey: string | null;
  isCheckingInviteCode: boolean;
  error: { type: string; detail: string } | null;
  syncCode: string;
  /** The code was typed for linking, so a new vault needs another one. */
  isSyncCodeForLinking: boolean;
  isSubmitting: boolean;
  isRemembered: boolean;
  isPassphraseStorageAvailable: boolean;
  /** The address that a login link was sent to. */
  linkSentTo: string;
  /** For password managers. */
  username: string;
}

export interface CloudUnlockDialogState extends DialogWithSecrets {
  error: string;
  isRemembered: boolean;
  isPassphraseStorageAvailable: boolean;
  username: string;
}

export interface CloudSyncDialogsState {
  setup: CloudSetupDialogState;
  unlock: CloudUnlockDialogState;
  rotate: DialogWithSecrets & { error: string; isBusy: boolean; username: string };
  linkEmail: DialogWithSecrets & { email: string };
  passwordReset: { email: string; message: { text: string; isError: boolean } | null };
  conflict: {
    info: SyncConflictInfo | null;
    strategy: SyncConflictStrategy;
    priority: SyncConflictPriority;
    isSkippingDuplicates: boolean;
  };
  revert: { notesCount: number | null; isDeleting: boolean };
  logOff: { isFolderNoteVisible: boolean; isKeepCacheVisible: boolean };
  deleteUser: { confirmation: string; isFolderNoteVisible: boolean; isDeleting: boolean };
}

export type CloudSyncDialogName = keyof CloudSyncDialogsState;

/** For password managers, while no account is known. */
export const DEFAULT_USERNAME = 'Secretary Vault';

export function createCloudSyncDialogsState(): CloudSyncDialogsState {
  return {
    setup: {
      closeCount: 0,
      step: null,
      subMode: 'connect',
      canGoBack: false,
      tab: 'signin',
      tabSwitches: 0,
      backend: { isCustom: false, projectId: '', invite: null },
      inviteCode: '',
      inviteCodeErrorKey: null,
      isCheckingInviteCode: false,
      error: null,
      syncCode: '',
      isSyncCodeForLinking: false,
      isSubmitting: false,
      isRemembered: false,
      isPassphraseStorageAvailable: true,
      linkSentTo: '',
      username: DEFAULT_USERNAME,
    },
    unlock: {
      closeCount: 0,
      error: '',
      isRemembered: false,
      isPassphraseStorageAvailable: true,
      username: DEFAULT_USERNAME,
    },
    rotate: { closeCount: 0, error: '', isBusy: false, username: DEFAULT_USERNAME },
    linkEmail: { closeCount: 0, email: '' },
    passwordReset: { email: '', message: null },
    conflict: { info: null, strategy: 'merge', priority: 'local', isSkippingDuplicates: false },
    revert: { notesCount: null, isDeleting: false },
    logOff: { isFolderNoteVisible: true, isKeepCacheVisible: true },
    deleteUser: { confirmation: '', isFolderNoteVisible: false, isDeleting: false },
  };
}

const store = createExternalStore<CloudSyncDialogsState>(createCloudSyncDialogsState());

export function getCloudSyncDialog<Name extends CloudSyncDialogName>(name: Name): CloudSyncDialogsState[Name] {
  return store.getState()[name];
}

export function updateCloudSyncDialog<Name extends CloudSyncDialogName>(
  name: Name,
  patch: Partial<CloudSyncDialogsState[Name]>,
): void {
  store.setState((prev) => ({ ...prev, [name]: { ...prev[name], ...patch } }));
}

/** Empties the passphrase and password fields of a dialog. */
export function clearCloudSyncDialogSecrets(name: 'setup' | 'unlock' | 'rotate' | 'linkEmail'): void {
  updateCloudSyncDialog(name, { closeCount: store.getState()[name].closeCount + 1 });
}

const cloudDialogElements = new Map<string, HTMLElement>();
const cloudDialogRefRegistrars = new Map<string, (el: HTMLElement | null) => void>();

export function registerCloudDialogElement(id: string, el: HTMLElement | null): void {
  if (!id) return;
  if (el) cloudDialogElements.set(id, el);
  else cloudDialogElements.delete(id);
}

export function getCloudDialogElementRef(id: string): (el: HTMLElement | null) => void {
  let registrar = cloudDialogRefRegistrars.get(id);
  if (!registrar) {
    registrar = (el: HTMLElement | null) => {
      registerCloudDialogElement(id, el);
    };
    cloudDialogRefRegistrars.set(id, registrar);
  }
  return registrar;
}

export function getCloudDialogElement(id: string): HTMLElement | null {
  return id ? (cloudDialogElements.get(id) ?? null) : null;
}

export function focusCloudDialogElement(id: string, delayMs = 0): void {
  const focus = () => cloudDialogElements.get(id)?.focus();
  if (delayMs > 0) setTimeout(focus, delayMs);
  else focus();
}

export function resetCloudSyncDialogsStore(): void {
  cloudDialogElements.clear();
  store.setState(createCloudSyncDialogsState());
}

export function useCloudSyncDialog<Name extends CloudSyncDialogName>(name: Name): CloudSyncDialogsState[Name] {
  return store.useSelector((s) => s[name]);
}

const bridge = {
  get: getCloudSyncDialog,
  update: updateCloudSyncDialog,
  clearSecrets: clearCloudSyncDialogSecrets,
};

declare global {
  interface Window {
    __secretaryCloudSyncDialogs?: typeof bridge;
  }
}

if (typeof window !== 'undefined') {
  window.__secretaryCloudSyncDialogs = bridge;
}
