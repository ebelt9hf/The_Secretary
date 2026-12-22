'use strict';

if (typeof window !== 'undefined' && !window.__SECRETARY_APP_VERSION__ && typeof document !== 'undefined') {
  const metaVer = document.querySelector('meta[name="secretary-version"]')?.getAttribute('content')?.trim();
  if (metaVer) {
    window.__SECRETARY_APP_VERSION__ = metaVer;
  }
}

if (typeof window !== 'undefined' && typeof window.__onSecretaryReactMounted !== 'function') {
  window.__onSecretaryReactMounted = function(fn) {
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

// ═══ Shared State ═══
/**
 * Repositories hold the values that classic scripts and React share. `SecretaryState` has the
 * app's data, one repository per domain. `SecretaryUI` has what the user is looking at, which
 * is never saved as data; code that loads, saves or syncs data should not depend on it.
 *
 * Every value is also a global of the same name: `manifest`, `window.manifest` and
 * `SecretaryState.notes.get('manifest')` are the same thing, and assigning it notifies subscribers.
 * Add, replace or remove entries by assigning a new list. Code that edits an entry itself
 * (`note.title = ...`) calls `touch()` to announce it; the functions that save notes and todos do.
 */
(() => {
  // `withGlobals: false` keeps the keys off `globalThis`: UI repositories use short names
  // (`title`, `date`, `text`) that would clash with browser and app globals.
  function createRepository(values, { withGlobals = true } = {}) {
    const listeners = new Set();
    let version = 0;

    function touch() {
      version += 1;
      for (const listener of [...listeners]) {
        try { listener(); } catch (e) { console.error('[SecretaryState] Error in listener:', e); }
      }
    }

    function set(key, value) {
      values[key] = value;
      touch();
    }

    for (const key of withGlobals ? Object.keys(values) : []) {
      Object.defineProperty(globalThis, key, {
        configurable: true,
        enumerable: true,
        get: () => values[key],
        set: (value) => set(key, value),
      });
    }

    return {
      get: (key) => values[key],
      set,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      touch,
      // Grows with every change, so React also notices changes that keep the same array or object.
      getVersion: () => version,
    };
  }

  globalThis.SecretaryState = {
    notes: createRepository({
      manifest: [],                     // array of {title,path,group_tags,...,date,modified}
    }),
    todos: createRepository({
      todosManifest: [],                // array of todo objects — the single source of truth
      todosLoadState: 'idle',           // idle | loading | partial | ready | error
    }),
    planner: createRepository({
      plannerEvents: [],
      plannerLoadState: 'idle',         // idle | loading | ready | error
    }),
    collab: createRepository({
      colleaguesDb: null,               // { version, me, colleagues[], teams[] }
      colleaguesById: new Map(),
      colleaguesByNormLabel: new Map(),
      colleaguesLoadState: 'idle',      // idle | loading | ready | error
      decisionsList: [],                // list of { text, noteId, noteTitle, notePath, date }
      pendingDecisionsList: [],
    }),
    settings: createRepository({
      settings: undefined,              // app-settings.js assigns the defaults
    }),
  };

  globalThis.SecretaryUI = {
    navigation: createRepository({
      screen: 'connect',                // 'connect' | 'main'
      activeTab: 'notes',               // change it with switchTab(), which also shows the panel
      boardMode: 'notes',               // 'notes' | 'todos'
      notesViewMode: 'map',             // 'map' | 'reader'
      plannerViewMode: '3days',         // 'today' | '3days' | '5days' | 'week'
    }),
    filter: createRepository({
      activeFilter: null,               // { type:'group'|'major'|'topic'|'workstream', value }
      activeGroup: 'All',
      searchQuery: '',
      searchInContent: true,
      searchCaseSensitive: false,
      searchRegex: false,
      showDoneTodos: false,
    }),
    selection: createRepository({
      currentNote: null,                // { path, title, date, group_tags, …, originalHTML }
      selectedPlannerEventId: null,
      notesReaderTarget: null,          // { type: 'group'|'major'|'topic'|'milestone'|…, value }
      expandedLaneVal: null,            // lane open in focus view (null = normal board)
    }),
    // Step 3.4: state of overlays and forms that React renders. These keys are not globals.
    // Owners and keys: development/migration/3.4-contract.md.
    overlays: createRepository({
      noteEdit: false,                  // true while each overlay is open
      nestedNote: false,
      todoEdit: false,
      todoMatrixPicker: false,
      dailyReview: false,
    }, { withGlobals: false }),
    noteEditor: createRepository({
      title: '',
      date: '',
      groupTags: [],
      majorTags: [],
      topicTags: [],
      extraTags: [],
      isMetaCollapsed: false,
      hasMetaProposal: false,
      summaryProposal: null,            // null | { index, body }
      isReloadBannerVisible: false,
      isConflictBannerVisible: false,
      isValidateVisible: false,
      // Agent D's own keys (note editor header, toolbar and overlay host).
      isViewMode: false,                // view mode: read-only body, toolbar hidden
      isExternalLocked: false,          // locked because the note is open in another window
      isRefactorLocked: false,          // locked while Perfect Note refactoring runs
      isMetaNoAnim: false,              // true while the metadata collapse must not animate
      isBusy: false,                    // panel class overlay-busy while the note closes
      isPanelFaded: false,              // panel faded while a dedicated note window deletes its note
      isBackVisible: false,
      isDeleteVisible: false,
      isNewWindowVisible: false,
      isCloseVisible: true,
      isNoteReviewed: false,
      metaTitlePreview: '',
      saveIndicator: { state: '', label: '', interval: '', tooltip: '' },
      overlayZIndex: '',                // '' | '1000' | '3500'
      zoomLabel: '100%',
      formatStates: {},                 // { bold, italic, …, ul, ol, checklist, hasActiveStyle }
      hasTodoTag: false,                // marks the 'Task' entry of the Insert menu
      isSummaryFocused: false,          // restricts some toolbar buttons
      formatPopover: null,              // null | { top, left } while 'Aa' is open
      insertPopover: null,              // null | { top, left } while 'Insert' is open
    }, { withGlobals: false }),
    newNoteDraft: createRepository({
      title: '',
      date: '',
      content: '',
      group: '',
      major: '',
      topic: '',
    }, { withGlobals: false }),
    newTodoDraft: createRepository({
      title: '',
      text: '',
      context: '',
      dueDate: '',
      priority: '',
      isPriorityPinned: false,
      schedule: '',
      owner: '',
      askedBy: '',
    }, { withGlobals: false }),
    shareExport: createRepository({
      text: '',
      emailPreview: '',
      isCopied: false,
      isHistoryEmpty: false,
    }, { withGlobals: false }),
    templatePicker: createRepository({
      lang: '',
      isMerge: false,
      isMergeVisible: false,
    }, { withGlobals: false }),
    // Step 3.5. Owners and keys: development/migration/3.5-contract.md. Never put a passphrase here.
    cloudSync: createRepository({
      isRememberPassphraseVisible: false, // the "remember passphrase" row in the preferences
      isPassphraseRemembered: false,
      isReconcileVisible: false,          // the "reconcile backup" button in the preferences
      reconcileProgress: '',              // shown on that button while it runs, else empty
      setupEmail: '',
      customConfigJson: '',
      isCustomConfigOpen: false,
    }, { withGlobals: false }),
    startScreen: createRepository({
      resumeFolderName: null,             // folder that can be reopened with one click, or null
      step: 'welcome',                    // 'welcome' | 'setup'
      isBusy: true,                       // until the app knows whether it opens a workspace by itself
      statusText: '',
      isProgressVisible: false,
      progressPercent: 0,
      progressText: '',
      isUrlCopied: false,                 // true for a moment after the app's link was copied
      workspaceLabel: '',                 // name of the open workspace, shown in the notes toolbar
    }, { withGlobals: false }),
    refactor: createRepository({
      isPreviewVisible: false,
      // Agent C (js/app-llm-refactor.js): the Perfect Note modals and the editor's progress banner.
      isClarificationsOpen: false,
      clarificationAnswers: {},         // { [questionId]: answer }
      isProposalsOpen: false,
      activeTab: null,                  // 'A' | 'B' | 'C' | 'original' | 'scratchpad' | null
      isOptionCAvailable: false,        // shows the Option C tab
      tabMetrics: null,                 // { words, diffPercent, readMinutes } of the shown proposal
      isTabEdited: false,               // the shown proposal differs from what the agent wrote
      isFeedbackDrawerOpen: false,
      feedbackText: '',
      busyAction: null,                 // null | 'reperfect' | 'optionC'
      actionsReview: null,              // { id, tabKey, decisions, todos, colleagues, notes } of the shown proposal
      progress: null,                   // { pct, title, status, thinkingHtml } while the agent works
    }, { withGlobals: false }),
  };
})();

// ── Secretary: State ──
// ═══ State ═══
let rootHandle  = null;
let startupState = 'BOOT_MINIMAL';  // BOOT_MINIMAL | BOOT_HYDRATING | BOOT_READY

// Metadata buffer state (lightweight planner/board note index)
let metadataBuffer = [];
let metadataById = new Map();
let metadataByPath = new Map();
let metadataVersion = 1;
let metadataStorageMode = 'single'; // single | sharded
let metadataHydrationProgress = { done: 0, total: 0, running: false };
let metadataShardIndexCache = null;

// Runtime telemetry (lightweight, in-memory)
let perfTelemetry = {
  startup: {
    mountStartedAt: 0,
    plannerVisibleMs: 0,
    hydrationStartedAt: 0,
    hydrationDurationMs: 0,
  },
  caches: {
    htmlHits: 0,
    htmlMisses: 0,
    previewHits: 0,
    previewMisses: 0,
    collabHits: 0,
    collabMisses: 0,
  },
  sharding: {
    mode: 'single',
    shardsWritten: 0,
    shardsDeleted: 0,
    indexWrites: 0,
    partialRewriteCount: 0,
    fullRewriteCount: 0,
  },
};

// Bounded caches (LRU semantics via insertion order in Map)
let htmlLRUCache = new Map();      // path -> { modified, text, rawContent? }
let previewLRUCache = new Map();   // path -> { text, highlights }
let collabLRUCache = new Map();    // path -> { modified, decisions, mentions, delegations }
const HTML_LRU_LIMIT = 200;
const PREVIEW_LRU_LIMIT = 2000;
const COLLAB_LRU_LIMIT = 1000;
let editMode    = false;
let groupsRetracted = (localStorage.getItem('secretaryGroupsRetracted') || '1') === '1';
let groupNavState   = localStorage.getItem('secretaryGroupNavState') || 'full';
let _noteClickTimer = null;
let noteTodoTokenMap = {};
let _imgTokenMap = {};
let todoContextMenu = null;
let todoContextMenuHandlers = null;

let laneAxis = 'group'; // 'group' | 'major' | 'week'
let laneSubcols = {};   // { laneVal: activeSubCol }
let collapsedLanes = new Set();
let laneSortMode = 'recent'; // 'recent' or 'alpha'
let maximizedLanes = new Set(); // lanes expanded inline to show multiple rows (session-only)
let weekSubGrouping = 'day';  // 'day' | 'group' | 'major' | 'topic'
let weekCutoffWeeks = 8;       // notes older than this many weeks appear in "Older Notes" lane
let mapZoomLevel = 'weeks';   // 'weeks' | 'months' | 'years'
let notesTreeOpenNodes = new Set();
let appLanguage = 'en';
let autoSaveTimer = null;
try { laneAxis = localStorage.getItem('secretaryLaneAxis') || 'group'; } catch(e) {}
try { collapsedLanes = new Set(JSON.parse(localStorage.getItem('secretaryCollapsedLanes')||'[]')); } catch(e) {}
try { laneSortMode = localStorage.getItem('secretaryLaneSort') || laneSortMode; } catch(e) {}
try { weekSubGrouping = localStorage.getItem('secretaryWeekSubGrouping') || 'day'; } catch(e) {}
try { weekCutoffWeeks = parseInt(localStorage.getItem('secretaryWeekCutoff') || '8') || 8; } catch(e) {}
try { notesViewMode = localStorage.getItem('secretaryNotesViewMode') || 'map'; } catch(e) {}
if (notesViewMode === 'tree') notesViewMode = 'map';
try { mapZoomLevel = localStorage.getItem('secretaryMapZoomLevel') || 'weeks'; } catch(e) {}

// Lane Focus View state
let focusModeFullScreen  = false;
let focusSelectedPaths   = null;   // Set of visible paths; null = all
let focusNoteCache       = {};     // path → { html, md }
let focusSaveTimers      = {};     // path → debounce timer
let focusCollapsedNotes  = new Set(); // paths minimised in expanded lane view
let focusNotesListCollapsed = (localStorage.getItem('secretaryFocusNotesListCollapsed') || '1') === '1';
// Focus drawer state (hidden by default). mode: 'tags' | 'notes' | null
let focusDrawerOpen = (localStorage.getItem('secretaryFocusDrawerOpen') || '0') === '1';
let focusDrawerMode = localStorage.getItem('secretaryFocusDrawerMode') || null;
// Whether the notes list uses a hierarchical tree (group → major → topic → note). Default enabled.
let focusNotesTreeEnabled = (localStorage.getItem('secretaryFocusNotesTreeEnabled') || '1') === '1';
// Track which tree nodes are open in the expanded lane view (keeps UX between re-renders).
let focusTreeOpenNodes = new Set();
let labelManagerState    = null;   // { type, label, tab, partitionType, promoteType }

// Main-board note card state
let collapsedCards   = new Set();
try { collapsedCards = new Set(JSON.parse(localStorage.getItem('secretaryCollapsedCards')||'[]')); } catch(e) {}
let notePreviewCache = {};     // path → { text, highlights }
let cardClickTimers  = {};     // path → timeout for single/double-click detection

// Multi-window support
let _isFocusedMode = typeof document !== 'undefined' && Boolean(
  document.getElementById('react-root')?.dataset?.appMode === 'note-window' ||
  document.body?.classList?.contains('note-window-standalone')
);        // true when app loaded in standalone note window or with #note=<id> in URL
let _isMountingFolder = false;     // true while mountFolder is executing
let _windowId = 'w-' + Date.now() + '-' + Math.random().toString(36).slice(2);
let _syncChannel = null;           // BroadcastChannel, created in mountFolder
let pendingDeletes = {};           // path -> { manifestEntry, timer } for undoable deletes

// Planner State
let currentPlannerWeekStart = null; // Date (Monday of the active week)
let plannerContextMenu = null;
let plannerContextMenuHandlers = null;

// Work schedule settings
let workStartTime = '09:00';
let workEndTime = '18:30';
try { workStartTime = localStorage.getItem('secretaryWorkStart') || '09:00'; } catch(e) {}
try { workEndTime = localStorage.getItem('secretaryWorkEnd') || '18:30'; } catch(e) {}

// Default event/block duration for planner
let defaultPlannerDuration = 30;
try { defaultPlannerDuration = parseInt(localStorage.getItem('secretaryDefaultDuration') || '30') || 30; } catch(e) {}

// Note editor collapse state
let metadataCollapsed = false;
try { metadataCollapsed = (localStorage.getItem('secretaryMetaCollapsed') || '0') === '1'; } catch(e) {}

// Related notes panel open state in overlay
let relatedNotesOpen = true;
try { relatedNotesOpen = (localStorage.getItem('secretaryRelatedNotesOpen') || '1') === '1'; } catch(e) {}

// Dynamic planner views and collapsible panels state
let plannerWorkingDays = [1, 2, 3, 4, 5];
try {
  const storedWd = localStorage.getItem('secretaryWorkingDays');
  if (storedWd) plannerWorkingDays = JSON.parse(storedWd);
} catch(e) {}

try { plannerViewMode = localStorage.getItem('secretaryPlannerViewMode') || '3days'; } catch(e) {}

let plannerShowPast = false;
try { plannerShowPast = localStorage.getItem('secretaryPlannerShowPast') === '1'; } catch(e) {}

let plannerLeftSidebarCollapsed = false;
try { plannerLeftSidebarCollapsed = localStorage.getItem('secretaryPlannerLeftCollapsed') === '1'; } catch(e) {}

let plannerRightSidebarCollapsed = false;
try { plannerRightSidebarCollapsed = localStorage.getItem('secretaryPlannerRightCollapsed') === '1'; } catch(e) {}

let plannerActivePaneTab = 'unassigned'; // 'unassigned' | 'notdone' | 'details'
try { plannerActivePaneTab = sessionStorage.getItem('secretaryPlannerActivePaneTab') || 'unassigned'; } catch(e) {}

let plannerRightPaneWidth = 320;
try {
  const _w = parseInt(sessionStorage.getItem('secretaryPlannerRightPaneWidth') || '320', 10);
  if (!isNaN(_w)) plannerRightPaneWidth = _w;
} catch(e) {}

let plannerDisplayDateOverride = null;
let plannerInitialFocusDate = null;

let noteEditorLeftPaneWidth = null;
try {
  const _w = parseInt(sessionStorage.getItem('secretaryNoteEditorLeftPaneWidth') || '', 10);
  if (!isNaN(_w)) noteEditorLeftPaneWidth = _w;
} catch(e) {}

let noteEditorRightPaneWidth = null;
try {
  const _w = parseInt(sessionStorage.getItem('secretaryNoteEditorPreviewPaneWidth') || '', 10);
  if (!isNaN(_w)) noteEditorRightPaneWidth = _w;
} catch(e) {}

let noteInspectorPaneWidth = null;
try {
  const _w = parseInt(localStorage.getItem('secretaryNoteInspectorPaneWidth') || '', 10);
  if (!isNaN(_w)) noteInspectorPaneWidth = _w;
} catch(e) {}

// Pagination, search cache, and hash routing states
let laneLimits = {};           // laneVal -> current rendered limit
let noteContentCache = {};     // path -> { modified, text }
let _isApplyingHash = false;
let lastActiveNoteForTab = { notes: null, todos: null, planner: null, team: null, retro: null, prefs: null };

// ═══ Reactive Keyed State Bus ═══
const StateBus = (() => {
  const _listeners = new Map(); // topic -> Set<callback>
  const _wildcardListeners = new Set(); // fn(topic, payload)

  function on(topic, callback) {
    if (typeof callback !== 'function') return () => {};
    if (topic === '*') {
      _wildcardListeners.add(callback);
      return () => _wildcardListeners.delete(callback);
    }
    if (!_listeners.has(topic)) {
      _listeners.set(topic, new Set());
    }
    _listeners.get(topic).add(callback);
    return () => {
      const set = _listeners.get(topic);
      if (set) {
        set.delete(callback);
        if (set.size === 0) _listeners.delete(topic);
      }
    };
  }

  function emit(topic, payload) {
    // Exact match
    if (_listeners.has(topic)) {
      for (const cb of _listeners.get(topic)) {
        try { cb(payload, topic); } catch (e) { console.error(`[StateBus] Error in '${topic}' listener:`, e); }
      }
    }
    // Prefix wildcard, e.g. "todo:update:123" triggers "todo:*"
    const colonIdx = topic.indexOf(':');
    if (colonIdx !== -1) {
      const nsTopic = topic.substring(0, colonIdx) + ':*';
      if (_listeners.has(nsTopic)) {
        for (const cb of _listeners.get(nsTopic)) {
          try { cb(payload, topic); } catch (e) { console.error(`[StateBus] Error in '${nsTopic}' listener:`, e); }
        }
      }
    }
    // Global wildcard
    for (const cb of _wildcardListeners) {
      try { cb(topic, payload); } catch (e) { console.error('[StateBus] Error in wildcard listener:', e); }
    }
  }

  return { on, emit };
})();

if (typeof window !== 'undefined') {
  window.StateBus = StateBus;
}

// ═══ Knowledge Graph & Task Graph Index State ═══
let noteGraphIndex = {
  forwardLinks: new Map(), // path -> Set<path>
  backlinks: new Map(),    // path -> Set<path>
  mentions: new Map(),     // path -> Set<string>
  isHydrated: false
};
let showEisenhowerCriticalPath = false;
let eisDependencyHoverFocusId = null;

