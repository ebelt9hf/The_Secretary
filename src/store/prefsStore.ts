import { useSyncExternalStore } from 'react';
import type {
  AiConnectionTestState,
  CalendarFeedViewItem,
  CalendarGuideTabId,
  PrefsAiProviderItem,
  PrefsTabId,
} from '../types/secretary';

export const DEFAULT_PREFS_AI_PROVIDERS: PrefsAiProviderItem[] = [
  {
    id: 'lmstudio',
    name: 'LM Studio',
    tag: 'Local • Fast Setup',
    descKey: 'setupWizard.providerLmStudioDesc',
    linkUrl: 'https://lmstudio.ai',
    endpoint: 'http://127.0.0.1:1234/v1',
    model: 'qwen2.5-coder-7b-instruct',
    apiKey: 'lm-studio',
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
  },
];

let activePrefsTab: PrefsTabId = 'general';
let aiTestState: AiConnectionTestState = { status: 'idle' };
let discoveredAiModels: string[] | null = null;
let aiProviders: PrefsAiProviderItem[] = [...DEFAULT_PREFS_AI_PROVIDERS];
let selectedAiProvider = 'custom';
let calendarFeeds: CalendarFeedViewItem[] = [];
let calendarGuideOpen = false;
let calendarGuideTab: CalendarGuideTabId = 'outlook';
let calendarPendingProposalsCount = 0;

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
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

export function setCalendarGuideOpenStore(isOpen: boolean): void {
  calendarGuideOpen = Boolean(isOpen);
  notify();
}

export function setCalendarGuideTabStore(tab: CalendarGuideTabId): void {
  calendarGuideTab = tab || 'outlook';
  notify();
}

export function resetPrefsStore(): void {
  activePrefsTab = 'general';
  aiTestState = { status: 'idle' };
  discoveredAiModels = null;
  aiProviders = [...DEFAULT_PREFS_AI_PROVIDERS];
  selectedAiProvider = 'custom';
  calendarFeeds = [];
  calendarGuideOpen = false;
  calendarGuideTab = 'outlook';
  calendarPendingProposalsCount = 0;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useActivePrefsTab(): PrefsTabId {
  return useSyncExternalStore(subscribe, () => activePrefsTab, () => activePrefsTab);
}

export function useAiConnectionTestState(): AiConnectionTestState {
  return useSyncExternalStore(subscribe, () => aiTestState, () => aiTestState);
}

export function useDiscoveredAiModels(): string[] | null {
  return useSyncExternalStore(subscribe, () => discoveredAiModels, () => discoveredAiModels);
}

export function usePrefsAiProviders(): { providers: PrefsAiProviderItem[]; selectedProvider: string } {
  const providers = useSyncExternalStore(subscribe, () => aiProviders, () => aiProviders);
  const selectedProvider = useSyncExternalStore(
    subscribe,
    () => selectedAiProvider,
    () => selectedAiProvider,
  );
  return { providers, selectedProvider };
}

export function useCalendarSyncPrefsState(): {
  feeds: CalendarFeedViewItem[];
  guideOpen: boolean;
  guideTab: CalendarGuideTabId;
  pendingProposalsCount: number;
} {
  const feeds = useSyncExternalStore(subscribe, () => calendarFeeds, () => calendarFeeds);
  const guideOpen = useSyncExternalStore(subscribe, () => calendarGuideOpen, () => calendarGuideOpen);
  const guideTab = useSyncExternalStore(subscribe, () => calendarGuideTab, () => calendarGuideTab);
  const pendingProposalsCount = useSyncExternalStore(
    subscribe,
    () => calendarPendingProposalsCount,
    () => calendarPendingProposalsCount,
  );
  return { feeds, guideOpen, guideTab, pendingProposalsCount };
}
