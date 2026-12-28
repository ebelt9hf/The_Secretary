import { createExternalStore } from '../store/createExternalStore';

/** Updates of the desktop app. The browser version always loads the newest one by itself. */
interface UpdateApi {
  checkForUpdate?: () => Promise<{ version: string } | null>;
  downloadUpdate?: () => Promise<'ready' | 'downloaded'>;
  restartForUpdate?: (isWanted: boolean) => Promise<void>;
  onUpdateProgress?: (callback: (percent: number) => void) => () => void;
}

export type UpdatePhase = 'none' | 'available' | 'downloading' | 'ready' | 'downloaded' | 'failed';
export interface AppUpdateState {
  phase: UpdatePhase;
  version: string;
  percent: number;
  isDismissed: boolean;
}

const FIRST_CHECK_MS = 5000;
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
const START: AppUpdateState = { phase: 'none', version: '', percent: 0, isDismissed: false };
const store = createExternalStore<AppUpdateState>({ ...START });

const api = (): UpdateApi | undefined =>
  (globalThis as { electronAPI?: UpdateApi }).electronAPI;

export const useAppUpdate = store.useStore;
export const getAppUpdate = store.getState;
export const canUpdateApp = (): boolean => Boolean(api()?.checkForUpdate);

export function dismissAppUpdate(): void {
  store.patchState({ isDismissed: true });
}

/** Resolves to whether there is a newer version. Rejects if that is unknown, for example offline. */
export async function checkForAppUpdate({ isAskedByUser = false } = {}): Promise<boolean> {
  const found = await api()?.checkForUpdate?.();
  if (!found) return false;
  const { phase, version } = store.getState();
  if (phase === 'none' || phase === 'failed' || version !== found.version) {
    store.setState({ ...START, phase: 'available', version: found.version });
  } else if (isAskedByUser) {
    store.patchState({ isDismissed: false });
  }
  return true;
}

export async function downloadAppUpdate(): Promise<void> {
  if (store.getState().phase !== 'available') return;
  store.patchState({ phase: 'downloading', percent: 0 });
  const stopListening = api()?.onUpdateProgress?.((percent) => store.patchState({ percent }));
  try {
    const phase = await api()!.downloadUpdate!();
    store.patchState({ phase, isDismissed: false });
  } catch (error) {
    console.warn('The update could not be downloaded:', error);
    store.patchState({ phase: 'failed', isDismissed: false });
  } finally {
    stopListening?.();
  }
}

/** Saves and closes everything like quitting does. If the user keeps the app open, it only updates when they quit. */
export async function restartForAppUpdate(): Promise<void> {
  const close = (window as { handleMainWindowCloseRequest?: (options: { isConfirmed: boolean }) => Promise<boolean> })
    .handleMainWindowCloseRequest;
  await api()?.restartForUpdate?.(true);
  if (!(await close?.({ isConfirmed: true }))) await api()?.restartForUpdate?.(false);
}

export function startAppUpdateChecks(): void {
  if (!canUpdateApp()) return;
  const check = (): void => {
    checkForAppUpdate().catch((error) => console.warn('Could not look for a new version:', error));
  };
  setTimeout(check, FIRST_CHECK_MS);
  setInterval(check, CHECK_EVERY_MS);
}

export function resetAppUpdateForTest(): void {
  store.setState({ ...START });
}
