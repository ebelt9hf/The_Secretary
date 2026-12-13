import { useSyncExternalStore } from 'react';
import type { RetroNoteEntry } from '../types/secretary';

export interface LinkNotePickerOptions {
  activeNoteId?: string;
  excludeNoteIds?: string[];
  placeholder?: string;
  emptyText?: string;
  notes?: RetroNoteEntry[];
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
  notes?: RetroNoteEntry[];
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

let currentState: LinkNotePickerState = { ...INITIAL_STATE };
let nextSeq = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function clearAnchorAttribute(anchorEl: HTMLElement | null): void {
  if (anchorEl && typeof anchorEl.removeAttribute === 'function') {
    anchorEl.removeAttribute('data-link-note-anchor');
  }
}

export function closeLinkNotePickerStore(): void {
  if (!currentState.isOpen && !currentState.anchorEl) return;
  clearAnchorAttribute(currentState.anchorEl);
  currentState = {
    ...INITIAL_STATE,
    openSeq: currentState.openSeq,
  };
  emit();
}

export function openLinkNotePickerStore(
  anchorBtn: HTMLElement | null,
  options: LinkNotePickerOptions = {},
): void {
  if (!anchorBtn) return;

  if (currentState.isOpen && currentState.anchorEl === anchorBtn) {
    closeLinkNotePickerStore();
    return;
  }

  clearAnchorAttribute(currentState.anchorEl);
  anchorBtn.setAttribute('data-link-note-anchor', '1');

  const rect = anchorBtn.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const pickerHeightEstimate = 280;
  let top = rect.bottom + 6;
  if (spaceBelow < pickerHeightEstimate && rect.top > pickerHeightEstimate) {
    top = rect.top - pickerHeightEstimate - 6;
  }
  const pickerWidth = 360;
  const left = Math.max(10, Math.min(window.innerWidth - pickerWidth - 10, rect.left - 100));

  const fallbackCurrentId =
    typeof window !== 'undefined'
      ? (window.currentNote as { id?: string } | undefined)?.id
      : undefined;
  const activeNoteId = String(options.activeNoteId || fallbackCurrentId || '').trim();
  const excludeNoteIds = (Array.isArray(options.excludeNoteIds) ? options.excludeNoteIds : [])
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  currentState = {
    isOpen: true,
    openSeq: nextSeq++,
    anchorEl: anchorBtn,
    top,
    left,
    activeNoteId,
    excludeNoteIds,
    placeholder: options.placeholder,
    emptyText: options.emptyText,
    notes: options.notes,
    onSelect: typeof options.onSelect === 'function' ? options.onSelect : undefined,
  };
  emit();
}

export function resetLinkNotePickerStore(): void {
  clearAnchorAttribute(currentState.anchorEl);
  currentState = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LinkNotePickerState {
  return currentState;
}

export function useLinkNotePickerState(): LinkNotePickerState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
