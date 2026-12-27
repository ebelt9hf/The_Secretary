import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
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
  hostContainers: Partial<Record<NoteEditorHost, HTMLElement | null>>;
  aiControls: NoteEditorAiControlsState;
  nestedNote: NestedNoteState;
  imageStrip: NoteImageStripState;
  selectedNoteCardPath: string | undefined;
}

const store = createExternalStore<NoteEditorHostStoreState>({
  host: 'overlay',
  hostContainers: {},
  aiControls: { ...DEFAULT_AI_CONTROLS },
  nestedNote: { ...DEFAULT_NESTED_NOTE },
  imageStrip: { ...DEFAULT_IMAGE_STRIP },
  selectedNoteCardPath: undefined,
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
let titleInputElement: HTMLInputElement | null = null;
let dateInputElement: HTMLInputElement | null = null;
let leftPaneElement: HTMLDivElement | null = null;
let editorPageElement: HTMLDivElement | null = null;
let noteEditOverlayElement: HTMLElement | null = null;
let nestedNoteOverlayElement: HTMLElement | null = null;
let overlayPanelElement: HTMLElement | null = null;
let overlayMainLayoutElement: HTMLDivElement | null = null;
let noteEditContainerElement: HTMLDivElement | null = null;
let inspectorPanelElement: HTMLDivElement | null = null;
let inspectorResizeHandleElement: HTMLDivElement | null = null;
let decisionPickerElement: HTMLDivElement | null = null;
let workstreamChipSelectorElement: HTMLDivElement | null = null;
let formatAaPopoverElement: HTMLDivElement | null = null;
let formatAaButtonElement: HTMLButtonElement | null = null;
let insertItemsPopoverElement: HTMLDivElement | null = null;
let insertItemsButtonElement: HTMLButtonElement | null = null;
let todoLinkButtonElement: HTMLButtonElement | null = null;
let linkNoteButtonElement: HTMLButtonElement | null = null;
let summaryAiButtonElement: HTMLButtonElement | null = null;
let recoveredNotesModalElement: HTMLElement | null = null;

const containerElementRegistry = new Map<string, HTMLElement>();
const containerRefRegistrarCache = new Map<string, (el: HTMLElement | null) => void>();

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

export function registerTitleInputElement(el: HTMLInputElement | null): void {
  titleInputElement = el;
}

export function getTitleInputElement(): HTMLInputElement | null {
  return titleInputElement;
}

export function registerDateInputElement(el: HTMLInputElement | null): void {
  dateInputElement = el;
}

export function getDateInputElement(): HTMLInputElement | null {
  return dateInputElement;
}

export function registerLeftPaneElement(el: HTMLDivElement | null): void {
  leftPaneElement = el;
}

export function getLeftPaneElement(): HTMLDivElement | null {
  return leftPaneElement;
}

export function registerEditorPageElement(el: HTMLDivElement | null): void {
  editorPageElement = el;
}

export function getEditorPageElement(): HTMLDivElement | null {
  return editorPageElement;
}

export function registerNoteEditOverlayElement(el: HTMLElement | null): void {
  noteEditOverlayElement = el;
}

export function getNoteEditOverlayElement(): HTMLElement | null {
  return noteEditOverlayElement;
}

export function registerNestedNoteOverlayElement(el: HTMLElement | null): void {
  nestedNoteOverlayElement = el;
}

export function getNestedNoteOverlayElement(): HTMLElement | null {
  return nestedNoteOverlayElement;
}

export function registerOverlayPanelElement(el: HTMLElement | null): void {
  overlayPanelElement = el;
}

export function getOverlayPanelElement(): HTMLElement | null {
  return overlayPanelElement;
}

export function registerOverlayMainLayoutElement(el: HTMLDivElement | null): void {
  overlayMainLayoutElement = el;
}

export function getOverlayMainLayoutElement(): HTMLDivElement | null {
  return overlayMainLayoutElement;
}

export function registerNoteEditContainerElement(el: HTMLDivElement | null): void {
  noteEditContainerElement = el;
}

export function getNoteEditContainerElement(): HTMLDivElement | null {
  return noteEditContainerElement;
}

export function registerInspectorPanelElement(el: HTMLDivElement | null): void {
  inspectorPanelElement = el;
}

export function getInspectorPanelElement(): HTMLDivElement | null {
  return inspectorPanelElement;
}

export function registerInspectorResizeHandleElement(el: HTMLDivElement | null): void {
  inspectorResizeHandleElement = el;
}

export function getInspectorResizeHandleElement(): HTMLDivElement | null {
  return inspectorResizeHandleElement;
}

export function registerDecisionPickerElement(el: HTMLDivElement | null): void {
  decisionPickerElement = el;
}

export function getDecisionPickerElement(): HTMLDivElement | null {
  return decisionPickerElement;
}

export function registerWorkstreamChipSelectorElement(el: HTMLDivElement | null): void {
  workstreamChipSelectorElement = el;
}

export function getWorkstreamChipSelectorElement(): HTMLDivElement | null {
  return workstreamChipSelectorElement;
}

export function registerFormatAaPopoverElement(el: HTMLDivElement | null): void {
  formatAaPopoverElement = el;
}

export function getFormatAaPopoverElement(): HTMLDivElement | null {
  return formatAaPopoverElement;
}

export function registerFormatAaButtonElement(el: HTMLButtonElement | null): void {
  formatAaButtonElement = el;
}

export function getFormatAaButtonElement(): HTMLButtonElement | null {
  return formatAaButtonElement;
}

export function registerInsertItemsPopoverElement(el: HTMLDivElement | null): void {
  insertItemsPopoverElement = el;
}

export function getInsertItemsPopoverElement(): HTMLDivElement | null {
  return insertItemsPopoverElement;
}

export function registerInsertItemsButtonElement(el: HTMLButtonElement | null): void {
  insertItemsButtonElement = el;
}

export function getInsertItemsButtonElement(): HTMLButtonElement | null {
  return insertItemsButtonElement;
}

export function registerTodoLinkButtonElement(el: HTMLButtonElement | null): void {
  todoLinkButtonElement = el;
}

export function getTodoLinkButtonElement(): HTMLButtonElement | null {
  return todoLinkButtonElement;
}

export function registerLinkNoteButtonElement(el: HTMLButtonElement | null): void {
  linkNoteButtonElement = el;
}

export function getLinkNoteButtonElement(): HTMLButtonElement | null {
  return linkNoteButtonElement;
}

export function registerSummaryAiButtonElement(el: HTMLButtonElement | null): void {
  summaryAiButtonElement = el;
}

export function getSummaryAiButtonElement(): HTMLButtonElement | null {
  return summaryAiButtonElement;
}

export function registerRecoveredNotesModalElement(el: HTMLElement | null): void {
  recoveredNotesModalElement = el;
}

export function getRecoveredNotesModalElement(): HTMLElement | null {
  return recoveredNotesModalElement;
}

export function registerContainerElement(id: string, el: HTMLElement | null): void {
  if (!id) return;
  if (el) {
    containerElementRegistry.set(id, el);
  } else {
    containerElementRegistry.delete(id);
  }
}

export function getContainerElement(id: string): HTMLElement | null {
  if (!id) return null;
  return containerElementRegistry.get(id) ?? null;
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
  mainEditorElement = null;
  summaryEditorElement = null;
  titleInputElement = null;
  dateInputElement = null;
  leftPaneElement = null;
  editorPageElement = null;
  noteEditOverlayElement = null;
  nestedNoteOverlayElement = null;
  overlayPanelElement = null;
  overlayMainLayoutElement = null;
  noteEditContainerElement = null;
  inspectorPanelElement = null;
  inspectorResizeHandleElement = null;
  decisionPickerElement = null;
  workstreamChipSelectorElement = null;
  formatAaPopoverElement = null;
  formatAaButtonElement = null;
  insertItemsPopoverElement = null;
  insertItemsButtonElement = null;
  todoLinkButtonElement = null;
  linkNoteButtonElement = null;
  summaryAiButtonElement = null;
  recoveredNotesModalElement = null;
  store.setState({
    host: 'overlay',
    hostContainers: {},
    aiControls: { ...DEFAULT_AI_CONTROLS },
    nestedNote: { ...DEFAULT_NESTED_NOTE },
    imageStrip: { ...DEFAULT_IMAGE_STRIP },
    selectedNoteCardPath: undefined,
  });
}

export const useNoteEditorHost = (): NoteEditorHost => store.useSelector((s) => s.host);

export const useNoteEditorHostContainer = (host: NoteEditorHost): HTMLElement | null =>
  store.useSelector((s) => s.hostContainers[host] ?? null);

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
