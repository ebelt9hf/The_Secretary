import { flushSync } from 'react-dom';
import { perNote } from '../services/noteSessions';
import { createExternalStore, createNoteStore } from './createExternalStore';
import { overlaysRepository } from './ui/overlaysRepository';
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
  selectedNoteCardPath: string | undefined;
}

const store = createNoteStore<NoteEditorHostStoreState>(() => ({
  host: 'overlay',
  aiControls: { ...DEFAULT_AI_CONTROLS },
  nestedNote: { ...DEFAULT_NESTED_NOTE },
  imageStrip: { ...DEFAULT_IMAGE_STRIP },
  selectedNoteCardPath: undefined,
}));

/** Where the daily review shows the editor of the main window. */
const hostStore = createExternalStore<Partial<Record<NoteEditorHost, HTMLElement | null>>>({});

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
  if (hostStore.getState()[host] === element) return;
  hostStore.patchState({ [host]: element });
}

export function getNoteEditorHostContainer(host: NoteEditorHost): HTMLElement | null {
  return hostStore.getState()[host] ?? null;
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


interface EditorElements {
  mainEditorElement: HTMLDivElement | null;
  summaryEditorElement: HTMLDivElement | null;
  titleInputElement: HTMLInputElement | null;
  dateInputElement: HTMLInputElement | null;
  leftPaneElement: HTMLDivElement | null;
  editorPageElement: HTMLDivElement | null;
  noteEditOverlayElement: HTMLElement | null;
  nestedNoteOverlayElement: HTMLElement | null;
  overlayPanelElement: HTMLElement | null;
  overlayMainLayoutElement: HTMLDivElement | null;
  noteEditContainerElement: HTMLDivElement | null;
  inspectorPanelElement: HTMLDivElement | null;
  inspectorResizeHandleElement: HTMLDivElement | null;
  decisionPickerElement: HTMLDivElement | null;
  workstreamChipSelectorElement: HTMLDivElement | null;
  formatAaPopoverElement: HTMLDivElement | null;
  formatAaButtonElement: HTMLButtonElement | null;
  insertItemsPopoverElement: HTMLDivElement | null;
  insertItemsButtonElement: HTMLButtonElement | null;
  todoLinkButtonElement: HTMLButtonElement | null;
  linkNoteButtonElement: HTMLButtonElement | null;
  summaryAiButtonElement: HTMLButtonElement | null;
}

/** The elements of each open note's editor. */
const noteElements = perNote<Partial<EditorElements>>(() => ({}));
let recoveredNotesModalElement: HTMLElement | null = null;

/** Elements by id: those of the page, such as of a dialog, and those of each editor. */
const pageContainers = new Map<string, HTMLElement>();
const noteContainers = perNote(() => new Map<string, HTMLElement>());

const containerRefRegistrarCache = new Map<string, (el: HTMLElement | null) => void>();

export function registerMainEditorElement(el: HTMLDivElement | null): void {
  noteElements.get().mainEditorElement = el;
}

export function getMainEditorElement(): HTMLDivElement | null {
  return noteElements.get().mainEditorElement ?? null;
}

export function registerSummaryEditorElement(el: HTMLDivElement | null): void {
  noteElements.get().summaryEditorElement = el;
}

export function getSummaryEditorElement(): HTMLDivElement | null {
  return noteElements.get().summaryEditorElement ?? null;
}

export function registerTitleInputElement(el: HTMLInputElement | null): void {
  noteElements.get().titleInputElement = el;
}

export function getTitleInputElement(): HTMLInputElement | null {
  return noteElements.get().titleInputElement ?? null;
}

export function registerDateInputElement(el: HTMLInputElement | null): void {
  noteElements.get().dateInputElement = el;
}

export function getDateInputElement(): HTMLInputElement | null {
  return noteElements.get().dateInputElement ?? null;
}

export function registerLeftPaneElement(el: HTMLDivElement | null): void {
  noteElements.get().leftPaneElement = el;
}

export function getLeftPaneElement(): HTMLDivElement | null {
  return noteElements.get().leftPaneElement ?? null;
}

export function registerEditorPageElement(el: HTMLDivElement | null): void {
  noteElements.get().editorPageElement = el;
}

export function getEditorPageElement(): HTMLDivElement | null {
  return noteElements.get().editorPageElement ?? null;
}

export function registerNoteEditOverlayElement(el: HTMLElement | null): void {
  noteElements.get().noteEditOverlayElement = el;
}

export function getNoteEditOverlayElement(): HTMLElement | null {
  return noteElements.get().noteEditOverlayElement ?? null;
}

export function registerNestedNoteOverlayElement(el: HTMLElement | null): void {
  noteElements.get().nestedNoteOverlayElement = el;
}

export function getNestedNoteOverlayElement(): HTMLElement | null {
  return noteElements.get().nestedNoteOverlayElement ?? null;
}

export function registerOverlayPanelElement(el: HTMLElement | null): void {
  noteElements.get().overlayPanelElement = el;
}

export function getOverlayPanelElement(): HTMLElement | null {
  return noteElements.get().overlayPanelElement ?? null;
}

export function registerOverlayMainLayoutElement(el: HTMLDivElement | null): void {
  noteElements.get().overlayMainLayoutElement = el;
}

export function getOverlayMainLayoutElement(): HTMLDivElement | null {
  return noteElements.get().overlayMainLayoutElement ?? null;
}

export function registerNoteEditContainerElement(el: HTMLDivElement | null): void {
  noteElements.get().noteEditContainerElement = el;
}

export function getNoteEditContainerElement(): HTMLDivElement | null {
  return noteElements.get().noteEditContainerElement ?? null;
}

export function registerInspectorPanelElement(el: HTMLDivElement | null): void {
  noteElements.get().inspectorPanelElement = el;
}

export function getInspectorPanelElement(): HTMLDivElement | null {
  return noteElements.get().inspectorPanelElement ?? null;
}

export function registerInspectorResizeHandleElement(el: HTMLDivElement | null): void {
  noteElements.get().inspectorResizeHandleElement = el;
}

export function getInspectorResizeHandleElement(): HTMLDivElement | null {
  return noteElements.get().inspectorResizeHandleElement ?? null;
}

export function registerDecisionPickerElement(el: HTMLDivElement | null): void {
  noteElements.get().decisionPickerElement = el;
}

export function getDecisionPickerElement(): HTMLDivElement | null {
  return noteElements.get().decisionPickerElement ?? null;
}

export function registerWorkstreamChipSelectorElement(el: HTMLDivElement | null): void {
  noteElements.get().workstreamChipSelectorElement = el;
}

export function getWorkstreamChipSelectorElement(): HTMLDivElement | null {
  return noteElements.get().workstreamChipSelectorElement ?? null;
}

export function registerFormatAaPopoverElement(el: HTMLDivElement | null): void {
  noteElements.get().formatAaPopoverElement = el;
}

export function getFormatAaPopoverElement(): HTMLDivElement | null {
  return noteElements.get().formatAaPopoverElement ?? null;
}

export function registerFormatAaButtonElement(el: HTMLButtonElement | null): void {
  noteElements.get().formatAaButtonElement = el;
}

export function getFormatAaButtonElement(): HTMLButtonElement | null {
  return noteElements.get().formatAaButtonElement ?? null;
}

export function registerInsertItemsPopoverElement(el: HTMLDivElement | null): void {
  noteElements.get().insertItemsPopoverElement = el;
}

export function getInsertItemsPopoverElement(): HTMLDivElement | null {
  return noteElements.get().insertItemsPopoverElement ?? null;
}

export function registerInsertItemsButtonElement(el: HTMLButtonElement | null): void {
  noteElements.get().insertItemsButtonElement = el;
}

export function getInsertItemsButtonElement(): HTMLButtonElement | null {
  return noteElements.get().insertItemsButtonElement ?? null;
}

export function registerTodoLinkButtonElement(el: HTMLButtonElement | null): void {
  noteElements.get().todoLinkButtonElement = el;
}

export function getTodoLinkButtonElement(): HTMLButtonElement | null {
  return noteElements.get().todoLinkButtonElement ?? null;
}

export function registerLinkNoteButtonElement(el: HTMLButtonElement | null): void {
  noteElements.get().linkNoteButtonElement = el;
}

export function getLinkNoteButtonElement(): HTMLButtonElement | null {
  return noteElements.get().linkNoteButtonElement ?? null;
}

export function registerSummaryAiButtonElement(el: HTMLButtonElement | null): void {
  noteElements.get().summaryAiButtonElement = el;
}

export function getSummaryAiButtonElement(): HTMLButtonElement | null {
  return noteElements.get().summaryAiButtonElement ?? null;
}

export function registerRecoveredNotesModalElement(el: HTMLElement | null): void {
  recoveredNotesModalElement = el;
}

export function getRecoveredNotesModalElement(): HTMLElement | null {
  return recoveredNotesModalElement;
}

export function registerContainerElement(id: string, el: HTMLElement | null): void {
  if (!id) return;
  if (el) pageContainers.set(id, el);
  else pageContainers.delete(id);
}

export function getContainerElement(id: string): HTMLElement | null {
  if (!id) return null;
  return noteContainers.get().get(id) ?? pageContainers.get(id) ?? null;
}

export function getContainerRefRegistrar(id: string): (el: HTMLElement | null) => void {
  let fn = containerRefRegistrarCache.get(id);
  if (!fn) {
    fn = (el: HTMLElement | null) => {
      registerContainerElement(id, el);
    };
    containerRefRegistrarCache.set(id, fn);
  }
  return fn;
}

const noteContainerRefs = new Map<string, (el: HTMLElement | null) => void>();

/** For an element of the editor itself. Use it with `useNoteBinder`. */
export function getNoteContainerRefRegistrar(id: string): (el: HTMLElement | null) => void {
  let register = noteContainerRefs.get(id);
  if (!register) {
    register = (el) => {
      if (el) noteContainers.get().set(id, el);
      else noteContainers.get().delete(id);
    };
    noteContainerRefs.set(id, register);
  }
  return register;
}

export function setSelectedNoteCardPath(path: string | undefined): void {
  if (store.getState().selectedNoteCardPath === path) return;
  store.patchState({ selectedNoteCardPath: path });
}

export function isNestedNoteVisible(): boolean {
  return Boolean(store.getState().nestedNote.visible);
}

export function isNoteEditOverlayOpen(): boolean {
  return Boolean(overlaysRepository.get('noteEdit'));
}

export function resetNoteEditorHostStore(): void {
  noteElements.set({});
  noteContainers.get().clear();
  pageContainers.clear();
  hostStore.setState({});
  store.setState({
    host: 'overlay',
    aiControls: { ...DEFAULT_AI_CONTROLS },
    nestedNote: { ...DEFAULT_NESTED_NOTE },
    imageStrip: { ...DEFAULT_IMAGE_STRIP },
    selectedNoteCardPath: undefined,
  });
}

export const useNoteEditorHost = (): NoteEditorHost => store.useSelector((s) => s.host);

export const useNoteEditorHostContainer = (host: NoteEditorHost): HTMLElement | null =>
  hostStore.useSelector((s) => s[host] ?? null);

export const useNoteEditorAiControls = (): NoteEditorAiControlsState =>
  store.useSelector((s) => s.aiControls);

export const useNestedNoteState = (): NestedNoteState => store.useSelector((s) => s.nestedNote);

export const useNoteImageStrip = (): NoteImageStripState => store.useSelector((s) => s.imageStrip);

export const useSelectedNoteCardPath = (): string | undefined =>
  store.useSelector((s) => s.selectedNoteCardPath);

const TAG_EDITOR_IDS = ['editor-group', 'editor-major', 'editor-topic', 'editor-extra'];

/** The parts of the editor that scripts fill, so React renders them empty after a remount. */
function getScriptFilledElements(): Record<string, HTMLElement | null> {
  const elements: Record<string, HTMLElement | null> = {
    main: getMainEditorElement(),
    summary: getSummaryEditorElement(),
  };
  for (const id of TAG_EDITOR_IDS) elements[id] = getContainerElement(id);
  return elements;
}

export const noteEditorStoreBridge: NoteEditorBridgeApi = {
  // Changing the host remounts the editor. The open note's text and tags move along with it:
  // a save that runs before the next note is opened would otherwise store an empty note.
  setHost: (nextHost: NoteEditorHost) => {
    if (getNoteEditorHost() === nextHost) return;
    const previous = getScriptFilledElements();
    const content = Object.entries(previous).map(
      ([key, el]) => [key, el, el ? Array.from(el.childNodes) : []] as const,
    );
    try {
      flushSync(() => {
        setNoteEditorHost(nextHost);
      });
    } catch {
      setNoteEditorHost(nextHost);
    }
    const current = getScriptFilledElements();
    for (const [key, previousEl, nodes] of content) {
      const el = current[key];
      if (el && el !== previousEl && nodes.length > 0) el.replaceChildren(...nodes);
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
