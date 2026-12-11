export interface StateBusApi {
  on: (topic: string, cb: (payload?: unknown, topic?: string) => void) => () => void;
  emit: (topic: string, payload?: unknown) => void;
}

export interface StashItem {
  id: string;
  filename: string;
  text: string;
  created: string;
}

export interface StashServiceApi {
  list: () => Promise<StashItem[]>;
  add: (text: string) => Promise<StashItem | null>;
  delete: (id: string) => Promise<void>;
  clear: () => Promise<void>;
}

export interface QuickStashProcessedInput {
  text: string;
  tags: string[];
}

export interface QuickStashControllerApi {
  isQuickStashShortcut: (e: KeyboardEvent) => boolean;
  processRawInput: (raw: string) => QuickStashProcessedInput;
  openModal: () => void;
  closeModal: () => void;
  saveFromUI: () => Promise<void>;
  init: () => void;
}

export interface KnowledgeGraphNode {
  id: string;
  title: string;
  group?: string;
  workstream: string;
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface KnowledgeGraphLink {
  source: string;
  target: string;
}

export interface KnowledgeGraphData {
  nodes: KnowledgeGraphNode[];
  links: KnowledgeGraphLink[];
  workstreams: string[];
}

export interface KnowledgeGraphFilteredData {
  nodes: KnowledgeGraphNode[];
  links: KnowledgeGraphLink[];
}

export interface KnowledgeGraphViewerApi {
  workstreamColors: string[];
  buildGraphData: (notesList?: unknown[], graphIndex?: unknown) => KnowledgeGraphData;
  filterGraph: (graphData: KnowledgeGraphData, workstream?: string) => KnowledgeGraphFilteredData;
  stepSimulation: (
    graphData: KnowledgeGraphFilteredData,
    width?: number,
    height?: number,
    alpha?: number,
  ) => void;
  getNodeColor: (workstream: string, workstreamsList?: string[]) => string;
  _getWorldBounds: (
    nodes: KnowledgeGraphNode[],
    width: number,
    height: number,
  ) => { worldWidth: number; worldHeight: number };
  openGraphModal: () => void;
  closeGraphModal: () => void;
}

export interface ToastBridgeApi {
  showToast: (msg: string, isError?: boolean, duration?: number) => void;
  showToastAction: (
    msg: string,
    actionLabel: string,
    actionFn: () => unknown | Promise<unknown>,
    duration?: number,
  ) => void;
  dismissToast: () => void;
}

export interface QuickStashBridgeApi {
  openModal: () => void;
  closeModal: () => void;
  saveFromUI: () => Promise<void>;
}

export interface KnowledgeGraphBridgeApi {
  openGraphModal: () => void;
  closeGraphModal: () => void;
}

export interface TrashItem {
  filename: string;
  title?: string;
  deletedAt?: string | number;
  originalPath?: string;
}

export interface TrashBinBridgeApi {
  openModal: () => Promise<void>;
  refreshList: () => Promise<void>;
  closeModal: () => void;
}

declare global {
  interface Window {
    StateBus?: StateBusApi;
    t?: (key: string, vars?: Record<string, string | number> | string) => string;
    getAppLanguage?: () => string;
    StashService?: StashServiceApi;
    QuickStashController?: QuickStashControllerApi;
    KnowledgeGraphViewer?: KnowledgeGraphViewerApi;
    StorageAPI?: {
      listTrash?: () => Promise<TrashItem[]>;
      restoreFromTrash?: (filename: string) => Promise<void>;
      permanentDeleteFromTrash?: (filename: string) => Promise<void>;
      emptyTrash?: () => Promise<void>;
      readNoteContent?: (path: string) => Promise<string>;
      getNoteFromCache?: (path: string) => string | null | undefined;
    };
    restoreNoteFromTrashUI?: (filename: string) => Promise<void>;
    permanentDeleteTrashUI?: (filename: string) => Promise<void>;
    emptyTrashFromUI?: () => Promise<void>;
    openTrashBinModal?: () => Promise<void>;
    renderTrashBinList?: () => Promise<void>;
    openNoteFromCard?: (path: string) => void;
    renderStashList?: () => void;
    rebuildNoteGraphIndex?: (opts?: { fetchDisk?: boolean }) => Promise<void>;
    noteGraphIndex?: {
      isHydrated?: boolean;
      includesDiskScan?: boolean;
      forwardLinks?: unknown;
      backlinks?: unknown;
    };
    toast?: (msg: string, isError?: boolean) => void;
    toastAction?: (
      msg: string,
      actionLabel: string,
      actionFn: () => unknown | Promise<unknown>,
      duration?: number,
    ) => void;
    __SECRETARY_REACT_MOUNTED__?: boolean;
    __secretaryToastBridge?: ToastBridgeApi;
    __secretaryQuickStashBridge?: QuickStashBridgeApi;
    __secretaryKnowledgeGraphBridge?: KnowledgeGraphBridgeApi;
    __secretaryTrashBinBridge?: TrashBinBridgeApi;
  }
}

export {};
