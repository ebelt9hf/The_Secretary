import type { TrashItem } from '../types/secretary';

/**
 * Service gateway decoupling React components from direct `window.StorageAPI`,
 * `window.FirebaseSyncService`, and `window.AppBridge` calls (Step 3.7).
 */

interface PlatformWindowGlobals {
  StorageAPI?: {
    listTrash?: () => Promise<TrashItem[]>;
    getNoteFromCache?: (path: string) => string | undefined;
    readNoteContent?: (path: string) => Promise<string>;
  };
  FirebaseSyncService?: {
    generateDefaultPassphrase?: () => string;
    evaluatePassphraseStrength?: (passphrase: string) => {
      score: string;
      length: number;
      textKey: string;
    };
  };
  AppBridge?: {
    isElectron?: boolean;
    windowControls?: {
      close?: () => void;
      toggleMaximize?: () => void;
    };
    notifications?: {
      show?: (title: string, options: { body: string }) => void;
    };
  };
}

function getPlatformWindow(): PlatformWindowGlobals | undefined {
  return typeof window === 'undefined' ? undefined : (window as unknown as PlatformWindowGlobals);
}

export async function listTrashItems(): Promise<TrashItem[]> {
  const fn = getPlatformWindow()?.StorageAPI?.listTrash;
  if (!fn) return [];
  const list = await fn();
  return Array.isArray(list) ? list : [];
}

export async function readCachedOrStoredNoteContent(path: string): Promise<string> {
  const storage = getPlatformWindow()?.StorageAPI;
  if (!storage) return '';
  const cached = storage.getNoteFromCache?.(path);
  if (cached) return cached;
  if (storage.readNoteContent) {
    return (await storage.readNoteContent(path)) || '';
  }
  return '';
}

export function generateDefaultVaultPassphrase(): string | undefined {
  return getPlatformWindow()?.FirebaseSyncService?.generateDefaultPassphrase?.();
}

export function evaluateVaultPassphraseStrength(passphrase: string): {
  score: string;
  length: number;
  textKey: string;
} | undefined {
  return getPlatformWindow()?.FirebaseSyncService?.evaluatePassphraseStrength?.(passphrase);
}

export function toggleWindowMaximizeIfElectron(): void {
  const bridge = getPlatformWindow()?.AppBridge;
  if (bridge?.isElectron) {
    bridge.windowControls?.toggleMaximize?.();
  }
}

export function closeCurrentWindow(): void {
  const bridge = getPlatformWindow()?.AppBridge;
  if (bridge?.windowControls?.close) {
    bridge.windowControls.close();
    return;
  }
  if (typeof window !== 'undefined' && typeof window.close === 'function') {
    try {
      window.close();
    } catch {
      // Ignore window.close restrictions in non-popup tabs
    }
  }
}

export function showPlatformNotification(title: string, body: string): void {
  getPlatformWindow()?.AppBridge?.notifications?.show?.(title, { body });
}
