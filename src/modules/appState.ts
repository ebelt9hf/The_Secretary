import { isPhone } from '../services/touch';
import {
  getAppModeStore,
  isReactMountPendingStore,
  readAppVersion,
} from '../store/appChromeStore';
import { collabDataRepository } from '../store/domain/collabDataStore';
import { notesRepository } from '../store/domain/notesStore';
import { plannerDataRepository } from '../store/domain/plannerDataStore';
import { settingsRepository } from '../store/domain/settingsStore';
import { todosRepository } from '../store/domain/todosStore';
import { filterRepository } from '../store/filterStore';
import { navigationRepository } from '../store/navigationStore';
import { selectionRepository } from '../store/selectionStore';

/**
 * Shared State Repositories & Reactive StateBus.
 * Replaces legacy `js/app-state.js`.
 */

const host = (): Record<string, any> => (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, any>;

export interface Repository<T extends Record<string, any> = Record<string, any>> {
  get: <K extends keyof T>(key: K) => T[K];
  set: <K extends keyof T>(key: K, value: T[K]) => void;
  subscribe: (listener: () => void) => () => void;
  touch: () => void;
  getVersion: () => number;
}

export const StateBus = (() => {
  const _listeners = new Map<string, Set<(payload: unknown, topic: string) => void>>();
  const _wildcardListeners = new Set<(topic: string, payload: unknown) => void>();

  function on(topic: string, callback: (payloadOrTopic: any, maybeTopicOrPayload?: any) => void): () => void {
    if (typeof callback !== 'function') return () => {};
    if (topic === '*') {
      _wildcardListeners.add(callback);
      return () => {
        _wildcardListeners.delete(callback);
      };
    }
    if (!_listeners.has(topic)) {
      _listeners.set(topic, new Set());
    }
    _listeners.get(topic)!.add(callback);
    return () => {
      const set = _listeners.get(topic);
      if (set) {
        set.delete(callback);
        if (set.size === 0) _listeners.delete(topic);
      }
    };
  }

  function emit(topic: string, payload?: unknown): void {
    const exact = _listeners.get(topic);
    if (exact) {
      for (const cb of exact) {
        try {
          cb(payload, topic);
        } catch (e) {
          console.error(`[StateBus] Error in '${topic}' listener:`, e);
        }
      }
    }
    const colonIdx = topic.indexOf(':');
    if (colonIdx !== -1) {
      const nsTopic = `${topic.substring(0, colonIdx)}:*`;
      const ns = _listeners.get(nsTopic);
      if (ns) {
        for (const cb of ns) {
          try {
            cb(payload, topic);
          } catch (e) {
            console.error(`[StateBus] Error in '${nsTopic}' listener:`, e);
          }
        }
      }
    }
    for (const cb of _wildcardListeners) {
      try {
        cb(topic, payload);
      } catch (e) {
        console.error('[StateBus] Error in wildcard listener:', e);
      }
    }
  }

  return { on, emit };
})();

function safeLocalGet(key: string, fallback: string | null = null): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : fallback;
  } catch {
    return fallback;
  }
}

function safeSessionGet(key: string, fallback: string | null = null): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : fallback;
  } catch {
    return fallback;
  }
}

export function installAppStateModule(): void {
  const g = host();

  if (typeof window !== 'undefined' && !window.__SECRETARY_APP_VERSION__) {
    const metaVer = readAppVersion();
    if (metaVer) {
      window.__SECRETARY_APP_VERSION__ = metaVer;
    }
  }

  if (typeof window !== 'undefined' && typeof window.__onSecretaryReactMounted !== 'function') {
    window.__onSecretaryReactMounted = function (fn: () => void) {
      if (typeof fn !== 'function') return;
      if (window.__SECRETARY_REACT_MOUNTED__ || !isReactMountPendingStore()) {
        fn();
      } else {
        (window.__secretaryReactMountQueue = window.__secretaryReactMountQueue || []).push(fn);
      }
    };
  }

  notesRepository.ensureGlobals();
  todosRepository.ensureGlobals();
  plannerDataRepository.ensureGlobals();
  collabDataRepository.ensureGlobals();
  settingsRepository.ensureGlobals();
  navigationRepository.ensureGlobals();
  filterRepository.ensureGlobals();
  selectionRepository.ensureGlobals();

  let notesViewMode = safeLocalGet('secretaryNotesViewMode') || 'map';
  if (notesViewMode === 'tree') notesViewMode = 'map';
  g.notesViewMode = notesViewMode;

  let plannerViewMode = safeLocalGet('secretaryPlannerViewMode') || (isPhone() ? 'today' : '3days');
  g.plannerViewMode = plannerViewMode;

  let laneAxis = safeLocalGet('secretaryLaneAxis') || 'group';
  let collapsedLanes = new Set<string>();
  try {
    collapsedLanes = new Set(JSON.parse(safeLocalGet('secretaryCollapsedLanes') || '[]'));
  } catch {}
  const laneSortMode = safeLocalGet('secretaryLaneSort') || 'recent';
  const weekSubGrouping = safeLocalGet('secretaryWeekSubGrouping') || 'day';
  const weekCutoffWeeks = parseInt(safeLocalGet('secretaryWeekCutoff') || '8', 10) || 8;
  const mapZoomLevel = safeLocalGet('secretaryMapZoomLevel') || 'weeks';

  let collapsedCards = new Set<string>();
  try {
    collapsedCards = new Set(JSON.parse(safeLocalGet('secretaryCollapsedCards') || '[]'));
  } catch {}

  let plannerWorkingDays = [1, 2, 3, 4, 5];
  try {
    const storedWd = safeLocalGet('secretaryWorkingDays');
    if (storedWd) plannerWorkingDays = JSON.parse(storedWd);
  } catch {}

  const rawPlannerWidth = parseInt(safeSessionGet('secretaryPlannerRightPaneWidth') || '320', 10);
  const rawLeftEditorWidth = parseInt(safeSessionGet('secretaryNoteEditorLeftPaneWidth') || '', 10);
  const rawRightEditorWidth = parseInt(safeSessionGet('secretaryNoteEditorPreviewPaneWidth') || '', 10);
  const rawInspectorWidth = parseInt(safeLocalGet('secretaryNoteInspectorPaneWidth') || '', 10);

  const defaults: Record<string, unknown> = {
    rootHandle: null,
    startupState: 'BOOT_MINIMAL',
    metadataBuffer: [],
    metadataById: new Map(),
    metadataByPath: new Map(),
    metadataVersion: 1,
    metadataStorageMode: 'single',
    metadataHydrationProgress: { done: 0, total: 0, running: false },
    metadataShardIndexCache: null,
    perfTelemetry: {
      startup: { mountStartedAt: 0, plannerVisibleMs: 0, hydrationStartedAt: 0, hydrationDurationMs: 0 },
      caches: { htmlHits: 0, htmlMisses: 0, previewHits: 0, previewMisses: 0, collabHits: 0, collabMisses: 0 },
      sharding: { mode: 'single', shardsWritten: 0, shardsDeleted: 0, indexWrites: 0, partialRewriteCount: 0, fullRewriteCount: 0 },
    },
    htmlLRUCache: new Map(),
    previewLRUCache: new Map(),
    collabLRUCache: new Map(),
    HTML_LRU_LIMIT: 200,
    PREVIEW_LRU_LIMIT: 2000,
    COLLAB_LRU_LIMIT: 1000,
    editMode: false,
    groupsRetracted: (safeLocalGet('secretaryGroupsRetracted') || '1') === '1',
    groupNavState: safeLocalGet('secretaryGroupNavState') || 'full',
    _noteClickTimer: null,
    noteTodoTokenMap: {},
    _imgTokenMap: {},
    todoContextMenu: null,
    todoContextMenuHandlers: null,
    laneAxis,
    laneSubcols: {},
    collapsedLanes,
    laneSortMode,
    maximizedLanes: new Set(),
    weekSubGrouping,
    weekCutoffWeeks,
    mapZoomLevel,
    notesTreeOpenNodes: new Set(),
    appLanguage: 'en',
    autoSaveTimer: null,
    focusModeFullScreen: false,
    focusSelectedPaths: null,
    focusNoteCache: {},
    focusSaveTimers: {},
    focusCollapsedNotes: new Set(),
    focusNotesListCollapsed: (safeLocalGet('secretaryFocusNotesListCollapsed') || '1') === '1',
    focusDrawerOpen: (safeLocalGet('secretaryFocusDrawerOpen') || '0') === '1',
    focusDrawerMode: safeLocalGet('secretaryFocusDrawerMode') || null,
    focusNotesTreeEnabled: (safeLocalGet('secretaryFocusNotesTreeEnabled') || '1') === '1',
    focusTreeOpenNodes: new Set(),
    labelManagerState: null,
    collapsedCards,
    notePreviewCache: {},
    cardClickTimers: {},
    _isFocusedMode:
      getAppModeStore() === 'note-window' ||
      (typeof document !== 'undefined' &&
        Boolean(document.body?.classList?.contains('note-window-standalone'))),
    _isMountingFolder: false,
    _windowId: 'w-' + Date.now() + '-' + Math.random().toString(36).slice(2),
    _syncChannel: null,
    pendingDeletes: {},
    currentPlannerWeekStart: null,
    plannerContextMenu: null,
    plannerContextMenuHandlers: null,
    workStartTime: safeLocalGet('secretaryWorkStart') || '09:00',
    workEndTime: safeLocalGet('secretaryWorkEnd') || '18:30',
    defaultPlannerDuration: parseInt(safeLocalGet('secretaryDefaultDuration') || '30', 10) || 30,
    metadataCollapsed: (safeLocalGet('secretaryMetaCollapsed') || '0') === '1',
    relatedNotesOpen: (safeLocalGet('secretaryRelatedNotesOpen') || (isPhone() ? '0' : '1')) === '1',
    plannerWorkingDays,
    plannerShowPast: safeLocalGet('secretaryPlannerShowPast') === '1',
    plannerLeftSidebarCollapsed: safeLocalGet('secretaryPlannerLeftCollapsed') === '1',
    plannerRightSidebarCollapsed: safeLocalGet('secretaryPlannerRightCollapsed') === '1',
    plannerActivePaneTab: safeSessionGet('secretaryPlannerActivePaneTab') || 'unassigned',
    plannerRightPaneWidth: !Number.isNaN(rawPlannerWidth) ? rawPlannerWidth : 320,
    plannerDisplayDateOverride: null,
    plannerInitialFocusDate: null,
    noteEditorLeftPaneWidth: !Number.isNaN(rawLeftEditorWidth) ? rawLeftEditorWidth : null,
    noteEditorRightPaneWidth: !Number.isNaN(rawRightEditorWidth) ? rawRightEditorWidth : null,
    noteInspectorPaneWidth: !Number.isNaN(rawInspectorWidth) ? rawInspectorWidth : null,
    laneLimits: {},
    noteContentCache: {},
    _isApplyingHash: false,
    lastActiveNoteForTab: { notes: null, todos: null, planner: null, team: null, retro: null, prefs: null },
    StateBus,
    noteGraphIndex: {
      forwardLinks: new Map(),
      backlinks: new Map(),
      mentions: new Map(),
      isHydrated: false,
    },
    showEisenhowerCriticalPath: false,
    eisDependencyHoverFocusId: null,
  };

  Object.assign(g, defaults);
  if (typeof globalThis !== 'undefined') {
    Object.assign(globalThis, defaults);
    (globalThis as Record<string, unknown>).StateBus = StateBus;
  }
}
