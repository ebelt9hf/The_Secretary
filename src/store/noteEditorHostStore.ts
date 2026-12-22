import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  NestedNoteState,
  NoteEditorAiControlsState,
  NoteEditorBridgeApi,
  NoteEditorHost,
  NoteImageStripItem,
} from '../types/secretary';

const DEFAULT_AI_CONTROLS: NoteEditorAiControlsState = {
  synced: false,
  actionState: 'idle',
  llmEnabled: true,
};

const DEFAULT_NESTED_NOTE: NestedNoteState = {
  visible: false,
  loading: false,
  path: null,
  title: '',
  tags: [],
  bodyHtml: '',
};

export interface NoteImageStripState {
  synced: boolean;
  items: NoteImageStripItem[];
}

const DEFAULT_IMAGE_STRIP: NoteImageStripState = {
  synced: false,
  items: [],
};

interface NoteEditorHostStoreState {
  host: NoteEditorHost;
  hostContainers: Partial<Record<NoteEditorHost, HTMLElement | null>>;
  aiControls: NoteEditorAiControlsState;
  nestedNote: NestedNoteState;
  imageStrip: NoteImageStripState;
}

const store = createExternalStore<NoteEditorHostStoreState>({
  host: 'overlay',
  hostContainers: {},
  aiControls: { ...DEFAULT_AI_CONTROLS },
  nestedNote: { ...DEFAULT_NESTED_NOTE },
  imageStrip: { ...DEFAULT_IMAGE_STRIP },
});

export function getNoteEditorHost(): NoteEditorHost {
  return store.getState().host;
}

export function setNoteEditorHost(nextHost: NoteEditorHost): void {
  if (store.getState().host === nextHost) return;
  store.patchState({ host: nextHost });
}

export function registerNoteEditorHostContainer(
  host: NoteEditorHost,
  element: HTMLElement | null,
): void {
  const prev = store.getState().hostContainers;
  if (prev[host] === element) return;
  store.patchState({
    hostContainers: {
      ...prev,
      [host]: element,
    },
  });
}

export function getNoteEditorHostContainer(host: NoteEditorHost): HTMLElement | null {
  return store.getState().hostContainers[host] ?? null;
}

export function setNoteEditorAiControls(next: NoteEditorAiControlsState): void {
  const prev = store.getState().aiControls;
  store.patchState({
    aiControls: {
      synced: next.synced,
      actionState: next.actionState,
      llmEnabled: next.llmEnabled,
      showAnalyze: next.showAnalyze !== undefined ? next.showAnalyze : prev.showAnalyze,
      showRefactor: next.showRefactor !== undefined ? next.showRefactor : prev.showRefactor,
      showSummary: next.showSummary !== undefined ? next.showSummary : prev.showSummary,
    },
  });
}

export function setNestedNoteState(next: NestedNoteState): void {
  store.patchState({
    nestedNote: {
      ...next,
      tags: Array.isArray(next.tags) ? [...next.tags] : [],
    },
  });
}

export function setNoteImageStripItems(items: NoteImageStripItem[]): void {
  store.patchState({
    imageStrip: {
      synced: true,
      items: Array.isArray(items) ? [...items] : [],
    },
  });
}

let mainEditorElement: HTMLDivElement | null = null;
let summaryEditorElement: HTMLDivElement | null = null;
let noteEditOverlayElement: HTMLElement | null = null;

export function registerMainEditorElement(el: HTMLDivElement | null): void {
  mainEditorElement = el;
}

export function getMainEditorElement(): HTMLDivElement | null {
  return mainEditorElement;
}

export function registerSummaryEditorElement(el: HTMLDivElement | null): void {
  summaryEditorElement = el;
}

export function getSummaryEditorElement(): HTMLDivElement | null {
  return summaryEditorElement;
}

export function registerNoteEditOverlayElement(el: HTMLElement | null): void {
  noteEditOverlayElement = el;
}

export function getNoteEditOverlayElement(): HTMLElement | null {
  return noteEditOverlayElement;
}

export function isNoteEditOverlayOpen(): boolean {
  const g = typeof window !== 'undefined'
    ? (window as unknown as { SecretaryUI?: { overlays?: { get?: (key: string) => unknown } } })
    : null;
  if (g?.SecretaryUI?.overlays && typeof g.SecretaryUI.overlays.get === 'function') {
    return Boolean(g.SecretaryUI.overlays.get('noteEdit'));
  }
  if (noteEditOverlayElement) {
    return noteEditOverlayElement.style.display !== 'none';
  }
  return false;
}

export function resetNoteEditorHostStore(): void {
  mainEditorElement = null;
  summaryEditorElement = null;
  noteEditOverlayElement = null;
  store.setState({
    host: 'overlay',
    hostContainers: {},
    aiControls: { ...DEFAULT_AI_CONTROLS },
    nestedNote: { ...DEFAULT_NESTED_NOTE },
    imageStrip: { ...DEFAULT_IMAGE_STRIP },
  });
}

export const useNoteEditorHost = (): NoteEditorHost => store.useSelector((s) => s.host);

export const useNoteEditorHostContainer = (host: NoteEditorHost): HTMLElement | null =>
  store.useSelector((s) => s.hostContainers[host] ?? null);

export const useNoteEditorAiControls = (): NoteEditorAiControlsState =>
  store.useSelector((s) => s.aiControls);

export const useNestedNoteState = (): NestedNoteState => store.useSelector((s) => s.nestedNote);

export const useNoteImageStrip = (): NoteImageStripState => store.useSelector((s) => s.imageStrip);

export const noteEditorStoreBridge: NoteEditorBridgeApi = {
  setHost: (nextHost: NoteEditorHost) => {
    try {
      flushSync(() => {
        setNoteEditorHost(nextHost);
      });
    } catch {
      setNoteEditorHost(nextHost);
    }
  },
  getHost: getNoteEditorHost,
  syncAiControls: setNoteEditorAiControls,
  syncNestedNote: setNestedNoteState,
  syncImageStrip: setNoteImageStripItems,
  flush: () => {
    try {
      flushSync(() => {});
    } catch {
      // ignore when called inside an active render/effect
    }
  },
};
