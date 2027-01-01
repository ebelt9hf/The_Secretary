import { createExternalStore } from './createExternalStore';
import type { LinkNotePickerBridgeApi, RetroNoteEntry } from '../types/secretary';
import { getCurrentNote } from './selectionStore';

export interface LinkNotePickerOptions {
  activeNoteId?: string;
  excludeNoteIds?: string[];
  placeholder?: string;
  emptyText?: string;
  onSelect?: (note: RetroNoteEntry) => unknown | Promise<unknown>;
}

export interface LinkNotePickerState {
  isOpen: boolean;
  openSeq: number;
  anchorEl: HTMLElement | null;
  top: number;
  left: number;
  activeNoteId: string;
  excludeNoteIds: string[];
  placeholder?: string;
  emptyText?: string;
  onSelect?: (note: RetroNoteEntry) => unknown | Promise<unknown>;
}

const INITIAL_STATE: LinkNotePickerState = {
  isOpen: false,
  openSeq: 0,
  anchorEl: null,
  top: 0,
  left: 0,
  activeNoteId: '',
  excludeNoteIds: [],
};

const store = createExternalStore<LinkNotePickerState>({ ...INITIAL_STATE });
let nextSeq = 1;

function clearAnchorAttribute(anchorEl: HTMLElement | null): void {
  if (anchorEl && typeof anchorEl.removeAttribute === 'function') {
    anchorEl.removeAttribute('data-link-note-anchor');
  }
}

export function closeLinkNotePickerStore(): void {
  const prev = store.getState();
  if (!prev.isOpen && !prev.anchorEl) return;
  clearAnchorAttribute(prev.anchorEl);
  store.setState({
    ...INITIAL_STATE,
    openSeq: prev.openSeq,
  });
}

export function openLinkNotePickerStore(
  anchorBtn: HTMLElement | null,
  options: LinkNotePickerOptions = {},
): void {
  if (!anchorBtn) return;
  const prev = store.getState();

  if (prev.isOpen && prev.anchorEl === anchorBtn) {
    closeLinkNotePickerStore();
    return;
  }

  clearAnchorAttribute(prev.anchorEl);
  anchorBtn.setAttribute('data-link-note-anchor', '1');

  const rect = anchorBtn.getBoundingClientRect();
  const win = anchorBtn.ownerDocument.defaultView ?? window;
  const spaceBelow = win.innerHeight - rect.bottom;
  const pickerHeightEstimate = 280;
  let top = rect.bottom + 6;
  if (spaceBelow < pickerHeightEstimate && rect.top > pickerHeightEstimate) {
    top = rect.top - pickerHeightEstimate - 6;
  }
  const pickerWidth = 360;
  const left = Math.max(10, Math.min(win.innerWidth - pickerWidth - 10, rect.left - 100));

  const activeNoteId = String(options.activeNoteId || getCurrentNote()?.id || '').trim();
  const excludeNoteIds = (Array.isArray(options.excludeNoteIds) ? options.excludeNoteIds : [])
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  store.setState({
    isOpen: true,
    openSeq: nextSeq++,
    anchorEl: anchorBtn,
    top,
    left,
    activeNoteId,
    excludeNoteIds,
    placeholder: options.placeholder,
    emptyText: options.emptyText,
    onSelect: typeof options.onSelect === 'function' ? options.onSelect : undefined,
  });
}

export function resetLinkNotePickerStore(): void {
  clearAnchorAttribute(store.getState().anchorEl);
  store.setState({ ...INITIAL_STATE });
}

export const useLinkNotePickerState = store.useStore;

export const linkNotePickerStoreBridge: LinkNotePickerBridgeApi = {
  open: openLinkNotePickerStore,
  close: closeLinkNotePickerStore,
};
