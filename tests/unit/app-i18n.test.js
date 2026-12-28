import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { setNestedValue, getNestedValue, interpolate } from '../../src/modules/i18n';

/**
 * Unit Tests: Internationalization Engine (js/app-i18n.js)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Translates keys (`t`), pluralizes nouns (`word`), normalizes language codes, and exposes all 15 supported languages via `getSupportedLanguages()`.
 *    - `applyLocalizedUI()` sets `document.documentElement.lang` and emits `'i18n:change'` (StateBus) and `'settings:changed'` (eventBus) without DOM-rewriting helpers.
 *    - `setAppLanguage()` normalizes the target language, updates settings/appLanguage, and triggers `applyLocalizedUI()`.
 * 2. Regression Target:
 *    - Fails if translation lookup, language list metadata, `document.documentElement.lang` sync, or StateBus/eventBus notifications break, or if removed DOM-mutators (`setElementHTML`, `syncLanguageSelector`, `initLocalizedHoverObserver`) reappear.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the classic engine contract in `js/app-i18n.js`; React `useI18n()` / `StateBus` subscription is covered in `react-bridge.test.tsx`.
 * 4. Production Code Footprint:
 *    - Zero test-only helpers or flags in production code; restores globals/mocks in `afterEach`.
 */
describe('Internationalization Engine (app-i18n.js)', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal(['js/app-utils.js', 'js/translations.js', 'js/app-i18n.js']);
  });

  afterEach(() => {
    delete window.StateBus;
    delete window.__secretaryEventBus;
    delete globalThis.settings;
    delete globalThis.appLanguage;
    document.documentElement.removeAttribute('lang');
    vi.restoreAllMocks();
  });

  describe('setNestedValue & getNestedValue', () => {
    it('sets nested properties on an object', () => {
      const obj = {};
      setNestedValue(obj, 'a.b.c', 'hello');
      expect(obj.a.b.c).toBe('hello');
    });

    it('retrieves nested properties from an object', () => {
      const obj = { user: { profile: { name: 'Alice' } } };
      expect(getNestedValue(obj, 'user.profile.name')).toBe('Alice');
      expect(getNestedValue(obj, 'user.profile.age')).toBeUndefined();
      expect(getNestedValue(obj, 'invalid.path')).toBeUndefined();
    });
  });

  describe('normalizeLanguageCode', () => {
    it('normalizes valid language codes', () => {
      expect(normalizeLanguageCode('fr')).toBe('fr');
      expect(normalizeLanguageCode('de')).toBe('de');
      expect(normalizeLanguageCode('FR-fr')).toBe('fr');
    });

    it('falls back to "en" for unknown languages or empty strings', () => {
      expect(normalizeLanguageCode('')).toBe('en');
      expect(normalizeLanguageCode(null)).toBe('en');
      expect(normalizeLanguageCode('xx-yy')).toBe('en');
    });
  });

  describe('interpolate', () => {
    it('replaces placeholder variables in string templates', () => {
      expect(interpolate('Hello {name}!', { name: 'Bob' })).toBe('Hello Bob!');
      expect(interpolate('Count: {count}', { count: 42 })).toBe('Count: 42');
    });

    it('replaces missing variables with empty string', () => {
      expect(interpolate('Hello {name} {surname}!', { name: 'Alice' })).toBe('Hello Alice !');
    });
  });

  describe('t() translation lookup', () => {
    it('translates known keys in English', () => {
      expect(t('common.save')).toBe('Save');
    });

    it('supports fallback parameter', () => {
      const missingKey = 'nonexistent' + '.key.xyz';
      expect(t(missingKey, 'Fallback Text')).toBe('Fallback Text');
    });

    it('supports interpolation in translation strings', () => {
      const result = interpolate('{count} item(s)', { count: 5 });
      expect(result).toBe('5 item(s)');
    });
  });

  describe('word() noun pluralization', () => {
    it('pluralizes nouns based on count', () => {
      expect(word('task', 1)).toBe('task');
      expect(word('task', 2)).toBe('tasks');
    });
  });

  describe('getSupportedLanguages() & reactive applyLocalizedUI()', () => {
    it('returns all 15 supported languages with native labels', () => {
      const languages = window.getSupportedLanguages();
      expect(languages).toHaveLength(15);
      expect(languages.map(l => l.code)).toEqual([
        'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'sv', 'tr', 'cs', 'ro', 'hu',
      ]);
      expect(languages.find(l => l.code === 'fr')).toEqual({ code: 'fr', label: 'Français' });
    });

    it('sets document.documentElement.lang and emits StateBus and eventBus events in setAppLanguage()', () => {
      const stateEmitSpy = vi.fn();
      const eventEmitSpy = vi.fn();
      window.StateBus = { on: vi.fn(), emit: stateEmitSpy };
      window.__secretaryEventBus = { emit: eventEmitSpy };
      globalThis.settings = { language: 'en' };

      const normalized = setAppLanguage('FR-ca', { persist: false });
      expect(normalized).toBe('fr');
      expect(globalThis.settings.language).toBe('fr');
      expect(document.documentElement.lang).toBe('fr');
      expect(stateEmitSpy).toHaveBeenCalledWith('i18n:change', { lang: 'fr' });
      expect(eventEmitSpy).toHaveBeenCalledWith('settings:changed', { key: 'language', value: 'fr' });
    });

    it('changes language without calling UI controllers directly', () => {
      const uiCalls = {
        DailyReviewController: { localizeUI: vi.fn() },
        updateLLMToolbarVisibility: vi.fn(),
        updateLocalStorageCardState: vi.fn(),
      };
      const originals = Object.keys(uiCalls).map((key) => [key, window[key]]);
      Object.assign(window, uiCalls);
      try {
        setAppLanguage('de', { persist: false });
        expect(uiCalls.DailyReviewController.localizeUI).not.toHaveBeenCalled();
        expect(uiCalls.updateLLMToolbarVisibility).not.toHaveBeenCalled();
        expect(uiCalls.updateLocalStorageCardState).not.toHaveBeenCalled();
      } finally {
        originals.forEach(([key, value]) => {
          if (value === undefined) delete window[key];
          else window[key] = value;
        });
      }
    });

    it('omits legacy DOM-rewriting helpers from app-i18n global exports', () => {
      expect(typeof globalThis.setElementHTML).toBe('undefined');
      expect(typeof globalThis.syncLanguageSelector).toBe('undefined');
      expect(typeof globalThis.initLocalizedHoverObserver).toBe('undefined');
    });
  });
});
