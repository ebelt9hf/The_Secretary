import { bindLiveGlobals } from './liveGlobals';
import { prefsAiStoreBridge } from '../store/prefsStore';
import { startScreenRepository } from '../store/ui/startScreenRepository';
// Preferences screen: general, schedule, AI and calendar sync settings.
// Replaces legacy `js/app-prefs.js`.
import {
  getPasswordFieldInput,
  getPrefsPanelElement,
  patchPrefsForm,
  setActivePrefsTabStore,
  setCalendarGuideOpenStore,
  setCalendarGuideTabStore,
  setCalendarSyncTabStore,
  setExternalAgentPromptStore,
  syncCalendarFeedsStore,
} from '../store/prefsStore';
import type {
  AiPrefsValues,
  CalendarGuideTabId,
  CalendarSyncTabId,
  PrefsAiProviderItem,
  PrefsSaveValues,
  PrefsTabId,
} from '../types/secretary';

interface PrefsSettingsShape {
  ui?: {
    theme?: string;
    accent?: string;
    colors?: Record<string, string>;
    laneSort?: string;
    weekCutoffWeeks?: number | string;
    workStartTime?: string;
    workEndTime?: string;
    workingDays?: number[];
    defaultPlannerDuration?: number | string;
  };
  folder?: { last?: string | null; path?: string };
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
  username?: string;
  language?: string;
  workingLanguage?: string;
  storageEngine?: string;
  firstRunSetupDone?: boolean;
  [key: string]: unknown;
}

declare const settings: PrefsSettingsShape;
declare const activeTab: string;
declare let workStartTime: string;
declare let workEndTime: string;
declare let defaultPlannerDuration: number;
declare let laneSortMode: string;
declare let weekCutoffWeeks: number;
declare let plannerWorkingDays: number[];
declare const rootHandle: { name?: string; path?: string } | null | undefined;
declare const currentWorkspacePath: string | undefined;
declare const SetupWizardController: {
  providers?: PrefsAiProviderItem[];
  open: () => void;
} | undefined;
declare const StorageAPI: {
  hasSettings: (path: string) => Promise<boolean>;
  readSettings: (path: string) => Promise<Record<string, unknown>>;
  writeSettings: (s: unknown) => Promise<void>;
  setStorageEngine?: (engine: string) => void;
};
declare const AppPrompts: {
  buildExternalAgentEmailProposalPrompt?: (opts: {
    userName: string;
    workspacePath: string;
    watchedFolderName: string;
    isFirebase: boolean;
    isDefaultLocal: boolean;
  }) => string;
} | undefined;
declare const CalendarSyncService: {
  updateExternalStatusUI: () => void;
  getWatchedFolderPath?: () => string;
  getWatchedFolderInfo?: () => { name?: string; mode?: string; isDefault?: boolean } | null;
  getConfig: () => {
    feeds?: Array<{
      id?: string;
      name?: string;
      enabled?: boolean;
      lastSynced?: string | null;
      eventCount?: number;
      lastError?: string | null;
    }>;
  };
  addFeed: (feed: { name: string; url: string }) => Promise<{ lastError?: string | null; eventCount?: number }>;
  removeFeed: (feedId: string) => Promise<void>;
  toggleFeed: (feedId: string, enabled: boolean) => Promise<void>;
  syncFeed: (feedId: string) => Promise<{ totalEvents: number; feedName: string }>;
} | undefined;
declare const plannerProposals: Array<{ id?: string; status?: string; [key: string]: unknown }> | undefined;
declare const plannerEvents: Array<{ proposalId?: string }> | undefined;

declare function saveLocalSettings(): void;
declare function applySettings(): void;
declare function broadcastSync(payload: unknown): void;
declare function saveFolderSettingsDebounced(): void;
declare function rebuildCollaborativeAggregates(): void;
declare function renderBoard(): void;
declare function renderTeamPanel(): void;
declare function setAppLanguage(lang: string): void;
declare function updateLLMToolbarVisibility(): void;
declare function toast(msg: string, isError?: boolean): void;
declare function t(key: string, vars?: Record<string, string | number>): string;
declare function renderPlanner(): void;
declare function showSecretaryFolderPicker(): Promise<unknown>;
declare function mountFolder(handle: unknown): Promise<void>;
declare function saveHandleIDB(handle: unknown): Promise<void>;
declare function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown>;
declare function refreshRememberPassphraseControl(): void;
declare function isPlannerProposalInPast(p: unknown): boolean;

const winRec = (): Record<string, unknown> => window as unknown as Record<string, unknown>;
const getErrMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e || ''));

let activePrefsTab: PrefsTabId = 'general';

export function switchPrefsTab(tabId: PrefsTabId): void {
  activePrefsTab = tabId;
  setActivePrefsTabStore(tabId);
}
window.switchPrefsTab = switchPrefsTab;

function togglePassVisibility(inputId: string, btnEl?: HTMLElement | null): void {
  const input = getPasswordFieldInput(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  if (btnEl) {
    btnEl.innerHTML = isPass
      ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
      : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  }
}
winRec().togglePassVisibility = togglePassVisibility;

function prefsThemeChanged(val: string): void {
  if (!settings.ui) settings.ui = {};
  settings.ui.theme = val;
  saveLocalSettings();
  applySettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
}

function prefsAccentChanged(val: string): void {
  if (!settings.ui) settings.ui = {};
  settings.ui.accent = val;
  saveLocalSettings();
  applySettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
  patchPrefsForm({ accent: val });
}
function prefsUsernameChanged(val: string): void {
  settings.username = val.trim();
  saveLocalSettings();
  saveFolderSettingsDebounced();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderTeamPanel === 'function' && (activeTab === 'team' || activeTab === 'decisions')) renderTeamPanel();
}

function prefsLanguageChanged(val: string): void {
  setAppLanguage(val);
  saveFolderSettingsDebounced();
  renderBoard();
  renderPrefs();
}
winRec().prefsLanguageChanged = prefsLanguageChanged;

function prefsWorkingLanguageChanged(val: string): void {
  settings.workingLanguage = val;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  renderPrefs();
}
winRec().prefsWorkingLanguageChanged = prefsWorkingLanguageChanged;

const PREFS_AI_PROVIDERS: PrefsAiProviderItem[] = [
  {
    id: 'lmstudio',
    name: 'LM Studio',
    tag: 'Local • 100% Private',
    descKey: 'setupWizard.providerLmStudioDesc',
    linkUrl: 'https://lmstudio.ai',
    endpoint: 'http://127.0.0.1:1234/v1',
    model: 'qwen2.5-coder-7b-instruct',
    apiKey: 'lm-studio',
    icon: '🖥️'
  },
  {
    id: 'ollama',
    name: 'Ollama',
    tag: 'Local • Open Source',
    descKey: 'setupWizard.providerOllamaDesc',
    linkUrl: 'https://ollama.com',
    endpoint: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1',
    apiKey: 'ollama',
    icon: '🦙'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    tag: 'Cloud • GPT-4o',
    descKey: 'setupWizard.providerOpenAiDesc',
    linkUrl: 'https://platform.openai.com/api-keys',
    endpoint: 'https://api.openai.com/v1',
    model: 'gpt-4o',
    apiKey: '',
    icon: '🟢'
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    tag: 'Cloud • Claude',
    descKey: 'setupWizard.providerAnthropicDesc',
    linkUrl: 'https://console.anthropic.com/settings/keys',
    endpoint: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-20241022',
    apiKey: '',
    icon: '🧠'
  },
  {
    id: 'google',
    name: 'Google Gemini',
    tag: 'Cloud • Gemini 2.0',
    descKey: 'setupWizard.providerGoogleDesc',
    linkUrl: 'https://aistudio.google.com/app/apikey',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-2.0-flash-exp',
    apiKey: '',
    icon: '✨'
  },
  {
    id: 'groq',
    name: 'Groq',
    tag: 'Cloud • Ultra-Fast',
    descKey: 'setupWizard.providerGroqDesc',
    linkUrl: 'https://console.groq.com/keys',
    endpoint: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    apiKey: '',
    icon: '⚡'
  },
  {
    id: 'custom',
    name: 'Custom / OpenRouter',
    tag: 'Compatible API',
    descKey: 'setupWizard.providerCustomDesc',
    linkUrl: 'https://openrouter.ai/keys',
    endpoint: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    apiKey: '',
    icon: '🌐'
  }
];

function getPrefsAiProviders(): PrefsAiProviderItem[] {
  if (typeof SetupWizardController !== 'undefined' && Array.isArray(SetupWizardController.providers)) {
    return SetupWizardController.providers;
  }
  return PREFS_AI_PROVIDERS;
}

function renderPrefsAiProviderCards(): void {
  const bridge = prefsAiStoreBridge;
  if (!bridge || typeof bridge.setProviders !== 'function') return;
  const providers = getPrefsAiProviders();
  const currentProvider = (settings.ai && settings.ai.provider) || 'custom';
  bridge.setProviders(providers, currentProvider);
}

function selectPrefsAiProvider(providerId: string): void {
  if (!settings.ai) settings.ai = {};
  const prevProvider = settings.ai.provider;
  settings.ai.provider = providerId;
  patchPrefsForm({ aiProvider: providerId });

  const providers = getPrefsAiProviders();
  const found = providers.find(p => p.id === providerId);
  if (found && prevProvider !== providerId) {
    if (found.endpoint) settings.ai.endpoint = found.endpoint;
    if (found.model) settings.ai.model = found.model;
    if (found.apiKey !== undefined) settings.ai.apiKey = found.apiKey;

    patchPrefsForm({ aiEndpoint: settings.ai.endpoint, aiModel: settings.ai.model });
    prefsAiStoreBridge?.reloadApiKey?.();
  }

  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
}

function openAiProviderLink(providerId: string): void {
  const providers = getPrefsAiProviders();
  const found = providers.find(p => p.id === providerId);
  if (found && found.linkUrl) {
    window.open(found.linkUrl, '_blank');
  }
}
winRec().selectPrefsAiProvider = selectPrefsAiProvider;
winRec().openAiProviderLink = openAiProviderLink;

/**
 * Copies the values of the AI form into the settings; fields that are missing stay as they are.
 * The form passes `apiKey` only when the user edits the key, so that a key loaded in the meantime is kept.
 */
function applyAiPrefsValues(values: AiPrefsValues = {}): void {
  if (!settings.ai) settings.ai = {};
  const ai = settings.ai;
  if (values.enabled !== undefined) ai.enabled = !!values.enabled;
  if (values.provider !== undefined) ai.provider = values.provider || ai.provider || 'custom';
  if (values.endpoint !== undefined) ai.endpoint = String(values.endpoint).trim();
  if (values.apiKey !== undefined) ai.apiKey = String(values.apiKey).trim();
  if (values.model !== undefined) ai.model = String(values.model).trim();
  if (values.language !== undefined) ai.language = values.language || 'auto';
  if (values.returnPreset !== undefined) ai.returnPreset = values.returnPreset || 'full';
  if (values.suggestWorkstreams !== undefined) ai.suggestWorkstreams = !!values.suggestWorkstreams;
}

function prefsAiSettingChanged(values: AiPrefsValues): void {
  applyAiPrefsValues(values);
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
}

function detectAiProviderFromEndpoint(endpoint: unknown): string {
  const raw = String(endpoint || '').trim().toLowerCase();
  if (!raw) return 'custom';
  if (raw.includes('127.0.0.1:1234') || raw.includes('localhost:1234') || raw.includes('lmstudio')) {
    return 'lmstudio';
  }
  if (raw.includes('127.0.0.1:11434') || raw.includes('localhost:11434') || raw.includes('ollama')) {
    return 'ollama';
  }
  let hostname = '';
  try {
    const urlStr = raw.includes('://') ? raw : `https://${raw}`;
    hostname = new URL(urlStr).hostname.toLowerCase();
  } catch (_) {
    hostname = '';
  }
  if (hostname === 'api.openai.com' || hostname.endsWith('.openai.com')) {
    return 'openai';
  }
  if (hostname === 'api.anthropic.com' || hostname.endsWith('.anthropic.com')) {
    return 'anthropic';
  }
  if (hostname === 'api.groq.com' || hostname.endsWith('.groq.com')) {
    return 'groq';
  }
  if (hostname === 'generativelanguage.googleapis.com' || hostname.endsWith('.googleapis.com')) {
    return 'google';
  }
  return 'custom';
}

function prefsAiProviderChanged(provider: string): void {
  if (!settings.ai) settings.ai = {};
  settings.ai.provider = provider || 'custom';
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
}

function toggleAiFeatureEnabled(): void {
  if (!settings.ai) settings.ai = {};
  settings.ai.enabled = !settings.ai.enabled;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefs();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  toast(settings.ai.enabled ? t('common.localLlmEnabled') : t('common.localLlmDisabled'));
}

async function runFirstStartSetupIfNeeded(): Promise<void> {
  if (settings && settings.firstRunSetupDone) return;
  // If first run setup is not done, launch the Setup Wizard
  if (typeof SetupWizardController !== 'undefined') {
    SetupWizardController.open();
  }
}
function prefsWorkTimeChanged({ start = workStartTime, end = workEndTime }: { start?: string; end?: string } = {}): void {
  const s = start || '09:00';
  const e = end || '18:30';
  workStartTime = s;
  workEndTime   = e;
  try { localStorage.setItem('secretaryWorkStart', s); } catch(ex) {}
  try { localStorage.setItem('secretaryWorkEnd',   e); } catch(ex) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.workStartTime = s;
  settings.ui.workEndTime   = e;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  if (activeTab === 'planner') {
    winRec()._plannerInitialScrollDone = false;
    renderPlanner();
  }
}
function prefsDefaultDurationChanged(minutes: string | number = defaultPlannerDuration): void {
  const d = parseInt(String(minutes), 10) || 30;
  defaultPlannerDuration = d;
  try { localStorage.setItem('secretaryDefaultDuration', String(d)); } catch(ex) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.defaultPlannerDuration = d;
  saveLocalSettings();
  saveFolderSettingsDebounced();
}
function prefsLaneSortChanged(val: string): void { if (!settings.ui) settings.ui = {}; settings.ui.laneSort = val; saveLocalSettings(); saveFolderSettingsDebounced(); try { localStorage.setItem('secretaryLaneSort', val); } catch(e) {} laneSortMode = val; patchPrefsForm({ laneSort: val }); renderBoard(); }
function prefsWeekCutoffChanged(val: string | number): void {
  const v = Math.max(1, Math.min(104, parseInt(String(val), 10) || 8));
  weekCutoffWeeks = v;
  if (!settings.ui) settings.ui = {};
  settings.ui.weekCutoffWeeks = v;
  try { localStorage.setItem('secretaryWeekCutoff', String(v)); } catch(e) {}
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderBoard();
}
async function changeFolderFromPrefs(): Promise<void> {
  try {
    const picker = (winRec().showSecretaryFolderPicker as typeof showSecretaryFolderPicker | undefined) || showSecretaryFolderPicker;
    const mount = (winRec().mountFolder as typeof mountFolder | undefined) || mountFolder;
    const handle = await picker();
    await mount(handle);
    await saveHandleIDB(handle);
  } catch (e) {
    if ((e as { name?: string })?.name !== 'AbortError') toast(t('common.couldNotOpenFolder', { message: getErrMsg(e) }), true);
  }
}

async function clearSavedFolder(): Promise<void> {
  try {
    await saveHandleIDB(null);
    if (!settings.folder) settings.folder = {};
    settings.folder.last = null;
    (globalThis as Record<string, unknown>).rememberedFolderHandle = null;
    saveLocalSettings();
    toast(t('common.forgotSavedFolder'));
    startScreenRepository.set('resumeFolderName', null);
  } catch (e) { toast(t('common.couldNotClearSavedFolder', { message: getErrMsg(e) }), true); }
}

async function loadSettingsFromFolder(): Promise<Record<string, unknown> | null> {
  if (!rootHandle) return null;
  for (const p of ['secretary-settings.json', '.secretary/settings.json']) {
    try {
      if (await StorageAPI.hasSettings(p)) {
        const s = await StorageAPI.readSettings(p);
        deepMerge(settings, s);
        const wStorage = winRec().StorageAPI as { setStorageEngine?: (engine: string) => void } | undefined;
        if (settings.storageEngine === 'firebase' && wStorage?.setStorageEngine) {
          wStorage.setStorageEngine('firebase');
        }
        saveLocalSettings();
        applySettings();
        return s;
      }
    } catch (e) { console.warn('Failed reading settings from', p, e); }
  }
  return null;
}

async function loadSettingsFromFolderUI(): Promise<void> {
  try {
    const s = await loadSettingsFromFolder();
    if (s) toast(t('common.loadedSettings'));
    else toast(t('common.noSettingsFile'), true);
    renderPrefs();
  } catch (e) { toast(t('common.loadFailed', { message: getErrMsg(e) }), true); }
}

/**
 * Copies the values of the preferences form into the settings. The form leaves out fields it has not
 * received yet, and those keep their stored value: its defaults must never replace saved settings.
 * rememberPassphrase is not part of it; only toggleRememberPassphraseUI and the keychain change it.
 */
function applyPrefsValues(values: PrefsSaveValues = {}): void {
  if (!settings.ui) settings.ui = {};
  if (!settings.ui.colors) settings.ui.colors = {};
  if (!settings.folder) settings.folder = {};

  if (values.theme !== undefined) settings.ui.theme = values.theme;
  if (values.laneSort !== undefined) settings.ui.laneSort = values.laneSort;
  if (values.weekCutoffWeeks !== undefined) settings.ui.weekCutoffWeeks = parseInt(values.weekCutoffWeeks, 10) || 8;
  if (values.workStartTime !== undefined) settings.ui.workStartTime = values.workStartTime;
  if (values.workEndTime !== undefined) settings.ui.workEndTime = values.workEndTime;
  if (Array.isArray(values.workingDays)) {
    settings.ui.workingDays = [...values.workingDays];
    plannerWorkingDays = settings.ui.workingDays;
  }
  if (values.defaultPlannerDuration !== undefined) settings.ui.defaultPlannerDuration = parseInt(values.defaultPlannerDuration, 10) || 30;
  if (values.username !== undefined) settings.username = values.username.trim();
  if (values.language !== undefined) settings.language = values.language;
  applyAiPrefsValues(values.ai);
}

async function savePrefs(values: PrefsSaveValues): Promise<void> {
  try {
    const oldUsername = settings.username || '';
    const oldLang = settings.language || '';
    const oldLaneSort = (settings.ui && settings.ui.laneSort) || '';
    const oldWeekCutoff = (settings.ui && settings.ui.weekCutoffWeeks) || 8;
    const oldWorkStart = (settings.ui && settings.ui.workStartTime) || '';
    const oldWorkEnd = (settings.ui && settings.ui.workEndTime) || '';
    const oldWorkingDays = (settings.ui && settings.ui.workingDays || []).join(',');

    applyPrefsValues(values);
    saveLocalSettings();
    applySettings();

    const newUsername = settings.username || '';
    const newLang = settings.language || '';
    const newLaneSort = (settings.ui && settings.ui.laneSort) || '';
    const newWeekCutoff = (settings.ui && settings.ui.weekCutoffWeeks) || 8;
    const newWorkStart = (settings.ui && settings.ui.workStartTime) || '';
    const newWorkEnd = (settings.ui && settings.ui.workEndTime) || '';
    const newWorkingDays = (settings.ui && settings.ui.workingDays || []).join(',');

    let needsBoardRender = false;
    let needsCollabRebuild = false;

    if (oldUsername !== newUsername) {
      needsCollabRebuild = true;
      needsBoardRender = true;
    }
    if (oldLang !== newLang) {
      setAppLanguage(newLang);
      needsBoardRender = true;
    }
    if (oldLaneSort !== newLaneSort) {
      laneSortMode = newLaneSort;
      needsBoardRender = true;
    }
    if (oldWeekCutoff !== newWeekCutoff) {
      needsBoardRender = true;
    }
    if (oldWorkStart !== newWorkStart || oldWorkEnd !== newWorkEnd || oldWorkingDays !== newWorkingDays) {
      if (activeTab === 'planner') {
        winRec()._plannerInitialScrollDone = false;
        renderPlanner();
      }
      if (typeof window.updateRetroFlashAndHoverState === 'function') {
        window.updateRetroFlashAndHoverState();
      }
    }

    if (needsCollabRebuild && typeof rebuildCollaborativeAggregates === 'function') {
      rebuildCollaborativeAggregates();
    }
    if (needsBoardRender && typeof renderBoard === 'function') {
      renderBoard();
    }

    if (rootHandle) {
      await StorageAPI.writeSettings(settings);
      toast(t('common.settingsSaved'));
    } else {
      toast(t('common.settingsSavedLocally'));
    }
    renderPrefs();
  } catch (e) { toast(t('common.saveFailed', { message: getErrMsg(e) }), true); }
}

/** Shows the current settings in the preferences form. Only reads them. The API key stays in the settings. */
function syncPrefsForm(): void {
  const ui = settings.ui || {};
  const ai = settings.ai || {};
  const aiProvider = ai.provider || detectAiProviderFromEndpoint(ai.endpoint);
  patchPrefsForm({
    theme: ui.theme || 'system',
    accent: ui.accent || '#4f46e5',
    laneSort: ui.laneSort || laneSortMode || 'recent',
    weekCutoffWeeks: String(ui.weekCutoffWeeks || weekCutoffWeeks || 8),
    workStartTime: ui.workStartTime || workStartTime || '09:00',
    workEndTime: ui.workEndTime || workEndTime || '18:30',
    workingDays: [1, 2, 3, 4, 5, 6, 0].filter(day => plannerWorkingDays.includes(day)),
    defaultPlannerDuration: String(ui.defaultPlannerDuration || defaultPlannerDuration || 30),
    username: settings.username || '',
    workingLanguage: settings.workingLanguage || 'en',
    folderName: (rootHandle ? (rootHandle.name ?? null) : (settings.folder?.last ?? null)) || null,
    aiEnabled: !!ai.enabled,
    aiProvider,
    aiEndpoint: ai.endpoint || 'http://localhost:1234/v1',
    aiModel: ai.model || (aiProvider === 'lmstudio' ? 'local-model' : 'qwen2.5-coder-7b-instruct'),
    aiLanguage: ai.language || 'auto',
    aiReturnPreset: ai.returnPreset || 'full',
  });
  prefsAiStoreBridge?.reloadApiKey?.();
}
winRec().populatePrefs = syncPrefsForm;

function renderPrefs(): void {
  if (!getPrefsPanelElement()) return; // note windows have no preferences
  syncPrefsForm();
  refreshRememberPassphraseControl();

  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof renderCalendarSyncPrefs === 'function') renderCalendarSyncPrefs();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  if (typeof switchPrefsTab === 'function') switchPrefsTab(activePrefsTab);
}

function getAiJsonSchema(preset?: string): string {
  const actionsEnum: string[] = [];
  if (!preset || preset === 'full') {
    actionsEnum.push('create_todo', 'log_decision', 'text_correction');
  } else if (preset === 'summary_actions' || preset === 'actions_only') {
    actionsEnum.push('create_todo', 'log_decision');
  } else if (preset === 'corrections_only') {
    actionsEnum.push('text_correction');
  }

  const schema: {
    type: string;
    properties: {
      general_comment: Record<string, unknown>;
      suggested_actions: Record<string, unknown>;
    };
    required: string[];
  } = {
    type: 'object',
    properties: {
      general_comment: {
        type: 'string',
        description: (preset === 'actions_only' || preset === 'corrections_only')
          ? 'Laisser ce champ vide ou égal à ""'
          : 'Résumé du meeting en 2 à 4 phrases (les points clés entourés de <mark>...</mark>)'
      },
      suggested_actions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: actionsEnum.length ? actionsEnum : ['unknown']
            },
            properties: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Titre court de la tâche' },
                priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                assignee: { type: 'string', description: 'Nom du responsable (ou null)' },
                context_link: { type: 'string' },
                text: { type: 'string', description: 'Texte complet de la décision prise' },
                major_topic: { type: 'string' },
                supersedes: { type: 'string', description: 'Note ID ou texte remplacé' },
                diff: { type: 'string', description: 'Bloc Unified Diff (lignes avec - et +)' },
                annotation: { type: 'string', description: 'Pourquoi la correction est proposée' }
              },
              required: []
            }
          },
          required: ['action', 'properties']
        }
      }
    },
    required: ['general_comment', 'suggested_actions']
  };

  if (preset === 'summary_only') {
    schema.properties.suggested_actions = {
      type: 'array',
      maxItems: 0,
      description: 'Doit être strictement vide'
    };
  }

  return JSON.stringify(schema, null, 2);
}

function updateAiJsonSchemaDisplay(): void {
  prefsAiStoreBridge?.setSchema?.(getAiJsonSchema(settings.ai?.returnPreset || 'full'));
}

async function copyAiJsonSchema(schema = getAiJsonSchema(settings.ai?.returnPreset || 'full')): Promise<void> {
  try {
    await navigator.clipboard.writeText(schema);
    toast(t('prefs.schemaCopied') || 'JSON Schema copied to clipboard!');
  } catch (err) {
    toast(t('common.copyFailed', { message: getErrMsg(err) }), true);
  }
}

let _currentCalendarSyncTab: CalendarSyncTabId = 'feeds';

function switchCalendarSyncTab(tabId?: string): void {
  _currentCalendarSyncTab = (tabId === 'folder' || tabId === 'agent' || tabId === 'feeds') ? tabId : 'feeds';
  setCalendarSyncTabStore(_currentCalendarSyncTab);

  if (_currentCalendarSyncTab === 'folder' && typeof CalendarSyncService !== 'undefined') {
    CalendarSyncService.updateExternalStatusUI();
  } else if (_currentCalendarSyncTab === 'agent') {
    updateExternalAgentPromptDisplay();
  }
}

function buildExternalAgentPrompt(): string {
  const wSettings = winRec().settings as PrefsSettingsShape | undefined;
  const activeUserName = (typeof settings !== 'undefined' && settings && settings.username) ||
    (typeof window !== 'undefined' && wSettings && wSettings.username) || '';
  const wsPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function' && CalendarSyncService.getWatchedFolderPath())
    || (typeof currentWorkspacePath !== 'undefined' && currentWorkspacePath)
    || (typeof rootHandle !== 'undefined' && rootHandle && rootHandle.path)
    || (typeof settings !== 'undefined' && settings && settings.folder && settings.folder.path)
    || '';
  const watchedInfo = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderInfo === 'function')
    ? CalendarSyncService.getWatchedFolderInfo()
    : null;
  const watchedName = wsPath || watchedInfo?.name || '';

  let promptVal = '';
  if (typeof AppPrompts !== 'undefined' && typeof AppPrompts.buildExternalAgentEmailProposalPrompt === 'function') {
    promptVal = AppPrompts.buildExternalAgentEmailProposalPrompt({
      userName: activeUserName,
      workspacePath: wsPath,
      watchedFolderName: watchedName,
      isFirebase: watchedInfo?.mode === 'firebase',
      isDefaultLocal: Boolean(watchedInfo?.isDefault)
    });
  } else {
    promptVal = `# External AI Agent Guidelines: Extracting Calendar Events from Email into Secretary\n\nTarget file: planner-proposals.json in the root workspace.\nAlways append new proposals to planner-proposals.json without deleting existing entries.\nInclude event timezone (e.g. "timezone": "Europe/Paris" or "America/New_York") so Secretary imports it into your local time.\nAsk user for their mail application if unknown.`;
  }
  return promptVal;
}

function updateExternalAgentPromptDisplay(): void {
  setExternalAgentPromptStore(buildExternalAgentPrompt());
}

async function copyExternalAgentPrompt(prompt = buildExternalAgentPrompt()): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt);
    toast(t('prefs.agentPromptCopied') || 'External agent guidelines copied to clipboard!');
  } catch (err) {
    toast(t('common.copyFailed', { message: getErrMsg(err) }), true);
  }
}

winRec().switchCalendarSyncTab = switchCalendarSyncTab;
winRec().updateAiJsonSchemaDisplay = updateAiJsonSchemaDisplay;
winRec().copyAiJsonSchema = copyAiJsonSchema;
winRec().updateExternalAgentPromptDisplay = updateExternalAgentPromptDisplay;
winRec().copyExternalAgentPrompt = copyExternalAgentPrompt;

// ── Calendar Sync Helpers ──
function renderCalendarSyncPrefs(): void {
  const pendingCount = (typeof plannerProposals !== 'undefined' && Array.isArray(plannerProposals))
    ? plannerProposals.filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !((typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents) ? plannerEvents : []).some(e => e && e.proposalId === p.id))).length
    : 0;
  if (typeof CalendarSyncService !== 'undefined') {
    CalendarSyncService.updateExternalStatusUI();
  }
  switchCalendarSyncTab(_currentCalendarSyncTab);

  if (typeof CalendarSyncService === 'undefined') return;

  const config = CalendarSyncService.getConfig();
  const feeds = (config.feeds || []).map(f => ({
    id: String(f.id || ''),
    name: String(f.name || ''),
    enabled: !!f.enabled,
    lastSynced: f.lastSynced || null,
    eventCount: f.eventCount || 0,
    lastError: f.lastError || null
  }));
  syncCalendarFeedsStore(feeds, pendingCount);
}

/** Returns true once the feed was added, so that the form can clear its fields. */
async function addCalendarFeedFromPrefs(feed: { url?: string; name?: string } = {}): Promise<boolean> {
  const url = (feed.url || '').trim();
  const name = (feed.name || '').trim() || 'Work Calendar';

  if (!url) {
    if (typeof toast === 'function') toast(t('prefs.invalidCalendarUrl'), true);
    return false;
  }

  try {
    if (typeof CalendarSyncService !== 'undefined') {
      const { lastError, eventCount } = await CalendarSyncService.addFeed({ name, url });
      renderCalendarSyncPrefs();
      if (lastError) toast(lastError, true);
      else toast(t('prefs.feedSyncSuccess', { count: eventCount || 0, name }));
      return true;
    }
  } catch (err) {
    console.error('Failed to add calendar feed:', err);
    if (typeof toast === 'function') toast(getErrMsg(err) || t('prefs.calendarFeedAddFailed'), true);
  }
  return false;
}

async function removeCalendarFeedFromPrefs(feedId: string): Promise<void> {
  if (typeof CalendarSyncService === 'undefined') return;
  await CalendarSyncService.removeFeed(feedId);
  renderCalendarSyncPrefs();
}

async function toggleCalendarFeedFromPrefs(feedId: string, enabled: boolean): Promise<void> {
  if (typeof CalendarSyncService === 'undefined') return;
  await CalendarSyncService.toggleFeed(feedId, enabled);
  renderCalendarSyncPrefs();
}

async function syncCalendarFeedFromPrefs(feedId: string): Promise<void> {
  if (typeof CalendarSyncService === 'undefined') return;
  try {
    const res = await CalendarSyncService.syncFeed(feedId);
    renderCalendarSyncPrefs();
    const msg = (typeof t === 'function' ? t('prefs.feedSyncSuccess', { count: res.totalEvents, name: res.feedName }) : `Synced ${res.totalEvents} events!`);
    if (typeof toast === 'function') toast(msg);
  } catch (err) {
    renderCalendarSyncPrefs();
    if (typeof toast === 'function') toast(getErrMsg(err) || t('planner.calendarSyncFailed'), true);
  }
}

async function copyWatchedFolderPath(): Promise<void> {
  const folderPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function')
    ? CalendarSyncService.getWatchedFolderPath()
    : '';
  if (!folderPath) {
    const msg = (typeof t === 'function' ? t('prefs.noObservedFolderToast') : 'No observed folder configured');
    if (typeof toast === 'function') toast(msg, true);
    return;
  }
  try {
    await navigator.clipboard.writeText(folderPath);
    const msg = (typeof t === 'function' ? t('prefs.folderPathCopied') : 'Observed folder path copied to clipboard!');
    if (typeof toast === 'function') toast(msg);
  } catch (err) {
    if (typeof toast === 'function') toast((typeof t === 'function' ? t('common.copyFailed', { message: getErrMsg(err) }) : `Copy failed: ${getErrMsg(err)}`), true);
  }
}
winRec().copyWatchedFolderPath = copyWatchedFolderPath;

async function copyLocalCalendarSyncCmd(command = ''): Promise<void> {
  const cmd = command.trim();
  if (!cmd) {
    const msg = (typeof t === 'function' ? t('prefs.noObservedFolderToast') : 'No observed folder configured');
    if (typeof toast === 'function') toast(msg, true);
    return;
  }
  try {
    await navigator.clipboard.writeText(cmd);
    if (typeof toast === 'function') toast(t('prefs.localScriptCopied') || 'Command copied to clipboard!');
  } catch (err) {
    if (typeof toast === 'function') toast(t('common.copyFailed', { message: getErrMsg(err) }), true);
  }
}
winRec().copyLocalCalendarSyncCmd = copyLocalCalendarSyncCmd;

let _currentPrefsGuideTab: CalendarGuideTabId = 'outlook';
let _prefsGuideOpen = false;

function toggleCalendarGuidePrefs(isOpen = !_prefsGuideOpen): void {
  _prefsGuideOpen = isOpen;
  setCalendarGuideOpenStore(_prefsGuideOpen);
  if (_prefsGuideOpen) {
    switchPrefsCalendarGuide(_currentPrefsGuideTab || 'outlook');
  }
}

function switchPrefsCalendarGuide(providerId: string): void {
  const tab: CalendarGuideTabId = (providerId === 'google' || providerId === 'apple' || providerId === 'outlook') ? providerId : 'outlook';
  _currentPrefsGuideTab = tab;
  const openPortalFn = (pId: string) => {
    const urls: Record<string, string> = {
      outlook: 'https://outlook.office.com/mail/options/calendar/SharedCalendars',
      google: 'https://calendar.google.com/calendar/r/settings',
      apple: 'https://www.icloud.com/calendar/'
    };
    window.open(urls[pId] || urls.outlook, '_blank', 'noopener,noreferrer');
  };
  winRec().openCalendarProviderPortal = openPortalFn;
  setCalendarGuideTabStore(tab);
}

winRec().renderCalendarSyncPrefs = renderCalendarSyncPrefs;
winRec().addCalendarFeedFromPrefs = addCalendarFeedFromPrefs;
winRec().removeCalendarFeedFromPrefs = removeCalendarFeedFromPrefs;
winRec().toggleCalendarFeedFromPrefs = toggleCalendarFeedFromPrefs;
winRec().syncCalendarFeedFromPrefs = syncCalendarFeedFromPrefs;
winRec().copyLocalCalendarSyncCmd = copyLocalCalendarSyncCmd;
winRec().toggleCalendarGuidePrefs = toggleCalendarGuidePrefs;
winRec().switchPrefsCalendarGuide = switchPrefsCalendarGuide;

function prefsWorkingDaysChanged(days = plannerWorkingDays): void {
  const selected = [...days];
  plannerWorkingDays = selected;
  try { localStorage.setItem('secretaryWorkingDays', JSON.stringify(selected)); } catch(e) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.workingDays = selected;
  saveLocalSettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
  if (activeTab === 'planner') {
    renderPlanner();
  }
}

export function installPrefsModule(): void {
  activePrefsTab = 'general';
  _currentCalendarSyncTab = 'feeds';
  _currentPrefsGuideTab = 'outlook';
  _prefsGuideOpen = false;
  bindLiveGlobals([
    ['activePrefsTab', () => activePrefsTab, (v) => { activePrefsTab = v as PrefsTabId; }],
  ]);
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    switchPrefsTab,
    togglePassVisibility,
    prefsThemeChanged,
    prefsAccentChanged,
    prefsUsernameChanged,
    prefsLanguageChanged,
    prefsWorkingLanguageChanged,
    PREFS_AI_PROVIDERS,
    getPrefsAiProviders,
    renderPrefsAiProviderCards,
    selectPrefsAiProvider,
    openAiProviderLink,
    applyAiPrefsValues,
    prefsAiSettingChanged,
    detectAiProviderFromEndpoint,
    prefsAiProviderChanged,
    toggleAiFeatureEnabled,
    runFirstStartSetupIfNeeded,
    prefsWorkTimeChanged,
    prefsDefaultDurationChanged,
    prefsLaneSortChanged,
    prefsWeekCutoffChanged,
    changeFolderFromPrefs,
    clearSavedFolder,
    loadSettingsFromFolder,
    loadSettingsFromFolderUI,
    applyPrefsValues,
    savePrefs,
    syncPrefsForm,
    populatePrefs: syncPrefsForm,
    renderPrefs,
    getAiJsonSchema,
    updateAiJsonSchemaDisplay,
    copyAiJsonSchema,
    switchCalendarSyncTab,
    buildExternalAgentPrompt,
    updateExternalAgentPromptDisplay,
    copyExternalAgentPrompt,
    renderCalendarSyncPrefs,
    addCalendarFeedFromPrefs,
    removeCalendarFeedFromPrefs,
    toggleCalendarFeedFromPrefs,
    syncCalendarFeedFromPrefs,
    copyWatchedFolderPath,
    copyLocalCalendarSyncCmd,
    toggleCalendarGuidePrefs,
    switchPrefsCalendarGuide,
    prefsWorkingDaysChanged,
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== 'undefined') {
      g[k] = v;
      if (typeof globalThis !== 'undefined') {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
