import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { AccountModals } from '../../src/components/modals/AccountModals';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { TopbarNav } from '../../src/components/TopbarNav';
import { handleLogOffUI } from '../../src/modules/cloudAccount';
import { registerModalElement, resetModalStore } from '../../src/store/modalStore';
import '../helpers/load-app-state.js';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

describe('Web Log Off & Cloud Login Security Notice (tests/unit/app-web-logoff-and-security-notice.test.js)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetModalStore();
  });

  afterEach(() => {
    resetModalStore();
    vi.restoreAllMocks();
  });

  it('contains the security notice in translations for all 15 languages', () => {
    const translationsCode = fs.readFileSync(path.join(process.cwd(), 'js/translations.js'), 'utf-8');
    const fn = new Function('window', translationsCode + '; return window.APP_TRANSLATIONS_BUNDLE;');
    const mockWin = {};
    const bundle = fn(mockWin);
    const tMap = bundle.translations;

    expect(tMap['sync.localEnvMachineWarning']).toBeDefined();
    expect(tMap['confirm.logOffNotPossibleTitle']).toBeDefined();
    expect(tMap['confirm.logOffNotPossibleMessage']).toBeDefined();
    expect(tMap['confirm.logOffNotPossibleToast']).toBeDefined();
    expect(tMap['sync.logOffBtn']).toBeDefined();
    expect(tMap['sync.logOffTooltip']).toBeDefined();

    const expectedLangs = ['cs', 'de', 'en', 'es', 'fr', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk'];
    for (const lang of expectedLangs) {
      expect(tMap['sync.localEnvMachineWarning'][lang]).toBeTruthy();
      expect(tMap['confirm.logOffNotPossibleTitle'][lang]).toBeTruthy();
      expect(tMap['confirm.logOffNotPossibleMessage'][lang]).toBeTruthy();
      expect(tMap['confirm.logOffNotPossibleToast'][lang]).toBeTruthy();
      expect(tMap['sync.logOffBtn'][lang]).toBeTruthy();
      expect(tMap['sync.logOffTooltip'][lang]).toBeTruthy();
    }
  });

  it('includes cloud login security notice in modal-cloud-sync-setup and landing setup screen', () => {
    document.body.innerHTML = '';
    const cloudMount = render(React.createElement(CloudSyncModals));
    const accountMount = render(React.createElement(AccountModals));
    const connectMount = render(React.createElement(ConnectScreen));
    const topbarMount = render(React.createElement(TopbarNav));
    try {
      // Cloud setup modal & logoff warning modal should display the security notice via React
      expect(
        document.querySelector('#modal-cloud-sync-setup [data-i18n="sync.localEnvMachineWarning"]'),
      ).not.toBeNull();
      expect(
        document.querySelector('#modal-logoff-local-warning [data-i18n="sync.localEnvMachineWarning"]'),
      ).not.toBeNull();
      // Landing setup options rendered by ConnectScreen should display the security notice
      expect(
        document.querySelector('#screen-connect [data-i18n="sync.localEnvMachineWarning"]'),
      ).not.toBeNull();
      // Topbar should have logoff button
      expect(document.getElementById('btn-topbar-logoff')).not.toBeNull();
    } finally {
      topbarMount.unmount();
      connectMount.unmount();
      cloudMount.unmount();
      accountMount.unmount();
      cleanup();
      document.body.innerHTML = '';
    }
  });

  it('prevents log off when data is saved locally and warns user with modal and toast', async () => {
    const modalEl = document.createElement('div');
    modalEl.id = 'modal-logoff-local-warning';
    registerModalElement('modal-logoff-local-warning', modalEl);

    const openedModals = [];
    const toasts = [];

    globalThis.openModal = vi.fn((id) => openedModals.push(id));
    globalThis.showToast = vi.fn((msg, isErr) => toasts.push({ msg, isErr }));
    globalThis.t = vi.fn((key) => key);
    globalThis.rootHandle = { name: 'my-local-notes' };
    globalThis.StorageAPI = {
      getStorageEngine: vi.fn(() => 'filesystem')
    };

    const result = await handleLogOffUI();
    expect(result).toBe(false);
    expect(openedModals).toContain('modal-logoff-local-warning');
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].isErr).toBe(true);
    expect(toasts[0].msg).toBe('confirm.logOffNotPossibleToast');
  });

  it('allows log off when data is in cloud vault (not saved locally), signing out and resetting view', async () => {
    const toasts = [];
    globalThis.showToast = vi.fn((msg, isErr) => toasts.push({ msg, isErr }));
    globalThis.t = vi.fn((key) => key);
    globalThis.showLandingStep = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();
    globalThis.rootHandle = null;
    loadScriptsIntoGlobal(['js/app-storage.js']);
    vi.spyOn(globalThis.StorageAPI, 'getStorageEngine').mockReturnValue('firebase');
    globalThis.FirebaseSyncService = {
      signOut: vi.fn(async () => true),
      lockVault: vi.fn()
    };
    globalThis.window.FirebaseSyncService = globalThis.FirebaseSyncService;

    const { navigationRepository } = await import('../../src/store/navigationStore');
    const { startScreenRepository } = await import('../../src/store/ui/startScreenRepository');
    const setNav = vi.spyOn(navigationRepository, 'set');
    const setStart = vi.spyOn(startScreenRepository, 'set');
    const clearExternalMock = vi.fn();
    globalThis.CalendarSyncService = {
      clearExternalAgentSession: clearExternalMock
    };
    globalThis.window.CalendarSyncService = globalThis.CalendarSyncService;

    const result = await handleLogOffUI();
    expect(result).toBe(true);
    expect(globalThis.FirebaseSyncService.signOut).toHaveBeenCalled();
    expect(globalThis.FirebaseSyncService.lockVault).toHaveBeenCalled();
    expect(clearExternalMock).toHaveBeenCalled();
    expect(setNav).toHaveBeenCalledWith('screen', 'connect');
    expect(setStart).toHaveBeenCalledWith('isBusy', false);
    expect(globalThis.showLandingStep).toHaveBeenCalledWith('welcome');
    expect(toasts.some(t => t.msg === 'sync.signOutSuccessToast')).toBe(true);
  });
});
