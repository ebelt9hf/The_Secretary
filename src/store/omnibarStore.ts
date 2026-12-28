import { createExternalStore } from './createExternalStore';
import type {
  OmnibarGhostState,
  OmnibarParamBadge,
  OmnibarPreviewCard,
  OmnibarResultItem,
  OmnibarSegmentedBarState,
  OmnibarShellState,
  OmnibarTypeItem,
} from '../types/secretary';

export interface OmnibarStoreState {
  mode: 'hidden' | 'results' | 'preview';
  query: string;
  results: OmnibarResultItem[];
  selectedIndex: number;
  previewCard: OmnibarPreviewCard | null;
  typeMenuOpen: boolean;
  selectedType: string;
  supportedTypes: OmnibarTypeItem[];
  shell: OmnibarShellState;
  ghost: OmnibarGhostState | null;
  paramBadges: OmnibarParamBadge[];
  segmented: OmnibarSegmentedBarState;
}

function createInitialShellState(): OmnibarShellState {
  return {
    isOpen: false,
    isClosing: false,
    segmentedMode: false,
    wide: false,
    theme: '',
    urgency: null,
    placeholder: '',
  };
}

function createInitialSegmentedState(): OmnibarSegmentedBarState {
  const now = new Date();
  return {
    visible: false,
    sections: [],
    activeSectionIndex: 1,
    comboOpen: false,
    comboSectionIndex: -1,
    comboSelectedIndex: 0,
    date: 'today',
    time: '15:30',
    calYear: now.getFullYear(),
    calMonth: now.getMonth(),
  };
}

function createInitialState(): OmnibarStoreState {
  return {
    mode: 'hidden',
    query: '',
    results: [],
    selectedIndex: 0,
    previewCard: null,
    typeMenuOpen: false,
    selectedType: 'stash',
    supportedTypes: [],
    shell: createInitialShellState(),
    ghost: null,
    paramBadges: [],
    segmented: createInitialSegmentedState(),
  };
}

const store = createExternalStore<OmnibarStoreState>(createInitialState());
let state: OmnibarStoreState = store.getState();

function emit(): void {
  store.setState(state);
}

export function syncOmnibarShellStore(patch: Partial<OmnibarShellState>): void {
  state = {
    ...state,
    shell: {
      ...state.shell,
      ...patch,
    },
  };
  emit();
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
    previewCard: null,
  };
  emit();
}

export function setOmnibarPreviewCardStore(card: OmnibarPreviewCard): void {
  state = {
    ...state,
    mode: 'preview',
    previewCard: card,
  };
  emit();
}

export function hideOmnibarResultsStore(): void {
  if (state.mode === 'hidden' && state.results.length === 0 && state.previewCard === null) return;
  state = {
    ...state,
    mode: 'hidden',
    results: [],
    previewCard: null,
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

export function setOmnibarGhostStore(ghost: OmnibarGhostState | null): void {
  if (!ghost && state.ghost === null) return;
  if (
    ghost &&
    state.ghost &&
    state.ghost.prefix === ghost.prefix &&
    state.ghost.suffix === ghost.suffix
  ) {
    return;
  }
  state = {
    ...state,
    ghost: ghost ? { prefix: String(ghost.prefix || ''), suffix: String(ghost.suffix || '') } : null,
  };
  emit();
}

export function setOmnibarParamBadgesStore(badges: OmnibarParamBadge[]): void {
  const next = Array.isArray(badges) ? badges.map((b) => ({ ...b })) : [];
  if (next.length === 0 && state.paramBadges.length === 0) return;
  state = {
    ...state,
    paramBadges: next,
  };
  emit();
}

export function setOmnibarSegmentedBarStore(segmented: OmnibarSegmentedBarState): void {
  state = {
    ...state,
    segmented: {
      ...segmented,
      sections: Array.isArray(segmented.sections)
        ? segmented.sections.map((sec) => ({
            ...sec,
            options: Array.isArray(sec.options) ? sec.options.map((opt) => ({ ...opt })) : undefined,
          }))
        : [],
    },
  };
  emit();
}

export function setOmnibarSegmentedTextStore(value: string): void {
  const nextVal = String(value || '');
  state = {
    ...state,
    segmented: {
      ...state.segmented,
      sections: state.segmented.sections.map((sec) =>
        !sec.isSelective ? { ...sec, value: nextVal } : sec,
      ),
    },
  };
  emit();
}

let omnibarInputEl: HTMLInputElement | null = null;
let omnibarSegmentedInputEl: HTMLInputElement | null = null;

export function registerOmnibarInputElement(el: HTMLInputElement | null): void {
  omnibarInputEl = el;
}

export function getOmnibarInputElement(): HTMLInputElement | null {
  return omnibarInputEl;
}

export function registerOmnibarSegmentedInputElement(el: HTMLInputElement | null): void {
  omnibarSegmentedInputEl = el;
}

export function getOmnibarSegmentedInputElement(): HTMLInputElement | null {
  return omnibarSegmentedInputEl;
}

export function resetOmnibarStore(): void {
  omnibarInputEl = null;
  omnibarSegmentedInputEl = null;
  state = createInitialState();
  emit();
}

export const useOmnibarState = store.useStore;
