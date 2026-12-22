/**
 * Canonical application constants shared across services, modules, and UI.
 */

export const CANONICAL_LANGUAGE_NAMES: Readonly<Record<string, string>> = Object.freeze({
  en: 'English',
  de: 'Deutsch (German)',
  fr: 'Français (French)',
  cs: 'Čeština (Czech)',
  es: 'Español (Spanish)',
  hu: 'Magyar (Hungarian)',
  it: 'Italiano (Italian)',
  nl: 'Nederlands (Dutch)',
  pl: 'Polski (Polish)',
  pt: 'Português (Portuguese)',
  ro: 'Română (Romanian)',
  ru: 'Русский (Russian)',
  sv: 'Svenska (Swedish)',
  tr: 'Türkçe (Turkish)',
  uk: 'Українська (Ukrainian)',
});

export function getLanguageNamesMap(): Readonly<Record<string, string>> {
  const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : undefined;
  const runtime = w?.APP_LANGUAGE_NAMES as Record<string, string> | undefined;
  if (runtime && typeof runtime === 'object' && Object.keys(runtime).length > 0) {
    return runtime;
  }
  return CANONICAL_LANGUAGE_NAMES;
}

export function getLanguageName(code: string | null | undefined, fallback = 'English'): string {
  const key = String(code || '').trim().toLowerCase().split('-')[0];
  const map = getLanguageNamesMap();
  return map[key] || CANONICAL_LANGUAGE_NAMES[key] || fallback;
}
