/**
 * Secretary - Stash Data Service Layer
 * Replaces legacy `js/app-stash-service.js`.
 */
import { closeQuickStash, openQuickStash } from '../store/quickStashStore';
import type { QuickStashProcessedInput, StashItem } from '../types/secretary';

declare const rootHandle: unknown;
declare const StorageAPI: {
  getStorageEngine?: () => string;
  listStashFiles: () => Promise<string[]>;
  readStashContent: (name: string) => Promise<string>;
  writeStashContent: (name: string, content: string) => Promise<void>;
  deleteStashFile: (name: string) => Promise<void>;
};

export const StashService = {
  /**
   * Retrieves all items currently in the stash.
   * @returns {Promise<Array<{id: string, filename: string, text: string, created: string}>>}
   */
  async list(): Promise<StashItem[]> {
    try {
      const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
      if (!isStorageReady) return [];
      const files = await StorageAPI.listStashFiles();
      const items: StashItem[] = [];
      for (const name of files) {
        try {
          const content = await StorageAPI.readStashContent(name);
          const tsMatch = name.match(/capture-(\d+)\.(txt|md)/);
          const timestamp = tsMatch ? parseInt(tsMatch[1], 10) : Date.now();
          items.push({
            id: name,
            filename: name,
            text: content,
            created: new Date(timestamp).toISOString()
          });
        } catch (fileErr) {
          console.warn(`Could not read stash file: ${name}`, fileErr);
        }
      }
      // Sort older first (FIFO processing)
      return items.sort((a, b) => a.id.localeCompare(b.id));
    } catch (e) {
      console.warn('StashService.list failed', e);
      return [];
    }
  },

  /**
   * Adds a raw thought to the stash.
   * @param {string} text - Raw text to store.
   * @returns {Promise<{id: string, filename: string, text: string, created: string}>}
   */
  async add(text: string): Promise<StashItem | null> {
    if (!text || !text.trim()) return null;
    const timestamp = Date.now();
    const filename = `capture-${timestamp}.txt`;
    await StorageAPI.writeStashContent(filename, text.trim());
    return {
      id: filename,
      filename: filename,
      text: text.trim(),
      created: new Date(timestamp).toISOString()
    };
  },

  /**
   * Deletes a specific item from the stash by its ID/filename.
   * @param {string} id - The ID of the stash item to remove.
   * @returns {Promise<void>}
   */
  async delete(id: string): Promise<void> {
    if (!id) return;
    await StorageAPI.deleteStashFile(id);
  },

  /**
   * Clears all items in the stash directory.
   * @returns {Promise<void>}
   */
  async clear() {
    try {
      const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
      if (!isStorageReady) return;
      const files = await StorageAPI.listStashFiles();
      if (!files || !files.length) return;
      await Promise.allSettled(files.map(name => StorageAPI.deleteStashFile(name)));
    } catch (e) {
      console.warn('StashService.clear failed', e);
    }
  }
};
window.StashService = StashService;

/**
 * Secretary - Global Quick Stash Controller
 * Handles global shortcut Cmd+Shift+S / Ctrl+Shift+S and transient quick capture modal.
 */
const QuickStashController = {
  isQuickStashShortcut(e: KeyboardEvent | null | undefined): boolean {
    if (!e) return false;
    const isS = e.key === 's' || e.key === 'S';
    const isMod = !!(e.metaKey || e.ctrlKey);
    const isShift = !!e.shiftKey;
    return isS && isMod && isShift;
  },

  processRawInput(raw: unknown): QuickStashProcessedInput {
    const text = String(raw || '').trim();
    if (!text) return { text: '', tags: [] };

    const tags: string[] = [];
    const cleanText = text.replace(/#([a-zA-Z0-9_-]+)/g, (_match, tag: string) => {
      tags.push(tag);
      return '';
    }).replace(/[ \t]+/g, ' ').replace(/[ \t]+\n/g, '\n').trim();

    return {
      text: cleanText || text,
      tags
    };
  },

  openModal: () => {
    openQuickStash();
  },

  closeModal: () => {
    closeQuickStash();
  },

  async saveFromUI() {
    // Handled inside QuickStashModal
  },

  _initialized: false,
  init() {
    if (this._initialized || typeof window === 'undefined') return;
    this._initialized = true;
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (this.isQuickStashShortcut(e)) {
        e.preventDefault();
        openQuickStash();
      }
    });
  }
};

export function installStashServiceModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  g.StashService = StashService;
  g.QuickStashController = QuickStashController;
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).StashService = StashService;
    (globalThis as unknown as Record<string, unknown>).QuickStashController = QuickStashController;
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => QuickStashController.init());
    } else {
      QuickStashController.init();
    }
  }
}
