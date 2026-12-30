/**
 * Internationalization engine.
 * Replaces legacy `js/app-i18n.js`.
 */
import { dateFormat } from '../services/dateTime';

const host = (): Record<string, any> => window as unknown as Record<string, any>;

export const APP_LANGUAGE_NAMES: Record<string, string> = {};
export const APP_LANGUAGE_LOCALES: Record<string, string> = {};
export const APP_LANGUAGE_PACKS: Record<string, Record<string, unknown>> = {};

let _translationsLoaded = false;

export function setNestedValue(obj: Record<string, unknown>, compositeKey: string, value: unknown): void {
  if (!obj || typeof obj !== 'object') return;
  const parts = compositeKey.split('.');
  let curr: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') {
      return;
    }
    if (!curr[part] || typeof curr[part] !== 'object') {
      curr[part] = {};
    }
    curr = curr[part] as Record<string, unknown>;
  }
  const lastPart = parts[parts.length - 1];
  if (lastPart === '__proto__' || lastPart === 'constructor' || lastPart === 'prototype') {
    return;
  }
  curr[lastPart] = value;
}

export function processTranslationsBundle(bundle: {
  metadata?: {
    language_names?: Record<string, string>;
    language_locales?: Record<string, string>;
    languages?: string[];
  };
  translations?: Record<string, Record<string, unknown>>;
}): void {
  if (!bundle) return;
  if (bundle.metadata) {
    if (bundle.metadata.language_names) {
      Object.assign(APP_LANGUAGE_NAMES, bundle.metadata.language_names);
    }
    if (bundle.metadata.language_locales) {
      Object.assign(APP_LANGUAGE_LOCALES, bundle.metadata.language_locales);
    }
  }
  const languages = (bundle.metadata && bundle.metadata.languages) || Object.keys(APP_LANGUAGE_NAMES);
  languages.forEach((lang) => {
    if (!APP_LANGUAGE_PACKS[lang]) {
      APP_LANGUAGE_PACKS[lang] = {};
    }
  });

  if (bundle.translations) {
    for (const [compositeKey, langMap] of Object.entries(bundle.translations)) {
      if (!langMap || typeof langMap !== 'object') continue;
      for (const [lang, val] of Object.entries(langMap)) {
        if (!APP_LANGUAGE_PACKS[lang]) APP_LANGUAGE_PACKS[lang] = {};
        setNestedValue(APP_LANGUAGE_PACKS[lang], compositeKey, val);
      }
    }
  }
  _translationsLoaded = true;
  if (typeof document !== 'undefined' && document.body) {
    applyLocalizedUI();
  }
}

export async function initTranslations(): Promise<void> {
  if (_translationsLoaded) return;

  if (typeof window !== 'undefined' && host().APP_TRANSLATIONS_BUNDLE) {
    await Promise.resolve();
    processTranslationsBundle(host().APP_TRANSLATIONS_BUNDLE);
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as unknown as Record<string, any>;
  if (typeof g.require !== 'undefined' && typeof g.process !== 'undefined') {
    try {
      const fs = g.require('fs');
      const path = g.require('path');
      const jsPath = path.join(g.process.cwd(), 'js', 'translations.js');
      if (fs.existsSync(jsPath)) {
        const content = fs.readFileSync(jsPath, 'utf8');
        const match = content.match(/window\.APP_TRANSLATIONS_BUNDLE\s*=\s*(\{[\s\S]*\});?\s*$/);
        if (match) {
          processTranslationsBundle(JSON.parse(match[1]));
          return;
        }
      }
    } catch (e) {
      console.error('Node fallback for translations loading failed:', e);
    }
  }
}

export function normalizeLanguageCode(lang: unknown): string {
  const value = String(lang || '').trim().toLowerCase();
  if (!value) return 'en';
  if (APP_LANGUAGE_PACKS[value]) return value;
  const prefix = value.slice(0, 2);
  if (APP_LANGUAGE_PACKS[prefix]) return prefix;
  return 'en';
}

export function getBrowserLanguageCode(): string {
  const nav =
    typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length
        ? navigator.languages
        : [navigator.language || 'en']
      : ['en'];
  for (const raw of nav) {
    const code = normalizeLanguageCode(raw);
    if (APP_LANGUAGE_PACKS[code]) return code;
  }
  return 'en';
}

export function getAppLanguage(): string {
  const w = typeof window !== 'undefined' ? host() : {};
  return normalizeLanguageCode(w.appLanguage || w.settings?.language || 'en');
}

export function getAppLocale(lang: string = getAppLanguage()): string {
  return APP_LANGUAGE_LOCALES[normalizeLanguageCode(lang)] || 'en-US';
}

export function getLanguagePack(lang: string = getAppLanguage()): Record<string, unknown> {
  return APP_LANGUAGE_PACKS[normalizeLanguageCode(lang)] || APP_LANGUAGE_PACKS.en || {};
}

export function getNestedValue(obj: Record<string, unknown> | undefined, path: string): unknown {
  return String(path || '')
    .split('.')
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === 'object' && Object.prototype.hasOwnProperty.call(acc, key)
          ? (acc as Record<string, unknown>)[key]
          : undefined,
      obj,
    );
}

export function interpolate(template: unknown, vars: Record<string, unknown> = {}): string {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) => {
    const value = vars[key];
    return value == null ? '' : String(value);
  });
}

export function t(key: string, varsOrFallback: Record<string, unknown> | string = {}): string {
  const vars: Record<string, unknown> =
    typeof varsOrFallback === 'string' ? { fallback: varsOrFallback } : varsOrFallback || {};
  const targetLang = typeof vars.lang === 'string' ? vars.lang : null;
  const langPack = targetLang ? getLanguagePack(targetLang) : getLanguagePack();
  const fallbackPack = APP_LANGUAGE_PACKS.en;
  let value = getNestedValue(langPack, key);
  if (value == null) value = getNestedValue(fallbackPack, key);
  if (value == null && vars.fallback !== undefined) value = vars.fallback;
  if (Array.isArray(value)) return value as unknown as string;
  if (typeof value === 'function') return (value as (v: Record<string, unknown>) => string)(vars);
  const result = value != null ? value : vars.fallback ? vars.fallback : key;
  return interpolate(result, vars);
}

export function word(nounKey: string, count: number): string {
  const pack = getLanguagePack();
  const entry =
    getNestedValue(pack, `nouns.${nounKey}`) ||
    getNestedValue(APP_LANGUAGE_PACKS.en, `nouns.${nounKey}`) ||
    [nounKey, `${nounKey}s`];
  return Array.isArray(entry) ? (count === 1 ? String(entry[0]) : String(entry[1])) : String(entry);
}

export function formatMonthShort(date: Date): string {
  return dateFormat(getAppLocale(), { month: 'short' }).format(date);
}

export function getDayName(index: number): string {
  const days = t('week.dayNames') as unknown;
  return Array.isArray(days) ? String(days[index] || t('week.unknown')) : t('week.unknown');
}

const DEFAULT_SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Português' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'pl', label: 'Polski' },
  { code: 'ru', label: 'Русский' },
  { code: 'uk', label: 'Українська' },
  { code: 'sv', label: 'Svenska' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'cs', label: 'Čeština' },
  { code: 'ro', label: 'Română' },
  { code: 'hu', label: 'Magyar' },
];

export function getSupportedLanguages(): Array<{ code: string; label: string }> {
  const entries = Object.entries(APP_LANGUAGE_NAMES);
  if (entries.length > 0) {
    return entries.map(([code, label]) => ({ code, label }));
  }
  return DEFAULT_SUPPORTED_LANGUAGES.map((item) => ({ ...item }));
}

export function applyLocalizedUI(): void {
  const currentLang = getAppLanguage();
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  if (typeof window !== 'undefined') {
    const w = host();
    if (w.StateBus && typeof w.StateBus.emit === 'function') {
      try {
        w.StateBus.emit('i18n:change', { lang: currentLang });
      } catch {}
    }
    if (window.__secretaryEventBus && typeof window.__secretaryEventBus.emit === 'function') {
      try {
        window.__secretaryEventBus.emit('settings:changed', { key: 'language', value: currentLang });
      } catch {}
    }
  }
}

export function setAppLanguage(lang: string, { persist = true }: { persist?: boolean } = {}): string {
  const normalized = normalizeLanguageCode(lang);
  if (typeof window !== 'undefined') {
    const w = host();
    w.appLanguage = normalized;
    if (w.settings) {
      w.settings.language = normalized;
      if (persist && typeof w.saveLocalSettings === 'function') w.saveLocalSettings();
    }
  }
  applyLocalizedUI();
  return normalized;
}

export const setLanguage = setAppLanguage;

export function installI18nModule(): void {
  if (typeof window === 'undefined') return;
  const w = host();
  w.APP_LANGUAGE_NAMES = APP_LANGUAGE_NAMES;
  w.APP_LANGUAGE_LOCALES = APP_LANGUAGE_LOCALES;
  w.APP_LANGUAGE_PACKS = APP_LANGUAGE_PACKS;
  w.normalizeLanguageCode = normalizeLanguageCode;
  w.getBrowserLanguageCode = getBrowserLanguageCode;
  w.getAppLanguage = getAppLanguage;
  w.getAppLocale = getAppLocale;
  w.getLanguagePack = getLanguagePack;
  w.getNestedValue = getNestedValue;
  w.getSupportedLanguages = getSupportedLanguages;
  w.t = t;
  w.word = word;
  w.formatMonthShort = formatMonthShort;
  w.getDayName = getDayName;
  w.applyLocalizedUI = applyLocalizedUI;
  w.setAppLanguage = setAppLanguage;
  w.setLanguage = setLanguage;

  if (w.APP_TRANSLATIONS_BUNDLE && !_translationsLoaded) {
    processTranslationsBundle(w.APP_TRANSLATIONS_BUNDLE);
  }
  w.initTranslationsPromise = initTranslations();
}
