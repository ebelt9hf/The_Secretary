import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest';
import React from 'react';
import { act, render, cleanup } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../helpers/load-app-state.js';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { resetAppChromeStore, setCloudSyncUiStore } from '../../src/store/appChromeStore';
import { resetPrefsStore } from '../../src/store/prefsStore';

describe('Preferences User Settings Tab & User Info Promotion', () => {
  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.normalizeLanguageCode = (c) => c || 'en';
    globalThis.applyLocalizedUI = () => {};
    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-init.js'
    ]);
  });

  beforeEach(() => {
    resetPrefsStore();
    resetAppChromeStore();
    document.body.innerHTML = '<div id="prefs-panel"></div>';
    render(React.createElement(PrefsPanel));
    globalThis.activePrefsTab = 'general';
    globalThis.settings = { storageEngine: 'filesystem' };
  });

  afterEach(() => {
    cleanup();
    resetPrefsStore();
    resetAppChromeStore();
    document.body.innerHTML = '';
  });

  it('translates prefs.tabGeneral to "User Settings" across all 15 supported languages', () => {
    expect(globalThis.t('prefs.tabGeneral')).toBe('User Settings');
    const bundle = window.APP_TRANSLATIONS_BUNDLE?.translations;
    expect(bundle).toBeDefined();
    const supportedLangs = ['en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'cs', 'hu', 'pl', 'ro', 'ru', 'sv', 'tr', 'uk'];
    supportedLangs.forEach(lang => {
      const val = bundle['prefs.tabGeneral']?.[lang];
      expect(val).toBeDefined();
      expect(typeof val).toBe('string');
      expect(val.length).toBeGreaterThan(0);
      expect(val).not.toBe('General');
    });
  });

  it('switchPrefsTab("general") shows user info, profile, and language sections in general tab', () => {
    act(() => switchPrefsTab('general'));

    const userInfo = document.getElementById('prefs-sec-user-info');
    const profile = document.getElementById('prefs-sec-profile');
    const lang = document.getElementById('prefs-sec-language');
    const sync = document.getElementById('prefs-sec-sync');

    expect(userInfo.style.display).toBe('block');
    expect(profile.style.display).toBe('block');
    expect(lang.style.display).toBe('block');
    expect(sync.style.display).toBe('none');
  });

  it('switchPrefsTab switches cleanly between general (user settings) and sync tabs', () => {
    // In local mode, sync tab only shows sync section, not cloud user info
    act(() => switchPrefsTab('sync'));
    const userInfo = document.getElementById('prefs-sec-user-info');
    const sync = document.getElementById('prefs-sec-sync');
    const profile = document.getElementById('prefs-sec-profile');

    expect(sync.style.display).toBe('block');
    expect(userInfo.style.display).toBe('none');
    expect(profile.style.display).toBe('none');

    // In firebase mode, sync tab also shows user info
    act(() => setCloudSyncUiStore({ engine: 'firebase' }));
    expect(userInfo.style.display).toBe('block');

    // Switching back to general always shows user info
    act(() => switchPrefsTab('general'));
    expect(sync.style.display).toBe('none');
    expect(userInfo.style.display).toBe('block');
    expect(profile.style.display).toBe('block');
  });

  it('positions prefs-sec-user-info before prefs-sec-profile in rendered PrefsPanel DOM structure', () => {
    const userInfo = document.getElementById('prefs-sec-user-info');
    const profile = document.getElementById('prefs-sec-profile');

    expect(userInfo).not.toBeNull();
    expect(profile).not.toBeNull();
    const rel = userInfo.compareDocumentPosition(profile);
    expect((rel & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(true);
  });
});
