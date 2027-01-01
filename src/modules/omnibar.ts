/**
 * Secretary - Super Modern Omnibar & Command Palette Engine
 * Replaces legacy `js/app-omnibar.js`.
 */
import { flushSync } from 'react-dom';
import {
  getNoteEditOverlayElement,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import {
  getOmnibarInputElement,
  getOmnibarSegmentedInputElement,
  hideOmnibarResultsStore,
  setOmnibarGhostStore,
  setOmnibarParamBadgesStore,
  setOmnibarPreviewCardStore,
  setOmnibarResultsStore,
  setOmnibarSegmentedBarStore,
  setOmnibarSegmentedTextStore,
  setOmnibarTypeMenuItemsStore,
  setOmnibarTypeMenuOpenStore,
  syncOmnibarShellStore,
} from '../store/omnibarStore';
import type {
  OmnibarGhostState,
  OmnibarParamBadge,
  OmnibarPreviewCard,
  OmnibarResultItem,
  OmnibarSectionDef,
  OmnibarSegmentedBarState,
  OmnibarShellState,
  OmnibarThemeClass,
  OmnibarTypeItem,
} from '../types/secretary';
import { addPlannerEvents } from '../store/domain/plannerDataStore';
import { withNoteWindow } from '../services/noteWindowReservation';
import { addTodos } from '../store/domain/todosStore';
import type { Draft } from '../types/draft';
import { changeNote } from '../store/domain/notesStore';

interface OmniNoteRecord {
  readonly id: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly workstream?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly collaborators?: readonly string[];
  readonly mainHTML?: string;
  readonly originalHTML?: string;
}

interface OmniTodoRecord {
  readonly id: string;
  readonly title: string;
  readonly priority?: string;
  readonly eisenhowerQuadrant?: string;
  readonly status?: string;
  readonly owner?: string;
  readonly dueDate?: string;
  readonly noteId?: string;
  readonly noteTodoMarkerId?: string;
  readonly context?: string;
  readonly created?: string;
  readonly modified?: string;
}

interface OmniPlannerEvent {
  readonly id: string;
  readonly type?: string;
  readonly title: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly noteId?: string;
}

interface OmniSearchResult extends OmnibarResultItem {
  id?: string;
  tab?: string;
  cmd?: string;
  path?: string;
  todo?: OmniTodoRecord;
  event?: OmniPlannerEvent;
  text?: string;
  score?: number;
}

interface OmniGhostInfo {
  ghostSuffix: string;
  tabComplete: string;
  options: string[];
  tokenType: string;
}

interface OmniParamBreakdownItem {
  label: string;
  startIndex: number;
  endIndex?: number;
  isActive: boolean;
  isFilled: boolean;
  title: string;
}

interface OmniCommandMatch {
  type: string;
  matchedAlias: string;
  cmdLen: number;
}

interface OmniSettingsShape {
  username?: string;
  defaultGroup?: string;
  plannerDefaultDuration?: string | number;
  workstreams?: string[];
}

declare let rootHandle: unknown;
declare const manifest: OmniNoteRecord[] | undefined;
declare const todosManifest: OmniTodoRecord[];
declare const plannerEvents: OmniPlannerEvent[];
declare let settings: OmniSettingsShape | undefined;
declare let activeTab: string | undefined;
declare let activeGroup: string | undefined;

declare const StorageAPI: {
  getStorageEngine?: () => string;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
};

declare const StashService: {
  add: (text: string) => Promise<unknown>;
};

declare const EisenhowerUtils: {
  parseQuadrantTag?: (tag: string) => { quadrant: string; priority: string };
} | undefined;

declare function t(key: string, vars?: Record<string, string | number>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function openNoteOverlay(path: string | null): Promise<void>;
declare function enterOverlayEditMode(): void;
declare function switchTab(tab: string): Promise<void>;
declare function getCanonicalNotePath(noteId: string): string;
declare function formatLocalDateValue(d: Date): string;
declare function performGlobalSearch(query: string): void;
declare function renderBoard(): void;
declare function renderTodosBoard(): void;
declare function renderPlanner(): void;
declare function renderFilterChips(): void;
declare function saveTodosManifest(): Promise<void>;
declare function savePlanner(): Promise<void>;
declare function inferPlannerEventType(title: string, description: string): string;
declare function escH(val: string): string;
declare function generateNoteId(): string;
declare function buildNewNoteHTML(note: OmniNoteRecord): string;
declare function parseNoteHTML(html: string): {
  mainHTML?: string;
  title?: string;
  date?: string;
  group_tags?: string[];
  topic_tags?: string[];
};
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function upsertManifest(note: OmniNoteRecord): void;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function hydrateMetadataFromManifestIncremental(opts?: { chunkSize?: number }): Promise<void>;

const omniWinRec = (): Record<string, unknown> => window as unknown as Record<string, unknown>;

let _omnibarFlushing = false;
function runWithFlush(fn: () => void): void {
  if (_omnibarFlushing) {
    fn();
    return;
  }
  _omnibarFlushing = true;
  try {
    flushSync(fn);
  } catch {
    fn();
  } finally {
    _omnibarFlushing = false;
  }
}

const _omnibarStoreBridge = {
  syncShell: (patch: Partial<OmnibarShellState>) => runWithFlush(() => syncOmnibarShellStore(patch)),
  renderResults: (query: string, results: OmnibarResultItem[], selectedIndex: number) =>
    runWithFlush(() => setOmnibarResultsStore(query, results, selectedIndex)),
  renderPreviewCard: (card: OmnibarPreviewCard) => runWithFlush(() => setOmnibarPreviewCardStore(card)),
  hideResults: () => runWithFlush(() => hideOmnibarResultsStore()),
  renderTypeMenu: (types: OmnibarTypeItem[], selectedType: string) =>
    runWithFlush(() => setOmnibarTypeMenuItemsStore(types, selectedType)),
  setTypeMenuOpen: (isOpen: boolean) => runWithFlush(() => setOmnibarTypeMenuOpenStore(isOpen)),
  setGhost: (ghost: OmnibarGhostState | null) => runWithFlush(() => setOmnibarGhostStore(ghost)),
  setParamBadges: (badges: OmnibarParamBadge[]) => runWithFlush(() => setOmnibarParamBadgesStore(badges)),
  setSegmentedBar: (segmented: OmnibarSegmentedBarState) => runWithFlush(() => setOmnibarSegmentedBarStore(segmented)),
  setSegmentedText: (value: string) => runWithFlush(() => setOmnibarSegmentedTextStore(value)),
};
const OmnibarController = {
  _initialized: false,
  _isClosing: false,
  _closeTimer: null as ReturnType<typeof setTimeout> | null,
  _segmentedFocusTimer: null as ReturnType<typeof setTimeout> | null,
  isOpen: false,
  selectedType: 'stash',
  typeMenuOpen: false,
  results: [] as OmniSearchResult[],
  selectedIndex: 0,
  history: [] as string[],
  historyIndex: -1,
  currentQuery: '',
  searchDebounceTimer: null as ReturnType<typeof setTimeout> | null,
  tabCycle: {
    active: false,
    tokenType: '',
    options: [] as string[],
    index: 0,
    baseVal: ''
  },

  _getBridge() {
    return _omnibarStoreBridge;
  },

  _getPlaceholderForType(typeId: string): string {
    const placeholders: Record<string, string> = {
      stash: (typeof t === 'function' && t('omnibar.placeholderStash')) || 'Capture quick thought into stash...',
      block: (typeof t === 'function' && t('omnibar.placeholderBlock')) || 'Event title...',
      note: (typeof t === 'function' && t('omnibar.placeholderNote')) || 'Note title...',
      todo: (typeof t === 'function' && t('omnibar.placeholderTask')) || 'What needs to be done?',
      call: (typeof t === 'function' && t('omnibar.placeholderCall')) || 'Participant or call subject...',
      dec: (typeof t === 'function' && t('omnibar.placeholderDecision')) || 'Decision summary...',
      search: (typeof t === 'function' && t('omnibar.inputPlaceholder')) || 'What do you want to do?'
    };
    return placeholders[typeId] || placeholders.stash;
  },

  _getThemeState(
    typeId?: string,
    isSegmented?: boolean,
  ): { theme: OmnibarThemeClass; urgency: string | null } {
    const resolvedType = typeId !== undefined ? typeId : (this.segmentedState?.action || this.selectedType);
    const resolvedSegmented = isSegmented !== undefined ? isSegmented : this.segmentedState?.active;
    if (!resolvedSegmented) {
      return { theme: '', urgency: null };
    }
    if (resolvedType === 'dec') return { theme: 'theme-decision', urgency: null };
    if (resolvedType === 'todo') return { theme: 'theme-todo', urgency: this.segmentedState?.data?.priority || 'plan' };
    if (resolvedType === 'block') return { theme: 'theme-block', urgency: null };
    if (resolvedType === 'note') return { theme: 'theme-note', urgency: null };
    if (resolvedType === 'call') return { theme: 'theme-call', urgency: null };
    return { theme: '', urgency: null };
  },

  init() {
    if (this._initialized) return;
    this._initialized = true;

    // Global keyboard shortcut listeners (Cmd+K, Ctrl+K, Ctrl+Shift+Space, Cmd+Shift+Space)
    document.addEventListener('keydown', (e) => {
      const isCmdK = (e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK');
      const isOmniShortcut = (e.ctrlKey || e.metaKey) && e.shiftKey && (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar' || e.keyCode === 32);

      const shouldTrigger = isOmniShortcut || (isCmdK && !this.isEditingInsideRichText(e));
      if (shouldTrigger) {
        e.preventDefault();
        this.toggle();
      } else if (e.key === 'Escape' && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });

    // Listen for Electron global shortcut (Cmd/Ctrl+Shift+Space)
    const bridge = omniWinRec().AppBridge as { omnibar?: { onTrigger?: (cb: () => void) => void } } | undefined;
    if (bridge?.omnibar?.onTrigger) {
      bridge.omnibar.onTrigger(() => {
        this.open();
      });
    }

    document.addEventListener('click', (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (this.typeMenuOpen && target && !target.closest('#omnibar-type-selector-wrapper')) {
        this.toggleTypeMenu(false);
      }
    });
  },

  handleInputEvent(val: string): void {
    const strVal = String(val || '');
    const isWide = strVal.trim().length > 30 || ['block', 'call'].includes(this.selectedType);
    this._getBridge()?.syncShell?.({ wide: isWide });
    this.tabCycle.active = false;
    this.historyIndex = -1;

    const match = this.matchCommandType(strVal);
    if (match && ['todo', 'dec', 'block', 'note', 'call', 'stash'].includes(match.type)) {
      if (this.selectedType !== match.type) {
        this.setType(match.type);
      }
    }

    this.updateGhostSuggestion();
    if (this.selectedType === 'search') {
      this.scheduleLiveSearch();
    } else {
      this.renderLivePreview();
    }
  },

  handleInputKeyDown(e: KeyboardEvent): void {
    const input = (e?.target as HTMLInputElement | null) || getOmnibarInputElement();
    if (!input) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.navigateResults(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.results.length > 0) {
        this.navigateResults(-1);
      } else if (input.value === '') {
        this.navigateHistory();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.selectedType === 'search' && this.results.length > 0) {
        this.executeSelected(e.metaKey || e.ctrlKey);
      } else {
        this.submit();
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      this.handleTabCompletion(e.shiftKey);
    } else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length) {
      const ghostInfo = this.getGhostSuggestionInfo(input.value);
      if (ghostInfo && ghostInfo.tabComplete) {
        e.preventDefault();
        this.handleTabCompletion(false);
      }
    }
  },

  isEditingInsideRichText(_e?: KeyboardEvent): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    const overlayEl = getNoteEditOverlayElement();
    const isModalOpen = isNoteEditOverlayOpen() || overlayEl?.style.display === 'flex';
    // If inside note edit overlay text editor, allow Cmd+K for link insertion
    if (isModalOpen && (active.id === 'edit-textarea' || active.isContentEditable)) {
      return true;
    }
    return false;
  },

  open(initialType = 'stash') {
    const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
    if (!isStorageReady) {
      toast(t('omnibar.openFolderFirst'), true);
      return;
    }

    if (this._closeTimer) {
      clearTimeout(this._closeTimer);
      this._closeTimer = null;
    }
    this._isClosing = false;

    this.isOpen = true;
    this.selectedType = initialType || 'stash';
    this.results = [];
    this.selectedIndex = 0;
    this.tabCycle.active = false;
    this.historyIndex = -1;

    this._getBridge()?.syncShell?.({
      isOpen: true,
      isClosing: false,
      placeholder: this._getPlaceholderForType(this.selectedType)
    });

    this.renderTypeSelector();

    // Prevent background scrolling while modal is open
    if (typeof document !== 'undefined' && document.body) {
      document.body.style.overflow = 'hidden';
    }

    this.initSegmentedMode(this.selectedType);
  },

  close() {
    if (this._segmentedFocusTimer) {
      clearTimeout(this._segmentedFocusTimer);
      this._segmentedFocusTimer = null;
    }
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }

    this.closeCombo();

    if (this._isClosing) return;
    if (this._closeTimer) {
      clearTimeout(this._closeTimer);
      this._closeTimer = null;
    }

    this._isClosing = true;
    this.isOpen = false;
    this.results = [];
    this.tabCycle.active = false;
    this.clearGhostSuggestion();
    this.clearParamIndicator();

    const bridge = this._getBridge();
    bridge?.hideResults?.();
    bridge?.syncShell?.({
      isOpen: false,
      isClosing: true
    });

    this._closeTimer = setTimeout(() => {
      this._closeTimer = null;
      this._isClosing = false;
      this.isOpen = false;
      const b = this._getBridge();
      b?.hideResults?.();
      b?.syncShell?.({
        isOpen: false,
        isClosing: false,
        segmentedMode: false,
        wide: false,
        theme: '',
        urgency: null
      });
      if (typeof document !== 'undefined' && document.body) {
        document.body.style.overflow = '';
      }
    }, 150);
  },

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  },

  getSupportedTypes() {
    return [
      { id: 'stash', icon: '📥', label: (typeof t === 'function' && t('omnibar.labelStash')) || 'Stash', shortcut: '/stash', preview: (typeof t === 'function' && t('omnibar.previewStash')) || 'Stash' },
      { id: 'block', icon: '📅', label: (typeof t === 'function' && t('omnibar.labelBlock')) || 'Block', shortcut: '/block', preview: (typeof t === 'function' && t('omnibar.previewBlock')) || 'Schedule Block' },
      { id: 'note', icon: '📝', label: (typeof t === 'function' && t('omnibar.labelNote')) || 'Note', shortcut: '/note', preview: (typeof t === 'function' && t('omnibar.previewNote')) || 'Create Note' },
      { id: 'todo', icon: '✅', label: (typeof t === 'function' && t('omnibar.labelTodo')) || 'Task', shortcut: '/todo', preview: (typeof t === 'function' && t('omnibar.previewTodo')) || 'New Task' },
      { id: 'call', icon: '📞', label: (typeof t === 'function' && t('omnibar.labelCall')) || 'Call', shortcut: '/call', preview: (typeof t === 'function' && t('omnibar.previewCall')) || 'Call & Note' },
      { id: 'dec', icon: '⚖️', label: (typeof t === 'function' && t('omnibar.labelDec')) || 'Decision', shortcut: '/dec', preview: (typeof t === 'function' && t('omnibar.previewDec')) || 'Record Decision' },
      { id: 'search', icon: '🔍', label: (typeof t === 'function' && t('omnibar.labelSearch')) || 'Search', shortcut: '/search', preview: (typeof t === 'function' && t('omnibar.sectionNavigation')) || 'Search' }
    ];
  },

  renderTypeSelector() {
    const types = this.getSupportedTypes();
    this._getBridge()?.renderTypeMenu?.(types, this.selectedType);
  },

  toggleTypeMenu(forceState?: boolean): void {
    const isOpen = typeof forceState === 'boolean' ? forceState : !this.typeMenuOpen;
    this.typeMenuOpen = isOpen;
    this._getBridge()?.setTypeMenuOpen?.(isOpen);
  },

  setType(typeId: string): void {
    this.selectedType = typeId;
    this.segmentedState.active = (typeId !== 'search');
    this.segmentedState.action = typeId;
    this.segmentedState.data.action = typeId;
    this.toggleTypeMenu(false);
    this.renderTypeSelector();
    this.applyTheme();

    this._getBridge()?.syncShell?.({
      placeholder: this._getPlaceholderForType(typeId),
      segmentedMode: typeId !== 'search',
      wide: typeId === 'search' ? false : ['block', 'call'].includes(typeId)
    });

    const input = getOmnibarInputElement();
    if (input) {
      input.focus();
    }

    if (typeId === 'search') {
      this.renderSegmentedBar();
      this.performLiveSearch();
    } else {
      this.translateSectionState(typeId);
      this.renderLivePreview();
    }
  },

  getLocalizedCommand(cmdOrType: string): string {
    if (!cmdOrType) return t('omnibar.cmdTodo') || '/todo';
    const clean = String(cmdOrType).replace(/^\//, '').toLowerCase();
    const map: Record<string, string> = {
      todo: t('omnibar.cmdTodo') || '/todo',
      task: t('omnibar.cmdTodo') || '/todo',
      block: t('omnibar.cmdBlock') || '/block',
      event: t('omnibar.cmdBlock') || '/block',
      call: t('omnibar.cmdCall') || '/call',
      dec: t('omnibar.cmdDec') || '/dec',
      decision: t('omnibar.cmdDec') || '/dec',
      note: t('omnibar.cmdNote') || '/note',
      stash: t('omnibar.cmdStash') || '/stash',
      thought: t('omnibar.cmdStash') || '/stash',
      secretary: t('omnibar.cmdSecretary') || '/secretary'
    };
    if (map[clean]) return map[clean];
    const match = this.matchCommandType(cmdOrType.startsWith('/') ? cmdOrType : '/' + cmdOrType);
    if (match && map[match.type]) return map[match.type];
    return cmdOrType.startsWith('/') ? cmdOrType : '/' + cmdOrType;
  },

  setCommandPrefix(prefix: string): void {
    const input = getOmnibarInputElement();
    const locCmd = this.getLocalizedCommand(prefix);
    const match = this.matchCommandType(prefix.startsWith('/') ? prefix : '/' + prefix);
    if (match && ['todo', 'dec', 'block', 'note', 'call', 'stash'].includes(match.type)) {
      this.setType(match.type);
    }
    if (input) {
      input.value = locCmd + ' ';
      input.focus();
      this.tabCycle.active = false;
      this.updateGhostSuggestion();
      this.scheduleLiveSearch();
    }
  },

  appendToken(token: string): void {
    const input = getOmnibarInputElement();
    if (!input) return;
    const val = input.value.trim();
    if (val.length > 0) {
      input.value = val + ' ' + token + ' ';
    } else {
      input.value = token + ' ';
    }
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    this.tabCycle.active = false;
    this.updateGhostSuggestion();
    this.scheduleLiveSearch();
  },

  scheduleLiveSearch() {
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.performLiveSearch();
    }, 40);
  },

  /**
   * Calculates a relevance score (0-100+) for search items based on Apple Spotlight ranking heuristics
   */
  calculateRelevanceScore(query: string, title: string, subtitle = '', tags: Array<string | undefined> = []): number {
    if (!query || !title) return 0;
    const cleanQ = query.trim().toLowerCase();
    const cleanTitle = String(title).toLowerCase();
    const cleanSub = String(subtitle || '').toLowerCase();
    const cleanTags = (Array.isArray(tags) ? tags : []).map(t => String(t).toLowerCase());

    if (cleanTitle === cleanQ) return 100;

    let score = 0;
    if (cleanTitle.startsWith(cleanQ)) {
      score += 60;
    } else {
      const words = cleanTitle.split(/[\s\-_.,;:/()[\]]+/);
      if (words.some(w => w.startsWith(cleanQ))) {
        score += 45;
      } else if (cleanTitle.includes(cleanQ)) {
        score += 25;
      }
    }

    if (cleanSub.includes(cleanQ)) {
      score += 15;
    }

    if (cleanTags.some(tg => tg.startsWith(cleanQ))) {
      score += 20;
    } else if (cleanTags.some(tg => tg.includes(cleanQ))) {
      score += 10;
    }

    return score;
  },

  /**
   * Performs Live Fuzzy Search across workspace objects and commands
   */
  performLiveSearch() {
    const input = getOmnibarInputElement();
    if (!input) return;

    const query = input.value.trim();
    this.currentQuery = query;

    if (!query) {
      this._getBridge()?.hideResults?.();
      this.results = [];
      this.renderDefaultHints();
      return;
    }

    // If typing a specific command with arguments (e.g. /todo Buy milk, /appel Point client, /call Sync), render live preview card!
    const cmdMatch = this.matchCommandType(query);
    if (cmdMatch && query.length > cmdMatch.cmdLen && /\s/.test(query.slice(0, cmdMatch.cmdLen + 1))) {
      this.renderRawCommandLivePreview(cmdMatch, query);
      return;
    } else if (!this.segmentedState.active) {
      this._getBridge()?.syncShell?.({ theme: '', urgency: null });
    }

    const lower = query.toLowerCase();

    // 1. Navigation Targets
    const navs = [
      { id: 'nav-notes', label: t('topbar.notes'), tab: 'notes', icon: 'notes', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-planner', label: t('topbar.planner'), tab: 'planner', icon: 'planner', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-todos', label: t('topbar.todos'), tab: 'todos', icon: 'todos', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-decisions', label: t('topbar.workstreams'), tab: 'decisions', icon: 'workstream', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-retro', label: t('topbar.retro'), tab: 'retro', icon: 'retro', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-review', label: t('topbar.dailyReview'), tab: 'daily-review', icon: 'dailyReview', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-chat', label: t('topbar.chat'), tab: 'chat', icon: 'ai', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-team', label: t('topbar.team'), tab: 'team', icon: 'team', cat: t('omnibar.sectionNavigation') },
      { id: 'nav-prefs', label: t('topbar.prefsTitle'), tab: 'prefs', icon: 'prefs', cat: t('omnibar.sectionNavigation') }
    ];

    const matchedNavs: OmniSearchResult[] = [];
    navs.forEach(nav => {
      const score = this.calculateRelevanceScore(lower, nav.label, nav.tab);
      if (score > 0 || nav.label.toLowerCase().includes(lower) || nav.tab.includes(lower)) {
        matchedNavs.push({
          type: 'nav',
          id: nav.id,
          title: nav.label,
          meta: `→ ${nav.label}`,
          icon: nav.icon,
          tab: nav.tab,
          cat: nav.cat,
          score: score || 10
        });
      }
    });
    matchedNavs.sort((a, b) => (b.score || 0) - (a.score || 0));

    // 2. Command Palette Actions
    const cmdTodo = t('omnibar.cmdTodo') || '/todo';
    const cmdBlock = t('omnibar.cmdBlock') || '/block';
    const cmdCall = t('omnibar.cmdCall') || '/call';
    const cmdNote = t('omnibar.cmdNote') || '/note';
    const cmdDec = t('omnibar.cmdDec') || '/dec';
    const cmdStash = t('omnibar.cmdStash') || '/stash';
    const cmdSec = t('omnibar.cmdSecretary') || '/secretary';

    const cmds = [
      { cmd: cmdTodo, alt: '/todo', type: 'todo', syntaxText: `${cmdTodo} [now|plan|del|later] ${t('omnibar.paramLabel') || '<title>'}`, meta: t('omnibar.hintTodo') || 'Create a task', icon: '✅' },
      { cmd: cmdBlock, alt: '/block', type: 'block', syntaxText: `${cmdBlock} ${t('omnibar.paramLabel') || '<title>'} [${t('omnibar.paramDate') || 'date'}] [${t('omnibar.paramTime') || 'time'}] [${t('omnibar.paramDuration') || 'duration'}]`, meta: t('omnibar.hintBlock') || 'Create planner block', icon: '📅' },
      { cmd: cmdCall, alt: '/call', type: 'call', syntaxText: `${cmdCall} ${t('omnibar.paramLabel') || '<title>'}`, meta: t('omnibar.hintCall') || 'Create call & note', icon: '📞' },
      { cmd: cmdNote, alt: '/note', type: 'note', syntaxText: `${cmdNote} [${t('omnibar.paramGroup') || 'group'}] ${t('omnibar.paramLabel') || '<title>'}`, meta: t('omnibar.hintNote') || 'New note', icon: '📝' },
      { cmd: cmdDec, alt: '/dec', type: 'dec', syntaxText: `${cmdDec} [${t('omnibar.paramTopic') || 'topic'}] ${t('omnibar.paramLabel') || '<text>'}`, meta: t('omnibar.hintDec') || 'Record decision', icon: '⚖️' },
      { cmd: cmdStash, alt: '/stash', type: 'stash', syntaxText: `${cmdStash} ${t('omnibar.paramThought') || '<thought>'}`, meta: t('omnibar.hintStash') || 'Capture thought', icon: '📥' },
      { cmd: cmdSec, alt: '/secretary', type: 'secretary', syntaxText: `${cmdSec} ${t('omnibar.paramQuery') || '<query>'}`, meta: t('omnibar.hintSecretary') || 'Ask assistant', icon: '🤖' }
    ];

    const allKnown = this.getKnownCommands();
    const matchedCmds: OmniSearchResult[] = [];
    cmds.forEach(c => {
      const aliases = allKnown[c.type] || [c.cmd, c.alt];
      const matchesAlias = aliases.some(a => a.toLowerCase().includes(lower));
      const score = Math.max(
        ...aliases.map(a => this.calculateRelevanceScore(lower, a)),
        this.calculateRelevanceScore(lower, c.syntaxText, c.meta)
      );
      if (matchesAlias || score > 0 || c.syntaxText.toLowerCase().includes(lower) || c.meta.toLowerCase().includes(lower)) {
        matchedCmds.push({
          type: 'cmd',
          id: 'cmd-' + c.cmd,
          title: c.syntaxText,
          meta: c.meta,
          icon: c.icon,
          cmd: c.cmd,
          cat: t('omnibar.sectionCommands') || 'Commands',
          score: score || 10
        });
      }
    });
    matchedCmds.sort((a, b) => (b.score || 0) - (a.score || 0));

    // 3. Notes (from Manifest)
    const matchedNotes: OmniSearchResult[] = [];
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      manifest.forEach(n => {
        if (!n || !n.title) return;
        const score = this.calculateRelevanceScore(lower, n.title, n.date, [...(n.group_tags || []), ...(n.major_topic_tags || [])]);
        if (score > 0 || n.title.toLowerCase().includes(lower) || (n.group_tags && n.group_tags.some(g => g.toLowerCase().includes(lower))) || (n.major_topic_tags && n.major_topic_tags.some(t => t.toLowerCase().includes(lower))) || (n.date && n.date.includes(lower))) {
          const groups = (n.group_tags || []).join(', ') || 'Note';
          matchedNotes.push({
            type: 'note',
            id: n.id || n.path,
            title: n.title,
            meta: `${groups} · ${n.date || ''}`,
            icon: '📝',
            path: n.path,
            cat: t('omnibar.sectionNotes') || 'Notes',
            score: score || 10
          });
        }
      });
      matchedNotes.sort((a, b) => (b.score || 0) - (a.score || 0));
    }

    // 4. Tasks (from TodosManifest)
    const matchedTodos: OmniSearchResult[] = [];
    if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
      todosManifest.forEach(td => {
        if (!td || !td.title) return;
        const score = this.calculateRelevanceScore(lower, td.title, td.context, [td.eisenhowerQuadrant, td.priority]);
        if (score > 0 || td.title.toLowerCase().includes(lower) || (td.context && td.context.toLowerCase().includes(lower))) {
          const p = td.eisenhowerQuadrant || td.priority || 'Task';
          matchedTodos.push({
            type: 'todo',
            id: td.id,
            title: td.title,
            meta: `${p} · ${td.created || ''}`,
            icon: td.status === 'DONE' ? '✔️' : '✅',
            todo: td,
            cat: t('omnibar.sectionTodos') || 'Tasks',
            score: score || 10
          });
        }
      });
      matchedTodos.sort((a, b) => (b.score || 0) - (a.score || 0));
    }

    // 5. Planner Events (from PlannerEvents)
    const matchedEvents: OmniSearchResult[] = [];
    if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
      plannerEvents.forEach(ev => {
        if (!ev || !ev.title) return;
        const score = this.calculateRelevanceScore(lower, ev.title, `${ev.startTime || ''} ${ev.endTime || ''} ${ev.date || ''}`);
        if (score > 0 || ev.title.toLowerCase().includes(lower) || (ev.date && ev.date.includes(lower))) {
          matchedEvents.push({
            type: 'event',
            id: ev.id,
            title: ev.title,
            meta: `${ev.date || ''} · ${ev.startTime || ''} - ${ev.endTime || ''}`,
            icon: ev.type === 'call' ? '📞' : '📅',
            event: ev,
            cat: t('omnibar.sectionEvents') || 'Planner & Calls',
            score: score || 10
          });
        }
      });
      matchedEvents.sort((a, b) => (b.score || 0) - (a.score || 0));
    }

    // Combine items
    const items: OmniSearchResult[] = [
      ...matchedNavs.slice(0, 5),
      ...matchedCmds.slice(0, 5),
      ...matchedNotes.slice(0, 8),
      ...matchedTodos.slice(0, 6),
      ...matchedEvents.slice(0, 5)
    ];

    // 6. Always include Stash Quick Capture Option at the end
    const stashActionText = t('omnibar.actionCaptureStash', { query }) || `Capture in Stash: "${query}"`;
    items.push({
      type: 'stash',
      id: 'action-stash',
      title: stashActionText,
      meta: t('omnibar.hintStash') || 'Save raw thought to .secretary/stash/',
      icon: '📥',
      text: query,
      cat: t('omnibar.sectionCommands') || 'Commands',
      score: 1
    });

    this.results = items;
    this.selectedIndex = 0;
    this.renderResults(query);
  },

  renderResults(query: string): void {
    this._getBridge()?.renderResults?.(query, this.results, this.selectedIndex);
  },

  navigateResults(delta: number): void {
    if (this.results.length === 0) return;
    this.selectedIndex = (this.selectedIndex + delta + this.results.length) % this.results.length;
    this.renderResults(this.currentQuery);
  },

  selectResultIndex(index: number): void {
    if (index >= 0 && index < this.results.length) {
      this.selectedIndex = index;
      this.executeSelected();
    }
  },

  navigateHistory(): void {
    if (this.history.length === 0) return;
    this.historyIndex = (this.historyIndex + 1) % this.history.length;
    const pastCmd = this.history[this.historyIndex];
    const input = getOmnibarInputElement();
    if (input && pastCmd) {
      input.value = pastCmd;
      input.setSelectionRange(input.value.length, input.value.length);
      this.updateGhostSuggestion();
      this.scheduleLiveSearch();
    }
  },

  async executeSelected(_isMeta = false): Promise<void> {
    const input = getOmnibarInputElement();
    if (!input) return;
    const val = input.value.trim();

    // If dropdown results are open and an item is highlighted
    if (this.results.length > 0 && this.results[this.selectedIndex]) {
      const item = this.results[this.selectedIndex];
      this.recordHistory(val);
      this.close();

      try {
        if (item.type === 'note') {
          if (typeof openNoteOverlay === 'function' && item.path) {
            await openNoteOverlay(item.path);
          }
        } else if (item.type === 'nav') {
          if (typeof switchTab === 'function' && item.tab) {
            await switchTab(item.tab);
          }
        } else if (item.type === 'cmd') {
          this.open();
          if (item.cmd) this.setCommandPrefix(item.cmd);
        } else if (item.type === 'todo') {
          if (typeof switchTab === 'function') {
            await switchTab('todos');
          }
        } else if (item.type === 'event') {
          if (item.event && item.event.noteId) {
            const p = getCanonicalNotePath(item.event.noteId);
            if (typeof openNoteOverlay === 'function') await openNoteOverlay(p);
          } else if (typeof switchTab === 'function') {
            await switchTab('planner');
          }
        } else if (item.type === 'stash') {
          await StashService.add(item.text || val);
          toast(t('omnibar.stashSuccess'));
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('Omnibar action failed', err);
        toast(msg, true);
      }
      return;
    }

    // Direct submit fallback
    await this.submit();
  },

  recordHistory(cmd: string): void {
    if (!cmd || !cmd.trim()) return;
    this.history = [cmd.trim(), ...this.history.filter(c => c !== cmd.trim())].slice(0, 30);
  },

  getKnownCommands(): Record<string, string[]> {
    const tCmdTodo = (t('omnibar.cmdTodo') || '/todo').toLowerCase();
    const tCmdBlock = (t('omnibar.cmdBlock') || '/block').toLowerCase();
    const tCmdCall = (t('omnibar.cmdCall') || '/call').toLowerCase();
    const tCmdDec = (t('omnibar.cmdDec') || '/dec').toLowerCase();
    const tCmdNote = (t('omnibar.cmdNote') || '/note').toLowerCase();
    const tCmdStash = (t('omnibar.cmdStash') || '/stash').toLowerCase();
    const tCmdSec = (t('omnibar.cmdSecretary') || '/secretary').toLowerCase();

    return {
      todo: Array.from(new Set(['/todo', '/tache', '/tâche', '/tarea', '/actividad', '/aufgabe', '/úkol', '/ukol', '/taak', '/zadanie', '/tarefa', '/sarcină', '/sarcina', '/задача', '/uppgift', '/görev', '/gorev', '/завдання', '/task', tCmdTodo])),
      block: Array.from(new Set(['/block', '/bloc', '/bloque', '/blocco', '/blok', '/blokk', '/bloco', '/блок', '/event', '/evento', '/evenement', '/wydarzenie', '/esemény', '/händelse', '/etkinlik', '/подія', tCmdBlock])),
      call: Array.from(new Set(['/call', '/appel', '/appell', '/appelle', '/appeler', '/llamada', '/llamar', '/anruf', '/anrufen', '/chiamata', '/chiama', '/chiamare', '/hovor', '/volat', '/hívás', '/hivas', '/oproep', '/bellen', '/rozmowa', '/zadzwoń', '/zadzwon', '/chamada', '/chamar', '/apel', '/apell', '/apelare', '/звонок', '/позвонить', '/вызов', '/samtal', '/ringa', '/arama', '/ara', '/дзвінок', '/дзвонити', '/виклик', '/adhoc', tCmdCall])),
      dec: Array.from(new Set(['/dec', '/déc', '/decision', '/décision', '/decisión', '/decisione', '/entscheidung', '/rozhodnutí', '/rozhodnuti', '/döntés', '/dontes', '/besluit', '/decyzja', '/decisão', '/decisao', '/decizie', '/решение', '/beslut', '/karar', '/рішення', tCmdDec])),
      note: Array.from(new Set(['/note', '/nota', '/notiz', '/poznámka', '/poznamka', '/jegyzet', '/notitie', '/notatka', '/notă', '/заметка', '/anteckning', '/not', '/нотатка', tCmdNote])),
      stash: Array.from(new Set(['/stash', '/pensee', '/pensée', '/gedanke', '/pensamiento', '/myšlenka', '/myslenka', '/gondolat', '/pensiero', '/gedachte', '/myśl', '/mysl', '/gând', '/gand', '/мысль', '/tanke', '/düşünce', '/dusunce', '/думка', '/thought', tCmdStash])),
      secretary: Array.from(new Set(['/secretary', '/secretaire', '/secrétaire', '/sekretär', '/sekretaer', '/secretario', '/secretaria', '/segretario', '/segretaria', '/sekretář', '/sekretar', '/titkár', '/titkar', '/secretaris', '/sekretarz', '/secretário', '/secretario', '/secretar', '/секретарь', '/sekreterare', '/sekreter', '/секретар', '@secretary', tCmdSec]))
    };
  },

  matchCommandType(val: string): OmniCommandMatch | null {
    if (!val || typeof val !== 'string') return null;
    const lower = val.toLowerCase().trimStart();
    const firstWord = lower.split(/\s+/)[0];
    const cmds = this.getKnownCommands();

    for (const [type, aliases] of Object.entries(cmds)) {
      if (aliases.includes(firstWord) || aliases.some(a => lower.startsWith(a + ' ') || lower === a)) {
        const matchedAlias = aliases.find(a => lower.startsWith(a)) || firstWord;
        return { type, matchedAlias, cmdLen: matchedAlias.length };
      }
    }
    return null;
  },

  /**
   * Calculates ghost text suggestions and Tab completion options
   */
  getGhostSuggestionInfo(val: string): OmniGhostInfo {
    if (!val || typeof val !== 'string') {
      return { ghostSuffix: '', tabComplete: '', options: [], tokenType: '' };
    }

    const hasTrailingSpace = val.endsWith(' ');
    const lower = val.toLowerCase();

    const pLabel = t('omnibar.paramLabel') || '<label>';
    const pThought = t('omnibar.paramThought') || '<thought>';
    const pQuery = t('omnibar.paramQuery') || '<query>';

    const cmdTodo = t('omnibar.cmdTodo') || '/todo';
    const cmdBlock = t('omnibar.cmdBlock') || '/block';
    const cmdCall = t('omnibar.cmdCall') || '/call';
    const cmdDec = t('omnibar.cmdDec') || '/dec';
    const cmdNote = t('omnibar.cmdNote') || '/note';
    const cmdStash = t('omnibar.cmdStash') || '/stash';
    const cmdSec = t('omnibar.cmdSecretary') || '/secretary';

    const commands = [
      { name: cmdTodo, alt: '/todo', type: 'todo', hint: `[now|plan|del|later] ${pLabel}`, options: ['now', 'plan', 'delegate', 'later'] },
      { name: cmdBlock, alt: '/block', type: 'block', hint: `${pLabel} [today|tomorrow] [14:00] [30m|1h]`, options: ['today', 'tomorrow', '09:00', '10:00', '14:00', '15:00', '30m', '45m', '1h', '2h'] },
      { name: cmdCall, alt: '/call', type: 'call', hint: `${pLabel}`, options: [] },
      { name: cmdDec, alt: '/dec', type: 'dec', hint: `[Topic] ${pLabel}`, options: this.getExistingTopics() },
      { name: cmdNote, alt: '/note', type: 'note', hint: `[Group] ${pLabel}`, options: this.getExistingGroups() },
      { name: cmdStash, alt: '/stash', type: 'stash', hint: `${pThought}`, options: [] },
      { name: cmdSec, alt: '/secretary', type: 'secretary', hint: `${pQuery}`, options: [] }
    ];

    // 1. User typed only "/"
    if (val === '/') {
      return {
        ghostSuffix: commands.map((c, i) => i === 0 ? c.name.slice(1) : c.name).join(' | '),
        tabComplete: cmdTodo + ' ',
        options: commands.map(c => c.name + ' '),
        tokenType: 'cmd'
      };
    }

    // 2. User is typing the command name without space (e.g. "/bl", "/to", "/n", "/tâ")
    if (val.startsWith('/') && !val.includes(' ')) {
      const allKnown = this.getKnownCommands();
      const matchEntry = commands.find(c => {
        const aliases = allKnown[c.type] || [c.name, c.alt];
        return aliases.some(a => a.startsWith(lower));
      });

      if (matchEntry) {
        const allAliases = allKnown[matchEntry.type] || [matchEntry.name, matchEntry.alt];
        const matchedAlias = allAliases.find(a => a.startsWith(lower)) || matchEntry.name;
        const remainingCmd = matchedAlias.slice(val.length);
        return {
          ghostSuffix: remainingCmd + ' ' + matchEntry.hint,
          tabComplete: matchedAlias + ' ',
          options: commands.map(c => c.name + ' '),
          tokenType: 'cmd'
        };
      }
    }

    // 3. Command specific parsing
    const match = this.matchCommandType(val);
    if (match) {
      const content = val.substring(match.cmdLen).replace(/^\s+/, '');
      const priorities = ['now', 'plan', 'delegate', 'del', 'later', 'q1', 'q2', 'q3', 'q4', 'high', 'medium', 'med', 'low', 'maintenant', 'sofort', 'ahora', 'subito', 'hned', 'teraz', 'most', 'acum', 'сейчас', 'şimdi', 'simdi', 'зараз', 'planifier', 'planen', 'planear', 'pianifica', 'plannen', 'zaplanuj', 'planejar', 'naplanovat', 'tervez', 'programeaza', 'запланировать', 'planera', 'planla', 'запланувати', 'deleguer', 'déléguer', 'delegieren', 'delegare', 'delega', 'delegeren', 'oddeleguj', 'delegovat', 'delegál', 'delegera', 'devret', 'делегировать', 'деврет', 'делегувати', 'tard', 'plustard', 'später', 'spaeter', 'luego', 'despues', 'dopo', 'tardi', 'depois', 'pozdeji', 'później', 'pozniej', 'később', 'kesobb', 'maitârziu', 'tarziu', 'позже', 'senare', 'sonra', 'пізніше'];

      if (match.type === 'todo') {
        if (!content || (!hasTrailingSpace && content.length === 0)) {
          return {
            ghostSuffix: hasTrailingSpace ? `[now|plan|del|later] ${pLabel}` : ` [now|plan|del|later] ${pLabel}`,
            tabComplete: val.endsWith(' ') ? val + 'now ' : val + ' now ',
            options: ['now', 'plan', 'delegate', 'later'],
            tokenType: 'todoPriority'
          };
        }
        const firstToken = content.split(' ')[0].toLowerCase();
        if (priorities.includes(firstToken)) {
          if (!content.includes(' ') || content.endsWith(' ')) {
            return {
              ghostSuffix: ` ${pLabel}`,
              tabComplete: '',
              options: [],
              tokenType: ''
            };
          }
        }
      } else if (match.type === 'block') {
        if (!content) {
          return {
            ghostSuffix: hasTrailingSpace ? `${pLabel} [today|tomorrow] [14:00] [30m|1h]` : ` ${pLabel} [today|tomorrow] [14:00] [30m|1h]`,
            tabComplete: val.endsWith(' ') ? val + 'today ' : val + ' today ',
            options: ['today', 'tomorrow', '14:00', '30m', '1h'],
            tokenType: 'block'
          };
        }

        const hasDate = /(today|tomorrow|demain|hier|heute|morgen|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})/i.test(content);
        const hasTime = /\b([01]?\d|2[0-3])[:h]([0-5]\d)?\b/i.test(content);
        const hasDuration = /\b(\d+)\s*(m|min|h|hr)\b/i.test(content);

        if (!hasDate) {
          return {
            ghostSuffix: ' [today|tomorrow|YYYY-MM-DD] [14:00] [30m|1h]',
            tabComplete: val + (hasTrailingSpace ? 'today ' : ' today '),
            options: ['today', 'tomorrow', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
            tokenType: 'blockDate'
          };
        } else if (!hasTime) {
          const nextHour = this.getNextRoundHour();
          return {
            ghostSuffix: ` [${nextHour}] [30m|1h]`,
            tabComplete: val + (hasTrailingSpace ? `${nextHour} ` : ` ${nextHour} `),
            options: ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00'],
            tokenType: 'blockTime'
          };
        } else if (!hasDuration) {
          return {
            ghostSuffix: ' [30m|45m|1h|2h]',
            tabComplete: val + (hasTrailingSpace ? '30m ' : ' 30m '),
            options: ['30m', '45m', '1h', '1h30', '2h'],
            tokenType: 'blockDuration'
          };
        }
      } else if (match.type === 'note') {
        const groups = this.getExistingGroups();
        if (!content || !content.trim()) {
          const firstGroup = groups[0] || 'Inbox';
          return {
            ghostSuffix: hasTrailingSpace ? `[${firstGroup}] ${pLabel}` : ` [${firstGroup}] ${pLabel}`,
            tabComplete: val.endsWith(' ') ? val + `[${firstGroup}] ` : val + ` [${firstGroup}] `,
            options: groups.map(g => `[${g}]`),
            tokenType: 'noteGroup'
          };
        }
      } else if (match.type === 'dec') {
        const topics = this.getExistingTopics();
        if (!content || !content.trim()) {
          const firstTopic = topics[0] || 'General';
          return {
            ghostSuffix: hasTrailingSpace ? `[${firstTopic}] ${pLabel}` : ` [${firstTopic}] ${pLabel}`,
            tabComplete: val.endsWith(' ') ? val + `[${firstTopic}] ` : val + ` [${firstTopic}] `,
            options: topics.map(t => `[${t}]`),
            tokenType: 'decTopic'
          };
        }
      } else if (match.type === 'call') {
        if (!content) {
          return {
            ghostSuffix: hasTrailingSpace ? `${pLabel}` : ` ${pLabel}`,
            tabComplete: '',
            options: [],
            tokenType: ''
          };
        }
      }
    }

    return { ghostSuffix: '', tabComplete: '', options: [], tokenType: '' };
  },

  getExistingGroups() {
    const groups = (typeof manifest !== 'undefined' && Array.isArray(manifest))
      ? Array.from(new Set(manifest.flatMap(n => n.group_tags || []).filter(Boolean)))
      : [];
    return groups.length ? groups : ['Inbox', 'Daily', 'Work', 'Projects'];
  },

  getExistingTopics() {
    const topics = (typeof manifest !== 'undefined' && Array.isArray(manifest))
      ? Array.from(new Set(manifest.flatMap(n => n.major_topic_tags || []).filter(Boolean)))
      : [];
    return topics.length ? topics : ['Architecture', 'Product', 'Process', 'Tech'];
  },

  getKnownWorkstreams(): string[] {
    const list = new Set<string>();
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      manifest.forEach(n => {
        if (n && n.workstream) list.add(n.workstream);
        if (n && Array.isArray(n.major_topic_tags)) n.major_topic_tags.forEach(t => t && list.add(t));
      });
    }
    if (typeof settings !== 'undefined' && settings && Array.isArray(settings.workstreams)) {
      settings.workstreams.forEach(w => w && list.add(w));
    }
    const arr = Array.from(list).filter(Boolean);
    return arr.length ? arr : ['General', 'Architecture', 'Product', 'Tech'];
  },

  getMostUsedTagsForWorkstream(workstreamName: string): string[] {
    if (!workstreamName) return [];
    const counts: Record<string, number> = {};
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      manifest.forEach(n => {
        if (!n) return;
        const matchWs = n.workstream === workstreamName || (Array.isArray(n.major_topic_tags) && n.major_topic_tags.includes(workstreamName));
        if (matchWs) {
          const tags = [...(n.topic_tags || []), ...(n.extra_tags || [])];
          tags.forEach(t => {
            if (t) counts[t] = (counts[t] || 0) + 1;
          });
        }
      });
    }
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    return sorted.slice(0, 2);
  },

  // ── Segmented Sectional Omnibar Architecture ──
  segmentedState: {
    active: true,
    action: 'stash',
    activeSectionIndex: 1,
    comboOpen: false,
    comboSectionIndex: -1,
    calOpen: false,
    calMonth: new Date().getMonth(),
    calYear: new Date().getFullYear(),
    comboSelectedIndex: 0,
    data: {
      action: 'stash',
      priority: 'plan',
      workstream: 'General',
      status: 'active',
      type: 'work',
      date: 'today',
      time: '15:30',
      duration: '30m',
      title: '',
      colleague: 'Team'
    }
  },

  initSegmentedMode(action = 'stash', initialText = '') {
    this.selectedType = action;
    this.segmentedState.active = true;
    this.segmentedState.action = action;
    this.segmentedState.data.action = action;
    this.segmentedState.comboOpen = false;
    this.segmentedState.comboSectionIndex = -1;
    this.segmentedState.data.title = initialText || '';

    if (!this.segmentedState.data.workstream) {
      const known = this.getKnownWorkstreams();
      this.segmentedState.data.workstream = known[0] || 'General';
    }
    this.segmentedState.data.date = 'today';
    this.segmentedState.data.time = this.getSmartDefaultTime();
    if (!this.segmentedState.data.duration) {
      this.segmentedState.data.duration = (typeof settings !== 'undefined' && settings?.plannerDefaultDuration) ? `${settings.plannerDefaultDuration}m` : '30m';
    }
    if (!this.segmentedState.data.priority) {
      this.segmentedState.data.priority = 'plan';
    }
    if (!this.segmentedState.data.status) {
      this.segmentedState.data.status = 'active';
    }
    if (!this.segmentedState.data.colleague) {
      this.segmentedState.data.colleague = 'Team';
    }

    this._getBridge()?.syncShell?.({
      segmentedMode: true,
      wide: ['block', 'call'].includes(action),
      placeholder: this._getPlaceholderForType(action)
    });

    this.applyTheme();
    this.renderSegmentedBar();
    this.renderLivePreview();

    if (this._segmentedFocusTimer) clearTimeout(this._segmentedFocusTimer);
    this._segmentedFocusTimer = setTimeout(() => {
      this._segmentedFocusTimer = null;
      if (typeof document !== 'undefined') {
        this.focusSection(1);
      }
    }, 40);
  },

  exitSegmentedMode() {
    if (this._segmentedFocusTimer) {
      clearTimeout(this._segmentedFocusTimer);
      this._segmentedFocusTimer = null;
    }
    this.close();
  },

  translateSectionState(newAction: string): void {
    if (!newAction) return;
    this.selectedType = newAction;
    const data = this.segmentedState.data;
    data.action = newAction;
    this.segmentedState.action = newAction;

    // Preserved across all transitions: data.title and data.workstream
    if (newAction === 'todo') {
      if (!data.priority) data.priority = 'plan';
    } else if (newAction === 'dec') {
      if (!data.status) data.status = 'active';
    } else if (newAction === 'block') {
      if (!data.type) data.type = 'work';
      if (!data.date) data.date = 'today';
      if (!data.time) data.time = this.getSmartDefaultTime();
      if (!data.duration) data.duration = (typeof settings !== 'undefined' && settings?.plannerDefaultDuration) ? `${settings.plannerDefaultDuration}m` : '30m';
    } else if (newAction === 'call') {
      if (!data.date) data.date = 'today';
      if (!data.time) data.time = this.getSmartDefaultTime();
      if (!data.colleague) data.colleague = 'Team';
    }

    this.segmentedState.comboOpen = false;
    this.segmentedState.calOpen = false;
    this.segmentedState.activeSectionIndex = 1;
    this._getBridge()?.syncShell?.({
      wide: ['block', 'call'].includes(newAction),
      segmentedMode: true,
      placeholder: this._getPlaceholderForType(newAction)
    });
    this.applyTheme();
    this.renderSegmentedBar();
    this.renderLivePreview();

    setTimeout(() => {
      if (typeof document === 'undefined' || !this.segmentedState?.active) return;
      this.focusSection(1);
    }, 40);
  },

  applyTheme() {
    const themeState = this._getThemeState();
    this._getBridge()?.syncShell?.(themeState);
  },

  getKnownColleagues(): string[] {
    const list = new Set<string>(['Team']);
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      manifest.forEach(n => {
        if (Array.isArray(n.collaborators)) {
          n.collaborators.forEach(c => c && list.add(c.trim()));
        }
      });
    }
    return Array.from(list);
  },

  getSectionDefinitions(): OmnibarSectionDef[] {
    const action = this.segmentedState.action || this.selectedType || 'stash';
    const data = this.segmentedState.data;

    // Section 0 is always Action
    const actionSec: OmnibarSectionDef = {
      type: 'action',
      label: t('omnibar.sectionAction') || 'Action',
      value: action,
      displayValue: ({ stash: t('omnibar.labelStash') || 'Stash', todo: t('omnibar.labelTodo') || 'Task', dec: t('omnibar.labelDec') || 'Decision', block: t('omnibar.labelBlock') || 'Block', note: t('omnibar.labelNote') || 'Note', call: t('omnibar.labelCall') || 'Call' } as Record<string, string>)[action] || '⚡',
      icon: ({ stash: '📥', todo: '✅', dec: '⚖️', block: '📅', note: '📝', call: '📞' } as Record<string, string>)[action] || '⚡',
      isSelective: true,
      options: [
        { id: 'stash', label: t('omnibar.labelStash') || 'Stash', meta: t('omnibar.hintStash') || 'Thought', icon: '📥' },
        { id: 'call', label: t('omnibar.labelCall') || 'Call', meta: t('omnibar.previewCall') || 'Call & Note', icon: '📞' },
        { id: 'block', label: t('omnibar.labelBlock') || 'Block', meta: t('omnibar.previewBlock') || 'Planner', icon: '📅' },
        { id: 'todo', label: t('omnibar.labelTodo') || 'Task', meta: t('omnibar.previewTodo') || 'Todo', icon: '✅' },
        { id: 'note', label: t('omnibar.labelNote') || 'Note', meta: t('omnibar.previewNote') || 'Document', icon: '📝' },
        { id: 'dec', label: t('omnibar.labelDec') || 'Decision', meta: t('omnibar.previewDec') || 'Record', icon: '⚖️' }
      ]
    };

    if (action === 'stash') {
      return [
        actionSec,
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Thought',
          value: data.title,
          placeholder: t('omnibar.placeholderStash') || 'Capture quick thought into stash...',
          isSelective: false
        }
      ];
    } else if (action === 'call') {
      const dateDisplay = data.date === 'today' ? (t('omnibar.calToday') || 'Today') : data.date === 'tomorrow' ? (t('omnibar.calTomorrow') || 'Tomorrow') : data.date;
      return [
        actionSec,
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Subject',
          value: data.title,
          placeholder: t('omnibar.placeholderCall') || 'Subject or participant...',
          isSelective: false
        },
        {
          type: 'datetime',
          label: t('omnibar.sectionDateTime') || 'Date & Time',
          value: `${dateDisplay} ${data.time}`,
          icon: '🕒',
          isSelective: true
        },
        {
          type: 'workstream',
          label: t('omnibar.sectionWorkstream') || 'Workstream',
          value: data.workstream,
          icon: '📁',
          isSelective: true,
          options: this.getKnownWorkstreams().map(ws => ({ id: ws, label: ws, icon: '📁' }))
        },
        {
          type: 'colleague',
          label: t('omnibar.sectionContact') || 'Contact',
          value: data.colleague || 'Team',
          icon: '👤',
          isSelective: true,
          options: this.getKnownColleagues().map(c => ({ id: c, label: c, icon: '👤' }))
        }
      ];
    } else if (action === 'block') {
      const dateDisplay = data.date === 'today' ? (t('omnibar.calToday') || 'Today') : data.date === 'tomorrow' ? (t('omnibar.calTomorrow') || 'Tomorrow') : data.date;
      return [
        actionSec,
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Title',
          value: data.title,
          placeholder: t('omnibar.placeholderBlock') || 'Event title...',
          isSelective: false
        },
        {
          type: 'datetime',
          label: t('omnibar.sectionDateTime') || 'Date & Time',
          value: `${dateDisplay} ${data.time}`,
          icon: '🕒',
          isSelective: true
        },
        {
          type: 'duration',
          label: t('omnibar.sectionDuration') || 'Duration',
          value: data.duration || '30m',
          icon: '⏱️',
          isSelective: true,
          options: [
            { id: '15m', label: t('omnibar.dur15m'), icon: '⏱️' },
            { id: '30m', label: t('omnibar.token30m'), icon: '⏱️' },
            { id: '45m', label: t('omnibar.dur45m'), icon: '⏱️' },
            { id: '1h', label: t('omnibar.token1h'), icon: '⏱️' },
            { id: '1h30', label: t('omnibar.token1h30m'), icon: '⏱️' },
            { id: '2h', label: t('omnibar.token2h'), icon: '⏱️' }
          ]
        },
        {
          type: 'workstream',
          label: t('omnibar.sectionWorkstream') || 'Workstream',
          value: data.workstream,
          icon: '📁',
          isSelective: true,
          options: this.getKnownWorkstreams().map(ws => ({ id: ws, label: ws, icon: '📁' }))
        }
      ];
    } else if (action === 'todo') {
      return [
        actionSec,
        {
          type: 'priority',
          label: t('omnibar.sectionPriority') || 'Priority',
          value: data.priority,
          displayValue: ({ now: 'NOW', plan: 'PLAN', delegate: 'DEL', later: 'LATER' } as Record<string, string>)[data.priority] || data.priority,
          badgeClass: `badge-urgency badge-${data.priority}`,
          isSelective: true,
          options: [
            { id: 'now', label: 'now', meta: t('omnibar.tokenNow') || 'Do Now (Urgent & Important)', icon: '🔴' },
            { id: 'plan', label: 'plan', meta: t('omnibar.tokenPlan') || 'Schedule (Important)', icon: '🟡' },
            { id: 'delegate', label: 'delegate', meta: t('omnibar.tokenDelegate') || 'Delegate (Urgent)', icon: '🟣' },
            { id: 'later', label: 'later', meta: t('omnibar.tokenLater') || 'Later (Low priority)', icon: '🟢' }
          ]
        },
        {
          type: 'workstream',
          label: t('omnibar.sectionWorkstream') || 'Workstream',
          value: data.workstream,
          icon: '📁',
          isSelective: true,
          options: this.getKnownWorkstreams().map(ws => ({ id: ws, label: ws, icon: '📁' }))
        },
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Title',
          value: data.title,
          placeholder: t('omnibar.placeholderTask') || 'What needs to be done?',
          isSelective: false
        }
      ];
    } else if (action === 'note') {
      return [
        actionSec,
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Title',
          value: data.title,
          placeholder: t('omnibar.placeholderNote') || 'Note title...',
          isSelective: false
        },
        {
          type: 'workstream',
          label: t('omnibar.sectionWorkstream') || 'Workstream',
          value: data.workstream,
          icon: '📁',
          isSelective: true,
          options: this.getKnownWorkstreams().map(ws => ({ id: ws, label: ws, icon: '📁' }))
        }
      ];
    } else if (action === 'dec') {
      return [
        actionSec,
        {
          type: 'text',
          label: t('omnibar.sectionTitle') || 'Summary',
          value: data.title,
          placeholder: t('omnibar.placeholderDecision') || 'Decision summary...',
          isSelective: false
        },
        {
          type: 'status',
          label: t('omnibar.sectionStatus') || 'Status',
          value: data.status,
          displayValue: ({ active: t('omnibar.statusActive') || 'Active', draft: t('omnibar.statusDraft') || 'Draft', blocked: t('omnibar.statusBlocked') || 'Blocked' } as Record<string, string>)[data.status] || data.status,
          isSelective: true,
          options: [
            { id: 'active', label: t('omnibar.statusActive') || 'Active', icon: '🟢' },
            { id: 'draft', label: t('omnibar.statusDraft') || 'Draft', icon: '🟡' },
            { id: 'blocked', label: t('omnibar.statusBlocked') || 'Blocked', icon: '🔴' }
          ]
        },
        {
          type: 'workstream',
          label: t('omnibar.sectionWorkstream') || 'Workstream',
          value: data.workstream,
          icon: '📁',
          isSelective: true,
          options: this.getKnownWorkstreams().map(ws => ({ id: ws, label: ws, icon: '📁' }))
        }
      ];
    }

    return [actionSec];
  },

  renderSegmentedBar() {
    const defs = this.getSectionDefinitions();
    this._getBridge()?.setSegmentedBar?.({
      visible: Boolean(this.segmentedState.active),
      sections: defs,
      activeSectionIndex: this.segmentedState.activeSectionIndex,
      comboOpen: Boolean(this.segmentedState.comboOpen),
      comboSectionIndex: this.segmentedState.comboSectionIndex,
      comboSelectedIndex: this.segmentedState.comboSelectedIndex,
      date: this.segmentedState.data.date || 'today',
      time: this.segmentedState.data.time || '15:30',
      calYear: this.segmentedState.calYear,
      calMonth: this.segmentedState.calMonth
    });
  },

  setDateTimeDate(dateStr: string): void {
    this.segmentedState.data.date = dateStr;
    this.renderSegmentedBar();
    this.renderLivePreview();
  },

  setDateTimeTime(timeStr: string): void {
    if (!timeStr) return;
    this.segmentedState.data.time = timeStr;
    this.renderSegmentedBar();
    this.renderLivePreview();
  },

  changeCalMonth(delta: number): void {
    let m = this.segmentedState.calMonth + delta;
    let y = this.segmentedState.calYear;
    if (m < 0) { m = 11; y--; }
    else if (m > 11) { m = 0; y++; }
    this.segmentedState.calMonth = m;
    this.segmentedState.calYear = y;
    this.renderSegmentedBar();
  },

  onSectionClick(index: number): void {
    const defs = this.getSectionDefinitions();
    const sec = defs[index];
    if (!sec) return;

    this.segmentedState.activeSectionIndex = index;
    if (sec.isSelective) {
      if (this.segmentedState.comboOpen && this.segmentedState.comboSectionIndex === index) {
        this.closeCombo();
      } else {
        this.openCombo(index);
      }
    } else {
      this.closeCombo();
      this.renderSegmentedBar();
      const inputEl = getOmnibarSegmentedInputElement() || getOmnibarInputElement();
      if (inputEl) inputEl.focus();
    }
  },

  openCombo(index: number): void {
    const defs = this.getSectionDefinitions();
    const sec = defs[index];
    if (!sec || !sec.isSelective) return;

    this.segmentedState.comboOpen = true;
    this.segmentedState.comboSectionIndex = index;
    this.segmentedState.comboSelectedIndex = 0;
    this.renderSegmentedBar();
  },

  closeCombo() {
    this.segmentedState.comboOpen = false;
    this.segmentedState.comboSectionIndex = -1;
    this.renderSegmentedBar();
  },

  navigateCombo(delta: number): void {
    const defs = this.getSectionDefinitions();
    const sec = defs[this.segmentedState.comboSectionIndex];
    if (!sec || !sec.options) return;

    const len = sec.options.length;
    this.segmentedState.comboSelectedIndex = (this.segmentedState.comboSelectedIndex + delta + len) % len;
    this.renderSegmentedBar();
  },

  confirmComboSelection() {
    const defs = this.getSectionDefinitions();
    const sec = defs[this.segmentedState.comboSectionIndex];
    if (!sec || !sec.options) return;

    const opt = sec.options[this.segmentedState.comboSelectedIndex];
    if (opt) {
      this.selectComboOption(this.segmentedState.comboSectionIndex, opt.id);
    }
  },

  selectComboOption(sectionIndex: number, value: string): void {
    const defs = this.getSectionDefinitions();
    const sec = defs[sectionIndex];
    if (!sec) return;

    if (sec.type === 'action') {
      this.translateSectionState(value);
      return;
    }

    if (sec.type === 'priority') {
      this.segmentedState.data.priority = value;
      this.applyTheme();
    } else if (sec.type === 'workstream') {
      this.segmentedState.data.workstream = value;
    } else if (sec.type === 'status') {
      this.segmentedState.data.status = value;
    } else if (sec.type === 'duration') {
      this.segmentedState.data.duration = value;
    } else if (sec.type === 'colleague') {
      this.segmentedState.data.colleague = value;
    }

    this.segmentedState.comboOpen = false;
    this.renderSegmentedBar();
    this.renderLivePreview();

    // Advance to next section automatically
    const nextIdx = (sectionIndex + 1) % defs.length;
    this.focusSection(nextIdx);
  },

  onFreeTextInput(value: string): void {
    this.segmentedState.data.title = value;
    this._getBridge()?.setSegmentedText?.(value);
    this.renderLivePreview();
  },

  onSectionKeyDown(e: KeyboardEvent, sectionIndex: number): void {
    const defs = this.getSectionDefinitions();

    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        const nextIdx = (sectionIndex - 1 + defs.length) % defs.length;
        this.focusSection(nextIdx);
      } else {
        const nextIdx = (sectionIndex + 1) % defs.length;
        this.focusSection(nextIdx);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.segmentedState.comboOpen) {
        this.confirmComboSelection();
      } else {
        this.submitSegmented();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (this.segmentedState.comboOpen) {
        this.closeCombo();
      } else {
        this.close();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.segmentedState.comboOpen) {
        this.openCombo(sectionIndex);
      } else {
        this.navigateCombo(1);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.segmentedState.comboOpen) {
        this.navigateCombo(-1);
      }
    }
  },

  focusSection(index: number): void {
    const defs = this.getSectionDefinitions();
    if (index < 0 || index >= defs.length) return;

    this.segmentedState.activeSectionIndex = index;
    const sec = defs[index];

    if (!sec.isSelective) {
      this.closeCombo();
      this.renderSegmentedBar();
      const inputEl = getOmnibarSegmentedInputElement() || getOmnibarInputElement();
      if (inputEl) {
        inputEl.focus();
        inputEl.selectionStart = inputEl.selectionEnd = inputEl.value.length;
      }
    } else {
      this.openCombo(index);
    }
  },

  renderLivePreview() {
    const input = getOmnibarInputElement();
    const action = this.selectedType || this.segmentedState.action || 'stash';
    if (action === 'search') {
      const q = (input?.value || '').trim();
      if (!q) {
        this._getBridge()?.hideResults?.();
      } else {
        this.performLiveSearch();
      }
      return;
    }

    const rawVal = (input ? input.value : '').trim();
    let content = rawVal;
    const match = this.matchCommandType(rawVal);
    if (match && match.cmdLen) {
      content = rawVal.substring(match.cmdLen).trim();
    }

    const data = this.segmentedState.data;
    const enterHint = t('omnibar.enterToCreate') || 'Press Enter to create';
    let card: OmnibarPreviewCard | null = null;

    if (action === 'todo') {
      const prioMatch = content.match(/^(now|plan|delegate|del|later|q1|q2|q3|q4|high|medium|med|low)\s+(.+)$/i);
      let pKey = data.priority || 'plan';
      let taskTitle = content;
      if (prioMatch) {
        const rawTag = prioMatch[1].toLowerCase();
        if (['now', 'q1', 'high'].includes(rawTag)) pKey = 'now';
        else if (['plan', 'q2', 'medium', 'med'].includes(rawTag)) pKey = 'plan';
        else if (['delegate', 'del', 'q3', 'low'].includes(rawTag)) pKey = 'delegate';
        else if (['later', 'q4'].includes(rawTag)) pKey = 'later';
        taskTitle = prioMatch[2].trim();
      }
      data.priority = pKey;
      this.applyTheme();

      const fallbackPlan = { label: t('omnibar.tokenPlan') || 'Schedule', badge: 'badge-plan', text: 'PLAN' };
      const qMeta = ({
        now: { label: t('omnibar.tokenNow') || 'Do Now (Urgent & Important)', badge: 'badge-now', text: 'NOW' },
        plan: { label: t('omnibar.tokenPlan') || 'Schedule (Important)', badge: 'badge-plan', text: 'PLAN' },
        delegate: { label: t('omnibar.tokenDelegate') || 'Delegate (Urgent)', badge: 'badge-delegate', text: 'DELEGATE' },
        later: { label: t('omnibar.tokenLater') || 'Later (Low priority)', badge: 'badge-later', text: 'LATER' }
      } as Record<string, { label: string; badge: string; text: string }>)[pKey] || fallbackPlan;

      const displayTitle = taskTitle || data.title || t('omnibar.placeholderTask') || 'What needs to be done?';
      const ws = data.workstream || 'General';

      card = {
        typeIcon: '✅',
        typeLabel: t('omnibar.previewTodo') || 'New Task',
        urgencyBadge: { className: qMeta.badge, text: qMeta.text },
        title: displayTitle,
        metaTags: [{ icon: '📁', label: ws }],
        metaTexts: [qMeta.label],
        enterHint
      };
    } else if (action === 'dec') {
      const topMatch = content.match(/^\[([^\]]+)\]\s*(.+)$/);
      let ws = data.workstream || 'General';
      let decTitle = content;
      if (topMatch) {
        ws = topMatch[1].trim();
        decTitle = topMatch[2].trim();
      }
      this.applyTheme();

      const fallbackActive = { icon: '🟢', label: t('omnibar.statusActive') || 'Active' };
      const statusMeta = ({
        active: { icon: '🟢', label: t('omnibar.statusActive') || 'Active' },
        draft: { icon: '🟡', label: t('omnibar.statusDraft') || 'Draft' },
        blocked: { icon: '🔴', label: t('omnibar.statusBlocked') || 'Blocked' }
      } as Record<string, { icon: string; label: string }>)[data.status] || fallbackActive;

      const displayTitle = decTitle || data.title || t('omnibar.placeholderDecision') || 'Decision summary...';
      const inheritedTags = this.getMostUsedTagsForWorkstream(ws);

      card = {
        typeIcon: '⚖️',
        typeLabel: t('omnibar.previewDec') || 'Record Decision',
        headerTag: { icon: statusMeta.icon, label: statusMeta.label },
        title: displayTitle,
        metaTags: [{ icon: '📁', label: ws }, ...inheritedTags.map(tg => ({ label: `#${tg}` }))],
        metaTexts: [`→ ${t('omnibar.calToday') || 'Today'}`],
        enterHint
      };
    } else if (action === 'block') {
      this.applyTheme();
      let blockContent = content;
      let durStr = data.duration || (typeof settings !== 'undefined' && settings?.plannerDefaultDuration ? `${settings.plannerDefaultDuration}m` : '30m');
      let timeStr = data.time || this.getNextRoundHour();
      let dateStr = data.date || t('omnibar.calToday') || 'Today';

      const durMatch = blockContent.match(/\b(\d+)\s*(h|hr|hrs|heures?|m|min|mins|minutes?)\s*(\d+)?\b/i);
      if (durMatch) {
        durStr = durMatch[0];
        blockContent = blockContent.replace(durMatch[0], '').trim();
      }

      const timeMatch = blockContent.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)?\b/i) || blockContent.match(/\b([1-9]|1[0-2])\s*(am|pm)\b/i);
      if (timeMatch) {
        timeStr = timeMatch[0];
        blockContent = blockContent.replace(timeMatch[0], '').trim();
      }

      if (/\b(today|aujourd'hui|heute|hoy|oggi)\b/i.test(blockContent)) {
        dateStr = t('omnibar.calToday') || 'Today';
        blockContent = blockContent.replace(/\b(today|aujourd'hui|heute|hoy|oggi)\b/gi, '').trim();
      } else if (/\b(tomorrow|demain|morgen|mañana|domani)\b/i.test(blockContent)) {
        dateStr = t('omnibar.tokenTomorrow') || 'Tomorrow';
        blockContent = blockContent.replace(/\b(tomorrow|demain|morgen|mañana|domani)\b/gi, '').trim();
      }

      const displayTitle = blockContent || data.title || t('omnibar.placeholderBlock') || 'Event title...';
      const typeIcons: Record<string, string> = { work: '🔷', sync: '🟣', call: '🟢', prep: '🟠', personal: '🟡' };

      card = {
        typeIcon: '📅',
        typeLabel: t('omnibar.previewBlock') || 'Schedule Block',
        headerTag: { icon: typeIcons[data.type] || '🔷', label: t(`planner.${data.type || 'work'}`) },
        title: displayTitle,
        metaTags: [{ icon: '📁', label: data.workstream || t('common.general') }],
        metaTexts: [`${dateStr} · ${timeStr} (${durStr})`],
        enterHint
      };
    } else if (action === 'note') {
      this.applyTheme();
      const grpMatch = content.match(/^\[([^\]]+)\]\s*(.+)$/);
      let group = 'Inbox';
      let noteTitle = content;
      if (grpMatch) {
        group = grpMatch[1].trim();
        noteTitle = grpMatch[2].trim();
      }
      const displayTitle = noteTitle || data.title || t('omnibar.placeholderNote') || 'Note title...';

      card = {
        typeIcon: '📝',
        typeLabel: t('omnibar.previewNote') || 'Create Note',
        title: displayTitle,
        metaTags: [{ icon: '📁', label: data.workstream || group }],
        metaTexts: [`→ ${t('omnibar.calToday') || 'Today'}`],
        enterHint
      };
    } else if (action === 'call') {
      this.applyTheme();
      const timeStr = data.time || this.getSmartDefaultTime();
      const dateStr = data.date === 'today' ? (t('omnibar.calToday') || 'Today') : data.date === 'tomorrow' ? (t('omnibar.calTomorrow') || 'Tomorrow') : data.date;
      const displayTitle = content || data.title || t('omnibar.placeholderCall') || 'Subject or participant...';

      card = {
        typeIcon: '📞',
        typeLabel: t('omnibar.previewCall') || 'Call & Note',
        title: displayTitle,
        metaTags: [
          { icon: '👤', label: data.colleague || t('team.teamRole') },
          { icon: '📁', label: data.workstream || t('common.general') }
        ],
        metaTexts: [`${dateStr} · ${timeStr}`],
        enterHint
      };
    } else {
      // Default: stash
      this.applyTheme();
      const displayTitle = content || data.title || t('omnibar.placeholderStash') || 'Capture quick thought into stash...';
      card = {
        typeIcon: '📥',
        typeLabel: t('omnibar.labelStash') || 'Stash',
        title: displayTitle,
        enterHint
      };
    }

    if (card) {
      this._getBridge()?.renderPreviewCard?.(card);
    }
  },

  renderRawCommandLivePreview(cmdMatch: OmniCommandMatch, query: string): void {
    if (!cmdMatch) return;

    const rest = query.substring(cmdMatch.cmdLen).trim();
    const type = cmdMatch.type;
    const enterHint = t('omnibar.enterToCreate') || 'Press Enter to create';
    const bridge = this._getBridge();

    if (type === 'todo') {
      const match = rest.match(/^(now|plan|delegate|del|later|q1|q2|q3|q4|high|medium|med|low)\s+(.+)$/i);
      let pKey = 'plan';
      let taskTitle = rest;
      if (match) {
        const rawTag = match[1].toLowerCase();
        if (['now', 'q1', 'high'].includes(rawTag)) pKey = 'now';
        else if (['plan', 'q2', 'medium', 'med'].includes(rawTag)) pKey = 'plan';
        else if (['delegate', 'del', 'q3', 'low'].includes(rawTag)) pKey = 'delegate';
        else if (['later', 'q4'].includes(rawTag)) pKey = 'later';
        taskTitle = match[2].trim();
      }
      bridge?.syncShell?.({ theme: 'theme-todo', urgency: pKey });
      const fallbackPlanRaw = { label: t('omnibar.tokenPlan'), badge: 'badge-plan', text: 'PLAN' };
      const qMeta = ({
        now: { label: t('omnibar.tokenNow') || 'Do Now (Urgent & Important)', badge: 'badge-now', text: 'NOW' },
        plan: { label: t('omnibar.tokenPlan') || 'Schedule (Important)', badge: 'badge-plan', text: 'PLAN' },
        delegate: { label: t('omnibar.tokenDelegate') || 'Delegate (Urgent)', badge: 'badge-delegate', text: 'DELEGATE' },
        later: { label: t('omnibar.tokenLater') || 'Later (Low priority)', badge: 'badge-later', text: 'LATER' }
      } as Record<string, { label: string; badge: string; text: string }>)[pKey] || fallbackPlanRaw;

      bridge?.renderPreviewCard?.({
        typeIcon: '✅',
        typeLabel: t('omnibar.previewTodo') || 'New Task',
        urgencyBadge: { className: qMeta.badge, text: qMeta.text },
        title: taskTitle || t('omnibar.placeholderTask') || 'What needs to be done?',
        metaTexts: [qMeta.label],
        enterHint
      });
    } else if (type === 'dec') {
      bridge?.syncShell?.({ theme: 'theme-decision', urgency: null });
      bridge?.renderPreviewCard?.({
        typeIcon: '⚖️',
        typeLabel: t('omnibar.previewDec') || 'Record Decision',
        title: rest || t('omnibar.placeholderDecision') || 'Decision summary...',
        metaTexts: [`→ ${t('omnibar.calToday') || 'Today'}`],
        enterHint
      });
    } else if (type === 'block') {
      bridge?.syncShell?.({ theme: 'theme-block', urgency: null });
      bridge?.renderPreviewCard?.({
        typeIcon: '📅',
        typeLabel: t('omnibar.previewBlock') || 'Schedule Block',
        title: rest || t('omnibar.placeholderBlock') || 'Event title...',
        enterHint
      });
    } else if (type === 'note') {
      bridge?.syncShell?.({ theme: 'theme-note', urgency: null });
      bridge?.renderPreviewCard?.({
        typeIcon: '📝',
        typeLabel: t('omnibar.previewNote') || 'Create Note',
        title: rest || t('omnibar.placeholderNote') || 'Note title...',
        enterHint
      });
    } else if (type === 'call') {
      bridge?.syncShell?.({ theme: 'theme-call', urgency: null });
      bridge?.renderPreviewCard?.({
        typeIcon: '📞',
        typeLabel: t('omnibar.previewCall') || 'Call & Note',
        title: rest || t('omnibar.placeholderCall') || 'Subject or participant...',
        enterHint
      });
    } else {
      bridge?.syncShell?.({ theme: '', urgency: null });
    }
  },

  async submitSegmented() {
    const data = this.segmentedState.data;
    const action = this.segmentedState.action || this.selectedType || 'stash';
    this.close();

    try {
      if (action === 'todo') {
        const title = data.title || t('omnibar.placeholderTask') || 'Task';
        await this.handleTodoCommand(`/todo ${data.priority} [${data.workstream}] ${title}`);
      } else if (action === 'dec') {
        const title = data.title || t('omnibar.placeholderDecision') || 'Decision';
        await this.handleDecisionCommand(`/dec [${data.workstream}] ${title}`);
      } else if (action === 'block') {
        const dur = data.duration || '30m';
        let dateVal = data.date || 'today';
        if (dateVal === 'today') {
          const now = new Date();
          dateVal = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
        } else if (dateVal === 'tomorrow') {
          const tom = new Date();
          tom.setDate(tom.getDate() + 1);
          dateVal = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(tom) : tom.toISOString().slice(0, 10);
        }
        const timeVal = data.time || this.getSmartDefaultTime();
        const title = data.title || t('omnibar.placeholderBlock') || 'Block';
        await this.handleBlockCommand(`/block ${title} ${dateVal} ${timeVal} ${dur}`);
      } else if (action === 'note') {
        const title = data.title || t('omnibar.placeholderNote') || 'Note';
        await this.handleNoteCommand(`/note [${data.workstream}] ${title}`);
      } else if (action === 'call') {
        const title = data.title || t('omnibar.placeholderCall') || 'Call';
        let dateVal = data.date || 'today';
        if (dateVal === 'today') {
          const now = new Date();
          dateVal = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
        } else if (dateVal === 'tomorrow') {
          const tom = new Date();
          tom.setDate(tom.getDate() + 1);
          dateVal = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(tom) : tom.toISOString().slice(0, 10);
        }
        const timeVal = data.time || this.getSmartDefaultTime();
        const quickCreateCall = omniWinRec().quickCreateCallAndOpenNote as ((t: string, d?: string, tm?: string) => Promise<void>) | undefined;
        if (typeof quickCreateCall === 'function') {
          await quickCreateCall(title, dateVal, timeVal);
        } else {
          await this.handleCallCommand(`/call ${title}`);
        }
      } else {
        // stash
        const text = data.title || '';
        if (text) {
          await StashService.add(text);
          toast(t('omnibar.stashSuccess'));
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Segmented submit failed', err);
      toast(t('omnibar.captureError', { message: msg }), true);
    }
  },

  getSmartDefaultTime(now = new Date()) {
    let h = now.getHours();
    const m = now.getMinutes();
    let targetM = 0;
    if (m === 0) {
      targetM = 0;
    } else if (m <= 5) {
      targetM = 5;
    } else if (m <= 15) {
      targetM = 15;
    } else if (m <= 30) {
      targetM = 30;
    } else if (m <= 45) {
      targetM = 45;
    } else {
      targetM = 0;
      h = (h + 1) % 24;
    }
    return `${String(h).padStart(2, '0')}:${String(targetM).padStart(2, '0')}`;
  },

  getNextRoundHour() {
    return this.getSmartDefaultTime();
  },

  updateGhostSuggestion() {
    const input = getOmnibarInputElement();
    if (!input) return;

    const val = input.value;
    if (!val) {
      this.clearGhostSuggestion();
      this.renderDefaultHints();
      return;
    }

    const info = this.getGhostSuggestionInfo(val);
    if (info && info.ghostSuffix) {
      this._getBridge()?.setGhost?.({ prefix: val, suffix: info.ghostSuffix });
    } else {
      this.clearGhostSuggestion();
    }

    this.renderDynamicHints(val, info);
    this.updateParamIndicator();
  },

  clearGhostSuggestion() {
    this._getBridge()?.setGhost?.(null);
    this.clearParamIndicator();
  },

  updateParamIndicator() {
    const input = getOmnibarInputElement();
    if (!input) return;

    const val = input.value;
    if (!val || !val.startsWith('/')) {
      this._getBridge()?.setParamBadges?.([]);
      return;
    }

    const cursorPos = input.selectionStart || 0;
    const params = this.getParamBreakdown(val, cursorPos);

    if (!params || params.length === 0) {
      this._getBridge()?.setParamBadges?.([]);
      return;
    }

    this._getBridge()?.setParamBadges?.(
      params.map(p => ({
        label: String(p.label || ''),
        title: String(p.title || p.label || ''),
        isActive: Boolean(p.isActive),
        isFilled: Boolean(p.isFilled)
      }))
    );
  },

  clearParamIndicator() {
    this._getBridge()?.setParamBadges?.([]);
  },

  getParamBreakdown(val: string, cursorPos: number): OmniParamBreakdownItem[] {
    if (!val || !val.startsWith('/')) return [];
    const lower = val.toLowerCase();

    // 1. Single slash or command being typed without spaces (e.g. "/to", "/tâ", "/bl")
    if (!val.includes(' ')) {
      const cmds = this.getKnownCommands();
      const pUrgency = t('omnibar.paramUrgency') || '<urgency>';
      const pLabel = t('omnibar.paramLabel') || '<label>';
      const pTopic = t('omnibar.paramTopic') || '<topic>';
      const pGroup = t('omnibar.paramGroup') || '<group>';
      const pThought = t('omnibar.paramThought') || '<thought>';
      const pQuery = t('omnibar.paramQuery') || '<query>';

      for (const [type, aliases] of Object.entries(cmds)) {
        if (aliases.some(a => a.startsWith(lower))) {
          let label = pLabel;
          if (type === 'todo') label = pUrgency;
          else if (type === 'dec') label = pTopic;
          else if (type === 'note') label = pGroup;
          else if (type === 'stash') label = pThought;
          else if (type === 'secretary') label = pQuery;

          return [{
            label,
            startIndex: val.length + 1,
            isActive: true,
            isFilled: false,
            title: label
          }];
        }
      }
      return [];
    }

    const match = this.matchCommandType(val);
    if (!match) return [];

    const cmdLen = match.cmdLen;
    const { type } = match;

    // 2. /todo [priority] <title>
    if (type === 'todo') {
      const content = val.substring(cmdLen);
      const priorities = ['NOW', 'PLAN', 'DELEGATE', 'DEL', 'LATER', 'Q1', 'Q2', 'Q3', 'Q4', 'HIGH', 'MEDIUM', 'MED', 'LOW', 'MAINTENANT', 'SOFORT', 'AHORA', 'SUBITO', 'HNED', 'TERAZ', 'MOST', 'ACUM', 'СЕЙЧАС', 'ŞİMDİ', 'SIMDI', 'ЗАРАЗ', 'PLANIFIER', 'PLANEN', 'PLANEAR', 'PIANIFICA', 'PLANNEN', 'ZAPLANUJ', 'PLANEJAR', 'NAPLANOVAT', 'TERVEZ', 'PROGRAMEAZA', 'ЗАПЛАНИРОВАТЬ', 'PLANERA', 'PLANLA', 'ЗАПЛАНУВАТИ', 'DELEGUER', 'DÉLÉGUER', 'DELEGIEREN', 'DELEGAR', 'DELEGARE', 'DELEGA', 'DELEGEREN', 'ODDELEGUJ', 'DELEGOVAT', 'DELEGÁL', 'DELEGERA', 'DEVRET', 'ДЕЛЕГИРОВАТЬ', 'ДЕВРЕТ', 'ДЕЛЕГУВАТИ', 'TARD', 'PLUSTARD', 'SPÄTER', 'SPAETER', 'LUEGO', 'DESPUES', 'DOPO', 'TARDI', 'DEPOIS', 'POZDEJI', 'PÓŹNIEJ', 'POZNIEJ', 'KÉSŐBB', 'KESOBB', 'MAITÂRZIU', 'TARZIU', 'ПОЗЖЕ', 'SENARE', 'SONRA', 'ПІЗНІШЕ'];

      const matchSpaces = content.match(/^(\s*)/);
      const leadingSpaceLen = matchSpaces ? matchSpaces[1].length : 0;
      const firstWordIndex = cmdLen + leadingSpaceLen;

      const restTrimmed = content.trimStart();
      const firstWordMatch = restTrimmed.match(/^(\S+)/);

      if (firstWordMatch && priorities.includes(firstWordMatch[1].toUpperCase())) {
        const urgencyWord = firstWordMatch[1];
        const urgencyEnd = firstWordIndex + urgencyWord.length;

        const contentAfterUrgency = val.substring(urgencyEnd);
        const spaceAfterUrgencyMatch = contentAfterUrgency.match(/^(\s*)/);
        const labelStartIndex = urgencyEnd + (spaceAfterUrgencyMatch ? spaceAfterUrgencyMatch[1].length : 0);
        const labelText = val.substring(labelStartIndex);

        const urgencyParam = {
          label: t('omnibar.paramUrgency') || '<urgency>',
          startIndex: firstWordIndex,
          endIndex: urgencyEnd,
          isFilled: true,
          isActive: cursorPos >= firstWordIndex && cursorPos <= urgencyEnd,
          title: t('omnibar.paramUrgency') || '<urgency>'
        };

        const labelParam = {
          label: t('omnibar.paramLabel') || '<label>',
          startIndex: labelStartIndex,
          endIndex: val.length,
          isFilled: labelText.trim().length > 0,
          isActive: cursorPos >= labelStartIndex,
          title: t('omnibar.paramLabel') || '<label>'
        };

        return [urgencyParam, labelParam];
      } else {
        const labelStartIndex = firstWordIndex;
        const labelText = val.substring(labelStartIndex);

        const labelParam = {
          label: t('omnibar.paramLabel') || '<label>',
          startIndex: labelStartIndex,
          endIndex: val.length,
          isFilled: labelText.trim().length > 0,
          isActive: true,
          title: t('omnibar.paramLabel') || '<label>'
        };

        if (!labelText) {
          const urgencyParam = {
            label: t('omnibar.paramUrgency') || '<urgency>',
            startIndex: firstWordIndex,
            endIndex: firstWordIndex,
            isFilled: false,
            isActive: cursorPos >= cmdLen && cursorPos <= firstWordIndex,
            title: t('omnibar.paramUrgency') || '<urgency>'
          };
          return [urgencyParam, labelParam];
        }

        return [labelParam];
      }
    }

    // 3. /block <title> [date] [time] [duration]
    if (type === 'block') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      const dateRegex = /\b(today|tomorrow|demain|hier|heute|morgen|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})\b/gi;
      const timeRegex = /\b([01]?\d|2[0-3])[:h]([0-5]\d)?\b/gi;
      const durationRegex = /\b(\d+)\s*(m|min|h|hr)\b/gi;

      const dateMatch = dateRegex.exec(content);
      const timeMatch = timeRegex.exec(content);
      const durationMatch = durationRegex.exec(content);

      let labelStartIndex = firstWordIndex;
      const tokenRegex = /\S+/g;
      let tok;
      while ((tok = tokenRegex.exec(content)) !== null) {
        const isDate = dateMatch && tok.index === dateMatch.index;
        const isTime = timeMatch && tok.index === timeMatch.index;
        const isDuration = durationMatch && tok.index === durationMatch.index;
        if (!isDate && !isTime && !isDuration) {
          labelStartIndex = cmdLen + tok.index;
          break;
        }
      }

      const params: OmniParamBreakdownItem[] = [];

      params.push({
        label: t('omnibar.paramLabel') || '<label>',
        startIndex: labelStartIndex,
        isFilled: content.trim().length > 0,
        isActive: cursorPos >= labelStartIndex && (!dateMatch || cursorPos < cmdLen + dateMatch.index),
        title: t('omnibar.paramLabel') || '<label>'
      });

      if (dateMatch) {
        const idx = cmdLen + dateMatch.index;
        params.push({
          label: t('omnibar.paramDate') || '<date>',
          startIndex: idx,
          isFilled: true,
          isActive: cursorPos >= idx && cursorPos <= idx + dateMatch[0].length,
          title: t('omnibar.paramDate') || '<date>'
        });
      } else if (content.trim().length > 0) {
        params.push({
          label: t('omnibar.paramDate') || '<date>',
          startIndex: val.length + 1,
          isFilled: false,
          isActive: false,
          title: t('omnibar.paramDate') || '<date>'
        });
      }

      if (timeMatch) {
        const idx = cmdLen + timeMatch.index;
        params.push({
          label: t('omnibar.paramTime') || '<time>',
          startIndex: idx,
          isFilled: true,
          isActive: cursorPos >= idx && cursorPos <= idx + timeMatch[0].length,
          title: t('omnibar.paramTime') || '<time>'
        });
      } else if (dateMatch) {
        params.push({
          label: t('omnibar.paramTime') || '<time>',
          startIndex: val.length + 1,
          isFilled: false,
          isActive: false,
          title: t('omnibar.paramTime') || '<time>'
        });
      }

      if (durationMatch) {
        const idx = cmdLen + durationMatch.index;
        params.push({
          label: t('omnibar.paramDuration') || '<duration>',
          startIndex: idx,
          isFilled: true,
          isActive: cursorPos >= idx && cursorPos <= idx + durationMatch[0].length,
          title: t('omnibar.paramDuration') || '<duration>'
        });
      } else if (timeMatch) {
        params.push({
          label: t('omnibar.paramDuration') || '<duration>',
          startIndex: val.length + 1,
          isFilled: false,
          isActive: false,
          title: t('omnibar.paramDuration') || '<duration>'
        });
      }

      return params;
    }

    // 4. /note [group] <title>
    if (type === 'note') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      const contentTrimmed = content.trimStart();
      const groupMatch = contentTrimmed.match(/^\[([^\]]+)\]/);
      if (groupMatch) {
        const groupEnd = firstWordIndex + groupMatch[0].length;
        const contentAfterGroup = val.substring(groupEnd);
        const spaceAfterGroup = contentAfterGroup.match(/^(\s*)/);
        const titleStart = groupEnd + (spaceAfterGroup ? spaceAfterGroup[1].length : 0);

        return [
          {
            label: t('omnibar.paramGroup') || '<group>',
            startIndex: firstWordIndex,
            isFilled: true,
            isActive: cursorPos >= firstWordIndex && cursorPos <= groupEnd,
            title: t('omnibar.paramGroup') || '<group>'
          },
          {
            label: t('omnibar.paramLabel') || '<label>',
            startIndex: titleStart,
            isFilled: val.substring(titleStart).trim().length > 0,
            isActive: cursorPos >= titleStart,
            title: t('omnibar.paramLabel') || '<label>'
          }
        ];
      } else {
        return [
          {
            label: t('omnibar.paramGroup') || '<group>',
            startIndex: firstWordIndex,
            isFilled: false,
            isActive: false,
            title: t('omnibar.paramGroup') || '<group>'
          },
          {
            label: t('omnibar.paramLabel') || '<label>',
            startIndex: firstWordIndex,
            isFilled: val.substring(firstWordIndex).trim().length > 0,
            isActive: cursorPos >= firstWordIndex,
            title: t('omnibar.paramLabel') || '<label>'
          }
        ];
      }
    }

    // 5. /dec [topic] <text>
    if (type === 'dec') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      const contentTrimmed = content.trimStart();
      const topicMatch = contentTrimmed.match(/^\[([^\]]+)\]/);
      if (topicMatch) {
        const topicEnd = firstWordIndex + topicMatch[0].length;
        const contentAfterTopic = val.substring(topicEnd);
        const spaceAfterTopic = contentAfterTopic.match(/^(\s*)/);
        const textStart = topicEnd + (spaceAfterTopic ? spaceAfterTopic[1].length : 0);

        return [
          {
            label: t('omnibar.paramTopic') || '<topic>',
            startIndex: firstWordIndex,
            isFilled: true,
            isActive: cursorPos >= firstWordIndex && cursorPos <= topicEnd,
            title: t('omnibar.paramTopic') || '<topic>'
          },
          {
            label: t('omnibar.paramLabel') || '<label>',
            startIndex: textStart,
            isFilled: val.substring(textStart).trim().length > 0,
            isActive: cursorPos >= textStart,
            title: t('omnibar.paramLabel') || '<label>'
          }
        ];
      } else {
        return [
          {
            label: t('omnibar.paramTopic') || '<topic>',
            startIndex: firstWordIndex,
            isFilled: false,
            isActive: false,
            title: t('omnibar.paramTopic') || '<topic>'
          },
          {
            label: t('omnibar.paramLabel') || '<label>',
            startIndex: firstWordIndex,
            isFilled: val.substring(firstWordIndex).trim().length > 0,
            isActive: cursorPos >= firstWordIndex,
            title: t('omnibar.paramLabel') || '<label>'
          }
        ];
      }
    }

    // 6. /call [title]
    if (type === 'call') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      return [{
        label: t('omnibar.paramLabel') || '<label>',
        startIndex: firstWordIndex,
        isFilled: content.trim().length > 0,
        isActive: cursorPos >= firstWordIndex,
        title: t('omnibar.paramLabel') || '<label>'
      }];
    }

    // 7. /stash <thought>
    if (type === 'stash') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      return [{
        label: t('omnibar.paramThought') || '<thought>',
        startIndex: firstWordIndex,
        isFilled: content.trim().length > 0,
        isActive: cursorPos >= firstWordIndex,
        title: t('omnibar.paramThought') || '<thought>'
      }];
    }

    // 8. /secretary <query>
    if (type === 'secretary') {
      const content = val.substring(cmdLen);
      const matchSpaces = content.match(/^(\s*)/);
      const firstWordIndex = cmdLen + (matchSpaces ? matchSpaces[1].length : 0);

      return [{
        label: t('omnibar.paramQuery') || '<query>',
        startIndex: firstWordIndex,
        isFilled: content.trim().length > 0,
        isActive: cursorPos >= firstWordIndex,
        title: t('omnibar.paramQuery') || '<query>'
      }];
    }

    return [];
  },

  handleTabCompletion(isReverse = false) {
    const input = getOmnibarInputElement();
    if (!input) return;

    const val = input.value;
    const info = this.getGhostSuggestionInfo(val);

    // If options are available for cycling
    if (info && info.options && info.options.length > 0) {
      if (!this.tabCycle.active || this.tabCycle.tokenType !== info.tokenType) {
        this.tabCycle = {
          active: true,
          tokenType: info.tokenType,
          options: info.options,
          index: 0,
          baseVal: val
        };
      }

      if (isReverse) {
        this.tabCycle.index = (this.tabCycle.index - 1 + this.tabCycle.options.length) % this.tabCycle.options.length;
      }

      const opt = this.tabCycle.options[this.tabCycle.index];
      
      if (!isReverse) {
        this.tabCycle.index = (this.tabCycle.index + 1) % this.tabCycle.options.length;
      }

      const cmdTodo = t('omnibar.cmdTodo') || '/todo';
      const cmdNote = t('omnibar.cmdNote') || '/note';
      const cmdDec = t('omnibar.cmdDec') || '/dec';

      if (info.tokenType === 'cmd') {
        input.value = opt;
      } else if (info.tokenType === 'todoPriority') {
        const activeCmd = this.matchCommandType(val)?.matchedAlias || cmdTodo;
        input.value = `${activeCmd} ${opt} `;
      } else if (info.tokenType === 'noteGroup') {
        const activeCmd = this.matchCommandType(val)?.matchedAlias || cmdNote;
        input.value = `${activeCmd} ${opt} `;
      } else if (info.tokenType === 'decTopic') {
        const activeCmd = this.matchCommandType(val)?.matchedAlias || cmdDec;
        input.value = `${activeCmd} ${opt} `;
      } else if (info.tokenType.startsWith('block')) {
        const cleanBase = val.trimEnd();
        input.value = cleanBase + ' ' + opt + ' ';
      } else {
        input.value = (info.tabComplete || val) + ' ';
      }

      input.setSelectionRange(input.value.length, input.value.length);
      this.updateGhostSuggestion();
      this.scheduleLiveSearch();
      return;
    }

    if (info && info.tabComplete) {
      input.value = info.tabComplete;
      input.setSelectionRange(input.value.length, input.value.length);
      this.tabCycle.active = false;
      this.updateGhostSuggestion();
      this.scheduleLiveSearch();
    }
  },

  renderDefaultHints() {
    // Hints below have been removed per user specification
  },

  renderDynamicHints(_val: string, _info: OmniGhostInfo): void {
    // Hints below have been removed per user specification
  },

  async submit() {
    const input = getOmnibarInputElement();
    const value = (input ? input.value : (this.segmentedState.data.title || '')).trim();

    if (this.segmentedState.active && (!value || !value.startsWith('/'))) {
      if (input) this.segmentedState.data.title = value;
      await this.submitSegmented();
      return;
    }

    if (!value && this.selectedType !== 'note') return;

    this.recordHistory(value);
    this.close();

    try {
      const lowerVal = value.toLowerCase();
      const match = this.matchCommandType(value);

      if (
        lowerVal === 'secretary' || lowerVal === '@secretary' ||
        lowerVal.startsWith('secretary ') || lowerVal.startsWith('@secretary ') ||
        match?.type === 'secretary'
      ) {
        const query = value.replace(/^(\/|@)?\S+\s*/i, '').trim();
        const aiChat = omniWinRec().AIChatController as { askFromOmnibar?: (q: string) => Promise<void> } | undefined;
        if (query && aiChat?.askFromOmnibar) {
          await aiChat.askFromOmnibar(query);
        } else {
          await switchTab('chat');
        }
        return;
      }

      const action = match?.type || this.selectedType || 'stash';

      if (action === 'todo') {
        await this.handleTodoCommand(value);
      } else if (action === 'block') {
        await this.handleBlockCommand(value);
      } else if (action === 'dec') {
        await this.handleDecisionCommand(value);
      } else if (action === 'note') {
        await this.handleNoteCommand(value);
      } else if (action === 'call') {
        await this.handleCallCommand(value);
      } else if (action === 'search') {
        if (this.results.length > 0) {
          this.executeSelected();
        } else if (typeof performGlobalSearch === 'function') {
          performGlobalSearch(value);
        }
      } else {
        // Raw captures / Stash
        const stashText = value.replace(/^\/\S+\s*/i, '').trim() || value;
        await StashService.add(stashText);
        toast(t('omnibar.stashSuccess'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Omnibar submit failed', err);
      toast(t('omnibar.captureError', { message: msg }), true);
    }
  },

  async handleTodoCommand(cmdStr: string): Promise<void> {
    const content = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    if (!content) {
      toast(t('omnibar.todoSyntax'), true);
      return;
    }

    const match = content.match(/^(now|plan|delegate|del|later|q1|q2|q3|q4|high|medium|med|low|maintenant|sofort|ahora|subito|hned|teraz|most|acum|сейчас|şimdi|simdi|зараз|planifier|planen|planear|pianifica|plannen|zaplanuj|planejar|naplanovat|tervez|programeaza|запланировать|planera|planla|запланувати|deleguer|déléguer|delegieren|delegare|delega|delegeren|oddeleguj|delegovat|delegál|delegera|devret|делегировать|деврет|делегувати|tard|plustard|später|spaeter|luego|despues|dopo|tardi|depois|pozdeji|później|pozniej|később|kesobb|maitârziu|tarziu|позже|senare|sonra|пізніше)\s+(.+)$/i);
    let quadrant = 'Q2';
    let priority = 'Medium';
    let text = content;

    if (match) {
      const tag = match[1].toUpperCase();
      if (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.parseQuadrantTag) {
        const parsed = EisenhowerUtils.parseQuadrantTag(tag);
        quadrant = parsed.quadrant;
        priority = parsed.priority;
      } else {
        if (tag === 'NOW' || tag === 'Q1' || tag === 'HIGH') { quadrant = 'Q1'; priority = 'High'; }
        else if (tag === 'PLAN' || tag === 'Q2' || tag === 'MEDIUM' || tag === 'MED') { quadrant = 'Q2'; priority = 'Medium'; }
        else if (tag === 'DELEGATE' || tag === 'DEL' || tag === 'Q3' || tag === 'LOW') { quadrant = 'Q3'; priority = 'Low'; }
        else if (tag === 'LATER' || tag === 'Q4') { quadrant = 'Q4'; priority = 'Low'; }
      }
      text = match[2].trim();
    }

    const date = formatLocalDateValue(new Date());
    const todoId = 'todo-' + Date.now();
    const todo = {
      id: todoId,
      title: text.slice(0, 120),
      priority: priority === 'WIP' ? 'Medium' : priority,
      eisenhowerQuadrant: quadrant,
      owner: (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : 'me',
      dueDate: '',
      noteId: '',
      noteTodoMarkerId: todoId,
      context: text,
      created: date,
      modified: date
    };

    addTodos(todo);
    if (typeof saveTodosManifest === 'function') await saveTodosManifest();
    if (typeof renderBoard === 'function') renderBoard();
    if (typeof renderTodosBoard === 'function') renderTodosBoard();
    if (typeof renderPlanner === 'function' && typeof activeTab !== 'undefined' && activeTab === 'planner') renderPlanner();
    toast(t('omnibar.todoSuccess', { title: todo.title, priority: quadrant }));
  },

  async handleBlockCommand(cmdStr: string): Promise<void> {
    let content = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    if (!content) {
      toast(t('omnibar.blockSyntax') || 'Syntax: /block [title] [today|tomorrow|YYYY-MM-DD] [14:00] [30m|1h]', true);
      return;
    }

    const now = new Date();
    let dateStr = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
    let startTimeStr = '';
    let durationMins = (typeof settings !== 'undefined' && settings?.plannerDefaultDuration) ? parseInt(String(settings.plannerDefaultDuration), 10) : 30;

    // 1. Extract Duration (e.g. 30m, 45min, 1h, 1h30, 2h)
    const durMatch = content.match(/\b(\d+)\s*(h|hr|hrs|heures?|m|min|mins|minutes?)\s*(\d+)?\b/i);
    if (durMatch) {
      const unit = durMatch[2].toLowerCase();
      const val1 = parseInt(durMatch[1], 10);
      const val2 = durMatch[3] ? parseInt(durMatch[3], 10) : 0;
      if (unit.startsWith('h')) {
        durationMins = val1 * 60 + val2;
      } else {
        durationMins = val1;
      }
      content = content.replace(durMatch[0], '').trim();
    }

    // 2. Extract Time (e.g. 14:00, 14h30, 9am, 2pm)
    const timeMatch = content.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)?\b/i) || content.match(/\b([1-9]|1[0-2])\s*(am|pm)\b/i);
    if (timeMatch) {
      if (timeMatch[0].toLowerCase().includes('am') || timeMatch[0].toLowerCase().includes('pm')) {
        let h = parseInt(timeMatch[1], 10);
        if (timeMatch[2].toLowerCase() === 'pm' && h < 12) h += 12;
        if (timeMatch[2].toLowerCase() === 'am' && h === 12) h = 0;
        startTimeStr = `${String(h).padStart(2, '0')}:00`;
      } else {
        const h = parseInt(timeMatch[1], 10);
        const m = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        startTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      }
      content = content.replace(timeMatch[0], '').trim();
    } else {
      const nextH = (now.getHours() + 1) % 24;
      startTimeStr = `${String(nextH).padStart(2, '0')}:00`;
    }

    // 3. Extract Date (e.g. today, tomorrow, demain, hier, YYYY-MM-DD, DD/MM/YYYY)
    const lowerContent = content.toLowerCase();
    if (lowerContent.includes('today') || lowerContent.includes("aujourd'hui") || lowerContent.includes('heute') || lowerContent.includes('hoy') || lowerContent.includes('oggi')) {
      content = content.replace(/today|aujourd'hui|heute|hoy|oggi/gi, '').trim();
    } else if (lowerContent.includes('tomorrow') || lowerContent.includes('demain') || lowerContent.includes('morgen') || lowerContent.includes('mañana') || lowerContent.includes('domani')) {
      const tom = new Date(now);
      tom.setDate(tom.getDate() + 1);
      dateStr = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(tom) : tom.toISOString().slice(0, 10);
      content = content.replace(/tomorrow|demain|morgen|mañana|domani/gi, '').trim();
    } else {
      const dateMatch = content.match(/\b(\d{4})-(\d{2})-(\d{2})\b/) || content.match(/\b(\d{1,2})[\/\.](\d{1,2})([\/\.](\d{4}))?\b/);
      if (dateMatch) {
        if (dateMatch[0].includes('-')) {
          dateStr = dateMatch[0];
        } else {
          const d = String(dateMatch[1]).padStart(2, '0');
          const m = String(dateMatch[2]).padStart(2, '0');
          const y = dateMatch[4] || String(now.getFullYear());
          dateStr = `${y}-${m}-${d}`;
        }
        content = content.replace(dateMatch[0], '').trim();
      }
    }

    // Clean title
    const title = content.replace(/\s+/g, ' ').trim() || 'Planner Block';

    // Compute end time
    const startParts = startTimeStr.split(':').map(Number);
    const startMins = startParts[0] * 60 + startParts[1];
    const endMins = startMins + durationMins;
    const endH = Math.floor(endMins / 60) % 24;
    const endM = endMins % 60;
    const endTimeStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

    const eventId = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const eventType = (typeof inferPlannerEventType === 'function')
      ? inferPlannerEventType(title, '')
      : (title.toLowerCase().includes('call') ? 'call' : 'work');
    const newEvent = {
      id: eventId,
      type: eventType,
      title: title,
      date: dateStr,
      startTime: startTimeStr,
      endTime: endTimeStr,
      noteId: ''
    };

    addPlannerEvents(newEvent);
    if (typeof savePlanner === 'function') await savePlanner();
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderFilterChips === 'function') renderFilterChips();

    toast(t('omnibar.blockSuccess', { title, date: dateStr, time: startTimeStr }) || `Block scheduled: ${title} (${dateStr} ${startTimeStr})`);
  },

  async handleDecisionCommand(cmdStr: string): Promise<void> {
    const content = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    if (!content) {
      toast(t('omnibar.decSyntax'), true);
      return;
    }

    let majorTopic = 'General';
    let decisionText = content;

    const bracketMatch = content.match(/^\[([^\]]+)\]\s*(.+)$/);
    const colonMatch = content.match(/^([\w-]+):\s*(.+)$/);

    if (bracketMatch) {
      majorTopic = bracketMatch[1].trim();
      decisionText = bracketMatch[2].trim();
    } else if (colonMatch) {
      majorTopic = colonMatch[1].trim();
      decisionText = colonMatch[2].trim();
    } else {
      const spaceIdx = content.indexOf(' ');
      if (spaceIdx !== -1) {
        const candidateTopic = content.substring(0, spaceIdx).trim();
        const allMajorTopics = typeof manifest !== 'undefined' && Array.isArray(manifest)
          ? Array.from(new Set(manifest.flatMap(n => n.major_topic_tags || []).filter(Boolean)))
          : [];
        const found = allMajorTopics.find(t => t.toLowerCase() === candidateTopic.toLowerCase());
        if (found) {
          majorTopic = found;
          decisionText = content.substring(spaceIdx + 1).trim();
        } else {
          majorTopic = candidateTopic;
          decisionText = content.substring(spaceIdx + 1).trim();
        }
      }
    }

    if (!decisionText) {
      decisionText = content;
    }

    const todayStr = formatLocalDateValue(new Date());
    const todayNote = typeof manifest !== 'undefined' && Array.isArray(manifest)
      ? manifest.find(n => n.date === todayStr && !n.id.startsWith('retro-'))
      : null;

    const decisionItemHtml = `<li><span class="note-decision-wrapper note-decision-draft" data-decision-status="active" data-decision-text="${escH(decisionText)}" contenteditable="false"><strong class="pill-decision pill-decision-active" contenteditable="false">!decision:active</strong> <span class="note-decision-text" contenteditable="true">${escH(decisionText)}</span></span></li>`;

    if (!todayNote) {
      const noteId = generateNoteId();
      const path = getCanonicalNotePath(noteId);
      const newNote: Draft<OmniNoteRecord> = {
        id: noteId,
        path: path,
        title: t('omnibar.dailyNotesTitle', { date: todayStr }),
        date: todayStr,
        group_tags: ['Daily'],
        major_topic_tags: [majorTopic],
        topic_tags: (typeof OmnibarController !== 'undefined') ? OmnibarController.getMostUsedTagsForWorkstream(majorTopic) : [],
        extra_tags: [],
        workstream: majorTopic,
        mainHTML: `<ul>${decisionItemHtml}</ul>`
      };
      
      const html = buildNewNoteHTML(newNote);
      newNote.originalHTML = html;
      await StorageAPI.writeNoteContent(path, html);
      upsertManifest(newNote);
      await saveManifest({ force: true });
      await rebuildIndexHTML();
    } else {
      const html = await StorageAPI.readNoteContent(todayNote.path);
      const parsed = parseNoteHTML(html);
      let mainHTML = parsed.mainHTML || '';
      
      // Append list item to note body
      if (mainHTML.includes('</ul>')) {
        mainHTML = mainHTML.replace(/<\/ul>([^(<\/ul>)]*)$/, (_match, rest: string) => `${decisionItemHtml}</ul>${rest}`);
      } else {
        mainHTML += `\n<ul>${decisionItemHtml}</ul>`;
      }
      
      const changes = {
        title: todayNote.title || parsed.title,
        date: todayNote.date || parsed.date,
        group_tags: todayNote.group_tags || parsed.group_tags || [],
        major_topic_tags: todayNote.major_topic_tags ? Array.from(new Set([...todayNote.major_topic_tags, majorTopic])) : [majorTopic],
        topic_tags: Array.from(new Set([...(todayNote.topic_tags || parsed.topic_tags || []), ...(typeof OmnibarController !== 'undefined' ? OmnibarController.getMostUsedTagsForWorkstream(majorTopic) : [])])),
        extra_tags: todayNote.extra_tags || [],
        workstream: todayNote.workstream || majorTopic,
        mainHTML: mainHTML
      };
      
      const updatedHTML = applyNoteEdits(html, changes);
      await StorageAPI.writeNoteContent(todayNote.path, updatedHTML);
      changeNote(todayNote, { ...changes, originalHTML: updatedHTML });
      upsertManifest(todayNote);
      await saveManifest({ force: true });
    }

    // Force rehydration of metadata buffer so decision is indexed
    if (typeof hydrateMetadataFromManifestIncremental === 'function') {
      await hydrateMetadataFromManifestIncremental({ chunkSize: 50 });
    }

    if (typeof renderBoard === 'function') renderBoard();
    toast(t('omnibar.decSuccess', { topic: majorTopic }));
  },

  async handleNoteCommand(cmdStr: string): Promise<void> {
    await withNoteWindow(() => this.createNoteFromCommand(cmdStr));
  },

  async createNoteFromCommand(cmdStr: string): Promise<void> {
    const content = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    
    // If no content passed, immediately open the note overlay in creation mode
    if (!content) {
      if (typeof openNoteOverlay === 'function') {
        await openNoteOverlay(null);
        if (typeof enterOverlayEditMode === 'function') {
          enterOverlayEditMode();
        }
      }
      return;
    }

    let group = (typeof settings !== 'undefined' && settings && settings.defaultGroup) 
      ? settings.defaultGroup 
      : (typeof activeGroup !== 'undefined' && activeGroup && activeGroup !== '__ALL__' && activeGroup !== '__NONE__' ? activeGroup : 'Inbox');
    let title = content;

    const bracketMatch = content.match(/^\[([^\]]+)\]\s*(.+)$/);
    const colonMatch = content.match(/^([\w-]+):\s*(.+)$/);

    if (bracketMatch) {
      group = bracketMatch[1].trim();
      title = bracketMatch[2].trim();
    } else if (colonMatch) {
      group = colonMatch[1].trim();
      title = colonMatch[2].trim();
    } else {
      const spaceIdx = content.indexOf(' ');
      if (spaceIdx !== -1) {
        const firstWord = content.substring(0, spaceIdx).trim();
        const allGroups = typeof manifest !== 'undefined' && Array.isArray(manifest)
          ? Array.from(new Set(manifest.flatMap(n => n.group_tags || []).filter(Boolean)))
          : [];
        const found = allGroups.find(g => g.toLowerCase() === firstWord.toLowerCase());
        if (found) {
          group = found;
          title = content.substring(spaceIdx + 1).trim();
        }
      }
    }

    const noteId = generateNoteId();
    const path = getCanonicalNotePath(noteId);
    const todayStr = formatLocalDateValue(new Date());
    const newNote: Draft<OmniNoteRecord> = {
      id: noteId,
      path: path,
      title: title,
      date: todayStr,
      group_tags: [group],
      major_topic_tags: [],
      topic_tags: [],
      extra_tags: [],
      mainHTML: '<p></p>'
    };

    const html = buildNewNoteHTML(newNote);
    newNote.originalHTML = html;
    await StorageAPI.writeNoteContent(path, html);
    upsertManifest(newNote);
    await saveManifest({ force: true });
    await rebuildIndexHTML();

    if (typeof renderBoard === 'function') renderBoard();
    if (typeof renderFilterChips === 'function') renderFilterChips();
    
    // Open the note overlay directly for editing
    if (typeof openNoteOverlay === 'function') {
      await openNoteOverlay(path);
      if (typeof enterOverlayEditMode === 'function') {
        enterOverlayEditMode();
      }
    }

    toast(t('omnibar.noteSuccess', { title: title }));
  },

  async handleCallCommand(cmdStr: string): Promise<void> {
    const title = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    const quickCreateCall = omniWinRec().quickCreateCallAndOpenNote as ((t: string) => Promise<void>) | undefined;
    if (typeof quickCreateCall === 'function') {
      await quickCreateCall(title);
    } else {
      toast(t('chat.actionUnavailable'), true);
    }
  },

  async handleAdhocCommand(cmdStr: string): Promise<void> {
    const content = cmdStr.replace(/^\/\S+\s*/i, '').trim();
    const title = content.replace(/^call\b\s*/i, '').trim();
    const quickCreateCall = omniWinRec().quickCreateCallAndOpenNote as ((t: string) => Promise<void>) | undefined;
    if (typeof quickCreateCall === 'function') {
      await quickCreateCall(title);
    } else {
      toast(t('chat.actionUnavailable'), true);
    }
  }
};

export function installOmnibarModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  g.OmnibarController = OmnibarController;
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).OmnibarController = OmnibarController;
  }
  OmnibarController.init();
}
