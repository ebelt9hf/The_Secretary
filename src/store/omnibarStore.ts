import { useSyncExternalStore } from 'react';
import type { OmnibarResultItem, OmnibarTypeItem } from '../types/secretary';

export interface OmnibarStoreState {
  mode: 'hidden' | 'results' | 'html';
  query: string;
  results: OmnibarResultItem[];
  selectedIndex: number;
  previewHtml: string;
  typeMenuOpen: boolean;
  selectedType: string;
  supportedTypes: OmnibarTypeItem[];
}

const INITIAL_STATE: OmnibarStoreState = {
  mode: 'hidden',
  query: '',
  results: [],
  selectedIndex: 0,
  previewHtml: '',
  typeMenuOpen: false,
  selectedType: 'stash',
  supportedTypes: [],
};

let state: OmnibarStoreState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setOmnibarResultsStore(
  query: string,
  results: OmnibarResultItem[],
  selectedIndex: number,
): void {
  state = {
    ...state,
    mode: 'results',
    query: String(query || ''),
    results: Array.isArray(results) ? [...results] : [],
    selectedIndex: Number.isFinite(selectedIndex) ? selectedIndex : 0,
    previewHtml: '',
  };
  emit();
}

export function setOmnibarPreviewHtmlStore(html: string): void {
  state = {
    ...state,
    mode: 'html',
    previewHtml: String(html || ''),
  };
  emit();
}

export function hideOmnibarResultsStore(): void {
  if (state.mode === 'hidden' && state.results.length === 0) return;
  state = {
    ...state,
    mode: 'hidden',
    results: [],
    previewHtml: '',
  };
  emit();
}

export function setOmnibarTypeMenuItemsStore(
  types: OmnibarTypeItem[],
  selectedType: string,
): void {
  state = {
    ...state,
    supportedTypes: Array.isArray(types) ? [...types] : [],
    selectedType: String(selectedType || 'stash'),
  };
  emit();
}

export function setOmnibarTypeMenuOpenStore(isOpen: boolean): void {
  state = {
    ...state,
    typeMenuOpen: Boolean(isOpen),
  };
  emit();
}

export function resetOmnibarStore(): void {
  state = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): OmnibarStoreState {
  return state;
}

export function useOmnibarState(): OmnibarStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
