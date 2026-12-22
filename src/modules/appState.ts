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

function createRepository<T extends Record<string, any>>(
  values: T,
  { withGlobals = true }: { withGlobals?: boolean } = {},
): Repository<T> {
  const listeners = new Set<() => void>();
  let version = 0;

  function touch() {
    version += 1;
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (e) {
        console.error('[SecretaryState] Error in listener:', e);
      }
    }
  }

  function set<K extends keyof T>(key: K, value: T[K]) {
    values[key] = value;
    touch();
  }

  for (const key of withGlobals ? Object.keys(values) : []) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      get: () => values[key],
      set: (value) => set(key as keyof T, value),
    });
  }

  return {
    get: (key) => values[key],
    set,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    touch,
    getVersion: () => version,
  };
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

  if (typeof window !== 'undefined' && !window.__SECRETARY_APP_VERSION__ && typeof document !== 'undefined') {
    const metaVer = document.querySelector('meta[name="secretary-version"]')?.getAttribute('content')?.trim();
    if (metaVer) {
      window.__SECRETARY_APP_VERSION__ = metaVer;
    }
  }

  if (typeof window !== 'undefined' && typeof window.__onSecretaryReactMounted !== 'function') {
    window.__onSecretaryReactMounted = function (fn: () => void) {
      if (typeof fn !== 'function') return;
      if (
        window.__SECRETARY_REACT_MOUNTED__ ||
        (typeof document !== 'undefined' && !document.getElementById('react-root'))
      ) {
        fn();
      } else {
        (window.__secretaryReactMountQueue = window.__secretaryReactMountQueue || []).push(fn);
      }
    };
  }

  g.SecretaryState = {
    notes: createRepository({
      manifest: Array.isArray(g.manifest) ? g.manifest : [],
    }),
    todos: createRepository({
      todosManifest: Array.isArray(g.todosManifest) ? g.todosManifest : [],
      todosLoadState: 'idle',
    }),
    planner: createRepository({
      plannerEvents: Array.isArray(g.plannerEvents) ? g.plannerEvents : [],
      plannerLoadState: 'idle',
    }),
    collab: createRepository({
      colleaguesDb: g.colleaguesDb ?? null,
      colleaguesById: new Map(),
      colleaguesByNormLabel: new Map(),
      colleaguesLoadState: 'idle',
      decisionsList: Array.isArray(g.decisionsList) ? g.decisionsList : [],
      pendingDecisionsList: Array.isArray(g.pendingDecisionsList) ? g.pendingDecisionsList : [],
    }),
    settings: createRepository({
      settings: g.settings,
    }),
  };

  g.SecretaryUI = {
    navigation: createRepository({
      screen: 'connect',
      activeTab: 'notes',
      boardMode: 'notes',
      notesViewMode: 'map',
      plannerViewMode: '3days',
    }),
    filter: createRepository({
      activeFilter: null,
      activeGroup: 'All',
      searchQuery: '',
      searchInContent: true,
      searchCaseSensitive: false,
      searchRegex: false,
      showDoneTodos: false,
    }),
    selection: createRepository({
      currentNote: null,
      selectedPlannerEventId: null,
      notesReaderTarget: null,
      expandedLaneVal: null,
    }),
    overlays: createRepository(
      {
        noteEdit: false,
        nestedNote: false,
        todoEdit: false,
        todoMatrixPicker: false,
        dailyReview: false,
      },
      { withGlobals: false },
    ),
    noteEditor: createRepository(
      {
        title: '',
        date: '',
        groupTags: [],
        majorTags: [],
        topicTags: [],
        extraTags: [],
        isMetaCollapsed: false,
        hasMetaProposal: false,
        summaryProposal: null,
        isReloadBannerVisible: false,
        isConflictBannerVisible: false,
        isValidateVisible: false,
        isViewMode: false,
        isExternalLocked: false,
        isRefactorLocked: false,
        isMetaNoAnim: false,
        isBusy: false,
        isPanelFaded: false,
        isBackVisible: false,
        isDeleteVisible: false,
        isNewWindowVisible: false,
        isCloseVisible: true,
        isNoteReviewed: false,
        metaTitlePreview: '',
        saveIndicator: { state: '', label: '', interval: '', tooltip: '' },
        overlayZIndex: '',
        zoomLabel: '100%',
        formatStates: {},
        hasTodoTag: false,
        isSummaryFocused: false,
        formatPopover: null,
        insertPopover: null,
      },
      { withGlobals: false },
    ),
    newNoteDraft: createRepository(
      {
        title: '',
        date: '',
        content: '',
        group: '',
        major: '',
        topic: '',
      },
      { withGlobals: false },
    ),
    newTodoDraft: createRepository(
      {
        title: '',
        text: '',
        context: '',
        dueDate: '',
        priority: '',
        isPriorityPinned: false,
        schedule: '',
        owner: '',
        askedBy: '',
      },
      { withGlobals: false },
    ),
    shareExport: createRepository(
      {
        text: '',
        emailPreview: '',
        isCopied: false,
        isHistoryEmpty: false,
      },
      { withGlobals: false },
    ),
    templatePicker: createRepository(
      {
        lang: '',
        isMerge: false,
        isMergeVisible: false,
      },
      { withGlobals: false },
    ),
    cloudSync: createRepository(
      {
        isRememberPassphraseVisible: false,
        isPassphraseRemembered: false,
        isReconcileVisible: false,
        reconcileProgress: '',
        setupEmail: '',
        customConfigJson: '',
        isCustomConfigOpen: false,
      },
      { withGlobals: false },
    ),
    startScreen: createRepository(
      {
        resumeFolderName: null,
        step: 'welcome',
        isBusy: true,
        statusText: '',
        isProgressVisible: false,
        progressPercent: 0,
        progressText: '',
        isUrlCopied: false,
        workspaceLabel: '',
      },
      { withGlobals: false },
    ),
    refactor: createRepository(
      {
        isPreviewVisible: false,
        isClarificationsOpen: false,
        clarificationAnswers: {},
        isProposalsOpen: false,
        activeTab: null,
        isOptionCAvailable: false,
        tabMetrics: null,
        isTabEdited: false,
        isFeedbackDrawerOpen: false,
        feedbackText: '',
        busyAction: null,
        actionsReview: null,
        progress: null,
      },
      { withGlobals: false },
    ),
  };

  let notesViewMode = safeLocalGet('secretaryNotesViewMode') || 'map';
  if (notesViewMode === 'tree') notesViewMode = 'map';
  g.notesViewMode = notesViewMode;

  let plannerViewMode = safeLocalGet('secretaryPlannerViewMode') || '3days';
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
      typeof document !== 'undefined' &&
      Boolean(
        document.getElementById('react-root')?.dataset?.appMode === 'note-window' ||
          document.body?.classList?.contains('note-window-standalone'),
      ),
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
    relatedNotesOpen: (safeLocalGet('secretaryRelatedNotesOpen') || '1') === '1',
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

export function installSecretaryUiOnly(): void {
  const g = host();
  if (!g.SecretaryUI) {
    g.SecretaryUI = {
      navigation: createRepository(
        {
          screen: 'connect',
          activeTab: 'notes',
          boardMode: 'notes',
          notesViewMode: 'map',
          plannerViewMode: '3days',
        },
        { withGlobals: false },
      ),
      filter: createRepository(
        {
          activeFilter: null,
          activeGroup: 'All',
          searchQuery: '',
          searchInContent: true,
          searchCaseSensitive: false,
          searchRegex: false,
          showDoneTodos: false,
        },
        { withGlobals: false },
      ),
      selection: createRepository(
        {
          currentNote: null,
          selectedPlannerEventId: null,
          notesReaderTarget: null,
          expandedLaneVal: null,
        },
        { withGlobals: false },
      ),
      overlays: createRepository(
        {
          noteEdit: false,
          nestedNote: false,
          todoEdit: false,
          todoMatrixPicker: false,
          dailyReview: false,
        },
        { withGlobals: false },
      ),
      noteEditor: createRepository(
        {
          title: '',
          date: '',
          groupTags: [],
          majorTags: [],
          topicTags: [],
          extraTags: [],
          isMetaCollapsed: false,
          hasMetaProposal: false,
          summaryProposal: null,
          isReloadBannerVisible: false,
          isConflictBannerVisible: false,
          isValidateVisible: false,
          isViewMode: false,
          isExternalLocked: false,
          isRefactorLocked: false,
          isMetaNoAnim: false,
          isBusy: false,
          isPanelFaded: false,
          isBackVisible: false,
          isDeleteVisible: false,
          isNewWindowVisible: false,
          isCloseVisible: true,
          isNoteReviewed: false,
          metaTitlePreview: '',
          saveIndicator: { state: '', label: '', interval: '', tooltip: '' },
          overlayZIndex: '',
          zoomLabel: '100%',
          formatStates: {},
          hasTodoTag: false,
          isSummaryFocused: false,
          formatPopover: null,
          insertPopover: null,
        },
        { withGlobals: false },
      ),
      newNoteDraft: createRepository(
        { title: '', date: '', content: '', group: '', major: '', topic: '' },
        { withGlobals: false },
      ),
      newTodoDraft: createRepository(
        { title: '', text: '', context: '', dueDate: '', priority: '', isPriorityPinned: false, schedule: '', owner: '', askedBy: '' },
        { withGlobals: false },
      ),
      shareExport: createRepository(
        { text: '', emailPreview: '', isCopied: false, isHistoryEmpty: false },
        { withGlobals: false },
      ),
      templatePicker: createRepository(
        { lang: '', isMerge: false, isMergeVisible: false },
        { withGlobals: false },
      ),
      cloudSync: createRepository(
        { isRememberPassphraseVisible: false, isPassphraseRemembered: false, isReconcileVisible: false, reconcileProgress: '', setupEmail: '', customConfigJson: '', isCustomConfigOpen: false },
        { withGlobals: false },
      ),
      startScreen: createRepository(
        { resumeFolderName: null, step: 'welcome', isBusy: true, statusText: '', isProgressVisible: false, progressPercent: 0, progressText: '', isUrlCopied: false, workspaceLabel: '' },
        { withGlobals: false },
      ),
      refactor: createRepository(
        { isPreviewVisible: false, isClarificationsOpen: false, clarificationAnswers: {}, isProposalsOpen: false, activeTab: null, isOptionCAvailable: false, tabMetrics: null, isTabEdited: false, isFeedbackDrawerOpen: false, feedbackText: '', busyAction: null, actionsReview: null, progress: null },
        { withGlobals: false },
      ),
    };
  }
}
