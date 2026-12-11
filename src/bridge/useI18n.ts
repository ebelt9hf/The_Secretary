import { useCallback } from 'react';
import { useStateBus } from './stateBus';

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
