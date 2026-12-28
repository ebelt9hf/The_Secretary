import { setDocumentMetaContent } from '../store/appChromeStore';
import { touchSettings } from '../store/domain/settingsStore';

/**
 * Settings persistence and theme application.
 * Replaces legacy `js/app-settings.js`.
 */

declare const getBrowserLanguageCode: (() => string) | undefined;
declare function normalizeLanguageCode(code?: string): string;
declare function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown>;
declare function applyLocalizedUI(): void;
declare function broadcastSync(payload: unknown): void;
declare const rootHandle: unknown;
declare const StorageAPI: {
  writeSettings: (settings: unknown) => Promise<void>;
};
declare let appLanguage: string;
declare let plannerWorkingDays: number[];
declare let weekCutoffWeeks: number;
declare let workStartTime: string;
declare let workEndTime: string;
declare let defaultPlannerDuration: number;

interface LocalSettingsShape {
  ui?: {
    theme?: string;
    colors?: Record<string, string>;
    accent?: string;
    workingDays?: number[];
    weekCutoffWeeks?: string | number;
    workStartTime?: string;
    workEndTime?: string;
    defaultPlannerDuration?: string | number;
  };
  folder?: { last: string | null };
  language?: string;
  workingLanguage?: string;
  ai?: Record<string, unknown>;
  [key: string]: unknown;
}

declare const settings: LocalSettingsShape;

// Settings: defaults, saving in this browser and in the workspace folder, and applying the theme.

// Defaults for the settings repository (appState.ts)
export function createDefaultSettings() {
  return {
    ui: {
      theme: 'system',
      colors: {},
    },
    folder: { last: null },
    language: typeof getBrowserLanguageCode === 'function' ? getBrowserLanguageCode() : 'en',
    workingLanguage: 'en',
    ai: {
      enabled: false,
      provider: 'custom',
      endpoint: 'http://localhost:1234/v1',
      apiKey: '',
      model: 'qwen2.5-coder-7b-instruct',
      language: 'auto',
      returnPreset: 'full',
    },
  };
}

export function _sanitizeSettingsForStorage(s: unknown): Record<string, unknown> {
  if (!s || typeof s !== 'object') return {};
  const safe: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(s as Record<string, unknown>)) {
    if (key === 'ai') {
      const safeAi: Record<string, unknown> = {};
      if (val && typeof val === 'object') {
        for (const [aiKey, aiVal] of Object.entries(val as Record<string, unknown>)) {
          if (aiKey !== 'apiKey' && aiKey !== 'apiKeyEnc') {
            safeAi[aiKey] = aiVal;
          }
        }
      }
      safe.ai = safeAi;
    } else {
      safe[key] = val;
    }
  }
  return safe;
}

export function loadLocalSettings() {
  try {
    const raw = localStorage.getItem('secretaryLocalSettings');
    if (raw) {
      deepMerge(settings, JSON.parse(raw));
    }
    const defaultLang = (typeof getBrowserLanguageCode === 'function' ? getBrowserLanguageCode() : 'en');
    settings.language = normalizeLanguageCode(settings.language || appLanguage || defaultLang);
    appLanguage = settings.language;
    plannerWorkingDays = settings.ui?.workingDays || [1, 2, 3, 4, 5];
    if (!raw) saveLocalSettings();
  } catch (e) { console.warn('Could not load local settings', e); }
}
export function saveLocalSettings() {
  try {
    if (!settings.ui) settings.ui = {};
    settings.ui.workingDays = plannerWorkingDays;
    const sanitized = _sanitizeSettingsForStorage(settings);
    localStorage.setItem('secretaryLocalSettings', JSON.stringify(sanitized));
  } catch (e) { console.warn('Could not save local settings', e); }
  // The settings change in place; this tells React.
  touchSettings();
}

let _themeMediaListenerBound = false;
let _themeStorageListenerBound = false;

export function _syncThemeAttributes(themeVal: string): void {
  const normalized = (themeVal === 'dark' || themeVal === 'light') ? themeVal : 'system';
  setDocumentMetaContent('color-scheme', normalized === 'system' ? 'light dark' : normalized);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = normalized === 'system' ? (prefersDark ? 'dark' : 'light') : normalized;
  document.documentElement.setAttribute('data-theme', resolved);
  if (document.body) {
    document.body.setAttribute('data-theme', resolved);
  }
  const pwaManager = window.PwaManager as { syncThemeColor?: (theme: string) => void } | undefined;
  if (pwaManager && typeof pwaManager.syncThemeColor === 'function') {
    pwaManager.syncThemeColor(resolved);
  } else {
    setDocumentMetaContent('theme-color', resolved === 'dark' ? '#090e18' : '#1e1b4b');
  }
}

export function applySettings() {
  // theme attribute (dark/light/system)
  const themeVal = (settings.ui && settings.ui.theme) || 'system';
  _syncThemeAttributes(themeVal);

  if (!_themeMediaListenerBound && window.matchMedia) {
    _themeMediaListenerBound = true;
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        const curTheme = (settings.ui && settings.ui.theme) || 'system';
        if (curTheme === 'system') _syncThemeAttributes('system');
      };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSchemeChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onSchemeChange);
    } catch (e) {}
  }

  if (!_themeStorageListenerBound && typeof window !== 'undefined') {
    _themeStorageListenerBound = true;
    window.addEventListener('storage', (ev) => {
      if (ev.key === 'secretaryLocalSettings' && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue);
          const nextTheme = (parsed && parsed.ui && parsed.ui.theme) || 'system';
          if (settings.ui) settings.ui.theme = nextTheme;
          _syncThemeAttributes(nextTheme);
        } catch (e) {}
      }
    });
  }

  const appBridge = window.AppBridge as { theme?: { notifyChanged?: (theme: string) => void } } | undefined;
  if (appBridge?.theme?.notifyChanged) {
    appBridge.theme.notifyChanged(themeVal);
  }

  // Clear legacy inline color overrides on root that break CSS theme switching
  const rootStyle = document.documentElement.style;
  ['--bg', '--text', '--card-bg', '--card-bg-alt', '--todo-rank-bg', '--todo-rank-text'].forEach(prop => {
    rootStyle.removeProperty(prop);
  });

  // Apply custom accent color if defined
  if (settings.ui && settings.ui.accent) {
    rootStyle.setProperty('--accent', settings.ui.accent);
  } else {
    rootStyle.removeProperty('--accent');
  }

  // Apply week cutoff if stored in settings
  if (settings.ui && settings.ui.weekCutoffWeeks) {
    weekCutoffWeeks = Math.max(1, Math.min(104, parseInt(String(settings.ui.weekCutoffWeeks), 10) || 8));
    try { localStorage.setItem('secretaryWeekCutoff', String(weekCutoffWeeks)); } catch(e) {}
  }
  // Apply work schedule from settings
  if (settings.ui && settings.ui.workStartTime) {
    workStartTime = settings.ui.workStartTime;
    try { localStorage.setItem('secretaryWorkStart', workStartTime); } catch(e) {}
  }
  if (settings.ui && settings.ui.workEndTime) {
    workEndTime = settings.ui.workEndTime;
    try { localStorage.setItem('secretaryWorkEnd', workEndTime); } catch(e) {}
  }
  if (settings.ui && settings.ui.defaultPlannerDuration) {
    defaultPlannerDuration = parseInt(String(settings.ui.defaultPlannerDuration), 10) || 30;
    try { localStorage.setItem('secretaryDefaultDuration', String(defaultPlannerDuration)); } catch(e) {}
  }
  if (settings.ui && settings.ui.workingDays) {
    plannerWorkingDays = settings.ui.workingDays;
    try { localStorage.setItem('secretaryWorkingDays', JSON.stringify(plannerWorkingDays)); } catch(e) {}
  }
  const defaultLang = (typeof getBrowserLanguageCode === 'function' ? getBrowserLanguageCode() : 'en');
  appLanguage = normalizeLanguageCode(settings.language || appLanguage || defaultLang);
  applyLocalizedUI();
}

let _saveFolderSettingsTimer: ReturnType<typeof setTimeout> | null = null;
export function saveFolderSettingsDebounced() {
  if (typeof rootHandle === 'undefined' || !rootHandle) return;
  if (_saveFolderSettingsTimer) clearTimeout(_saveFolderSettingsTimer);
  _saveFolderSettingsTimer = setTimeout(async () => {
    try {
      await StorageAPI.writeSettings(settings);
      broadcastSync({ type: 'SETTINGS_UPDATED', settings });
      console.log('Auto-saved settings to folder');
    } catch (e) {
      console.warn('Failed to auto-save settings to folder', e);
    }
  }, 500);
}


export function installSettingsModule(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  g.settings = createDefaultSettings();
  if (typeof globalThis !== "undefined") {
    (globalThis as unknown as Record<string, unknown>).settings = g.settings;
  }
  const exportsObj: Record<string, unknown> = {
    _sanitizeSettingsForStorage,
    loadLocalSettings,
    saveLocalSettings,
    _syncThemeAttributes,
    applySettings,
    saveFolderSettingsDebounced
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
