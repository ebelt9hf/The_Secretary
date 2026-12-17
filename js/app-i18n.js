'use strict';

// ── Secretary: Internationalization ──

const APP_LANGUAGE_NAMES = {};
const APP_LANGUAGE_LOCALES = {};
const APP_LANGUAGE_PACKS = {};

let _translationsLoaded = false;

function setNestedValue(obj, compositeKey, value) {
  if (!obj || typeof obj !== 'object') return;
  const parts = compositeKey.split('.');
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') {
      return;
    }
    if (!curr[part] || typeof curr[part] !== 'object') {
      curr[part] = {};
    }
    curr = curr[part];
  }
  const lastPart = parts[parts.length - 1];
  if (lastPart === '__proto__' || lastPart === 'constructor' || lastPart === 'prototype') {
    return;
  }
  curr[lastPart] = value;
}

function processTranslationsBundle(bundle) {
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
  languages.forEach(lang => {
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

async function initTranslations() {
  if (_translationsLoaded) return;

  // Primary: translations injected as a global via <script src="js/translations.js">.
  // This works universally across file://, http://, Vite, and Electron.
  if (typeof window !== 'undefined' && window.APP_TRANSLATIONS_BUNDLE) {
    await Promise.resolve();
    processTranslationsBundle(window.APP_TRANSLATIONS_BUNDLE);
    return;
  }

  // Fallback for Node test environments
  if (typeof require !== 'undefined') {
    try {
      const fs = require('fs');
      const path = require('path');
      const jsPath = path.join(__dirname, 'translations.js');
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

if (typeof window !== 'undefined') {
  window.initTranslationsPromise = initTranslations();
} else {
  initTranslations();
}

function normalizeLanguageCode(lang) {
  const value = String(lang || '').trim().toLowerCase();
  if (!value) return 'en';
  if (APP_LANGUAGE_PACKS[value]) return value;
  const prefix = value.slice(0, 2);
  if (APP_LANGUAGE_PACKS[prefix]) return prefix;
  return 'en';
}

function getBrowserLanguageCode() {
  const nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']);
  for (const raw of nav) {
    const code = normalizeLanguageCode(raw);
    if (APP_LANGUAGE_PACKS[code]) return code;
  }
  return 'en';
}

function getAppLanguage() {
  return normalizeLanguageCode((typeof appLanguage !== 'undefined' && appLanguage) || (typeof settings !== 'undefined' && settings?.language) || 'en');
}

function getAppLocale(lang = getAppLanguage()) {
  return APP_LANGUAGE_LOCALES[normalizeLanguageCode(lang)] || 'en-US';
}

function getLanguagePack(lang = getAppLanguage()) {
  return APP_LANGUAGE_PACKS[normalizeLanguageCode(lang)] || APP_LANGUAGE_PACKS.en;
}

function getNestedValue(obj, path) {
  return String(path || '').split('.').reduce((acc, key) => (acc && Object.prototype.hasOwnProperty.call(acc, key)) ? acc[key] : undefined, obj);
}

function interpolate(template, vars = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) => {
    const value = vars[key];
    return value == null ? '' : String(value);
  });
}

function t(key, vars = {}) {
  if (typeof vars === 'string') {
    vars = { fallback: vars };
  }
  const targetLang = vars && vars.lang ? vars.lang : null;
  const langPack = targetLang ? getLanguagePack(targetLang) : getLanguagePack();
  const fallbackPack = APP_LANGUAGE_PACKS.en;
  let value = getNestedValue(langPack, key);
  if (value == null) value = getNestedValue(fallbackPack, key);
  if (value == null && vars && vars.fallback !== undefined) value = vars.fallback;
  if (Array.isArray(value)) return value;
  if (typeof value === 'function') return value(vars);
  const result = value != null ? value : (vars && vars.fallback ? vars.fallback : key);
  return interpolate(result, vars);
}

function word(nounKey, count) {
  const pack = getLanguagePack();
  const entry = getNestedValue(pack, `nouns.${nounKey}`) || getNestedValue(APP_LANGUAGE_PACKS.en, `nouns.${nounKey}`) || [nounKey, nounKey + 's'];
  return Array.isArray(entry) ? (count === 1 ? entry[0] : entry[1]) : String(entry);
}

function formatMonthShort(date) {
  return new Intl.DateTimeFormat(getAppLocale(), { month: 'short' }).format(date);
}

function getDayName(index) {
  const days = t('week.dayNames');
  return Array.isArray(days) ? (days[index] || t('week.unknown')) : t('week.unknown');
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

function getSupportedLanguages() {
  const entries = Object.entries(APP_LANGUAGE_NAMES);
  if (entries.length > 0) {
    return entries.map(([code, label]) => ({ code, label }));
  }
  return DEFAULT_SUPPORTED_LANGUAGES.map(item => ({ ...item }));
}

function applyLocalizedUI() {
  const currentLang = getAppLanguage();
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  if (typeof window !== 'undefined') {
    if (window.DailyReviewController && typeof window.DailyReviewController.localizeUI === 'function') {
      try { window.DailyReviewController.localizeUI(); } catch (e) { }
    }
    if (typeof updateLLMToolbarVisibility === 'function') {
      try { updateLLMToolbarVisibility(); } catch (e) { }
    }
    if (typeof updateLocalStorageCardState === 'function') {
      try { updateLocalStorageCardState(); } catch (e) { }
    } else if (typeof window.updateLocalStorageCardState === 'function') {
      try { window.updateLocalStorageCardState(); } catch (e) { }
    }
    if (window.StateBus && typeof window.StateBus.emit === 'function') {
      try { window.StateBus.emit('i18n:change', { lang: currentLang }); } catch (e) { }
    }
    if (window.__secretaryEventBus && typeof window.__secretaryEventBus.emit === 'function') {
      try { window.__secretaryEventBus.emit('settings:changed', { key: 'language', value: currentLang }); } catch (e) { }
    }
  }
}

function setAppLanguage(lang, { persist = true } = {}) {
  const normalized = normalizeLanguageCode(lang);
  if (typeof appLanguage !== 'undefined') {
    appLanguage = normalized;
  } else if (typeof globalThis !== 'undefined') {
    globalThis.appLanguage = normalized;
  }
  if (typeof settings !== 'undefined' && settings) {
    settings.language = normalized;
    if (persist && typeof saveLocalSettings === 'function') saveLocalSettings();
  }
  applyLocalizedUI();
  return normalized;
}

const setLanguage = setAppLanguage;

if (typeof window !== 'undefined') {
  window.normalizeLanguageCode = normalizeLanguageCode;
  window.getBrowserLanguageCode = getBrowserLanguageCode;
  window.getAppLanguage = getAppLanguage;
  window.getAppLocale = getAppLocale;
  window.getLanguagePack = getLanguagePack;
  window.getSupportedLanguages = getSupportedLanguages;
  window.t = t;
  window.applyLocalizedUI = applyLocalizedUI;
  window.setAppLanguage = setAppLanguage;
  window.setLanguage = setLanguage;
}

