import { useCallback } from 'react';
import { useStateBus } from './stateBus';

export interface SupportedLanguageOption {
  code: string;
  label: string;
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguageOption[] = [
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
] as const;

/**
 * Returns the 15 supported UI/note languages from `window.getSupportedLanguages`
 * when available, falling back to `SUPPORTED_LANGUAGES` in isolated tests.
 */
export function getSupportedLanguages(): readonly SupportedLanguageOption[] {
  if (typeof window !== 'undefined' && typeof window.getSupportedLanguages === 'function') {
    const languages = window.getSupportedLanguages();
    if (Array.isArray(languages) && languages.length > 0) {
      return languages;
    }
  }
  return SUPPORTED_LANGUAGES;
}

/**
 * Translate a key via global Secretary i18n helper `window.t`, falling back cleanly
 * when the translation bundle has not been loaded (e.g., isolated component tests).
 */
export function translate(
  key: string,
  fallback?: string,
  params?: Record<string, string | number>,
): string {
  if (typeof window !== 'undefined' && typeof window.t === 'function') {
    const vars = params ? { ...params, ...(fallback ? { fallback } : {}) } : fallback ? { fallback } : undefined;
    const resolved = vars ? window.t(key, vars) : window.t(key);
    if (typeof resolved === 'string' && resolved.length > 0 && (resolved !== key || !fallback)) {
      return resolved;
    }
  }
  if (!fallback) return key;
  if (!params) return fallback;
  return fallback.replace(/\{(\w+)\}/g, (_, k) => (params[k] == null ? '' : String(params[k])));
}

function getLanguageSnapshot(): string {
  if (typeof window !== 'undefined' && typeof window.getAppLanguage === 'function') {
    return window.getAppLanguage() || 'en';
  }
  return 'en';
}

/**
 * React hook subscribing to Secretary language changes via StateBus (`i18n:change`).
 */
export function useI18n() {
  const lang = useStateBus('i18n:change', getLanguageSnapshot);
  const t = useCallback(
    (key: string, fallback?: string, params?: Record<string, string | number>) =>
      translate(key, fallback, params),
    [lang],
  );
  return { lang, t };
}
