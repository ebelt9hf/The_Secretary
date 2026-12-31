import { useMemo } from 'react';
import { createExternalStore } from './createExternalStore';
import type {
  AiConnectionTestState,
  AiPrefsValues,
  BulkSummaryState,
  CalendarExternalStatus,
  PrefsAiBridgeApi,
  CalendarFeedViewItem,
  CalendarGuideTabId,
  CalendarSyncTabId,
  PrefsAiProviderItem,
  PrefsFormValues,
  PrefsSaveValues,
  PrefsTabId,
} from '../types/secretary';
import { getSettings } from './domain/settingsStore';

export const DEFAULT_PREFS_AI_PROVIDERS: PrefsAiProviderItem[] = [
  {
    id: 'lmstudio',
    name: 'LM Studio',
    tag: 'Local • 100% Private',
    descKey: 'setupWizard.providerLmStudioDesc',
    linkUrl: 'https://lmstudio.ai',
    endpoint: 'http://127.0.0.1:1234/v1',
    model: 'qwen2.5-coder-7b-instruct',
    apiKey: 'lm-studio',
    icon: '🖥️',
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
    icon: '🦙',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    tag: 'Cloud • GPT',
    descKey: 'setupWizard.providerOpenAiDesc',
    linkUrl: 'https://platform.openai.com/api-keys',
    endpoint: 'https://api.openai.com/v1',
    model: 'gpt-6.1-terra',
    apiKey: '',
    icon: '🟢',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    tag: 'Cloud • Claude',
    descKey: 'setupWizard.providerAnthropicDesc',
    linkUrl: 'https://console.anthropic.com/settings/keys',
    endpoint: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-5-6',
    apiKey: '',
    icon: '🧠',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    tag: 'Cloud • Gemini',
    descKey: 'setupWizard.providerGoogleDesc',
    linkUrl: 'https://aistudio.google.com/app/apikey',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-4-neon',
    apiKey: '',
    icon: '✨',
  },
  {
    id: 'groq',
    name: 'Groq',
    tag: 'Cloud • Ultra-Fast',
    descKey: 'setupWizard.providerGroqDesc',
    linkUrl: 'https://console.groq.com/keys',
    endpoint: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    apiKey: '',
    icon: '⚡',
  },
  {
    id: 'custom',
    name: 'Custom / OpenRouter',
    tag: 'Compatible API',
    descKey: 'setupWizard.providerCustomDesc',
    linkUrl: 'https://openrouter.ai/keys',
    endpoint: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-6.1-terra',
    apiKey: '',
    icon: '🌐',
  },
];

/** Shown until the settings arrive. Never saved: `getPrefsSaveValues` leaves these out. */
const PREFS_FORM_DEFAULTS: PrefsFormValues = {
  theme: 'system',
  accent: '#4f46e5',
  laneSort: 'recent',
  weekCutoffWeeks: '',
  workStartTime: '09:00',
  workEndTime: '18:30',
  workingDays: [1, 2, 3, 4, 5],
  defaultPlannerDuration: '60',
  username: '',
  workingLanguage: 'en',
  folderName: null,
  aiEnabled: false,
  aiProvider: 'custom',
  aiEndpoint: '',
  aiModel: '',
  aiLanguage: 'auto',
  aiReturnPreset: 'full',
};

let activePrefsTab: PrefsTabId = 'general';
let aiTestState: AiConnectionTestState = { status: 'idle' };
let discoveredAiModels: string[] | null = null;
let aiProviders: PrefsAiProviderItem[] = [...DEFAULT_PREFS_AI_PROVIDERS];
let selectedAiProvider = 'custom';
let calendarFeeds: CalendarFeedViewItem[] = [];
let calendarGuideOpen = false;
let calendarFeedsScrollRequest = 0;
let calendarGuideTab: CalendarGuideTabId = 'outlook';
let calendarPendingProposalsCount = 0;
let calendarSyncTab: CalendarSyncTabId = 'feeds';
let calendarExternalStatus: CalendarExternalStatus | null = null;
let externalAgentPrompt = '';
let prefsForm: Partial<PrefsFormValues> = {};
let apiKeyRevision = 0;
let isScanningModels = false;
let aiSchema = '';
let bulkSummary: BulkSummaryState = { isRunning: false, text: '', percent: 0 };
let prefsPanelElement: HTMLDivElement | null = null;
let externalAgentFilePickerElement: HTMLInputElement | null = null;
const passwordFieldInputs = new Map<string, HTMLInputElement>();

export function registerPrefsPanelElement(el: HTMLDivElement | null): void {
  prefsPanelElement = el;
}

export function getPrefsPanelElement(): HTMLDivElement | null {
  return prefsPanelElement;
}

export function registerExternalAgentFilePicker(el: HTMLInputElement | null): void {
  externalAgentFilePickerElement = el;
}

export function getExternalAgentFilePicker(): HTMLInputElement | null {
  return externalAgentFilePickerElement;
}

export function registerPasswordFieldInput(id: string, el: HTMLInputElement | null): void {
  if (!id) return;
  if (el) passwordFieldInputs.set(id, el);
  else passwordFieldInputs.delete(id);
}

export function getPasswordFieldInput(id: string): HTMLInputElement | null {
  return id ? (passwordFieldInputs.get(id) ?? null) : null;
}

const prefsStore = createExternalStore({ rev: 0 });

function notify(): void {
  prefsStore.setState((p) => ({ rev: p.rev + 1 }));
}

export function setActivePrefsTabStore(tabId: PrefsTabId): void {
  if (activePrefsTab === tabId) return;
  activePrefsTab = tabId;
  notify();
}

export function setAiConnectionTestState(next: AiConnectionTestState): void {
  aiTestState = { ...next };
  notify();
}

export function setDiscoveredAiModels(models: string[] | null): void {
  discoveredAiModels = Array.isArray(models) && models.length > 0 ? [...models] : null;
  notify();
}

export function clearDiscoveredAiModels(): void {
  if (discoveredAiModels === null) return;
  discoveredAiModels = null;
  notify();
}

export function setPrefsAiProvidersStore(
  providers: PrefsAiProviderItem[],
  selected: string,
): void {
  aiProviders = Array.isArray(providers) && providers.length > 0 ? [...providers] : [...DEFAULT_PREFS_AI_PROVIDERS];
  selectedAiProvider = String(selected || 'custom');
  notify();
}

export function setSelectedAiProviderStore(selected: string): void {
  const next = String(selected || 'custom');
  if (selectedAiProvider === next) return;
  selectedAiProvider = next;
  notify();
}

export function syncCalendarFeedsStore(
  feeds: CalendarFeedViewItem[],
  pendingCount?: number,
): void {
  calendarFeeds = Array.isArray(feeds) ? feeds.map((f) => ({ ...f })) : [];
  if (typeof pendingCount === 'number') {
    calendarPendingProposalsCount = pendingCount;
  }
  notify();
}

/** Brings the calendar feeds into view, further down in the schedule settings. */
export function requestCalendarFeedsScrollStore(): void {
  calendarFeedsScrollRequest += 1;
  notify();
}

export function setCalendarGuideOpenStore(isOpen: boolean): void {
  calendarGuideOpen = Boolean(isOpen);
  notify();
}

export function setCalendarGuideTabStore(tab: CalendarGuideTabId): void {
  calendarGuideTab = tab || 'outlook';
  notify();
}

/** Changes fields of the form: the settings that were loaded, or what the user entered. */
export function patchPrefsForm(values: Partial<PrefsFormValues>): void {
  prefsForm = { ...prefsForm, ...values };
  notify();
}

/** Daily review changes this setting too, so it is read from the settings and not kept in the form. */
export function isSuggestWorkstreamsOn(): boolean {
  return getSettings()?.ai?.suggestWorkstreams !== false;
}

/** The AI part of the form, without the API key. Empty until the form has received the settings. */
export function getAiPrefsValues(): AiPrefsValues {
  if (prefsForm.aiEndpoint === undefined) return {};
  return {
    suggestWorkstreams: isSuggestWorkstreamsOn(),
    enabled: prefsForm.aiEnabled,
    provider: prefsForm.aiProvider,
    endpoint: prefsForm.aiEndpoint,
    model: prefsForm.aiModel,
    language: prefsForm.aiLanguage,
    returnPreset: prefsForm.aiReturnPreset,
  };
}

/** Everything the Save button stores. Fields the form has not received yet are undefined. */
export function getPrefsSaveValues(): PrefsSaveValues {
  return {
    theme: prefsForm.theme,
    laneSort: prefsForm.laneSort,
    weekCutoffWeeks: prefsForm.weekCutoffWeeks,
    workStartTime: prefsForm.workStartTime,
    workEndTime: prefsForm.workEndTime,
    workingDays: prefsForm.workingDays,
    defaultPlannerDuration: prefsForm.defaultPlannerDuration,
    username: prefsForm.username,
    ai: getAiPrefsValues(),
  };
}

/** Makes the API key field read the key from the settings again. The key itself is never stored here. */
export function reloadApiKeyStore(): void {
  apiKeyRevision += 1;
  notify();
}

export function setScanningModelsStore(isScanning: boolean): void {
  isScanningModels = isScanning;
  notify();
}

export function setAiSchemaStore(schema: string): void {
  aiSchema = schema;
  notify();
}

export function patchBulkSummaryStore(state: Partial<BulkSummaryState>): void {
  bulkSummary = { ...bulkSummary, ...state };
  notify();
}

export function setCalendarSyncTabStore(tab: CalendarSyncTabId): void {
  calendarSyncTab = tab;
  notify();
}

export function setCalendarExternalStatusStore(status: CalendarExternalStatus): void {
  calendarExternalStatus = status;
  notify();
}

export function setExternalAgentPromptStore(prompt: string): void {
  externalAgentPrompt = prompt;
  notify();
}

export function resetPrefsStore(): void {
  prefsPanelElement = null;
  externalAgentFilePickerElement = null;
  passwordFieldInputs.clear();
  calendarSyncTab = 'feeds';
  calendarExternalStatus = null;
  externalAgentPrompt = '';
  isScanningModels = false;
  aiSchema = '';
  bulkSummary = { isRunning: false, text: '', percent: 0 };
  prefsForm = {};
  activePrefsTab = 'general';
  aiTestState = { status: 'idle' };
  discoveredAiModels = null;
  aiProviders = [...DEFAULT_PREFS_AI_PROVIDERS];
  selectedAiProvider = 'custom';
  calendarFeeds = [];
  calendarGuideOpen = false;
  calendarFeedsScrollRequest = 0;
  calendarGuideTab = 'outlook';
  calendarPendingProposalsCount = 0;
  notify();
}

export const useActivePrefsTab = (): PrefsTabId => prefsStore.useSelector(() => activePrefsTab);
export const useAiConnectionTestState = (): AiConnectionTestState => prefsStore.useSelector(() => aiTestState);
export const useDiscoveredAiModels = (): string[] | null => prefsStore.useSelector(() => discoveredAiModels);

export function usePrefsAiProviders(): { providers: PrefsAiProviderItem[]; selectedProvider: string } {
  const providers = prefsStore.useSelector(() => aiProviders);
  const selectedProvider = prefsStore.useSelector(() => selectedAiProvider);
  return { providers, selectedProvider };
}

export function useCalendarSyncPrefsState(): {
  feeds: CalendarFeedViewItem[];
  guideOpen: boolean;
  guideTab: CalendarGuideTabId;
  pendingProposalsCount: number;
} {
  const feeds = prefsStore.useSelector(() => calendarFeeds);
  const guideOpen = prefsStore.useSelector(() => calendarGuideOpen);
  const guideTab = prefsStore.useSelector(() => calendarGuideTab);
  const pendingProposalsCount = prefsStore.useSelector(() => calendarPendingProposalsCount);
  return { feeds, guideOpen, guideTab, pendingProposalsCount };
}

export function usePrefsForm(): PrefsFormValues {
  const form = prefsStore.useSelector(() => prefsForm);
  return useMemo(() => ({ ...PREFS_FORM_DEFAULTS, ...form }), [form]);
}

/** Grows whenever the API key field has to read the key from the settings again. */
export const useApiKeyRevision = (): number => prefsStore.useSelector(() => apiKeyRevision);
export const useIsScanningModels = (): boolean => prefsStore.useSelector(() => isScanningModels);
export const useAiSchema = (): string => prefsStore.useSelector(() => aiSchema);
export const useBulkSummary = (): BulkSummaryState => prefsStore.useSelector(() => bulkSummary);
/** Grows whenever the calendar feeds have to be brought into view; 0 if never. */
export const useCalendarFeedsScrollRequest = (): number => prefsStore.useSelector(() => calendarFeedsScrollRequest);
export const useCalendarSyncTab = (): CalendarSyncTabId => prefsStore.useSelector(() => calendarSyncTab);

/** Null until the calendar sync service has reported. */
export const useCalendarExternalStatus = (): CalendarExternalStatus | null =>
  prefsStore.useSelector(() => calendarExternalStatus);
export const useExternalAgentPrompt = (): string => prefsStore.useSelector(() => externalAgentPrompt);

export const prefsAiStoreBridge: PrefsAiBridgeApi = {
  setTestState: setAiConnectionTestState,
  setDiscoveredModels: setDiscoveredAiModels,
  clearDiscoveredModels: clearDiscoveredAiModels,
  setProviders: (nextProviders, nextSelected) =>
    setPrefsAiProvidersStore(nextProviders, nextSelected),
  setSelectedProvider: (nextSelected) => setSelectedAiProviderStore(nextSelected),
  reloadApiKey: reloadApiKeyStore,
  setScanning: setScanningModelsStore,
  setSchema: setAiSchemaStore,
  patchBulkSummary: patchBulkSummaryStore,
};
