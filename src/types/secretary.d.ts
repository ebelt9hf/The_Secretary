import type { eventBus } from '../services/eventBus';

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
  group: string;
  workstream: string;
  workstreams?: string[];
  time?: number | null;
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
  topic?: string;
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

export interface DialogBridgeOptions {
  title?: string;
  isDanger?: boolean;
  message?: string;
  cancelLabel?: string;
  cancelTooltip?: string;
  confirmLabel?: string;
  confirmTooltip?: string;
  discardLabel?: string;
  saveLabel?: string;
  okLabel?: string;
  okTooltip?: string;
  zIndex?: string | number;
}

export interface DialogBridgeApi {
  showConfirm: (message: string, options?: DialogBridgeOptions) => Promise<boolean>;
  showPrompt: (
    message: string,
    defaultValue?: string,
    options?: DialogBridgeOptions,
  ) => Promise<string | null>;
  showAlert: (message: string, options?: DialogBridgeOptions) => Promise<void>;
  showUnsavedChanges: (
    options?: DialogBridgeOptions,
  ) => Promise<'cancel' | 'discard' | 'save'>;
  showChoice: (
    message: string,
    choices: { value: string; label: string; description?: string; isDanger?: boolean }[],
    options?: DialogBridgeOptions,
  ) => Promise<string | null>;
}

export interface MigrationProgressHandle {
  update: (msg?: string | null, pct?: number) => void;
  close: () => void;
}

export interface MigrationProgressBridgeApi {
  open: (title?: string, initialMsg?: string) => MigrationProgressHandle;
}

export interface LinkNotePickerBridgeOptions {
  activeNoteId?: string;
  excludeNoteIds?: string[];
  placeholder?: string;
  emptyText?: string;
  onSelect?: (note: RetroNoteEntry) => unknown | Promise<unknown>;
}

export interface LinkNotePickerBridgeApi {
  open: (anchorBtn: HTMLElement | null, options?: LinkNotePickerBridgeOptions) => void;
  close: () => void;
}

export interface RetroHoverBridgePayload {
  top: number;
  left: number;
  todayStr: string;
  unreviewedCount: number;
  estimateMinutes: number | null;
}

export interface RetroHoverBridgeApi {
  show: (payload: RetroHoverBridgePayload) => void;
  hide: () => void;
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

export interface RetroNoteEntry {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly reviewed?: boolean;
  readonly preview?: string;
  readonly summary?: string;
  readonly major_topic_tags?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly decisions?: readonly string[];
}

export interface RetroTodoEntry {
  readonly id: string;
  readonly title: string;
  readonly priority: string;
  readonly modified?: string;
  readonly created?: string;
  readonly owner?: string;
  readonly quadrant?: string;
  readonly isHighPriority?: boolean;
  readonly assignmentStatus?: string;
}

export interface RetroPlannerEvent {
  readonly id: string;
  readonly title?: string;
  readonly date?: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly type?: string;
  readonly allDay?: boolean;
  readonly todoId?: string;
  readonly collaborators?: readonly string[];
}

export interface SecretarySettings {
  username?: string;
  language?: string;
  workingLanguage?: string;
  storageEngine?: string;
  folder?: { last?: string | null; path?: string };
  ui?: {
    theme?: string;
    colors?: Record<string, string>;
    workingDays?: number[];
    workStartTime?: string;
    workEndTime?: string;
    defaultPlannerDuration?: number;
  };
  ai?: {
    enabled?: boolean;
    provider?: string;
    endpoint?: string;
    apiKey?: string;
    model?: string;
    language?: string;
    returnPreset?: string;
    suggestWorkstreams?: boolean;
  };
}

export interface Colleague {
  id: string;
  label: string;
  teamId: string;
}

export interface ColleaguesDb {
  version: number;
  me: Colleague;
  colleagues: Colleague[];
  teams: { id: string; name: string; managerId: string }[];
}

export interface DecisionEntry {
  id?: string;
  text: string;
  status?: string;
  authority?: string;
  impact?: string;
  rationale?: string;
  noteId?: string;
  noteTitle?: string;
  notePath?: string;
  date?: string;
  major_topic_tags?: string[];
  topic_tags?: string[];
}

export type LoadState = 'idle' | 'loading' | 'partial' | 'ready' | 'error';

/** The values each domain state repository holds (`src/store/domain/*`). */
export interface DomainValues {
  notes: { manifest: RetroNoteEntry[] };
  todos: { todosManifest: RetroTodoEntry[]; todosLoadState: LoadState };
  planner: { plannerEvents: RetroPlannerEvent[]; plannerLoadState: LoadState };
  collab: {
    colleaguesDb: ColleaguesDb | null;
    colleaguesById: Map<string, Colleague>;
    colleaguesByNormLabel: Map<string, Colleague>;
    colleaguesLoadState: LoadState;
    decisionsList: DecisionEntry[];
    pendingDecisionsList: DecisionEntry[];
  };
  settings: { settings: SecretarySettings };
}

export interface NoteFilter {
  type: 'group' | 'major' | 'topic' | 'workstream';
  value: string;
}

/** The note open in the editor. A new note has no path until its first save. */
export interface OpenNote extends Omit<RetroNoteEntry, 'path'> {
  readonly path: string | null;
  readonly mainHTML?: string;
  readonly originalHTML?: string | null;
}

/** The values each UI state repository holds (`src/store/ui/*`, `navigationStore`, `filterStore`, `selectionStore`). */
export type NoteEditorFormatKey =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'h1' | 'h2' | 'h3' | 'p' | 'quote' | 'code'
  | 'highlight' | 'ul' | 'ol' | 'checklist' | 'hasActiveStyle';

export interface UiValues {
  navigation: {
    screen: 'connect' | 'main';
    activeTab: string;
    boardMode: WorkspaceBoardMode;
    notesViewMode: 'map' | 'reader';
    plannerViewMode: PlannerShellState['viewMode'];
  };
  filter: {
    activeFilter: NoteFilter | null;
    activeGroup: string;
    searchQuery: string;
    searchInContent: boolean;
    searchCaseSensitive: boolean;
    searchRegex: boolean;
    showDoneTodos: boolean;
  };
  selection: {
    currentNote: OpenNote | null;
    selectedPlannerEventId: string | null;
    notesReaderTarget: { type: string; value: string } | null;
    expandedLaneVal: string | null;
  };
  // Step 3.4 (development/migration/3.4-contract.md). Owners may add keys to their own repository.
  overlays: {
    noteEdit: boolean;
    nestedNote: boolean;
    todoEdit: boolean;
    todoMatrixPicker: boolean;
    dailyReview: boolean;
  };
  noteEditor: {
    title: string;
    date: string;
    groupTags: string[];
    majorTags: string[];
    topicTags: string[];
    extraTags: string[];
    isMetaCollapsed: boolean;
    hasMetaProposal: boolean;
    summaryProposal: { index: number; body: string } | null;
    isReloadBannerVisible: boolean;
    isConflictBannerVisible: boolean;
    linkedImageCount: number;
    isCodeBlocked: boolean;
    isValidateVisible: boolean;
    // Agent D's own keys.
    isViewMode: boolean;
    isExternalLocked: boolean;
    isRefactorLocked: boolean;
    isMetaNoAnim: boolean;
    isBusy: boolean;
    isPanelFaded: boolean;
    isBackVisible: boolean;
    isDeleteVisible: boolean;
    isNewWindowVisible: boolean;
    isCloseVisible: boolean;
    isNoteReviewed: boolean;
    metaTitlePreview: string;
    saveIndicator: { state: string; label: string; interval: string; tooltip: string };
    overlayZIndex: string;
    zoomLabel: string;
    formatStates: Partial<Record<NoteEditorFormatKey, boolean>>;
    hasTodoTag: boolean;
    isSummaryFocused: boolean;
    formatPopover: { top: number; left: number } | null;
    insertPopover: { top: number; left: number } | null;
  };
  newNoteDraft: { title: string; date: string; content: string; group: string; major: string; topic: string };
  newTodoDraft: {
    title: string;
    text: string;
    context: string;
    dueDate: string;
    priority: string;
    isPriorityPinned: boolean;
    schedule: string;
    owner: string;
    askedBy: string;
  };
  shareExport: { text: string; emailPreview: string; isCopied: boolean; isHistoryEmpty: boolean };
  // Step 3.5 (development/migration/3.5-contract.md)
  cloudSync: {
    isRememberPassphraseVisible: boolean;
    isPassphraseRemembered: boolean;
    isReconcileVisible: boolean;
    reconcileProgress: string;
    setupEmail: string;
    customConfigJson: string;
    isCustomConfigOpen: boolean;
  };
  startScreen: {
    resumeFolderName: string | null;
    step: 'welcome' | 'setup';
    isBusy: boolean;
    statusText: string;
    isProgressVisible: boolean;
    progressPercent: number;
    progressText: string;
    isUrlCopied: boolean;
    workspaceLabel: string;
  };
  templatePicker: { lang: string; isMerge: boolean; isMergeVisible: boolean };
  refactor: {
    isPreviewVisible: boolean;
    isClarificationsOpen: boolean;
    clarificationAnswers: Record<string, string>;
    isProposalsOpen: boolean;
    activeTab: RefactorTabKey | null;
    isOptionCAvailable: boolean;
    tabMetrics: RefactorTabMetrics | null;
    isTabEdited: boolean;
    isFeedbackDrawerOpen: boolean;
    feedbackText: string;
    busyAction: 'reperfect' | 'optionC' | null;
    actionsReview: RefactorActionsReview | null;
    progress: RefactorProgress | null;
  };
}

export type RefactorTabKey = 'A' | 'B' | 'C' | 'original' | 'scratchpad';

export interface RefactorTabMetrics {
  words: number;
  diffPercent: number;
  readMinutes: number;
}

export interface RefactorActionsReview {
  id: number;
  tabKey: string;
  decisions: Array<{ text: string; checked: boolean }>;
  todos: Array<{ title: string; importance: string; urgency: string; owner: string; checked: boolean }>;
  colleagues: string[];
  notes: string[];
}

export interface RefactorProgress {
  pct: number;
  title: string;
  status: string;
  thinkingHtml: string;
}

export interface StateRepository<Values> {
  get: <K extends keyof Values>(key: K) => Values[K];
  set: <K extends keyof Values>(key: K, value: Values[K]) => void;
  subscribe: (listener: () => void) => () => void;
  touch: () => void;
  getVersion: () => number;
}

export interface RetroWeekBounds {
  weekMonday: Date;
  weekSunday: Date;
  weekNumber: number;
  year: number;
  weekStr: string;
  startStr: string;
  endStr: string;
  rangeLabel: string;
  sundayDateStr: string;
}

export interface RetroTimeAllocation {
  deep: number;
  sync: number;
  call: number;
  ooo: number;
  admin: number;
  total: number;
}

export interface RetroRuntimeSnapshot {
  getTodoQuadrant?: (todo: RetroTodoEntry) => string;
  isDailyReviewDateReviewed?: (dateStr: string) => boolean;
  getCoveringOooEvent?: (dateStr: string) => RetroPlannerEvent | null | undefined;
  formatLocalDateValue?: (d: Date) => string;
  parseNoteHTML?: (raw: string) => { title?: string; mainHTML?: string; html?: string };
  openTodoOverlay?: (id: string) => void;
  openNoteOverlay?: (path: string) => void;
  selectPlannerEvent?: (id: string) => void;
  _getDayCapacity?: (dateStr: string) => { availableMins: number };
}

export interface RetroBridgeApi {
  renderRetroPanel: (options?: { isWeekNavigation?: boolean }) => Promise<void> | void;
  navigateRetroWeek: (offset: number) => void;
}

export interface FocusPipBridgeApi {
  renderFocusPipHud: (taskLabel?: string) => void;
  toggleFocusPipTimer: () => void;
  closeFocusPipWindow: () => void;
  triggerCelebration?: () => void;
}

export interface FilterBarSnapshot {
  isNotes: boolean;
  workstreams: string[];
  groups: string[];
  majors: string[];
  topics: string[];
  activeFilter: { type: string; value: string } | null;
  activeGroup: string;
}

export interface NotesToolbarBridgeApi {
  toggleFilterBar: () => void;
  refreshFilterBar: () => void;
  hideFilterBar: () => void;
  /** Shows how many notes the search found; an empty text hides it. */
  setSearchMatchText: (text: string) => void;
  syncLaneAxis: (laneAxis: string, weekSubGrouping: string) => void;
}

export interface OmnibarTypeItem {
  id: string;
  icon: string;
  label: string;
  shortcut: string;
  preview: string;
}

export interface OmnibarResultItem {
  title: string;
  meta?: string;
  icon?: string;
  cat?: string;
  type?: string;
}

export type OmnibarThemeClass =
  | ''
  | 'theme-decision'
  | 'theme-todo'
  | 'theme-block'
  | 'theme-note'
  | 'theme-call';

export interface OmnibarShellState {
  isOpen: boolean;
  isClosing: boolean;
  segmentedMode: boolean;
  wide: boolean;
  theme: OmnibarThemeClass;
  urgency: string | null;
  placeholder: string;
}

export interface OmnibarGhostState {
  prefix: string;
  suffix: string;
}

export interface OmnibarParamBadge {
  label: string;
  title: string;
  isActive: boolean;
  isFilled: boolean;
}

export interface OmnibarSectionOption {
  id: string;
  label: string;
  meta?: string;
  icon?: string;
}

export interface OmnibarSectionDef {
  type: string;
  label: string;
  value: string;
  displayValue?: string;
  placeholder?: string;
  icon?: string;
  badgeClass?: string;
  isSelective: boolean;
  options?: OmnibarSectionOption[];
}

export interface OmnibarSegmentedBarState {
  visible: boolean;
  sections: OmnibarSectionDef[];
  activeSectionIndex: number;
  comboOpen: boolean;
  comboSectionIndex: number;
  comboSelectedIndex: number;
  date: string;
  time: string;
  calYear: number;
  calMonth: number;
}

export interface OmnibarPreviewTag {
  icon?: string;
  label: string;
}

export interface OmnibarPreviewCard {
  typeIcon: string;
  typeLabel: string;
  urgencyBadge?: {
    className: string;
    text: string;
  };
  headerTag?: {
    icon?: string;
    label: string;
  };
  title: string;
  metaTags?: OmnibarPreviewTag[];
  metaTexts?: string[];
  enterHint: string;
}

export interface OmnibarBridgeApi {
  syncShell: (patch: Partial<OmnibarShellState>) => void;
  renderResults: (query: string, results: OmnibarResultItem[], selectedIndex: number) => void;
  renderPreviewCard: (card: OmnibarPreviewCard) => void;
  hideResults: () => void;
  renderTypeMenu: (types: OmnibarTypeItem[], selectedType: string) => void;
  setTypeMenuOpen: (isOpen: boolean) => void;
  setGhost: (ghost: OmnibarGhostState | null) => void;
  setParamBadges: (badges: OmnibarParamBadge[]) => void;
  setSegmentedBar: (segmented: OmnibarSegmentedBarState) => void;
  setSegmentedText: (value: string) => void;
}

export type PrefsTabId = 'general' | 'appearance' | 'schedule' | 'ai' | 'sync' | 'system';

export interface PrefsBridgeApi {
  setActiveTab: (tabId: PrefsTabId) => void;
  /** Shows stored settings in the form. */
  syncForm: (values: Partial<PrefsFormValues>) => void;
}

/** What the preferences form shows. The API key is not part of it; `PrefsAISection` keeps it. */
export interface PrefsFormValues {
  theme: string;
  accent: string;
  laneSort: string;
  weekCutoffWeeks: string;
  workStartTime: string;
  workEndTime: string;
  workingDays: number[];
  defaultPlannerDuration: string;
  username: string;
  workingLanguage: string;
  /** Name of the saved folder, or null if there is none. */
  folderName: string | null;
  aiEnabled: boolean;
  aiProvider: string;
  aiEndpoint: string;
  aiModel: string;
  aiLanguage: string;
  aiReturnPreset: string;
}

/** Changed AI settings; missing fields keep their stored value. */
export interface AiPrefsValues {
  enabled?: boolean;
  provider?: string;
  endpoint?: string;
  apiKey?: string;
  model?: string;
  language?: string;
  returnPreset?: string;
  suggestWorkstreams?: boolean;
}

/** What `savePrefs` stores; missing fields keep their stored value. */
export interface PrefsSaveValues {
  theme?: string;
  laneSort?: string;
  weekCutoffWeeks?: string;
  workStartTime?: string;
  workEndTime?: string;
  workingDays?: number[];
  defaultPlannerDuration?: string;
  username?: string;
  language?: string;
  ai?: AiPrefsValues;
}

export interface BulkSummaryState {
  isRunning: boolean;
  /** Progress text; empty until the first note starts. */
  text: string;
  percent: number;
}

export interface AiConnectionTestState {
  status: 'idle' | 'testing' | 'success' | 'error';
  elapsedMs?: number;
  endpoint?: string;
  model?: string;
  provider?: string;
  reply?: string;
  errorMsg?: string;
  httpStatus?: number | string;
  suggestionText?: string;
  errorDetails?: string;
}

export interface AppVersionBannerStatus {
  status: 'up_to_date' | 'unknown' | 'declined' | 'deprecated' | 'update_available' | string;
  currentVersion?: string;
  minVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
}

export interface CloudSyncLinkedProvider {
  providerId: string;
}

export interface CloudSyncUserSnapshot {
  uid?: string | null;
  email?: string | null;
  isAnonymous?: boolean;
  linkedProviders?: CloudSyncLinkedProvider[];
}

export interface CloudSyncUiSnapshot {
  engine: 'filesystem' | 'firebase' | string;
  status: string;
  error?: { type?: string; message?: string } | null;
  folderName: string;
  syncCode: string | null;
  notesCount: number;
  todosCount: number;
  plannerCount: number;
  vaultUnlocked: boolean;
  passphraseValue?: string | null;
  passphrasePlaceholder?: string;
  user: CloudSyncUserSnapshot | null;
  username?: string;
  activePrefsTab?: PrefsTabId | string;
}

export interface AppChromeBridgeApi {
  setVersionBanner: (status: AppVersionBannerStatus | null) => void;
  dismissVersionBanner: () => void;
  setBrowserCompatVisible: (visible: boolean) => void;
  syncCloudSyncUi: (snapshot: CloudSyncUiSnapshot | null) => void;
  patchCloudPassphrase: (passphraseValue: string | null, passphrasePlaceholder?: string) => void;
  setPwaState: (next: { installable: boolean; standalone: boolean }) => void;
  setFloatingChatOpen: (open: boolean) => void;
  setRetroFlashActive: (active: boolean) => void;
}

export interface PrefsAiProviderItem {
  id: string;
  name: string;
  tag: string;
  descKey?: string;
  linkUrl?: string;
  endpoint?: string;
  model?: string;
  apiKey?: string;
  icon?: string;
}

export interface CalendarFeedViewItem {
  id: string;
  name: string;
  enabled: boolean;
  lastSynced?: string | number | null;
  eventCount?: number;
  lastError?: string | null;
}

export type CalendarGuideTabId = 'outlook' | 'google' | 'apple';

export interface PrefsScheduleBridgeApi {
  syncCalendarFeeds: (feeds: CalendarFeedViewItem[], pendingProposalsCount?: number) => void;
  setGuideOpen: (isOpen: boolean) => void;
  setGuideTab: (tab: CalendarGuideTabId) => void;
  setSyncTab: (tab: CalendarSyncTabId) => void;
  setExternalStatus: (status: CalendarExternalStatus) => void;
  setAgentPrompt: (prompt: string) => void;
}

export type CalendarSyncTabId = 'feeds' | 'folder' | 'agent';

/** `CalendarSyncService.getExternalStatus()` */
export interface CalendarExternalStatus {
  /** Folder or file with results of an external agent, or null. */
  linked: { type: 'folder' | 'file'; name: string; count: number } | null;
  folderType: 'notes' | 'custom' | 'none';
  folderName: string;
  isFolderResettable: boolean;
  /** Absolute path of the watched folder; empty if it is not known. */
  folderPath: string;
  isWindowsCommand: boolean;
  command: string;
  isRunSupported: boolean;
}

export interface PrefsAiBridgeApi {
  setTestState: (next: AiConnectionTestState) => void;
  setDiscoveredModels: (models: string[] | null) => void;
  clearDiscoveredModels: () => void;
  setProviders: (providers: PrefsAiProviderItem[], selectedProvider: string) => void;
  setSelectedProvider: (selectedProvider: string) => void;
  /** Reads the API key from the settings again. */
  reloadApiKey: () => void;
  /** True while the endpoint is asked for its models. */
  setScanning: (isScanning: boolean) => void;
  setSchema: (schema: string) => void;
  patchBulkSummary: (state: Partial<BulkSummaryState>) => void;
}

/** The AI connection as entered in the form. */
export interface AiConnectionFormValues {
  provider?: string;
  endpoint?: string;
  model?: string;
  apiKey?: string;
}

export interface NotesWorkstreamBarState {
  visible: boolean;
  workstreams: string[];
  activeWorkstream: string | null;
}

export interface NotesBreadcrumbBarState {
  visible: boolean;
  activeGroup: string | null;
  groupColorText: string | null;
  activeFilterValue: string | null;
  readerTargetValue: string | null;
}

export interface NotesScrollHudState {
  visible: boolean;
  active: boolean;
  label: string;
  isToday: boolean;
  topPos: number | null;
}

export interface NotesChromeBridgeApi {
  syncWorkstreamBar: (state: NotesWorkstreamBarState) => void;
  syncBreadcrumbBar: (state: NotesBreadcrumbBarState) => void;
  syncScrollHud: (state: NotesScrollHudState) => void;
}

export interface PlannerShellState {
  viewMode: 'today' | '3days' | '5days' | 'week';
  pendingProposalsCount: number;
  showPlannerProposals: boolean;
  prevOffset: number;
  nextOffset: number;
  prevTextOnly: string;
  nextTextOnly: string;
  prevTitle: string;
  nextTitle: string;
  rightSidebarCollapsed: boolean;
  paneWidth: number;
  sidebarTitleText: string;
  hasSelectedBlock: boolean;
  activePaneTab: 'unassigned' | 'notdone' | 'details';
  tabUnassigned: string;
  tabNotDone: string;
  tabDetails: string;
  sideSearchQuery: string;
  sidePriorityFilter: string;
}

export interface PlannerSideTodoItem {
  id: string;
  title: string;
  quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4' | string;
  isHighPriority: boolean;
  isManagerTask: boolean;
  hasCommitmentRing: boolean;
  isScheduled: boolean;
  dueDate?: string;
  dueRelative?: string;
  dueUrgencyClass?: string;
}

export interface PlannerInspectorAssocRow {
  id: string;
  title: string;
  subtitle?: string;
  rowTitle?: string;
  selected?: boolean;
  dummy?: boolean;
  removeTitle?: string;
  onClick: () => void;
  onDblClick?: () => void;
  onRemove?: () => void;
}

export interface PlannerInspectorRecurrenceChip {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  active: boolean;
}

export interface PlannerInspectorState {
  eventId: string;
  eventType: string;
  eventTypeLabel: string;
  title: string;
  date: string;
  endDate?: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  collaborators: string[];
  tags: string[];
  noteActionLabel?: string;
  onOpenNote?: () => void;
  showPrepSection: boolean;
  prepRows: PlannerInspectorAssocRow[];
  showNoteSection: boolean;
  noteRows: PlannerInspectorAssocRow[];
  showTodoSection: boolean;
  todoRows: PlannerInspectorAssocRow[];
  recurrenceId?: string;
  recurrenceChain: PlannerInspectorRecurrenceChip[];
  canContinueWork: boolean;
}

export interface PlannerGridWeekTitle {
  mode: 'empty' | 'single' | 'range';
  text: string;
  weekNum?: number;
}

export interface PlannerGridOooBanner {
  id: string;
  title: string;
}

export interface PlannerGridOffHoursZone {
  topPx: number;
  heightPx: number;
}

export interface PlannerGridUnplannedSlot {
  topPx: number;
  heightPx: number;
  startTime: string;
  endTime: string;
}

export interface PlannerGridEventItem {
  key: string;
  id: string;
  title: string;
  type: string;
  topPx: number;
  heightPx: number;
  leftVal: string;
  widthVal: string;
  isShort: boolean;
  isTimeInvalid: boolean;
  isAllDayOoo: boolean;
  isContinuationFromYesterday: boolean;
  isProposed: boolean;
  isDraft: boolean;
  source?: string;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  isFilteredOut: boolean;
  autoPlaced: boolean;
  timeLabel: string;
  ariaLabel: string;
  collaborators: string[];
  recurrenceId?: string;
  noteId?: string;
}

export interface PlannerGridDay {
  dateStr: string;
  dayName: string;
  dateNum: number;
  isToday: boolean;
  isReviewed: boolean;
  isFuture: boolean;
  hasGapBefore: boolean;
  plannedH: string;
  availableH: string;
  percentage: number;
  hue: number;
  scoreCls: 'phc-full' | 'phc-high' | 'phc-mid' | 'phc-low';
  isCoveredByOoo: boolean;
  oooHeaders: PlannerGridOooBanner[];
  offHoursZones: PlannerGridOffHoursZone[];
  unplannedSlots: PlannerGridUnplannedSlot[];
  events: PlannerGridEventItem[];
}

export interface PlannerGridState {
  weekTitle: PlannerGridWeekTitle;
  days: PlannerGridDay[];
}

export interface PlannerCreationPreview {
  dateStr: string;
  startMins: number;
  endMins: number;
  type: string;
  title: string;
}

export interface PlannerDropPreview {
  dateStr: string;
  topPx: number;
  heightPx: number;
}

export interface PlannerCurrentTimeState {
  todayStr: string;
  minutes: number;
  timeStr: string;
}

export interface PlannerScrollRequest {
  workStartMin: number;
  focusDateStr: string;
  seq: number;
}

export interface PlannerSwipeAnim {
  direction: 'next' | 'prev';
  seq: number;
}

export interface PlannerFocusEventRequest {
  eventId: string;
  seq: number;
}

export interface PlannerBridgeApi {
  syncShell: (state: PlannerShellState) => void;
  setTabLabels: (tabUnassigned: string, tabNotDone: string) => void;
  setSideSearchQuery: (query: string) => void;
  syncUnassignedTodos: (items: PlannerSideTodoItem[]) => void;
  syncNotDoneTodos: (items: PlannerSideTodoItem[]) => void;
  syncInspector: (state: PlannerInspectorState | null) => void;
  syncGrid?: (state: PlannerGridState) => void;
  setHudVisible?: (visible: boolean) => void;
  setCreationPreview?: (preview: PlannerCreationPreview | null) => void;
  setDropPreview?: (preview: PlannerDropPreview | null) => void;
  setCurrentTime?: (state: PlannerCurrentTimeState | null) => void;
  requestInitialScroll?: (workStartMin: number, focusDateStr: string) => void;
  triggerSwipeAnim?: (direction: 'next' | 'prev') => void;
  requestFocusEvent?: (eventId: string) => void;
  setPaneWidth?: (width: number) => void;
}

export type CollabViewMode = 'org' | 'me' | 'registry' | string;

export interface CollabMePersonRef {
  id: string;
  label: string;
  modalName: string;
  isMe: boolean;
}

/** The second manager of one person, and the people this person is second manager of. */
export interface CollabSecondManagerState {
  managerId: string;
  manager: CollabMePersonRef | null;
  reports: CollabMePersonRef[];
  options: TeamSettingsLeaderOption[];
  onChange: (managerId: string) => Promise<void> | void;
}

export interface CollabMeViewState {
  cleanName: string;
  avatarBg: string;
  avatarText: string;
  currentTeamId: string;
  isOtherBucket: boolean;
  isManagerOfCurrentTeam: boolean;
  tagsValue: string;
  manager: CollabMePersonRef | null;
  peers: CollabMePersonRef[];
  directs: CollabMePersonRef[];
  secondManager?: CollabSecondManagerState;
  mountTeamCombobox: (mountEl: HTMLElement) => void;
  onToggleManager: (checked: boolean) => Promise<void> | void;
  onTagsChange: (rawValue: string) => Promise<void> | void;
  onOpenCollaborator: (modalName: string) => void;
}

export type CollabOrgBadgeKind = 'topBoss' | 'manager' | 'director' | 'otherManager' | null;

export interface CollabOrgNodeCardData {
  id: string;
  isMe: boolean;
  isVirtualManager: boolean;
  virtualTeamId?: string;
  virtualTeamName?: string;
  label: string;
  avatarBg: string;
  avatarText: string;
  tags: string[];
  badgeKind: CollabOrgBadgeKind;
  directorLevel?: number;
  displayTeamName: string;
  secondManagerLabel?: string;
}

export interface CollabOrgTreeNode {
  nodeId: string;
  card: CollabOrgNodeCardData;
  managedTeam: { id: string; displayName: string; leaderLabel: string } | null;
  hasDirects: boolean;
  isCollapsed: boolean;
  children: CollabOrgTreeNode[];
}

export interface CollabOrgUnassignedData {
  count: number;
  isCollapsed: boolean;
  colleagues: CollabOrgNodeCardData[];
}

export interface CollabOrgViewState {
  cleanMeName: string;
  searchQuery: string;
  zoomLevel: number;
  scrollLeft: number;
  scrollTop: number;
  hasStoredScrollPosition: boolean;
  roots: CollabOrgTreeNode[];
  unassigned: CollabOrgUnassignedData | null;
  onSearchChange: (query: string) => void;
  onZoomChange: (zoomLevel: number) => void;
  onScrollChange: (scrollLeft: number, scrollTop: number) => void;
  onAddColleague: () => Promise<void> | void;
  onToggleCollapse: (nodeId: string) => void;
  onOpenTeamSettings: (teamId: string) => void;
  onOpenCollaborator: (modalName: string) => void;
  onContextMenu: (e: React.MouseEvent, label: string) => void;
}

export type CollabRegisterSubTab =
  | 'overview'
  | 'decisions'
  | 'tasks'
  | 'notes'
  | 'meetings'
  | 'chat'
  | string;

export type CollabRegisterDecisionViewMode =
  | 'cards'
  | 'compact'
  | 'timeline'
  | 'kanban'
  | 'analytics'
  | string;

export interface CollabRegisterTabItem {
  name: string;
  isPinned: boolean;
  decisionCount: number;
}

export interface CollabRegisterTaskItem {
  id: string;
  title: string;
  completed: boolean;
  dueDate: string;
}

export interface CollabRegisterNoteItem {
  id: string;
  path: string;
  title: string;
  date: string;
  summaryHtml: string;
  isManuallyAssoc: boolean;
  groupTag: string;
  majorTag: string;
  topicTag: string;
}

export interface CollabRegisterNoteWeekGroup {
  key: string;
  label: string;
  notes: CollabRegisterNoteItem[];
}

export interface CollabRegisterDecisionNoteRef {
  noteTitle: string;
  notePath: string;
}

export interface CollabRegisterDecisionItem {
  id: string;
  text: string;
  status: 'active' | 'proposed' | 'superseded' | string;
  authority: 'manager' | 'team' | string;
  impact: string;
  date: string;
  noteTitle?: string;
  notePath?: string;
  takenNotes: CollabRegisterDecisionNoteRef[];
  rawDecision: unknown;
}

export interface WorkstreamHeaderState {
  topicName: string;
  isPinned: boolean;
  isArchived: boolean;
  onOpenSynthesis: () => void;
  onTogglePin: () => Promise<void> | void;
  onToggleArchive: () => Promise<void> | void;
  onDelete: () => void;
}

export type WorkstreamPointKind = 'fact' | 'milestone' | 'thread';
export type WorkstreamTagType = 'group' | 'major' | 'topic';

export interface WorkstreamTagGroupItem {
  group: string;
  major: string;
  topic: string;
  isActiveMatch: boolean;
  relation: { text: string; summary: string } | null;
}

export interface WorkstreamSynthesisProgress {
  status: 'running' | 'completed' | string;
  label?: string;
  percent?: number;
  logs?: string[];
}

export interface WorkstreamOverviewState {
  topicName: string;
  /** Stored scope text: HTML, Markdown or a plain sentence. */
  summary: string;
  /** Stored agent memory: HTML or Markdown. */
  scratchpad: string;
  keyFacts: string[];
  milestones: string[];
  openThreads: string[];
  tagGroups: WorkstreamTagGroupItem[];
  matchesEverything: boolean;
  looseTags: Array<{ type: WorkstreamTagType; tag: string }>;
  synthesis: WorkstreamSynthesisProgress | null;
  onSaveSummary: (html: string, plainText: string) => Promise<void> | void;
  onEditScratchpad: () => void;
  onAddPoint: (kind: WorkstreamPointKind, text: string) => Promise<void> | void;
  onEditPoint: (kind: WorkstreamPointKind, index: number, text: string) => Promise<void> | void;
  onRemovePoint: (kind: WorkstreamPointKind, index: number) => Promise<void> | void;
  /** Opens the selection group at `index`, or a new one with -1. */
  onOpenTagGroup: (index: number) => void;
  onRemoveTagGroup: (index: number) => Promise<void> | void;
  onRemoveTag: (type: WorkstreamTagType, tag: string) => Promise<void> | void;
  onSynthesisCompleted: () => void;
}

export interface WorkstreamSuggestedMeeting {
  title?: string;
  reason?: string;
  durationMinutes?: number;
  targetParticipants?: string[];
  agenda?: string[];
  /** 'enrich_existing' adds context to a planned meeting instead of proposing a new one. */
  proposalType?: string;
  proposedContext?: string;
  existingMeetingId?: string;
  existingMeetingTitle?: string;
  existingMeetingDate?: string;
}

export interface WorkstreamMeetingItem {
  key: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  summary: string;
  status: 'past' | 'prepReady' | 'prepNeeded';
  collaborators: string[];
  linkedNotes: Array<{ path: string; title: string }>;
  rawEvent: unknown;
}

export interface WorkstreamMeetingsState {
  topicName: string;
  participants: string[];
  meetingCount: number;
  weekGroups: Array<{ key: string; label: string; meetings: WorkstreamMeetingItem[] }>;
  /** Saved AI suggestions, or null when no review was requested yet. */
  suggestions: WorkstreamSuggestedMeeting[] | null;
  requestSuggestions: () => Promise<WorkstreamSuggestedMeeting[]>;
  onRemoveSuggestion: (suggestion: WorkstreamSuggestedMeeting) => Promise<void> | void;
  /** Resolves to false when the meeting to enrich no longer exists. */
  onApplyContext: (suggestion: WorkstreamSuggestedMeeting) => Promise<boolean>;
  onSchedule: (suggestion: WorkstreamSuggestedMeeting) => void;
  onOpenMeeting: (meeting: WorkstreamMeetingItem) => void;
  onSyncMeeting: (meeting: WorkstreamMeetingItem) => void;
  onPrepareMeeting: (meeting: WorkstreamMeetingItem) => void;
  onOpenNote: (path: string) => void;
  onOpenPlanner: () => void;
}

export interface WorkstreamChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedMeetings?: WorkstreamSuggestedMeeting[];
}

export interface WorkstreamChatData {
  messages: WorkstreamChatMessage[];
  thinkingEffort: string;
}

export interface WorkstreamChatState {
  topicName: string;
  displayName: string;
  /** The "Other" tab reviews every workstream instead of a single one. */
  isPortfolio: boolean;
  isAiReady: boolean;
  loadChat: () => Promise<WorkstreamChatData>;
  saveChat: (chat: WorkstreamChatData) => Promise<void>;
  onClearChat: (chat: WorkstreamChatData) => Promise<void>;
  /** Resolves to null after reporting a failed request to the user. */
  requestReply: (chat: WorkstreamChatData) => Promise<WorkstreamChatMessage | null>;
  onSchedule: (suggestion: WorkstreamSuggestedMeeting) => void;
}

export interface CollabRegisterViewState {
  allMajors: CollabRegisterTabItem[];
  selectedProject: string;
  isOther: boolean;
  isWorkstreamLoading: boolean;
  workstreamLoadingName: string;
  activeSubTab: CollabRegisterSubTab;
  prevScrollTop: number;
  tasks: CollabRegisterTaskItem[];
  noteCount: number;
  hasManualNotes: boolean;
  noteWeekGroups: CollabRegisterNoteWeekGroup[];
  upcomingMeetingsCount: number;
  decisionsTotalCount: number;
  rawProjectDecisions: CollabRegisterDecisionItem[];
  groupedDecisions: CollabRegisterDecisionItem[];
  searchQuery: string;
  statusFilter: 'all' | 'active' | 'proposed' | 'superseded' | string;
  authorityFilter: 'all' | 'manager' | string;
  impactFilter: string;
  viewMode: CollabRegisterDecisionViewMode;
  onSelectProject: (projectKey: string) => void;
  onReorderWorkstreams: (newOrder: string[]) => void;
  onOpenCreateWorkstream: () => void;
  onSubTabChange: (tabKey: CollabRegisterSubTab) => void;
  onSearchQueryChange: (q: string) => void;
  onStatusFilterChange: (status: 'all' | 'active' | 'proposed' | 'superseded' | string) => void;
  onAuthorityFilterChange: (authority: 'all' | 'manager' | string) => void;
  onViewModeChange: (mode: CollabRegisterDecisionViewMode) => void;
  onOpenNewProposedDecision: () => void;
  onToggleTaskCompleted: (taskId: string, completed: boolean) => void;
  onDeassociateTask: (taskIdOrTitle: string) => void;
  onAssociateNote: () => void;
  onClearManualNotes: () => Promise<void> | void;
  onOpenNote: (notePath: string) => void;
  onDeassociateNote: (notePathOrId: string) => void;
  onEditDecision: (rawDecision: unknown) => void;
  onValidateDecision: (decIdOrText: string) => void;
  onCreateTodoFromDecision: (decText: string) => void;
  onCopyDecisionLink: (decIdOrText: string) => void;
  onCopyDecisionText: (decText: string) => void;
  onDeleteDecision: (rawDecision: unknown) => void;
  onPersistKanbanStatus: (rawDecision: unknown, decIdOrText: string, newStatus: string) => void;
  loadWorkstreamHeader: () => WorkstreamHeaderState | null | Promise<WorkstreamHeaderState>;
  loadWorkstreamOverview: () => WorkstreamOverviewState | null | Promise<WorkstreamOverviewState>;
  loadWorkstreamMeetings: () => WorkstreamMeetingsState | Promise<WorkstreamMeetingsState>;
  workstreamChat: WorkstreamChatState;
}

export interface CollabBridgeApi {
  syncView: (view: CollabViewMode) => HTMLElement | null;
  syncMeView: (state: CollabMeViewState) => void;
  syncOrgView: (state: CollabOrgViewState) => void;
  syncRegisterView: (state: CollabRegisterViewState) => void;
}

export interface EditorAutocompleteItem {
  label: string;
}

export interface EditorAutocompleteState {
  items: EditorAutocompleteItem[];
  selectedIndex: number;
  anchorLeft: number;
  anchorTop: number;
}

export interface CollabProgressState {
  title: string;
  status: string;
  percent: number;
}

export interface CollabMergeCandidate {
  id: string;
  label: string;
  isMe?: boolean;
}

export interface CollabMergeModalState {
  primaryName: string;
  candidates: CollabMergeCandidate[];
  onConfirm: (selected: CollabMergeCandidate[]) => Promise<boolean | void> | boolean | void;
}

export type CollabContextMenuItem =
  | {
      kind: 'action';
      id: string;
      label: string;
      tooltip: string;
      danger?: boolean;
      checked?: boolean;
      onSelect: () => Promise<void> | void;
    }
  | {
      kind: 'separator';
      id: string;
    }
  | {
      kind: 'label';
      id: string;
      text: string;
    };

export interface CollabContextMenuState {
  anchorX: number;
  anchorY: number;
  items: CollabContextMenuItem[];
}

export interface CollabDetailsPersonRef {
  id: string;
  label: string;
  modalName: string;
  isMe?: boolean;
  badge?: string;
}

export interface CollabDetailsSyncInstance {
  label: string;
  linkedPath?: string;
}

export interface CollabDetailsSyncGroup {
  key: string;
  title: string;
  isSeries: boolean;
  cadence?: string;
  nextInstance: CollabDetailsSyncInstance | null;
  otherInstances: CollabDetailsSyncInstance[];
}

export interface CollabDetailsMeetingItem {
  key: string;
  title: string;
  when: string;
  typeLabel: string;
  linkedPath?: string;
}

export interface CollabDetailsDelegationItem {
  key: string;
  text: string;
  status: string;
  statusClass: string;
  todoId?: string;
}

export interface CollabDetailsNoteItem {
  path: string;
  title: string;
  date: string;
}

export interface CollabDetailsState {
  cleanName: string;
  dbLabel: string;
  targetId: string;
  isMe: boolean;
  initials: string;
  colorBg: string;
  colorText: string;
  hasUpcomingSync: boolean;
  currentTeamId: string;
  isOtherBucket: boolean;
  isManagerOfCurrentTeam: boolean;
  tagsValue: string;
  manager: CollabDetailsPersonRef | null;
  peers: CollabDetailsPersonRef[];
  directs: CollabDetailsPersonRef[];
  secondManager?: CollabSecondManagerState;
  delegations: CollabDetailsDelegationItem[];
  pendingDelegationsCount: number;
  syncGroups: CollabDetailsSyncGroup[];
  syncCount: number;
  meetings: CollabDetailsMeetingItem[];
  relatedNotes: CollabDetailsNoteItem[];
  onMountTeamCombobox: (el: HTMLElement) => void;
  onToggleManager: (checked: boolean) => Promise<void> | void;
  onSaveTags: (rawTags: string) => Promise<void> | void;
  onOpenColleague: (modalName: string) => void;
  onCreateSyncNote: () => void;
  onOpenNote: (path: string) => void;
  onOpenTodo: (todoId: string) => void;
  onAssignTask: () => void;
  onRename: () => void;
  onMerge: () => void;
  onDeleteMentions: () => void;
  onDeleteEntirely: () => void;
}

export interface TeamAssignPreviewInfo {
  teamName: string;
  memberCount: number;
  bossLabel: string;
  hasBoss: boolean;
}

export interface TeamAssignModalState {
  cleanName: string;
  initials: string;
  colorBg: string;
  colorText: string;
  currentTeamName: string;
  initialTeamId: string;
  getPreview: (teamId: string) => TeamAssignPreviewInfo;
  onMountCombobox: (el: HTMLElement, onTeamSelected: (teamId: string) => void) => (() => void) | void;
  onSave: (teamId: string) => Promise<boolean | void> | boolean | void;
  onCancel: () => void;
}

export interface TeamSettingsLeaderOption {
  value: string;
  label: string;
}

export interface TeamSettingsModalState {
  teamId: string;
  initialName: string;
  initialManagerId: string;
  leaderOptions: TeamSettingsLeaderOption[];
  onAddColleague: () => Promise<{ newId: string; leaderOptions: TeamSettingsLeaderOption[] } | null>;
  onSave: (newName: string, newManagerId: string) => Promise<void> | void;
}

export interface AssociateNoteCandidate {
  id?: string;
  title: string;
  path: string;
}

export interface AssociateNoteModalState {
  topicName: string;
  notes: AssociateNoteCandidate[];
  onSelectNote: (note: AssociateNoteCandidate) => Promise<void> | void;
}

export interface WorkstreamScratchpadModalState {
  topicName: string;
  initialHtml: string;
  sanitizeHtml: (raw: string) => string;
  onAttachRichText?: (el: HTMLElement) => void;
  onSave: (finalHtml: string) => Promise<void> | void;
}

export interface WorkstreamTagRuleValue {
  group: string;
  major: string;
  topic: string;
}

export interface WorkstreamTagSuggestionOption {
  tag: string;
  isCoOccurring?: boolean;
}

export interface WorkstreamHierarchyNotice {
  type: 'part_of' | 'contains' | 'matches';
  msg: string;
}

export interface WorkstreamMatchedNoteItem {
  path?: string;
  title: string;
  date?: string;
  summaryText?: string;
  groupTag?: string;
  majorTag?: string;
  topicTag?: string;
}

export interface WorkstreamMatchedDecisionItem {
  text: string;
  status: string;
  groupTag?: string;
  majorTag?: string;
  topicTag?: string;
}

export interface WorkstreamMatchedTaskItem {
  title: string;
  dueDate?: string;
  isDone: boolean;
  groupTag?: string;
  majorTag?: string;
  topicTag?: string;
}

export interface CreateWorkstreamEvaluation {
  hierarchy: WorkstreamHierarchyNotice | null;
  matchingNotes: WorkstreamMatchedNoteItem[];
  totalMatchedNotes: number;
}

export interface CreateWorkstreamModalState {
  initialTopicName: string;
  initialPrompt: string;
  initialTags: WorkstreamTagRuleValue;
  getKnownTags: (
    type: 'group' | 'major' | 'topic',
    query: string,
    context: WorkstreamTagRuleValue,
  ) => WorkstreamTagSuggestionOption[];
  evaluateSelection: (
    tags: WorkstreamTagRuleValue,
    topicName: string,
  ) => CreateWorkstreamEvaluation;
  onOpenNote?: (path: string) => void;
  onCreateEmpty: (params: {
    name: string;
    prompt: string;
    tags: WorkstreamTagRuleValue;
  }) => Promise<'close' | 'focus-name' | 'stay'> | 'close' | 'focus-name' | 'stay';
  onCreateAndSynthesize: (params: {
    name: string;
    prompt: string;
    tags: WorkstreamTagRuleValue;
  }) => Promise<'close' | 'focus-name' | 'stay'> | 'close' | 'focus-name' | 'stay';
}

export interface AssignTagGroupEvaluation {
  isAllEmpty: boolean;
  isWildcardAll: boolean;
  hierarchy: WorkstreamHierarchyNotice | null;
  notesCount: number;
  decisionsCount: number;
  tasksCount: number;
  totalCovered: number;
  previewNotes: WorkstreamMatchedNoteItem[];
  previewDecisions: WorkstreamMatchedDecisionItem[];
  previewTasks: WorkstreamMatchedTaskItem[];
}

export interface AssignTagGroupModalState {
  topicName: string;
  isEditMode: boolean;
  initialTags: WorkstreamTagRuleValue;
  getKnownTags: (
    type: 'group' | 'major' | 'topic',
    query: string,
    context: WorkstreamTagRuleValue,
  ) => WorkstreamTagSuggestionOption[];
  evaluateSelection: (tags: WorkstreamTagRuleValue) => AssignTagGroupEvaluation;
  onOpenNote?: (path: string) => void;
  onSave: (tags: WorkstreamTagRuleValue) => Promise<boolean> | boolean;
  onDelete?: () => Promise<boolean> | boolean;
}

export interface WorkstreamSynthesisQuestionOption {
  id: string;
  label: string;
  selectedByDefault?: boolean;
}

export interface WorkstreamSynthesisQuestion {
  id: string;
  question: string;
  multiSelect?: boolean;
  options: WorkstreamSynthesisQuestionOption[];
}

export interface WorkstreamSynthesisConsoleEntry {
  id: string;
  timestamp: string;
  text: string;
  type: 'info' | 'active' | 'thinking' | 'success' | 'error';
}

export interface WorkstreamSynthesisModalState {
  topicName: string;
  step: 1 | 2 | 3 | 4;
  progressPercent: number;
  progressStageLabel: string;
  consoleLogs: WorkstreamSynthesisConsoleEntry[];
  hasExistingMemory: boolean;
  isQuestionsFromAi: boolean;
  scopingQuestions: WorkstreamSynthesisQuestion[];
  initialPrompt: string;
  metrics?: {
    keyFactsCount: number;
    milestonesCount: number;
    decisionsCount: number;
    linkedNotesCount: number;
  } | null;
  errorMessage?: string | null;
  onSynthesize: (params: {
    focusDimensions: string[];
    userInstructions: string;
    selectedMode: 'incremental' | 'reset';
    quick: boolean;
  }) => Promise<void> | void;
  onRetry?: () => Promise<void> | void;
  onViewWorkstream?: () => void;
}

export interface MeetingPrepBriefingData {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  participants: string[];
  objective: string;
  talkingPoints: string[];
  decisionsToValidate: string[];
  criticalTasksOrRisks: string[];
}

export interface MeetingPrepBriefingModalState {
  status: 'loading' | 'ready' | 'error';
  errorMessage?: string;
  briefing: MeetingPrepBriefingData | null;
  onCopyAgenda: (briefing: MeetingPrepBriefingData) => void;
  onInjectPlannerDesc: (briefing: MeetingPrepBriefingData) => Promise<void> | void;
  onInjectPrepNote: (briefing: MeetingPrepBriefingData) => Promise<void> | void;
}

export interface ScheduleMeetingExistingEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
}

export interface ScheduleMeetingModalState {
  topicName: string;
  todayStr: string;
  tomorrowStr: string;
  initialTitle: string;
  initialDate: string;
  initialStartMins: number;
  initialDurationMins: number;
  initialParticipants: string;
  initialAgenda: string;
  getDayEvents: (dateStr: string) => ScheduleMeetingExistingEvent[];
  formatDisplayDate: (dateStr: string) => string;
  onConfirm: (params: {
    title: string;
    dateStr: string;
    startTime: string;
    durationMins: number;
    hasPrep: boolean;
    prepDurationMins: number;
    participantsRaw: string;
    agendaRaw: string;
  }) => Promise<void> | void;
}

export interface PostMeetingSyncTaskItem {
  title: string;
  assignee?: string;
  dueDate?: string;
}

export interface PostMeetingSyncData {
  meetingTitle: string;
  linkedNotes: Array<{ title: string; path?: string }>;
  resolvedThreads: string[];
  validatedDecisions: string[];
  newFacts: string[];
  newTasks: PostMeetingSyncTaskItem[];
}

export interface PostMeetingSyncModalState {
  status: 'loading' | 'ready' | 'error';
  errorMessage?: string;
  data: PostMeetingSyncData | null;
  onApply: (selected: {
    resolvedThreadIndices: number[];
    validatedDecisionIndices: number[];
    newFactIndices: number[];
    newTaskIndices: number[];
  }) => Promise<void> | void;
}

export type BoardContextMenuIcon =
  | 'edit'
  | 'doc'
  | 'newWindow'
  | 'plus'
  | 'copy'
  | 'trash';

export interface BoardContextMenuItem {
  id: string;
  icon: BoardContextMenuIcon;
  label: string;
  title: string;
  danger?: boolean;
  onClick: () => Promise<void> | void;
}

export interface BoardContextMenuState {
  id: string;
  className: string;
  pageX: number;
  pageY: number;
  zIndex?: number;
  items: BoardContextMenuItem[];
}

export type BreadcrumbDropdownIcon = 'folder' | 'tag' | 'hash' | 'calendar' | 'pin';

export interface BreadcrumbDropdownOption {
  label: string;
  value: string;
  icon: BreadcrumbDropdownIcon;
}

export interface BreadcrumbDropdownState {
  levelType: string;
  top: number;
  left: number;
  options: BreadcrumbDropdownOption[];
  onSelect: (levelType: string, value: string) => void;
}

export interface LabelManagerSplitBucket {
  bucket: string;
  count: number;
  safeId: string;
}

export interface LabelManagerOption {
  value: string;
  label: string;
}

export interface LabelManagerSuggestionItem {
  tag: string;
  bg: string;
  text: string;
}

export interface LabelManagerState {
  type: string;
  typeTitle: string;
  label: string;
  tab: 'rename' | 'merge' | 'promote' | 'split';
  mergeTargetValue?: string;
  mergeTargetNonce?: number;
  usageCount: number;
  summaryText: string;
  badgeBg: string;
  badgeText: string;
  promoteType: string;
  promoteOptions: LabelManagerOption[];
  partitionType: string;
  partitionOptions: LabelManagerOption[];
  splitBuckets: LabelManagerSplitBucket[];
  getSuggestions: (suggestType: string, query: string) => LabelManagerSuggestionItem[];
  onSetTab: (tab: 'rename' | 'merge' | 'promote' | 'split') => void;
  onSetPromoteType: (val: string) => void;
  onSetPartitionType: (val: string) => void;
  onClose: () => void;
  onRemove: () => Promise<void> | void;
  onApply: () => Promise<void> | void;
}

export interface BoardOverlaysBridgeApi {
  openContextMenu: (state: BoardContextMenuState) => void;
  closeContextMenu: () => void;
  openBreadcrumbDropdown: (state: BreadcrumbDropdownState) => void;
  closeBreadcrumbDropdown: () => void;
  getOpenBreadcrumbLevel: () => string | null;
  syncLabelManager: (state: LabelManagerState | null) => void;
}

export interface CollabOverlaysBridgeApi {
  showAutocomplete: (state: EditorAutocompleteState) => void;
  updateAutocompleteSelection: (selectedIndex: number) => void;
  closeAutocomplete: () => void;
  showProgress: (state: CollabProgressState) => void;
  updateProgress: (status: string, percent: number) => void;
  hideProgress: () => void;
  openMergeModal: (state: CollabMergeModalState) => void;
  closeMergeModal: () => void;
  openContextMenu: (state: CollabContextMenuState) => void;
  closeContextMenu: () => void;
  syncCollabDetails: (state: CollabDetailsState | null) => void;
  openTeamAssignModal: (state: TeamAssignModalState) => void;
  closeTeamAssignModal: () => void;
  openTeamSettingsModal: (state: TeamSettingsModalState) => void;
  closeTeamSettingsModal: () => void;
  openAssociateNoteModal: (state: AssociateNoteModalState) => void;
  closeAssociateNoteModal: () => void;
  openScratchpadModal: (state: WorkstreamScratchpadModalState) => void;
  closeScratchpadModal: () => void;
  openCreateWorkstreamModal: (state: CreateWorkstreamModalState) => void;
  closeCreateWorkstreamModal: () => void;
  openAssignTagGroupModal: (state: AssignTagGroupModalState) => void;
  closeAssignTagGroupModal: () => void;
  openWorkstreamSynthesisModal: (state: WorkstreamSynthesisModalState) => void;
  updateWorkstreamSynthesisModal: (
    updater:
      | Partial<WorkstreamSynthesisModalState>
      | ((prev: WorkstreamSynthesisModalState) => WorkstreamSynthesisModalState),
  ) => void;
  closeWorkstreamSynthesisModal: () => void;
  openMeetingPrepBriefingModal: (state: MeetingPrepBriefingModalState) => void;
  updateMeetingPrepBriefingModal: (next: Partial<MeetingPrepBriefingModalState>) => void;
  closeMeetingPrepBriefingModal: () => void;
  openScheduleMeetingModal: (state: ScheduleMeetingModalState) => void;
  closeScheduleMeetingModal: () => void;
  openPostMeetingSyncModal: (state: PostMeetingSyncModalState) => void;
  updatePostMeetingSyncModal: (next: Partial<PostMeetingSyncModalState>) => void;
  closePostMeetingSyncModal: () => void;
}

export type DailyReviewNextMode = 'next' | 'confirmNext' | 'commit' | 'syncing' | 'waiting' | 'closing';

export interface DailyReviewTourStep {
  title: string;
  text: string;
}

export interface DailyReviewWorkstreamUpdateItem {
  workstream: string;
  updates: string;
  status: 'syncing' | 'synced' | 'cancelled' | 'error' | string;
  isUntaggedSource?: boolean;
}

export interface DailyReviewMeetingSummaryItem {
  path: string;
  title: string;
  group?: string;
  summaryHtml: string;
}

export interface DailyReviewStashItem {
  id: string;
  text: string;
}

export interface DailyReviewSuggestedWorkstream {
  topicName: string;
  reason?: string;
  scope?: string;
  tagDisplay?: string;
  created?: boolean;
  createdName?: string;
}

export interface DailyReviewSuggestionActionState {
  kind: 'todo-elevated' | 'todo-created' | 'planned';
  label: string;
  displayText: string;
  todoId?: string;
  eventId?: string;
}

export interface DailyReviewSuggestionItem {
  title: string;
  duration: number;
  priority: string;
  isUpdate?: boolean;
  dependsOn?: string;
  reason?: string;
  actionState?: DailyReviewSuggestionActionState;
}

export interface DailyReviewStep5SuggestionsState {
  mode: 'empty' | 'regenerate-prompt' | 'list';
  showWorkstreams: boolean;
  suggestedWorkstreams: DailyReviewSuggestedWorkstream[];
  suggestions: DailyReviewSuggestionItem[];
}

export interface DailyReviewStep3NoteItem {
  path: string;
  displayTitle: string;
  active: boolean;
  reviewed: boolean;
  finalizing: boolean;
  hasSummary: boolean;
  isOpenInWindow: boolean;
  proposalStatus: 'idle' | 'queued' | 'processing' | 'ready' | 'error' | string;
}

export interface DailyReviewUnassociatedBlockItem {
  id: string;
  title: string;
  timeRange: string;
  context: string;
  isAssociated: boolean;
  isIgnored: boolean;
  linkedNoteTitle: string;
}

export interface DailyReviewStep3NotesState {
  emptyAll: boolean;
  emptyNotesMessage: boolean;
  notes: DailyReviewStep3NoteItem[];
  unassociatedEvents: DailyReviewUnassociatedBlockItem[];
}

export interface DailyReviewIntegratedQuestion {
  question: string;
  context?: string;
}

export interface DailyReviewIntegratedActionsState {
  tabKey: string;
  decisions: Array<{ text: string }>;
  todos: Array<{ title: string }>;
}

export interface UncertaintyPopoverPayload {
  reason: string;
  originalText?: string;
  top: number;
  left: number;
}

export interface UncertaintyPopoverBridgeApi {
  show: (payload: UncertaintyPopoverPayload) => void;
  hide: () => void;
  scheduleHide: (delayMs?: number) => void;
  cancelHide: () => void;
}

export interface RefactorQuestionItem {
  id: string;
  question: string;
  context?: string;
}

export interface RefactorTopicSplitItem {
  topicName: string;
  initialSummary?: string;
  reason?: string;
}

export interface RefactorTagsBannerSnapshot {
  currentWorkstreams: string[];
  currentGroup: string;
  currentTopic: string;
  proposedWorkstreams: string[];
  proposedGroup: string | null;
  proposedTopic: string | null;
  tagChangeReason: string;
  accepted: boolean;
}

export interface RefactorScratchpadSnapshot {
  thinkingHtml: string;
  topicMemories: Array<{ majorTopic: string; summary: string; keyFactsText: string }>;
  logs: Array<{ step: number | string; title: string; content: string }>;
  rawScratchpad: string;
}

export interface RefactorModalBridgeApi {
  syncClarificationQuestions: (questions: RefactorQuestionItem[] | null) => void;
  syncTopicMemoryNames: (names: string | null) => void;
  syncTopicSplits: (splits: RefactorTopicSplitItem[] | null) => void;
  syncTagsBanner: (banner: RefactorTagsBannerSnapshot | null) => void;
  setTagsAccepted: (accepted: boolean) => void;
  syncScratchpad: (scratchpad: RefactorScratchpadSnapshot | null) => void;
}

export interface DailyReviewBridgeApi {
  setStep: (stepNum: number) => void;
  setButtonsDisabled: (prevDisabled: boolean, nextDisabled: boolean) => void;
  setNextMode: (mode: DailyReviewNextMode) => void;
  setRegenVisibility: (wrapVisible: boolean, btnVisible?: boolean) => void;
  setRegenPopoverOpen: (open: boolean, clearContext?: boolean) => void;
  setRegenSuggestWorkstreams: (enabled: boolean) => void;
  getRegenContext: () => string;
  getRegenSuggestWorkstreams: () => boolean;
  openGuidedTour?: (steps: DailyReviewTourStep[], onFinish?: () => void) => void;
  closeGuidedTour?: () => void;
  syncStep5WorkstreamUpdates?: (items: DailyReviewWorkstreamUpdateItem[]) => void;
  syncStep5MeetingSummaries?: (items: DailyReviewMeetingSummaryItem[]) => void;
  syncStep1StashItems?: (items: DailyReviewStashItem[]) => void;
  syncStep5Suggestions?: (next: DailyReviewStep5SuggestionsState | null) => void;
  syncStep3NotesList?: (next: DailyReviewStep3NotesState | null) => void;
  syncStep3IntegratedQuestions?: (questions: DailyReviewIntegratedQuestion[] | null) => void;
  syncStep3IntegratedActions?: (actions: DailyReviewIntegratedActionsState | null) => void;
  syncReviewContext?: (next: { aiEnabled: boolean; reviewDateValue: string }) => void;
}

export type WorkspaceBoardMode = 'notes' | 'todos';

export interface NotesBoardCardTag {
  label: string;
  kind: 'group' | 'major' | 'topic';
  bg?: string;
  text?: string;
}

export interface NotesBoardPlannerChip {
  type: string;
  title: string;
  label: string;
}

export interface NotesBoardCardData {
  path: string;
  laneVal: string | null;
  title: string;
  date: string;
  showCardDate: boolean;
  isPlannedNote: boolean;
  plannedEventId?: string;
  plannedEvent?: unknown;
  isSelected: boolean;
  showDragHandle: boolean;
  workstreamName: string;
  tags: NotesBoardCardTag[];
  badges: Array<{ kind: 'high' | 'med' | 'wip' | 'low'; badgeText: string }>;
  cardTitle: string;
  tintColor: string | null;
  typeOhneNotizText: string;
  summaryHtml: string;
  highlightsHtml: string;
  cachedPreviewHtml: string;
  plannerChips: NotesBoardPlannerChip[];
}

export interface NotesBoardGroupData {
  key: string;
  label: string;
  cards: NotesBoardCardData[];
}

export interface NotesBoardSubTabData {
  value: string;
  active: boolean;
  title: string;
  colorText?: string;
}

export interface NotesBoardLaneData {
  laneKey: string;
  laneLabel: string;
  laneAxis: string;
  colorText: string;
  laneSurface: string;
  laneSurfaceHover: string;
  totalCount: number;
  isCollapsed: boolean;
  isMax: boolean;
  isSelectedLane: boolean;
  canEditLane: boolean;
  showAddBtn: boolean;
  canFilterLane: boolean;
  subtabs: NotesBoardSubTabData[];
  groups: NotesBoardGroupData[];
  remainingCount: number;
}

export interface NotesBoardLanesCallbacks {
  onToggleLane: (laneKey: string) => void;
  onFilterLane: (axisType: 'group' | 'major', laneKey: string) => void;
  onNewNoteInLane: (laneKey: string) => void;
  onOpenLaneFocus: (laneKey: string) => void;
  onOpenLabelManager: (laneAxis: string, laneKey: string) => void;
  onToggleMaximize: (laneKey: string) => void;
  onRestoreHeight: (laneKey: string) => void;
  onSetSubcol: (laneKey: string, subVal: string) => void;
  onLoadMore: (laneKey: string) => void;
  onLabelContextMenu: (e: React.MouseEvent, laneAxis: string, laneKey: string) => void;
  onCardClick: (e: React.MouseEvent, card: NotesBoardCardData) => void;
  onCardAuxClick: (e: React.MouseEvent, card: NotesBoardCardData) => void;
  onCardDoubleClick: (e: React.MouseEvent, card: NotesBoardCardData) => void;
  onCardContextMenu: (e: React.MouseEvent, card: NotesBoardCardData) => void;
  onCardPlannerClick: (e: React.MouseEvent, card: NotesBoardCardData) => void;
  onDropNoteToLane?: (path: string, fromLane: string, toLane: string, addOnly: boolean) => void;
}

export interface NotesBoardMapDayData {
  dateStr: string;
  label: string;
  isToday: boolean;
  isFuture: boolean;
  futureIntensity: number;
  notesCount: number;
  dailySummaryPath?: string;
  cards: Array<{ timeLabel: string; card: NotesBoardCardData }>;
}

export interface NotesBoardMapMilestoneData {
  key: string;
  label: string;
  isFuture: boolean;
  futureIntensity: number;
  notesCount: number;
  days: NotesBoardMapDayData[];
}

export interface NotesBoardMapCallbacks extends NotesBoardLanesCallbacks {
  onReviewNode: (nodeType: 'milestone' | 'group' | 'major' | 'topic', value: string) => void;
  onLoadMoreMilestones: () => void;
  onOpenDailySummary: (path: string) => void;
}

export interface NotesBoardTreeTopicData {
  topicName: string;
  isUntagged: boolean;
  notesCount: number;
  cards: NotesBoardCardData[];
}

export interface NotesBoardTreeMajorData {
  majorName: string;
  isUntagged: boolean;
  notesCount: number;
  topics: NotesBoardTreeTopicData[];
}

export interface NotesBoardTreeGroupData {
  groupName: string;
  isUntagged: boolean;
  colorText: string;
  borderAlphaColor: string;
  headerBorderAlphaColor: string;
  notesCount: number;
  majors: NotesBoardTreeMajorData[];
}

export interface NotesBoardTreeCallbacks extends NotesBoardLanesCallbacks {
  onReviewNode: (nodeType: 'group' | 'major' | 'topic', value: string) => void;
}

export interface NotesBoardReaderNoteItem {
  path: string;
  title: string;
  date?: string;
  isDaily: boolean;
}

export interface FocusLaneNoteCardData {
  path: string;
  title: string;
  date: string;
  previewDomId: string;
  isCollapsed: boolean;
  tags: Array<{
    label: string;
    kind: 'group' | 'major' | 'topic';
    bg?: string;
    text?: string;
  }>;
  plannerBlocks: Array<{
    type: string;
    date: string;
    startTime: string;
    endTime: string;
    isPrep: boolean;
    isSeries: boolean;
  }>;
}

export interface FocusLaneTreeTopicNode {
  name: string;
  isOpen: boolean;
  notes: Array<{ path: string; title: string; date: string; checked: boolean }>;
}

export interface FocusLaneTreeMajorNode {
  name: string;
  isOpen: boolean;
  notesCount: number;
  topics: FocusLaneTreeTopicNode[];
}

export interface FocusLaneTreeGroupNode {
  name: string;
  isOpen: boolean;
  notesCount: number;
  majors: FocusLaneTreeMajorNode[];
}

export interface FocusLaneViewState {
  kind: 'focus';
  laneVal: string;
  laneTitle: string;
  totalNotesCount: number;
  isFullScreen: boolean;
  sidePaneMode: 'notes' | 'tags' | null;
  notesTreeEnabled: boolean;
  flatNotes: Array<{ path: string; title: string; date: string; checked: boolean }>;
  treeGroups: FocusLaneTreeGroupNode[];
  tagBank: {
    groups: string[];
    majors: string[];
    topics: string[];
  };
  visibleCards: FocusLaneNoteCardData[];
  callbacks: {
    onBackToBoard: () => void;
    onToggleNotesList: () => void;
    onToggleTagsDrawer: () => void;
    onOpenSidePane: (mode: 'notes' | 'tags') => void;
    onCloseSidePane: () => void;
    onOpenPip: () => void;
    onToggleFullScreen: () => void;
    onToggleNoteSelection: (path: string) => void;
    onToggleTreeNode: (nodeType: 'group' | 'major' | 'topic', value: string) => void;
    onLabelContextMenu: (e: React.MouseEvent, nodeType: 'group' | 'major' | 'topic', value: string) => void;
    onToggleCardCollapse: (e: React.MouseEvent, path: string) => void;
    onEditNote: (path: string) => void;
    onOpenNoteFromBloc: (path: string) => void;
    onCardContextMenu: (e: React.MouseEvent, path: string) => void;
  };
}

export type NotesBoardViewState =
  | {
      kind: 'empty';
      message: string;
      padding?: string;
      fontSize?: string;
    }
  | {
      kind: 'lanes';
      lanes: NotesBoardLaneData[];
      callbacks: NotesBoardLanesCallbacks;
    }
  | {
      kind: 'map';
      hasFutureNotes: boolean;
      milestones: NotesBoardMapMilestoneData[];
      remainingMilestones: number;
      olderMilestone: NotesBoardMapMilestoneData | null;
      callbacks: NotesBoardMapCallbacks;
    }
  | {
      kind: 'tree';
      groups: NotesBoardTreeGroupData[];
      callbacks: NotesBoardTreeCallbacks;
    }
  | {
      kind: 'reader';
      targetTitle: string;
      hasFilterTarget: boolean;
      /** The first ones; more are added while scrolling. */
      notes: NotesBoardReaderNoteItem[];
      totalCount?: number;
      onShowMore?: () => void;
      onScrollToNote: (idx: number) => void;
      onEditNote: (path: string) => void;
      onClearFilter: () => void;
    }
  | FocusLaneViewState;

export type TodoQuadrantId = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface TodoCardData {
  id: string;
  title: string;
  priority: string;
  quadrant: TodoQuadrantId;
  rank?: number | null;
  isDone: boolean;
  isWontDo: boolean;
  isWip: boolean;
  isHighPriority: boolean;
  isImportantManager: boolean;
  hasNextStep: boolean;
  urgencyClass?: string;
  badgeKind: 'done' | 'wontdo' | 'wip' | 'high' | 'med' | 'low';
  badgeText: string;
  showPriorityBadge: boolean;
  workstreamName?: string;
  blockedByNames?: string;
  checklistText?: string;
  checklistDone?: boolean;
  recurrenceFreq?: string;
  managerBadgeTooltip?: string;
  workSessionText?: string;
  meetingTitle?: string;
  pendingComm?: boolean;
  directReportOptions?: Array<{ id: string; label: string }>;
  metaText: string;
  contextText: string;
}

export interface TodoScatterDotData {
  todoId: string;
  x: number;
  y: number;
  quadrant: TodoQuadrantId;
  color: string;
  fullTitle: string;
  displayTitle: string;
  isHighStar: boolean;
  isWip: boolean;
  isWontDo: boolean;
  isOverdue: boolean;
  isBlocked: boolean;
  isCritical: boolean;
}

export interface TodoScatterClusterData {
  id: string;
  cx: number;
  cy: number;
  color: string;
  fanoutRadius: number;
  items: TodoScatterDotData[];
  radialPositions: Array<{
    dot: TodoScatterDotData;
    offsetX: number;
    offsetY: number;
    displayTitle: string;
  }>;
}

export interface TodoGanttRowViewData {
  todoId: string;
  quadrant: TodoQuadrantId;
  quadrantColor: string;
  quadrantActionTitle: string;
  cleanTitle: string;
  ownerName: string;
  askedByName: string;
  createdDate: string;
  delegatedDate: string;
  dueDate: string;
  isBounded: boolean;
  isOverdue: boolean;
  daysDelegated: number;
  durationDays: number;
  barLeftPct: number;
  barWidthPct: number;
  inlineStatusLeftPct: number;
  latestUpdateText: string;
  milestoneFlags: Array<{
    updateIndex: number;
    date: string;
    type: string;
    text: string;
    leftPct: number;
  }>;
}

export interface TodoCardCallbacks {
  onOpenTodo: (todoId: string) => void;
  onToggleTodoStar: (todoId: string) => void;
  onTodoContextMenu: (e: React.MouseEvent, todoId: string) => void;
  onConfirmTodoAssignment: (todoId: string) => void;
  onAssignTodoToDirectReport: (todoId: string, directId: string) => void;
}

export interface TodosBoardCallbacks extends TodoCardCallbacks {
  onSearchInput: (query: string) => void;
  onSelectWorkstreamFilter: (ws: string | null) => void;
  onToggleCriticalPath: () => void;
  onToggleShowDone: () => void;
  onConfirmClearDone: () => void;
  onOpenNewTodo: (opts?: Record<string, unknown>) => void;
  onPromoteBlocker: (todoId: string) => void;
  onOpenQuadrantOverlay: (qKey: TodoQuadrantId) => void;
  onToggleLane: (laneId: string) => void;
  onCanvasDoubleClick: (pctX: number, pctY: number) => void;
  onScatterDotMouseEnter: (e: React.MouseEvent, todoId: string) => void;
  onScatterDotMouseLeave: (e: React.MouseEvent, todoId: string) => void;
  onScatterDotContextMenu: (e: React.MouseEvent, todoId: string) => void;
  onScatterDotKeyDown: (e: React.KeyboardEvent, todoId: string) => void;
  onClusterMouseEnter: (el: HTMLElement, clusterId: string) => void;
  onClusterMouseLeave: (el: HTMLElement, clusterId: string) => void;
  onClusterClick: (e: React.MouseEvent, clusterId: string) => void;
  onSetGanttScope: (scope: 'delegated' | 'all') => void;
  onSetGanttTimeScale: (scale: '4w' | '8w' | '12w' | 'fit') => void;
  onToggleGanttWorkstreamGroup: (wsName: string) => void;
  onAddQuickTaskToWorkstream: (wsName: string) => void;
  onToggleTodoDoneFromGantt: (todoId: string) => void;
  onPushTodoTo1on1: (todoId: string) => void;
  onOpenQuickUpdate: (todoId: string, e: React.MouseEvent) => void;
  onSetDelegatedReturnDate: (todoId: string) => void;
  onScheduleTodoAtDateFromGantt: (todoId: string, dateStr: string) => void;
  onGanttHoverEnter: (e: React.MouseEvent, todoId: string) => void;
  onGanttHoverLeave: () => void;
  onGanttMilestoneHoverEnter: (e: React.MouseEvent, todoId: string, updateIdx: number) => void;
}

export interface TodosBoardViewState {
  renderKey: number;
  searchQuery: string;
  definedWorkstreams: string[];
  activeWorkstreamFilter: string | null;
  showEisenhowerCriticalPath: boolean;
  showDoneTodos: boolean;
  priorityInversion: { blockerId: string; taskTitle: string; blockerTitle: string } | null;
  quadrantCounts: Record<TodoQuadrantId, number>;
  quadrantMeta: Record<
    TodoQuadrantId,
    { actionTitle: string; desc: string; motto: string; color: string }
  >;
  depVectors: Array<{ fromId: string; toId: string; pathD: string; isCritical: boolean }>;
  clusters: TodoScatterClusterData[];
  doneLane: {
    visible: boolean;
    collapsed: boolean;
    cards: TodoCardData[];
  };
  gantt: {
    scope: 'delegated' | 'all';
    timeScale: '4w' | '8w' | '12w' | 'fit';
    metrics: {
      totalCount: number;
      overdueCount: number;
      awaitingFeedbackCount: number;
    };
    todayPct: number;
    weeks: Array<{
      key: string;
      dateLabel: string;
      startDateStr: string;
      isCurrentWeek: boolean;
    }>;
    collapsedGroups: string[];
    groups: Array<{
      workstream: string;
      rows: TodoGanttRowViewData[];
    }>;
  };
  callbacks: TodosBoardCallbacks;
}

export interface WorkspaceBoardBridgeApi {
  setMode: (mode: WorkspaceBoardMode) => HTMLElement | null;
  getHost: (mode: WorkspaceBoardMode) => HTMLElement | null;
  syncNotesBoard: (state: NotesBoardViewState | null) => HTMLElement | null;
  syncTodosBoard: (state: TodosBoardViewState | null) => HTMLElement | null;
}

export type TodoContextMenuIcon =
  | 'edit'
  | 'calendar'
  | 'users'
  | 'user'
  | 'star'
  | 'bell'
  | 'clock'
  | 'ban'
  | 'undo'
  | 'check'
  | 'trash';

export interface TodoContextMenuItem {
  id: string;
  icon: TodoContextMenuIcon;
  text: string;
  tooltip: string;
  danger?: boolean;
  onClick: () => Promise<void> | void;
}

export interface TodoContextMenuState {
  pageX: number;
  pageY: number;
  items: TodoContextMenuItem[];
}

export interface TodoQuickUpdatePopoverState {
  todoId: string;
  defaultDate: string;
  clientX: number;
  clientY: number;
  onSave: (todoId: string) => Promise<void> | void;
}

export interface TodoQuadrantOverlayState {
  qKey: string;
  color: string;
  actionTitle: string;
  count: number;
  cards: TodoCardData[];
  callbacks: TodoCardCallbacks;
  onCreateInQuadrant: (qKey: string) => void;
}

export interface TodosOverlaysBridgeApi {
  openContextMenu: (state: TodoContextMenuState) => void;
  closeContextMenu: () => void;
  openQuickUpdate: (state: TodoQuickUpdatePopoverState) => void;
  closeQuickUpdate: () => void;
  openQuadrantOverlay: (state: TodoQuadrantOverlayState) => void;
  closeQuadrantOverlay: () => void;
}

export type ChatPanelMode = 'onboarding' | 'active';

export interface ChatPanelState {
  mode: ChatPanelMode;
  convTitle: string;
  currentConversationId: string;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  leftWidth: number;
  rightWidth: number;
  historySearchQuery: string;
}

export interface ChatHistoryItemSnapshot {
  id: string;
  title: string;
  formattedDate: string;
  isActive: boolean;
}

export interface ChatAttachmentChip {
  kind: 'note' | 'task' | 'event';
  id: string;
  title: string;
  suggested?: boolean;
}

export interface ChatAutocompleteItem {
  title: string;
  date?: string;
}

export interface ChatAutocompleteState {
  open: boolean;
  items: ChatAutocompleteItem[];
  activeIndex: number;
}

export interface ChatQuestionItem {
  id?: string;
  text: string;
  options?: string[];
  allowCustom?: boolean;
  placeholder?: string;
}

export interface ChatQuestionsPopupState {
  open: boolean;
  msgIdx: number;
  actIdx: number;
  questions: ChatQuestionItem[];
  answers: string[];
}

export interface ChatMessageSnapshot {
  idx: number;
  role: 'user' | 'assistant';
  senderName: string;
  bodyHtml: string;
  date: string;
}

export interface ChatMessagesState {
  empty: boolean;
  items: ChatMessageSnapshot[];
  isThinking: boolean;
  thinkingMessage: string;
}

export interface ChatThinkingEffortOption {
  value: string;
  label: string;
}

export interface ChatThinkingControlsState {
  synced: boolean;
  supportsEffort: boolean;
  scopeKey: string;
  effortValue: string;
  options: ChatThinkingEffortOption[];
  isThinking: boolean;
}

export interface ChatPanelBridgeApi {
  syncPanel: (next: ChatPanelState) => void;
  setConvTitle?: (convTitle: string) => void;
  setHistorySearchQuery: (query: string) => void;
  toggleAgentGuide?: () => void;
  syncHistoryList?: (items: ChatHistoryItemSnapshot[]) => void;
  syncAttachments?: (chips: ChatAttachmentChip[]) => void;
  syncAutocomplete?: (next: ChatAutocompleteState) => void;
  syncQuestionsPopup?: (next: ChatQuestionsPopupState) => void;
  syncMessages?: (next: ChatMessagesState) => void;
  syncThinkingControls?: (next: ChatThinkingControlsState) => void;
}

export type NoteEditorHost = 'overlay' | 'daily-review-step3' | 'daily-review-step5';

export type NoteEditorAiActionState = 'idle' | 'analyzing' | 'summarizing' | 'refactoring';

export interface NoteEditorAiControlsState {
  synced: boolean;
  actionState: NoteEditorAiActionState;
  llmEnabled: boolean;
  showAnalyze?: boolean;
  showRefactor?: boolean;
  showSummary?: boolean;
}

export interface NestedNoteTag {
  label: string;
  bg: string;
  text: string;
}

export interface NestedNoteState {
  visible: boolean;
  loading: boolean;
  path: string | null;
  title: string;
  date?: string;
  tags: NestedNoteTag[];
  bodyHtml: string;
  error?: string;
}

export interface NoteImageStripItem {
  src: string;
  id: string | null;
  assetPath: string | null;
  tagHtml: string;
}

export interface NoteEditorBridgeApi {
  setHost: (host: NoteEditorHost) => void;
  getHost: () => NoteEditorHost;
  syncAiControls?: (next: NoteEditorAiControlsState) => void;
  syncNestedNote?: (next: NestedNoteState) => void;
  syncImageStrip?: (items: NoteImageStripItem[]) => void;
  /** Renders pending state now, so that classic code can focus or measure right after a change. */
  flush?: () => void;
}

export interface AttachContextBridgePayload {
  tab?: 'notes' | 'tasks' | 'events' | 'decisions';
  searchQuery?: string;
  attachedNotes?: string[];
  attachedTasks?: string[];
  attachedEvents?: string[];
  notes?: RetroNoteEntry[];
  tasks?: RetroTodoEntry[];
  events?: RetroPlannerEvent[];
}

export interface AttachContextBridgeApi {
  open: (payload?: AttachContextBridgePayload) => void;
  update: (partial: AttachContextBridgePayload) => void;
  close: () => void;
}

export interface NoteInspectorAssocNoteItem {
  id: string;
  title: string;
  path: string;
}

export interface NoteInspectorBlocAssocEventItem {
  id: string;
  headerText: string;
  associatedNotes: NoteInspectorAssocNoteItem[];
}

export interface NoteInspectorNoteLinkItem {
  title: string;
  path: string;
  date: string;
}

export interface NoteInspectorOutgoingMentionItem {
  title: string;
  path: string | null;
}

export interface NoteInspectorUnlinkedMentionItem {
  title: string;
  path: string;
  snippet: string;
}

export interface NoteInspectorDecisionItem {
  text: string;
  notePath: string;
  noteTitle: string;
  date: string;
  status: string;
}

export interface NoteInspectorAiTodoProposalItem {
  idx: number;
  title: string;
  priority: string;
  state: string;
  assignee: string;
}

export interface NoteInspectorLinkedTodoItem {
  id: string;
  title: string;
  priority: string;
  owner: string;
}

export interface NoteInspectorCollabGroup {
  name: string;
  tasks: Array<{
    id: string;
    title: string;
    priority: string;
  }>;
}

export interface NoteInspectorKnownCollab {
  name: string;
  bg: string;
  text: string;
}

export type NoteInspectorTabId = 'A' | 'B' | 'C';

export interface NoteInspectorState {
  synced: boolean;
  visible: boolean;
  collapsed: boolean;
  tabsVisible?: boolean;
  currentNoteId: string;
  activeTab: NoteInspectorTabId;
  aiEnabled: boolean;
  blocAssocStatus: 'loading' | 'empty' | 'ready';
  blocAssocEvents: NoteInspectorBlocAssocEventItem[];
  backlinks: NoteInspectorNoteLinkItem[];
  outgoingMentions: NoteInspectorOutgoingMentionItem[];
  unlinkedMentions: NoteInspectorUnlinkedMentionItem[];
  pastSeriesNotes: NoteInspectorNoteLinkItem[];
  similarNotes: NoteInspectorNoteLinkItem[];
  showDecisionPicker: boolean;
  decisionPickerQuery: string;
  decisionOptions: NoteInspectorDecisionItem[];
  isDecisionMetadataLoading: boolean;
  activeDecisions: NoteInspectorDecisionItem[];
  supersededDecisions: NoteInspectorDecisionItem[];
  aiTodoSuggestions: NoteInspectorAiTodoProposalItem[];
  linkedTodos: NoteInspectorLinkedTodoItem[];
  collaboratorGroups: NoteInspectorCollabGroup[];
  knownCollaborators: NoteInspectorKnownCollab[];
}

export interface NoteInspectorBridgeApi {
  syncState: (next: NoteInspectorState) => void;
}

export type PlannerScopeChoice = 'only' | 'following' | 'all';

export interface PlannerProgressPayload {
  title: string;
  message: string;
}

export interface PlannerProgressUpdatePayload {
  message?: string;
  detail?: string;
  percentage?: number;
}

export interface PlannerDeleteConfirmResult {
  confirmed: boolean;
  deleteBlocNote: boolean;
}

export type PlannerAutoBalanceScope = 'today' | 'next3days' | 'week';
export type PlannerAutoBalanceLimit = 'top3' | 'top5' | 'q1q2' | 'all' | 'custom';

export interface PlannerAutoBalanceCandidateItem {
  id: string;
  title: string;
  quadrant: string;
  quadColor: string;
  durationMins: number;
}

export interface PlannerAutoBalanceAssignment {
  todoId: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface PlannerAutoBalanceOpenPayload {
  todayStr: string;
  todayHasRemainingHours: boolean;
  initialScope: PlannerAutoBalanceScope;
  initialLimit: PlannerAutoBalanceLimit;
  initialBufferEnabled: boolean;
  initialSelectedIds: string[];
  candidates: PlannerAutoBalanceCandidateItem[];
  simulate: (params: {
    scope: PlannerAutoBalanceScope;
    selectedIds: string[];
    meetingBufferEnabled: boolean;
  }) => PlannerAutoBalanceAssignment[];
  onApply: (params: {
    scope: PlannerAutoBalanceScope;
    selectedIds: string[];
    meetingBufferEnabled: boolean;
  }) => Promise<void> | void;
}

export interface PlannerMoreDropdownPayload {
  top: number;
  left: number;
  anchorId?: string;
}

export interface PlannerContinueWorkSaveValues {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  linkSameNote: boolean;
}

export interface PlannerContinueWorkPayload {
  initialTitle: string;
  initialDate: string;
  initialStartTime: string;
  initialEndTime: string;
  hasSourceNote: boolean;
  zIndex?: number;
  onSave: (values: PlannerContinueWorkSaveValues) => Promise<boolean | void> | boolean | void;
}

export interface PlannerSeriesTemplateOption {
  id: string;
  name: string;
  icon?: string;
}

export interface PlannerSeriesWeekdayOption {
  day: number;
  key: string;
  fallback: string;
  fullKey: string;
  fallbackFull: string;
  selected: boolean;
}

export interface PlannerSeriesSessionItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  isPast: boolean;
  hasNote: boolean;
  duration: number;
  isScheduleDrifted: boolean;
  isDurationDrifted: boolean;
  isTagsDrifted: boolean;
  isCollabDrifted: boolean;
  tags: string[];
}

export interface PlannerSeriesSaveValues {
  title: string;
  type: string;
  startTime: string;
  endTime: string;
  noEndDate: boolean;
  untilDate: string | null;
  noteTemplateId: string;
  interval: number;
  unit: string;
  workdaysOnly: boolean;
  weekdays: number[];
  monthlyType: string;
  monthlyDay: number;
  monthlyWorkdayNth: number;
  monthlyWeekdayNth: number;
  monthlyWeekday: number;
  globalScope: string;
  scopeTitle: string;
  scopeSchedule: string;
  scopeTags: string;
  scopeCollab: string;
  scopeTemplate: string;
  selectedEventIds: string[];
  groupTags: string[];
  majorTags: string[];
  topicTags: string[];
  collaboratorIds: string[];
}

export interface PlannerSeriesRuleDraft {
  interval: number;
  unit: string;
  workdaysOnly: boolean;
  weekdays: number[];
  monthlyType: string;
  monthlyDay: number;
  monthlyNth: number;
  monthlyWeekday: number;
}

export interface PlannerSeriesModalPayload {
  recurrenceId: string;
  ruleSummaryText: string;
  baseTitle: string;
  baseType: string;
  baseStartTime: string;
  baseEndTime: string;
  baseDuration: number;
  isCustomDur: boolean;
  baseInterval: number;
  baseUnit: string;
  baseUntil: string;
  workdaysOnly: boolean;
  weekdays: PlannerSeriesWeekdayOption[];
  monthlyType: string;
  monthlyDay: number;
  monthlyNth: string;
  monthlyWeekday: number;
  baseTemplateId: string;
  availableTemplates: PlannerSeriesTemplateOption[];
  sessions: PlannerSeriesSessionItem[];
  firstUpcomingIndex: number;
  baseGroupTags?: string[];
  baseMajorTags?: string[];
  baseTopicTags?: string[];
  baseCollabIds?: string[];
  onMount?: (overlayEl: HTMLElement) => (() => void) | void;
  onMountTagWidgets?: (callbacks: {
    onGroupTagsChange: (tags: string[]) => void;
    onMajorTagsChange: (tags: string[]) => void;
    onTopicTagsChange: (tags: string[]) => void;
    onCollaboratorIdsChange: (ids: string[]) => void;
  }) => (() => void) | void;
  onComputeRuleSummary?: (draft: PlannerSeriesRuleDraft) => string;
  onSave?: (values: PlannerSeriesSaveValues) => Promise<void> | void;
}

export interface PlannerRecurrenceDraft {
  enabled: boolean;
  interval: number;
  unit: 'day' | 'week' | 'month' | 'year';
  workdaysOnly: boolean;
  weekdays: number[];
  monthlyType: 'day_of_month' | 'nth_workday' | 'nth_weekday';
  monthlyDay: number;
  monthlyWorkdayNth: number;
  monthlyWeekdayNth: number;
  monthlyWeekday: number;
  until: string;
  noEnd: boolean;
}

export interface PlannerEventFormValues {
  eventId: string;
  type: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  endDate: string;
  createPrep: boolean;
  context: string;
  prepForEventId: string;
  todoId: string;
  noteId: string;
  linkedNoteIds: string[];
  linkedTodoIds: string[];
  recurrence: PlannerRecurrenceDraft;
  collaboratorIds: string[];
  groupTags: string[];
  majorTags: string[];
  topicTags: string[];
}

export interface PlannerEventCallOption {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface PlannerEventNoteOption {
  id: string;
  title: string;
  date: string;
  path: string;
  ownerEventId?: string;
  ownerEventTitle?: string;
  ownerEventDate?: string;
  groupTags: string[];
  majorTags: string[];
  topicTags: string[];
}

export interface PlannerEventTodoOption {
  id: string;
  title: string;
  priority: string;
  originalPriority?: string;
  quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  isHighPriority: boolean;
  isDone: boolean;
  isWip: boolean;
  groupTags: string[];
  majorTags: string[];
  topicTags: string[];
}

export interface PlannerEventPrepSessionItem {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface PlannerWorkstreamChipInfo {
  name: string;
  isSelectionGroupMatch: boolean;
  tooltip: string;
}

export interface PlannerEventModalPayload {
  eventId: string;
  isEdit: boolean;
  isDraft: boolean;
  isProposal: boolean;
  proposalSource?: string;
  recurrenceId?: string;
  hasRecurrenceParent?: boolean;
  openRecurrenceOnMount?: boolean;
  zIndex?: number;
  defaultDuration?: number;
  initialValues: PlannerEventFormValues;
  defaultUntil: string;
  callOptions: PlannerEventCallOption[];
  noteOptions: PlannerEventNoteOption[];
  openTodoOptions: PlannerEventTodoOption[];
  allTodoOptions: PlannerEventTodoOption[];
  prepSessions: PlannerEventPrepSessionItem[];
  knownWorkstreams?: string[];
  onDetectWorkstreams?: (values: PlannerEventFormValues) => PlannerWorkstreamChipInfo[];
  onAssignWorkstream?: (
    wsName: string,
    values: PlannerEventFormValues,
  ) => Promise<Partial<PlannerEventFormValues> | void> | Partial<PlannerEventFormValues> | void;
  onRemoveWorkstream?: (
    wsName: string,
    values: PlannerEventFormValues,
  ) => Promise<Partial<PlannerEventFormValues> | void> | Partial<PlannerEventFormValues> | void;
  onGetSuggestions?: (
    date: string,
    startTime: string,
    durationMins: number,
    eventId: string,
  ) => Array<{ time: string; booked: boolean }>;
  onOpenSeries?: (recurrenceId: string, eventId: string) => void;
  onConfirmNoteTransfer?: (note: PlannerEventNoteOption) => Promise<boolean> | boolean;
  onOpenOrCreateNote?: (
    noteId: string,
    values: PlannerEventFormValues,
  ) => Promise<PlannerEventNoteOption | void> | PlannerEventNoteOption | void;
  onConfirmCreateNoteNow?: () => Promise<boolean> | boolean;
  onOpenNoteOverlay?: (notePath: string) => void;
  onOpenTodoOverlay?: (todoId: string) => void;
  onCreatePrepSession?: (eventId: string) => PlannerEventPrepSessionItem[] | void;
  onRemovePrepSession?: (
    eventId: string,
  ) => Promise<PlannerEventPrepSessionItem[] | void> | PlannerEventPrepSessionItem[] | void;
  onMountTagWidgets?: (
    overlayEl: HTMLElement,
    initialValues: PlannerEventFormValues,
    callbacks: {
      onGroupTagsChange: (tags: string[]) => void;
      onMajorTagsChange: (tags: string[]) => void;
      onTopicTagsChange: (tags: string[]) => void;
      onCollaboratorIdsChange: (ids: string[]) => void;
    },
  ) => (() => void) | void;
  onSyncNoteTagsToWidgets?: (note: PlannerEventNoteOption, currentValues: PlannerEventFormValues) => void;
  onSyncTodoTagsToWidgets?: (todo: PlannerEventTodoOption, currentValues: PlannerEventFormValues) => void;
  onChangePreview?: (values: PlannerEventFormValues) => void;
  onSave: (values: PlannerEventFormValues) => Promise<boolean | void> | boolean | void;
  onCancel?: () => Promise<void> | void;
  onBackdropClick?: (values: PlannerEventFormValues) => Promise<boolean | 'save' | void> | boolean | 'save' | void;
  onDelete?: () => Promise<boolean | void> | boolean | void;
  onCleanup?: (overlayEl: HTMLElement | null) => void;
}

export interface PlannerDialogsBridgeApi {
  showProgress: (payload: PlannerProgressPayload) => void;
  updateProgress: (payload: PlannerProgressUpdatePayload) => void;
  hideProgress: () => void;
  openScopePrompt: (opts: {
    title: string;
    message: string;
    isDelete?: boolean;
  }) => Promise<PlannerScopeChoice | null>;
  openDeleteConfirm: (opts: {
    message: string;
    noteTitle?: string;
  }) => Promise<PlannerDeleteConfirmResult>;
  openShortcuts: () => void;
  closeShortcuts: () => void;
  openAutoBalance: (payload: PlannerAutoBalanceOpenPayload) => void;
  closeAutoBalance: () => void;
  toggleMoreDropdown: (payload: PlannerMoreDropdownPayload) => void;
  closeMoreDropdown: () => void;
  openContinueWork: (payload: PlannerContinueWorkPayload) => void;
  closeContinueWork: () => void;
  openSeriesModal: (payload: PlannerSeriesModalPayload) => void;
  closeSeriesModal: () => void;
  openEventModal: (payload: PlannerEventModalPayload) => void;
  closeEventModal: () => void;
  openRecurrencePopover?: () => void;
}

export type PlannerContextMenuIcon =
  | 'video'
  | 'note'
  | 'sparkle'
  | 'todo'
  | 'clock'
  | 'trash'
  | 'plus'
  | 'copy'
  | 'repeat'
  | 'edit'
  | 'call'
  | 'work'
  | 'ooo'
  | 'custom'
  | 'none';

export interface PlannerContextMenuActionItem {
  kind: 'action';
  id: string;
  label: string;
  tooltip: string;
  icon?: PlannerContextMenuIcon;
  variant?: 'default' | 'danger' | 'video';
  shortcut?: string;
  onSelect: () => void | Promise<void>;
}

export interface PlannerContextMenuDurationRowItem {
  kind: 'duration-row';
  id: string;
  title: string;
  durations: number[];
  tooltipTemplate?: string;
  onSelectDuration: (minutes: number) => void;
}

export interface PlannerContextMenuSeparatorItem {
  kind: 'separator';
  id: string;
}

export type PlannerContextMenuItem =
  | PlannerContextMenuActionItem
  | PlannerContextMenuDurationRowItem
  | PlannerContextMenuSeparatorItem;

export interface PlannerContextMenuPayload {
  anchorX: number;
  anchorY: number;
  enableArrowNav?: boolean;
  items: PlannerContextMenuItem[];
}

export interface PlannerContextMenuBridgeApi {
  open: (payload: PlannerContextMenuPayload) => void;
  close: () => void;
}

export interface InlineCorrectionMenuPayload {
  cardIdx: number;
  annotation?: string;
  top: number;
  left: number;
}

export interface InlineCorrectionMenuBridgeApi {
  open: (payload: InlineCorrectionMenuPayload) => void;
  close: () => void;
}

declare global {
  interface Window {
    StateBus?: StateBusApi;
    t?: (key: string, vars?: Record<string, string | number> | string) => string;
    word?: (nounKey: string, count: number) => string;
    getAppLanguage?: () => string;
    getAppLocale?: (lang?: string) => string;
    AppBridge?: {
      isElectron?: boolean;
      isMac?: boolean;
      isWin?: boolean;
      isLinux?: boolean;
      windowControls?: {
        minimize?: () => void;
        maximize?: () => void;
        unmaximize?: () => void;
        hide?: () => void;
        toggleMaximize?: () => void;
        close?: () => void | Promise<boolean>;
        isMaximized?: () => Promise<boolean>;
        onMaximizeChange?: (cb: (isMax: boolean) => void) => (() => void) | void;
        onFullscreenChange?: (cb: (isFullscreen: boolean) => void) => (() => void) | void;
        getSystemAccentColor?: () => Promise<string | null>;
        onSystemAccentColorChanged?: (cb: (color: string) => void) => (() => void) | void;
        setProgressBar?: (progress: number, options?: unknown) => void;
      };
      notifications?: {
        show: (title: string, opts?: { body?: string }) => void;
      };
    };
    OmnibarController?: {
      open: (initialType?: string) => void;
      close: () => void;
      toggle: () => void;
      setType?: (typeId: string) => void;
      toggleTypeMenu?: (forceState?: boolean) => void;
      selectResultIndex?: (index: number) => void;
      handleInputEvent?: (value: string) => void;
      handleInputKeyDown?: (e: KeyboardEvent) => void;
      updateParamIndicator?: () => void;
      onSectionClick?: (index: number) => void;
      submitSegmented?: () => unknown;
      onSectionKeyDown?: (e: KeyboardEvent, sectionIndex: number) => void;
      onFreeTextInput?: (value: string) => void;
      selectComboOption?: (sectionIndex: number, value: string) => void;
      setDateTimeDate?: (dateStr: string) => void;
      setDateTimeTime?: (timeStr: string) => void;
      changeCalMonth?: (delta: number) => void;
    };
    PwaManager?: {
      promptInstall: () => void;
      updateInstallUI?: () => void;
    };
    switchTab?: (tab: string) => Promise<void> | void;
    switchPrefsTab?: (tabId: PrefsTabId) => void;
    toggleFloatingChat?: () => void;
    minimizeFloatingChat?: () => void;
    toggleMaximizeFloatingChat?: () => void;
    AIChatController?: {
      showAgentGuide?: () => void;
      popoutToWindow?: () => void;
      newConversation?: () => void;
      handleHistorySearch?: (e: { target: { value: string } }) => void;
      toggleLeftSidebar?: (e?: { stopPropagation?: () => void }) => void;
      toggleRightSidebar?: (e?: { stopPropagation?: () => void }) => void;
      selectConversation?: (id: string) => void;
      deleteConversation?: (id: string) => void;
      promptRenameConversation?: (id: string) => void;
      toggleAttachNote?: (path: string, e?: unknown) => void;
      toggleAttachTask?: (id: string, e?: unknown) => void;
      toggleAttachEvent?: (id: string, e?: unknown) => void;
      clearChat?: () => void;
      handleContextSelectChange?: (selectEl: HTMLSelectElement) => void;
      handleInput?: (e: React.InputEvent<HTMLTextAreaElement>) => void;
      handleKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
      closeAutocomplete?: () => void;
      selectAutocompleteItemIdx?: (idx: number) => void;
      closeQuestionsPopup?: () => void;
      submitQuestions?: (msgIdx: number, actIdx: number) => Promise<void> | void;
      copyMessageText?: (btn: HTMLElement | null, idx: number) => Promise<boolean | void> | void;
      openNoteFromChat?: (pathOrId: string, title?: string) => void;
      openTodoFromChat?: (todoId: string) => void;
      openDecisionFromChat?: (decisionText: string) => void;
      submitMessage?: () => void;
      stopCurrentRequest?: () => void;
      triggerQuickCommand?: (cmd: string) => void;
    };
    setPromptThinkingEffort?: (scope: string, value: string) => void;
    startDailyReview?: (dateStr?: string, step?: number) => void;
    startDailyReviewForSelectedDate?: () => void;
    confirmQuitDailyReview?: () => void;
    switchStep5Tab?: (tab: 'note' | 'list' | 'workstreams' | string) => void;
    navigateDailyReviewStep?: (dir: number) => void;
    DailyReviewController?: {
      startGuidedTour?: () => void;
      handleRegenerateClick?: () => void;
      hideRegeneratePopover?: () => void;
      submitRegenerateWithContext?: () => Promise<void> | void;
      toggleSuggestWorkstreams?: (enabled: boolean) => void;
      markCurrentNoteAsReviewed?: () => void;
      cancelRoutedTodoCreation?: () => void;
      forgetRoutedStash?: (modalId: string) => void;
      startBatchPerfectNotes?: () => Promise<void> | void;
      cancelBatchPerfectNotes?: () => void;
      toggleStep3EditorPane?: (forceVisible?: boolean | null) => void;
      switchIntegratedTab?: (tab: 'A' | 'B' | 'C' | 'original' | 'scratchpad' | string) => void;
      switchToRawEditor?: () => void;
      formatProposal?: (cmd: string) => void;
      toggleIntegratedFeedbackDrawer?: (open?: boolean) => void;
      copyIntegratedProposal?: () => void;
      keepOriginalNote?: () => void;
      applyIntegratedProposal?: () => void;
      generateIntegratedOptionC?: () => void;
      cancelAISummaryGeneration?: () => void;
      openWorkstreamDossier?: (wsName: string) => void;
      openStandaloneNoteReader?: (notePath: string) => Promise<void> | void;
      insertNoteIntoSummary?: (notePath: string) => Promise<void> | void;
      discardStashItem?: (id: string) => Promise<void> | void;
      routeStashToTodo?: (id: string, text: string) => void;
      routeStashToNote?: (id: string, text: string) => void;
      routeStashToBloc?: (id: string, text: string) => void;
      createTodoForWorkstream?: (topicName: string) => void;
      planEventForWorkstream?: (topicName: string) => void;
      openCreateWorkstreamFromSuggestion?: (index: number) => void;
      createTodoFromSuggestion?: (index: number) => Promise<void> | void;
      planTimeFromSuggestion?: (index: number) => Promise<void> | void;
      openPlanEventFromSuggestion?: (eventId: string, todoId: string, index: number) => void;
      selectNoteForReview?: (path: string) => Promise<void> | void;
      toggleNoteReviewed?: (path: string, reviewed: boolean) => Promise<void> | void;
      toggleBlockIgnored?: (eventId: string) => void;
      openBlockAssociationModal?: (eventId: string) => void;
      associateNoteToBlock?: (eventId: string, noteId: string) => Promise<void> | void;
      openAssociatedBlockNote?: (eventId: string) => Promise<void> | void;
    };
    startTutorial?: () => void;
    openCloudSyncModalOrPrefs?: () => void;
    handleLogOffUI?: () => void;
    showRetroHoverCard?: () => void;
    hideRetroHoverCard?: () => void;
    updateRetroFlashAndHoverState?: () => void;
    updateCloudSyncStatusUI?: () => void;
    setNotesViewMode?: (mode: 'map' | 'reader') => void;
    scrollToTodayNotes?: () => void;
    toggleSearchOption?: (opt: 'content' | 'case' | 'regex') => void;
    toggleFilterBar?: () => void;
    setFilter?: (type: string, value: string) => Promise<void> | void;
    clearFilter?: () => Promise<void> | void;
    getFilterBarSnapshot?: () => FilterBarSnapshot;
    setLaneAxis?: (axis: string) => void;
    setWeekSubGrouping?: (val: string) => void;
    updateSubRowVisibility?: () => void;
    renderNotesWorkstreamBar?: () => void;
    renderNotesBreadcrumbBar?: () => void;
    renderBoard?: () => Promise<void> | void;
    renderPlanner?: () => void;
    renderTeamPanel?: () => void;
    setPlannerViewMode?: (mode: 'today' | '3days' | '5days' | 'week' | string) => void;
    togglePlannerProposalsView?: () => void;
    navigatePlannerWeek?: (daysOffset: number) => void;
    togglePlannerMoreDropdown?: (event: { stopPropagation: () => void; currentTarget: HTMLElement | null }) => void;
    togglePlannerRightSidebar?: () => void;
    setPlannerPaneTab?: (tab: 'unassigned' | 'notdone' | 'details') => void;
    triggerPlannerAutoBalance?: () => Promise<void> | void;
    _plannerOnSideSearchInput?: (val: string) => void;
    _plannerSetSidePriority?: (prio: string) => void;
    handlePlannerTodoDragStart?: (event: unknown, todoId: string, todoTitle: string) => void;
    quickScheduleTodo?: (todoId: string, todoTitle: string) => void;
    openPlanSyncModalForTodo?: (todoId: string) => void;
    showTodoCardContextMenu?: (event: unknown, todoId: string) => boolean | void;
    editPlannerEvent?: (eventId: string) => void;
    schedulePrepForCall?: (eventId: string) => void;
    selectPlannerEventAndFocus?: (eventId: string) => void;
    openContinueWorkModal?: (eventId: string) => void;
    openPlannerSeriesModal?: (recurrenceId: string, initialEventId?: string | null) => void;
    openCreateWorkstreamModal?: (initialData?: Record<string, unknown>) => void;
    closePlannerSeriesModal?: () => void;
    savePlannerSeriesFromModal?: (recurrenceId: string, values?: PlannerSeriesSaveValues) => Promise<void> | void;
    deletePlannerSeries?: (recurrenceId: string) => Promise<void> | void;
    _plannerSeriesSyncDuration?: () => void;
    _plannerSeriesSyncEndFromDuration?: () => void;
    _plannerSeriesSyncDurationFromEnd?: () => void;
    _updatePlannerSeriesRuleBadge?: () => void;
    _togglePlannerRecurrenceUnit?: (unit: string, prefix?: string) => void;
    _togglePlannerWeekdayPill?: (btn: HTMLElement | null) => void;
    _togglePlannerMonthlyType?: (type: string, prefix?: string) => void;
    _togglePlannerSeriesNoEndDate?: (checked: boolean) => void;
    _setPlannerSeriesEndDatePreset?: (preset: string) => void;
    _applyPlannerSeriesGlobalScope?: (scopeValue: string) => void;
    _togglePlannerSeriesSessionSelection?: (selectAll: boolean) => void;
    _handlePlannerSeriesCardDblClick?: (eventId: string) => void;
    _handlePlannerSeriesNoteClick?: (event: unknown, eventId: string) => void;
    deletePlannerEvent?: (eventId: string) => Promise<void> | void;
    importPlannerICS?: () => void;
    exportPlannerWeekToICS?: () => void;
    showBreadcrumbDropdown?: (
      event: { stopPropagation: () => void; currentTarget: HTMLElement | null },
      levelType: 'group' | 'tag' | 'target',
    ) => void;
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
    DOMPurify?: {
      sanitize: (html: string) => string;
    };
    sanitizeHTML?: (html: string) => string;
    restoreNoteFromTrashUI?: (filename: string) => Promise<void>;
    permanentDeleteTrashUI?: (filename: string) => Promise<void>;
    emptyTrashFromUI?: ( ) => Promise<void>;
    openTrashBinModal?: () => Promise<void>;
    renderTrashBinList?: () => Promise<void>;
    manifest?: RetroNoteEntry[];
    todosManifest?: RetroTodoEntry[];
    plannerEvents?: RetroPlannerEvent[];
    settings?: SecretarySettings;
    selectedRetroDate?: Date;
    getRetroWeekBounds?: (baseDate: Date) => RetroWeekBounds;
    retroComputeTimeAllocation?: (events: RetroPlannerEvent[]) => RetroTimeAllocation;
    retroCategorizeEvent?: (event: RetroPlannerEvent) => 'deep' | 'sync' | 'call' | 'ooo' | 'admin';
    retroHoursBetween?: (start?: string, end?: string) => number;
    scanWeekHighlights?: (notes: RetroNoteEntry[]) => Promise<{ highlights: unknown[]; count: number }>;
    getRetroRuntimeSnapshot?: () => RetroRuntimeSnapshot;
    renderRetroPanel?: (options?: { isWeekNavigation?: boolean }) => Promise<void> | void;
    navigateRetroWeek?: (offset: number) => void;
    freezeRetroAction?: (
      year: string,
      week: string,
      startStr: string,
      endStr: string,
      sundayDateStr: string,
    ) => Promise<void>;
    startDailyReview?: (dateStr?: string, step?: number) => void;
    startDailyReviewForSelectedDate?: () => void;
    confirmQuitDailyReview?: () => void;
    switchStep5Tab?: (tab: 'note' | 'list' | 'workstreams' | string) => void;
    navigateDailyReviewStep?: (dir: number) => void;
    DailyReviewController?: {
      startGuidedTour?: () => void;
      handleRegenerateClick?: () => void;
      hideRegeneratePopover?: () => void;
      submitRegenerateWithContext?: () => Promise<void> | void;
      toggleSuggestWorkstreams?: (enabled: boolean) => void;
      markCurrentNoteAsReviewed?: () => void;
      cancelRoutedTodoCreation?: () => void;
      forgetRoutedStash?: (modalId: string) => void;
      startBatchPerfectNotes?: () => Promise<void> | void;
      cancelBatchPerfectNotes?: () => void;
      toggleStep3EditorPane?: (forceVisible?: boolean | null) => void;
      switchIntegratedTab?: (tab: 'A' | 'B' | 'C' | 'original' | 'scratchpad' | string) => void;
      switchToRawEditor?: () => void;
      formatProposal?: (cmd: string) => void;
      toggleIntegratedFeedbackDrawer?: (open?: boolean) => void;
      copyIntegratedProposal?: () => void;
      keepOriginalNote?: () => void;
      applyIntegratedProposal?: () => void;
      generateIntegratedOptionC?: () => void;
      cancelAISummaryGeneration?: () => void;
      openWorkstreamDossier?: (wsName: string) => void;
      openStandaloneNoteReader?: (notePath: string) => Promise<void> | void;
      insertNoteIntoSummary?: (notePath: string) => Promise<void> | void;
      discardStashItem?: (id: string) => Promise<void> | void;
      routeStashToTodo?: (id: string, text: string) => void;
      routeStashToNote?: (id: string, text: string) => void;
      routeStashToBloc?: (id: string, text: string) => void;
      createTodoForWorkstream?: (topicName: string) => void;
      planEventForWorkstream?: (topicName: string) => void;
      openCreateWorkstreamFromSuggestion?: (index: number) => void;
      createTodoFromSuggestion?: (index: number) => Promise<void> | void;
      planTimeFromSuggestion?: (index: number) => Promise<void> | void;
      openPlanEventFromSuggestion?: (eventId: string, todoId: string, index: number) => void;
      selectNoteForReview?: (path: string) => Promise<void> | void;
      toggleNoteReviewed?: (path: string, reviewed: boolean) => Promise<void> | void;
      toggleBlockIgnored?: (eventId: string) => void;
      openBlockAssociationModal?: (eventId: string) => void;
      associateNoteToBlock?: (eventId: string, noteId: string) => Promise<void> | void;
      openAssociatedBlockNote?: (eventId: string) => Promise<void> | void;
    };
    openTodoOverlay?: (id: string) => void;
    openNoteOverlay?: (path: string) => void;
    closeNoteOverlay?: (force?: boolean) => void;
    overlayBackdropClick?: (e: MouseEvent) => void;
    toggleMetadataCollapse?: () => void;
    enterOverlayEditMode?: () => void;
    deleteCurrentNote?: () => void;
    openNoteShareModal?: () => void;
    openNoteHistoryModal?: () => void;
    openNoteInNewWindow?: () => void;
    bindNoteEditorDomEvents?: () => void;
    /** js/app-overlay.js: the formats at the selection, or null if it is outside the editor. */
    getActiveFormats?: (editor: HTMLElement) => Partial<Record<NoteEditorFormatKey, boolean>> | null;
    _setupEditorToolbarFocusListeners?: () => void;
    openNestedNote?: (path: string) => Promise<void> | void;
    reloadNoteFromDisk?: () => void;
    dismissReloadBanner?: () => void;
    ConflictResolverController?: {
      onConflictDetected?: (conflict: unknown) => void;
      openModalForCurrentNote?: () => void;
      dismissBanner?: () => void;
      resolve?: (strategy: string) => Promise<void> | void;
    };
    RefactorModalController?: {
      cancelRefactor?: () => void;
      closeClarificationsModal?: () => void;
      skipClarifications?: () => void;
      submitClarifications?: () => void;
      popoutAuxiliaryWindow?: () => void;
      closeProposalsModal?: () => void;
      switchTab?: (tab: string) => void;
      formatProposal?: (cmd: string) => void;
      onFeedbackPresetSelected?: (val: string) => void;
      toggleFeedbackDrawer?: (open: boolean) => void;
      generateOptionC?: () => void;
      reperfectWithEdits?: () => void;
      copyCurrentProposal?: () => void;
      applyCurrentProposal?: () => void;
      confirmCreateTopicSplit?: (topicName: string, initialSummary?: string) => void;
      toggleAcceptTags?: (btn?: HTMLElement | null) => void;
      copyScratchpadBuffer?: () => void;
    };
    openModal?: (id: string) => void;
    closeModal?: (id: string) => void;
    // Preferences Panel global bridges & callbacks
    populatePrefs?: () => void;
    updateCloudSyncUI?: (statusObj?: unknown) => void;
    dismissAppVersionBanner?: () => void;
    copyWebAppUrl?: () => void;
    openLocalFolderFromLanding?: () => Promise<void> | void;
    resumeSavedFolder?: () => Promise<void> | void;
    selectPrefsAiProvider?: (providerId: string) => void;
    openAiProviderLink?: (providerId: string) => void;
    openCalendarProviderPortal?: (provider: 'outlook' | 'google' | 'apple' | string) => void;
    toggleCalendarFeedFromPrefs?: (feedId: string, enabled: boolean) => void;
    syncCalendarFeedFromPrefs?: (feedId: string) => void;
    removeCalendarFeedFromPrefs?: (feedId: string) => void;
    prefsThemeChanged?: (val: string) => void;
    prefsAccentChanged?: (val: string) => void;
    prefsLaneSortChanged?: (val: string) => void;
    prefsWeekCutoffChanged?: (val: number) => void;
    prefsWorkTimeChanged?: (values?: { start?: string; end?: string }) => void;
    prefsWorkingDaysChanged?: (days?: number[]) => void;
    prefsDefaultDurationChanged?: (minutes?: string | number) => void;
    switchCalendarSyncTab?: (tab: 'feeds' | 'folder' | 'agent' | string) => void;
    addCalendarFeedFromPrefs?: (feed: { name: string; url: string }) => Promise<boolean> | void;
    toggleCalendarGuidePrefs?: (isOpen?: boolean) => void;
    switchPrefsCalendarGuide?: (provider: 'outlook' | 'google' | 'apple' | string) => void;
    copyWatchedFolderPath?: () => void;
    copyLocalCalendarSyncCmd?: (command: string) => void;
    copyExternalAgentPrompt?: (prompt?: string) => void;
    CalendarSyncService?: {
      linkExternalAgentFolder?: () => void;
      resetWatchedFolderToDefault?: () => void;
      selectExternalAgentFile?: () => void;
      handleFileInputChange?: (event: unknown) => void;
      disconnectExternalAgentFolder?: () => void;
      placeSyncScriptInWatchedFolder?: () => void;
      downloadSyncScript?: () => void;
      runLocalSyncScript?: () => void;
      setPlatformOverride?: (platform: 'win' | 'mac' | string) => void;
    };
    handleLogOffUI?: () => void;
    openPassphraseRotateUI?: () => void;
    linkCloudSyncGoogleUI?: () => void;
    openLinkEmailModalUI?: () => void;
    openPasswordResetModalUI?: () => void;
    unlinkEmailAccountUI?: () => void;
    sendMagicLinkForCurrentAccountUI?: () => void;
    openDeleteUserConfirmModalUI?: () => void;
    prefsUsernameChanged?: (val: string) => void;
    prefsLanguageChanged?: (val: string) => void;
    prefsWorkingLanguageChanged?: (val: string) => void;
    prefsAiSettingChanged?: (values?: AiPrefsValues) => void;
    prefsAiProviderChanged?: (val: string) => void;
    scanLocalModelsFromUI?: (form: AiConnectionFormValues) => void;
    testLocalLLMConnection?: (form: AiConnectionFormValues) => void;
    copyAiJsonSchema?: (schema?: string) => void;
    runBulkAISummaries?: (options?: { weeks?: string | number }) => void;
    cancelBulkAISummaries?: () => void;
    rebuildAll?: () => void;
    startTutorial?: () => void;
    changeFolderFromPrefs?: () => void;
    clearSavedFolder?: () => void;
    changeStorageEngineUI?: (val: string) => void;
    triggerSyncNowUI?: () => void;
    copySyncCodeUI?: () => void;
    copyPassphraseUI?: () => void;
    toggleRememberPassphraseUI?: (checked: boolean) => void;
    reconcileMigrationBackupUI?: () => void;
    revertToFilesystemUI?: () => void;
    loadSettingsFromFolderUI?: () => void;
    savePrefs?: (values?: PrefsSaveValues) => Promise<void> | void;
    createNewNote?: () => Promise<void> | void;
    createNewTodo?: () => Promise<void> | void;
    updateNewTodoPinColor?: (priority: string) => void;
    deleteDecisionFromModal?: () => Promise<void> | void;
    saveDecisionFromModal?: () => Promise<void> | void;
    confirmExportDecisions?: () => void;
    onTemplatePickerLanguageChange?: (lang: string) => void;
    switchShareTab?: (tab: string) => void;
    copyFormattedShareText?: () => void;
    createManualSnapshotFromUI?: () => void;
    closeNoteImageLightbox?: () => void;
    /** The note as it was in the editor when the share dialog opened, unsaved changes included. */
    _currentShareNoteData?: { title: string; mainHTML: string };
    NoteFileExportEngine?: {
      downloadMarkdown?: (note?: { title?: string; mainHTML?: string }) => void;
      printToPdf?: () => void;
    };
    navigateCloudSyncStepBack?: () => void;
    openCustomFirebaseConfigFromIntent?: () => void;
    verifyAndApplyInviteCodeUI?: (form: { inviteCode: string }) => void;
    openCustomFirebaseSetupFromLanding?: () => void;
    toggleCustomFirebaseSetupUI?: () => void;
    copyFirebaseGeminiPrompt?: () => void;
    copyFirebaseSecurityRules?: () => void;
    resetCustomFirebaseConfigUI?: () => void;
    saveCustomFirebaseConfigAndProceed?: (form: { configJson: string }) => void;
    selectCloudSyncIntent?: (intent: string) => void;
    saveCloudSyncPromptDismissal?: () => void;
    submitCloudSyncSetup?: (form: {
      mode: string;
      email: string;
      accountPassword: string;
      passphrase: string;
      syncCode: string;
      customConfigJson: string;
      isRemembered: boolean;
      isNotShownAgain: boolean;
    }) => void;
    switchSyncSetupTab?: (tab: string) => void;
    submitCloudSyncGoogle?: (form: { passphrase: string; isRemembered: boolean }) => void;
    submitCloudSyncMagicLink?: (form: { email: string; passphrase: string }) => void;
    openPasswordResetFromSetupUI?: (email: string) => void;
    togglePassVisibility?: (inputId: string, btnEl?: HTMLElement | null) => void;
    regenerateSetupSyncCode?: () => void;
    copySetupSyncCode?: () => void;
    copySetupPassphrase?: (passphrase: string) => void;
    cancelSyncConflictModalUI?: () => void;
    selectConflictStrategyUI?: (strategy: string) => void;
    applySyncConflictResolutionUI?: (choice: { strategy: string; priority: string; skipDuplicates: boolean }) => void;
    submitPasswordResetUI?: (form: { email: string }) => void;
    submitLinkEmailUI?: (form: { email: string; password: string }) => void;
    submitCloudSyncUnlock?: (form: { passphrase: string; isRemembered?: boolean }) => void;
    cancelCloudSyncUnlock?: () => void;
    keepCloudBackupUI?: () => void;
    confirmDeleteCloudDataUI?: () => void;
    submitCloudSyncPasswordRotate?: (form: {
      currentPassphrase: string;
      newPassphrase: string;
      confirmedPassphrase: string;
      isNewKey?: boolean;
    }) => void;
    resolveCloudExitDialog?: (choice: string) => void;
    confirmLogOffWithLocalWipeUI?: () => void;
    confirmStandardSignOutUI?: () => void;
    confirmDeleteUserAndDataUI?: (form: { confirmation: string }) => void;
    zoomEditor?: (delta: number) => void;
    toggleFormatAaPopover?: (e?: unknown) => void;
    insertMd?: (type: string) => void;
    insertNoteLink?: (btn?: HTMLElement | null) => void;
    toggleInsertItemsPopover?: (e?: unknown) => void;
    toggleTodoPriority?: (priority?: string) => void;
    closeInsertItemsPopover?: () => void;
    toggleDecision?: () => void;
    showLinkTodoPicker?: (e?: unknown) => void;
    openNoteTemplatePicker?: () => void;
    generateNoteSummaryWithAI?: () => void;
    analyzeCurrentNoteWithLLM?: () => void;
    applyMetadataSummaryProposal?: (index: number) => void;
    rejectMetadataSummaryProposal?: (index: number) => void;
    refactorCurrentNoteWithLLM?: () => void;
    toggleAiFeatureEnabled?: () => Promise<void> | void;
    syncAiEditorButtonState?: () => void;
    updateLLMToolbarVisibility?: () => void;
    openNestedNote?: (path: string) => Promise<void> | void;
    popoutNestedNoteToWindow?: () => void;
    closeNestedNoteOverlay?: () => void;
    focusNoteImageFromStrip?: (item: NoteImageStripItem) => void;
    removeNoteImageFromStrip?: (item: NoteImageStripItem) => void;
    renderLatexInElement?: (el: HTMLElement) => void;
    toggleNoteInspectorCollapsed?: () => void;
    expandNoteInspectorFromDrag?: (event: unknown) => void;
    switchInspectorTab?: (tab: NoteInspectorTabId | string) => void;
    openInspectorLinkNotePicker?: (anchorEl: HTMLElement | null) => void;
    openInspectorBlocAssocPicker?: (anchorEl: HTMLElement | null, eventId: string) => void;
    removeInspectorBlocAssocNote?: (eventId: string, assocId: string) => Promise<void> | void;
    createNoteFromBacklink?: (title: string) => void;
    linkifyInspectorUnlinkedMention?: (notePath: string) => Promise<void> | void;
    toggleDecisionPicker?: () => void;
    updateDecisionPickerQuery?: (query: string) => void;
    linkDecisionAction?: (notePath: string, decisionText: string, actionType: 'replace' | 'reference' | string) => Promise<void> | void;
    completeInspectorLinkedTodo?: (todoId: string) => Promise<void> | void;
    updateInspectorAiSuggestionAssignee?: (idx: number, nextAssigneeId: string) => void;
    updateInspectorLinkedTodoOwner?: (todoId: string, nextOwnerId: string) => Promise<void> | void;
    convertToSyncCall?: (collaboratorName: string) => Promise<void> | void;
    openTodoOverlay?: (todoId: string) => void;
    populateCollaboratorPicker?: (
      pickerId: string,
      currentOwner: string,
      options?: {
        allowEmpty?: boolean;
        includeMe?: boolean;
        createOnType?: boolean;
        onChange?: (nextOwnerId: string) => void;
      },
    ) => void;
    _applyInspectorPaneWidth?: () => void;
    _initInspectorPaneResizeHandle?: () => void;
    initCardPreviews?: () => void;
    deleteTodoFromOverlay?: () => void;
    openTodoMergePanel?: () => void;
    closeTodoMergePanel?: () => void;
    filterTodoMergeCandidates?: (query: string) => void;
    confirmExecuteTodoMerge?: () => void;
    requestCloseTodoOverlay?: () => void;
    closeTodoOverlay?: () => void;
    saveTodoFromOverlay?: () => void;
    enableTodoModalTitleEdit?: () => void;
    finishTodoModalTitleEdit?: () => void;
    onTodoModalQuadrantChanged?: (quad: string) => void;
    openSingleTodoMatrixPicker?: () => void;
    closeSingleTodoMatrixPicker?: () => void;
    confirmSingleTodoMatrixPicker?: () => void;
    triggerTodoDatePicker?: () => void;
    onTodoDueDateChanged?: (val: string) => void;
    clearTodoDueDate?: () => void;
    openTodoStatusCombo?: () => void;
    closeTodoStatusCombo?: () => void;
    toggleTodoStatusCombo?: (event?: unknown) => void;
    selectTodoModalStatus?: (status: string) => void;
    setTodoModalStatus?: (status: string) => void;
    addTodoChecklistItemFromUI?: () => void;
    onTodoRecurrenceToggle?: (enabled: boolean) => void;
    onTodoDelegatedDateChanged?: (val: string) => void;
    addTodoDatedUpdateFromUI?: () => void;
    showTodoAssocNotesDropdown?: () => void;
    filterTodoAssocNotes?: () => void;
    showTodoDependsDropdown?: () => void;
    filterTodoDepends?: () => void;
    handleTodoDependsSearchKeydown?: (event?: unknown) => void;
    selectPlannerEvent?: (id: string) => void;
    isDailyReviewDateReviewed?: (dateStr: string) => boolean;
    getCoveringOooEvent?: (dateStr: string) => RetroPlannerEvent | null | undefined;
    getTodoQuadrant?: (todo: RetroTodoEntry) => string;
    isDailySummaryNote?: (note: RetroNoteEntry) => boolean;
    formatLocalDateValue?: (d: Date) => string;
    parseNoteHTML?: (raw: string) => { title?: string; mainHTML?: string; html?: string };
    _getDayCapacity?: (dateStr: string) => { availableMins: number };
    _lastRetroTimeStats?: {
      allocation: RetroTimeAllocation;
      stashEntriesWeek: number;
      focusRate: number;
      interruptionIndex: number;
    } | null;
    _lastScannedHighlights?: unknown[];
    _lastScannedVelocity?: RetroTodoEntry[];
    _lastScannedDebt?: RetroTodoEntry[];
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
    showLandingStep?: (step: 'welcome' | 'setup' | string) => void;
    changeLandingLanguage?: (langCode: string) => void;
    startDemoWorkspaceFromLanding?: () => Promise<void> | void;
    openManagedFirebaseSetupFromLanding?: () => void;
    getSupportedLanguages?: () => Array<{ code: string; label: string }>;
    updateLandingVersionBanner?: () => void;
    isLocalFolderOptionAvailable?: () => boolean;
    isSafariBrowser?: () => boolean;
    attachRichTextShortcutsAndToolbar?: (editorEl: HTMLElement) => void;
    renderBrowserCompatibilityOptions?: () => void;
    insertLinkedNoteWikiLink?: (note: RetroNoteEntry) => void;
    acceptInlineUncertainty?: (target: unknown) => void;
    revertInlineUncertainty?: (target: unknown) => void;
    applyInlineCorrectionFromMenu?: (index: number) => void;
    rejectInlineCorrectionFromMenu?: (index: number) => void;
    openPlanEventModal?: (prefill?: Record<string, unknown>) => void;
    openPlanEventModalById?: (eventId: string) => void;
    _startPlannerEventResize?: (e: unknown, eventId: string, edge: 'top' | 'bottom') => void;
    handlePlannerEmptyMouseDown?: (e: unknown, dateStr: string, slotStartMins: number) => void;
    _plannerSetRightPaneWidth?: (width: number) => void;
    _onPlannerWheelSwipe?: (
      e: WheelEvent,
      scrollMetrics?: { scrollLeft: number; scrollWidth: number; clientWidth: number },
    ) => void;
    handlePlannerDayColDragOver?: (e: unknown, dateStr?: string) => void;
    handlePlannerDayColDrop?: (e: unknown, dateStr: string) => void;
    handlePlannerEventDragStart?: (e: unknown, eventId: string) => void;
    showPlannerEmptyContextMenu?: (e: unknown, dateStr: string, startTime: string, endTime: string) => boolean | void;
    showPlannerEventContextMenu?: (e: unknown, eventId: string) => boolean | void;
    openPlanEventModalFromProposal?: (proposalId: string) => void;
    quickAcceptPlannerProposal?: (proposalId: string) => void;
    dismissPlannerProposal?: (proposalId: string) => void;
    duplicatePlannerEventById?: (eventId: string) => void;
    openPlannerLinkedNote?: (noteId: string) => void;
    deletePlannerEventWithDissolve?: (eventId: string) => void;
    closePlannerDynamicModal?: () => void;
    _activeUncertainSpan?: HTMLElement | null;
    marked?: MarkedApi;
    TurndownService?: TurndownServiceConstructor;
    turndownPluginGfm?: TurndownPluginGfmApi;
    turndownService?: TurndownServiceInstance;
    __SECRETARY_REACT_MOUNTED__?: boolean;
    __SECRETARY_APP_VERSION__?: string;
    __secretaryReactMountQueue?: Array<() => void>;
    __onSecretaryReactMounted?: (fn: () => void) => void;
    __secretaryEventBus?: typeof eventBus;
    /** The open React overlays that Escape closes, the topmost last. */
    __secretaryEscapeStack?: Array<{ isOnTop: () => boolean }>;
    selectAutocompleteItem?: (idx: number) => void;
    TutorialController?: {
      start?: () => void;
      stop?: () => void;
      skip?: () => void;
      next?: () => void;
      prev?: () => void;
      goToStep?: (index: number) => void | Promise<void>;
      scheduleIntroBlock?: () => void | Promise<void>;
      openIntroBlock?: () => void | Promise<void>;
    };
    SetupWizardController?: {
      open?: () => void;
      close?: () => void;
      skip?: () => void;
      next?: () => void;
      prev?: () => void;
      goToStep?: (index: number) => void;
      finish?: (startTour?: boolean) => void;
      updateField?: (field: string, value: unknown) => void;
      onLanguageChange?: (newLang: string) => void;
      onThemeChange?: (newTheme: string) => void;
      onAccentChange?: (newColor: string) => void;
      toggleWorkingDay?: (day: number) => void;
      toggleAi?: (enabled: boolean) => void;
      selectProvider?: (providerId: string) => void;
      openProviderLink?: (providerId: string) => void;
      testConnection?: () => void | Promise<void>;
      selectCalendarGuide?: (tabId: string) => void;
      openCalendarProviderPortal?: (providerId: string) => void;
      testCalendarFeed?: () => void | Promise<void>;
      openCloudSignIn?: () => void;
      downloadSyncScript?: () => void;
      placeSyncScriptInWatchedFolder?: () => void | Promise<void>;
      resetWatchedFolderToDefault?: () => void;
      setPlatformOverride?: (platform: string) => void;
      handleCustomFolderPathInput?: (val: string) => void;
      connectCorporateFolder?: () => void | Promise<void>;
      selectCorporateFile?: () => void;
      handleCorporateFileInput?: (event: unknown) => void | Promise<void>;
      disconnectCorporateFolder?: () => void;
      copyCorporateCmd?: () => void;
      copyAgentPrompt?: () => void;
    };
  }
}

export interface TutorialStepDescriptor {
  id: string;
  titleKey: string;
  textKey: string;
  selector: string | null;
  tab: string | null;
}

export interface TutorialOverlayState {
  isActive: boolean;
  currentStep: number;
  positionTick: number;
  steps: TutorialStepDescriptor[];
}

export interface SetupWizardProviderOption {
  id: string;
  name: string;
  tag: string;
  descKey: string;
  linkUrl: string;
  endpoint: string;
  model: string;
  apiKey: string;
  icon: string;
}

export interface SetupWizardCorporateCalendarState {
  watchedName: string;
  watchedType: 'notes' | 'custom' | string;
  watchedMode: string;
  watchedPath: string;
  isWin: boolean;
  localCmd: string;
  linkedDisplay: 'flex' | 'none';
  linkedText: string;
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
}

export interface SetupWizardFormState {
  username: string;
  language: string;
  theme: 'system' | 'light' | 'dark' | string;
  accent: string;
  workStartTime: string;
  workEndTime: string;
  workingDays: number[];
  defaultDuration: number;
  calendarFeedUrl: string;
  activeCalendarGuideTab: 'outlook' | 'google' | 'apple' | 'corporate' | 'agent' | string;
  aiEnabled: boolean;
  aiProvider: string;
  aiEndpoint: string;
  aiApiKey: string;
  aiModel: string;
}

export interface SetupWizardViewState {
  isOpen: boolean;
  currentStep: number;
  stepTransitionKey: number;
  isTestingConnection: boolean;
  testStatusMessage: string;
  testStatusType: 'success' | 'error' | 'testing' | '';
  isTestingCalendar: boolean;
  calendarTestMessage: string;
  calendarTestType: 'success' | 'error' | 'testing' | '';
  languageOptions: Array<{ code: string; name: string; flag: string }>;
  accentPresets: Array<{ color: string; name: string }>;
  providers: SetupWizardProviderOption[];
  corporateCalendar: SetupWizardCorporateCalendarState;
  externalAgentNotice: string;
  externalAgentPrompt: string;
  state: SetupWizardFormState;
}

export interface TutorialBridgeApi {
  syncTutorial: (nextState: TutorialOverlayState | null) => void;
  syncSetupWizard: (nextState: SetupWizardViewState | null) => void;
}

export interface NoteEditorProgressState {
  id: string;
  className: string;
  zIndex: number;
  title: string;
  message: string;
  percent: number;
}

export interface NoteWorkstreamChipItem {
  name: string;
  isAuto: boolean;
  tooltip: string;
}

export interface NoteWorkstreamEditorState {
  chips: NoteWorkstreamChipItem[];
  allWorkstreams: string[];
  onRemoveWorkstream: (ws: string) => void | Promise<void>;
  onAssignWorkstream: (ws: string) => void | Promise<void>;
  onClearAll: () => void | Promise<void>;
  onCreateWorkstream: () => void;
  onAutoMatchedBlockedToast: () => void;
}

export interface NoteMainBlockItem {
  id: string;
  startTime: string;
  endTime: string;
  title: string;
  isSeries: boolean;
}

export interface NoteAssociatedBlockItem {
  id: string;
  type: string;
  date: string;
  startTime: string;
  endTime: string;
  isSeries: boolean;
}

export interface NotePlannerBlocksState {
  ready: boolean;
  mainBlock: NoteMainBlockItem | null;
  associatedBlocks: NoteAssociatedBlockItem[];
  onOpenMainBlock: (id: string, isSeries: boolean) => void;
  onEditBlock: (id: string) => void;
  onJumpToPlanner: () => void;
  onUnlinkBlock: (id: string) => void;
  onScheduleBlock: () => void;
}

export interface TodoLinkPickerItem {
  id: string;
  title: string;
  priority: string;
  quadrant: string;
  isWip: boolean;
  isDone: boolean;
  rawTodo: unknown;
}

export interface TodoLinkPickerState {
  top: number;
  left: number;
  todos: TodoLinkPickerItem[];
  onSelectTodo: (rawTodo: unknown) => void;
  onClose: () => void;
}

export interface EditorTableToolbarState {
  top: number;
  left: number;
  onAddRowAbove: () => void;
  onAddRowBelow: () => void;
  onDeleteRow: () => void;
  onAddColLeft: () => void;
  onAddColRight: () => void;
  onDeleteCol: () => void;
  onDeleteTable: () => void | Promise<void>;
}

export interface EditorImageOverlayState {
  visible: boolean;
  overlayTop: number;
  overlayLeft: number;
  overlayWidth: number;
  overlayHeight: number;
  toolbarTop: number;
  toolbarLeft: number;
  widthPx: number;
  quality: string;
  hasCaption: boolean;
  isInline: boolean;
  onApplyWidth: (width: number) => void;
  onPresetPercent: (pct: number) => void;
  onToggleCaption: () => void;
  onToggleInline: () => void;
  onChangeQuality: (quality: string) => void | Promise<void>;
  onDelete: () => void;
  onCornerMouseDown: (corner: 'nw' | 'ne' | 'sw' | 'se', clientX: number, clientY: number) => void;
}

export interface NoteEditorOverlaysBridge {
  showProgress: (state: NoteEditorProgressState) => void;
  updateProgress: (message: string | undefined, percent: number | undefined) => void;
  hideProgress: (id?: string) => void;
  syncWorkstreamEditor: (state: NoteWorkstreamEditorState | null) => void;
  syncPlannerBlocks: (state: NotePlannerBlocksState | null) => void;
  openTodoLinkPicker: (state: TodoLinkPickerState) => void;
  closeTodoLinkPicker: () => void;
  isTodoLinkPickerOpen: () => boolean;
  showTableToolbar: (state: EditorTableToolbarState) => void;
  hideTableToolbar: () => void;
  showImageOverlay: (state: EditorImageOverlayState) => void;
  updateImageOverlay: (patch: Partial<EditorImageOverlayState>) => void;
  hideImageOverlay: () => void;
}

export interface TemplatePickerItem {
  id: string;
  name: string;
  description: string;
  headers: string[];
}

export interface TemplatePickerState {
  activeLang: string;
  templates: TemplatePickerItem[];
  onSelectTemplate: (templateId: string, lang: string, shouldMerge: boolean) => void;
}

export interface NoteHistorySnapshotItem {
  id: string;
  dateStr: string;
  localizedReason: string;
  size: number;
}

export interface NoteHistoryState {
  snapshots: NoteHistorySnapshotItem[];
  onRestore: (snapshotId: string) => void | Promise<void>;
}

export interface RecoveredNoteItem {
  rowId: string;
  id: string;
  path: string;
  title: string;
  date: string;
  sourceLabel: string;
  duplicateTooltip: string;
  finalized: boolean;
  assignedBlocTitle: string;
}

export interface RecoveredNotesModalState {
  items: RecoveredNoteItem[];
  hasAssignableBlocs: boolean;
  onPreview: (notePath: string) => void;
  onLinkBloc: (noteId: string, rowId: string) => void;
  onFinalize: (noteId: string, rowId: string) => void;
  onFinalizeAll: () => void;
}

export interface RecoveredBlocPickerItem {
  id: string;
  title: string;
  type: string;
  typeLabel: string;
  date: string;
  timeRange: string;
  isSameDate: boolean;
  hasNoteDate: boolean;
  hasLinked: boolean;
  linkedText: string;
}

export interface RecoveredBlocPickerState {
  noteId: string;
  noteTitle: string;
  noteDate: string;
  rowId: string;
  items: RecoveredBlocPickerItem[];
  onAssign: (noteId: string, eventId: string, rowId: string) => void;
}

export interface NoteEditorModalsBridge {
  syncTemplatePicker: (state: TemplatePickerState | null) => void;
  syncNoteHistory: (state: NoteHistoryState | null) => void;
  syncRecoveredNotes: (state: RecoveredNotesModalState | null) => void;
  syncRecoveredBlocPicker: (state: RecoveredBlocPickerState | null) => void;
}

export interface MarkedOptions {
  gfm?: boolean;
  breaks?: boolean;
}

export interface MarkedApi {
  parse: (src: string, options?: MarkedOptions) => string;
  setOptions?: (options: MarkedOptions) => void;
  defaults?: MarkedOptions;
}

export interface TurndownRule {
  filter: string | string[] | ((node: HTMLElement) => boolean);
  replacement: (content: string, node: HTMLElement, options?: unknown) => string;
}

export interface TurndownServiceInstance {
  use: (plugin: unknown) => TurndownServiceInstance;
  keep: (tags: string | string[]) => TurndownServiceInstance;
  addRule: (key: string, rule: TurndownRule) => TurndownServiceInstance;
  turndown: (input: string | HTMLElement) => string;
}

export interface TurndownServiceConstructor {
  new (options?: { headingStyle?: string; codeBlockStyle?: string; bulletListMarker?: string }): TurndownServiceInstance;
}

export interface TurndownPluginGfmApi {
  gfm?: unknown;
}

export {};
