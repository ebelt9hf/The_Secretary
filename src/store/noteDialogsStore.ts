import { useSyncExternalStore } from 'react';

/**
 * State of the note and todo dialogs in `WorkspaceModals` that is not in a `SecretaryUI` repository.
 * The drafts of the new note and new todo dialogs are in `SecretaryUI.newNoteDraft` and
 * `SecretaryUI.newTodoDraft`; the share and template picker values in `SecretaryUI.shareExport`
 * and `SecretaryUI.templatePicker`.
 */

export type ShareTab = 'slack' | 'email' | 'markdown';

interface NoteDialogsState {
  /** The tab chosen in the share dialog (`#modal-note-share`); the dialog reopens on it. */
  shareTab: ShareTab;
}

const DEFAULT_STATE: NoteDialogsState = { shareTab: 'slack' };

let state: NoteDialogsState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setShareTabStore(shareTab: ShareTab): void {
  if (state.shareTab === shareTab) return;
  state = { ...state, shareTab };
  notify();
}

export function resetNoteDialogsStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function useShareTab(): ShareTab {
  return useSyncExternalStore(subscribe, () => state.shareTab, () => state.shareTab);
}

function findValueDescriptor(el: HTMLElement): PropertyDescriptor | undefined {
  let target: object | null = el;
  while (target) {
    const descriptor = Object.getOwnPropertyDescriptor(target, 'value');
    if (descriptor) return descriptor;
    target = Object.getPrototypeOf(target);
  }
  return undefined;
}

/**
 * Reports `el.value = …` writes made outside React, so that they reach the draft that a controlled
 * field renders from. Some classic scripts still write the new note and new todo fields through the
 * DOM (wave 2 of step 3.4: js/app-chat.js, js/app-collab-links.js). Remove this once none do.
 * React's own writes go through the same setter; they carry the draft's value, so they change nothing.
 */
export function reportLegacyValueWrites(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  onWrite: (value: string) => void,
): void {
  if (!el || el.dataset.legacyValueWrites === '1') return;
  const descriptor = findValueDescriptor(el);
  if (!descriptor || !descriptor.get || !descriptor.set) return;
  const { get, set } = descriptor;
  el.dataset.legacyValueWrites = '1';
  Object.defineProperty(el, 'value', {
    configurable: true,
    enumerable: descriptor.enumerable,
    get() {
      return get.call(this);
    },
    set(value: unknown) {
      set.call(this, value);
      onWrite(String(get.call(this)));
    },
  });
}
