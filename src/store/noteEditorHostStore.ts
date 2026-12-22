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
  aiControls: NoteEditorAiControlsState;
  nestedNote: NestedNoteState;
  imageStrip: NoteImageStripState;
}

const store = createExternalStore<NoteEditorHostStoreState>({
  host: 'overlay',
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

export function resetNoteEditorHostStore(): void {
  store.setState({
    host: 'overlay',
    aiControls: { ...DEFAULT_AI_CONTROLS },
    nestedNote: { ...DEFAULT_NESTED_NOTE },
    imageStrip: { ...DEFAULT_IMAGE_STRIP },
  });
}

export const useNoteEditorHost = (): NoteEditorHost => store.useSelector((s) => s.host);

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
