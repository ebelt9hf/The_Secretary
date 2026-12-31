import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import '../helpers/load-app-state.js';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { prefsAiStoreBridge, getPrefsSaveValues, resetPrefsStore } from '../../src/store/prefsStore';
import { resetAppChromeStore } from '../../src/store/appChromeStore';
import { cloudSyncRepository } from '../../src/store/ui/cloudSyncRepository';
import { startScreenRepository } from '../../src/store/ui/startScreenRepository';

/**
 * The preferences form with the real js/app-prefs.js: it shows the stored settings, stores what the
 * user enters, never replaces stored settings with its defaults, and keeps the API key to itself.
 */
const app = window as unknown as Record<string, any>;
const byId = <T extends HTMLElement = HTMLInputElement>(id: string): T => document.getElementById(id) as T;

const storedSettings = () => ({
  username: 'Ada',
  language: 'en',
  workingLanguage: 'fr',
  folder: { last: 'Vault' },
  calendarSync: { enabled: true, feeds: [] },
  ui: {
    theme: 'dark',
    accent: '#123456',
    laneSort: 'alpha',
    weekCutoffWeeks: 12,
    workStartTime: '07:15',
    workEndTime: '16:45',
    workingDays: [1, 3, 0],
    defaultPlannerDuration: 25,
  },
  ai: {
    enabled: true,
    provider: 'custom',
    endpoint: 'http://localhost:9/v1',
    model: 'm1',
    apiKey: 'test-key-value',
    language: 'de',
    returnPreset: 'full',
    suggestWorkstreams: false,
  },
});

describe('Preferences form', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    resetPrefsStore();
    resetAppChromeStore();
    loadScriptsIntoGlobal(['js/translations.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-init.js']);
    app.toast = vi.fn();
    app.settings = storedSettings();
    app.plannerWorkingDays = [1, 3, 0];
    app.rootHandle = null;
    document.body.innerHTML = '<div id="prefs-panel"></div>';
  });

  afterEach(() => {
    cleanup();
    resetPrefsStore();
    cloudSyncRepository.set('isRememberPassphraseVisible', false);
    cloudSyncRepository.set('isPassphraseRemembered', false);
    document.body.innerHTML = '';
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the stored settings when it appears and stores nothing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    render(<PrefsPanel />);

    expect(byId('prefs-theme').value).toBe('dark');
    expect(byId('prefs-username').value).toBe('Ada');
    expect(byId('prefs-work-start').value).toBe('07:15');
    expect(byId('prefs-week-cutoff').value).toBe('12');
    expect(byId('pref-wd-3').checked).toBe(true);
    expect(byId('pref-wd-2').checked).toBe(false);
    expect(byId('prefs-folder-name').textContent).toBe('Vault');
    expect(byId('prefs-ai-endpoint').value).toBe('http://localhost:9/v1');
    expect(byId('prefs-ai-key').value).toBe('test-key-value');
    expect(byId('prefs-ai-suggest-workstreams').checked).toBe(false);
    expect(setItem).not.toHaveBeenCalledWith('secretaryLocalSettings', expect.anything());
  });

  it('keeps every stored setting when the unchanged form is saved', async () => {
    render(<PrefsPanel />);
    await act(async () => fireEvent.click(document.querySelector('.prefs-global-actions .btn-save')!));
    expect(app.settings).toMatchObject(storedSettings());
  });

  it('never stores its defaults when it has not received the settings', async () => {
    const populate = app.populatePrefs;
    app.populatePrefs = undefined;
    render(<PrefsPanel />);
    app.populatePrefs = populate;
    expect(byId('prefs-theme').value).toBe('system');

    await act(async () => fireEvent.click(document.querySelector('.prefs-global-actions .btn-save')!));
    expect(app.settings).toMatchObject(storedSettings());
  });

  it('stores one changed field and leaves the others', () => {
    render(<PrefsPanel />);

    fireEvent.change(byId('prefs-work-end'), { target: { value: '19:00' } });
    fireEvent.click(byId('pref-wd-2'));
    fireEvent.change(byId('prefs-ai-model'), { target: { value: ' m2 ' } });

    expect(app.settings.ui).toMatchObject({ workStartTime: '07:15', workEndTime: '19:00', workingDays: [1, 2, 3, 0] });
    expect(app.settings.ai).toMatchObject({ ...storedSettings().ai, model: 'm2' });
    expect(byId('prefs-ai-model').value).toBe(' m2 ');
  });

  it('keeps the API key in the field and the settings only', async () => {
    render(<PrefsPanel />);
    fireEvent.change(byId('prefs-ai-key'), { target: { value: 'changed-key-value' } });
    expect(app.settings.ai.apiKey).toBe('changed-key-value');
    expect(JSON.stringify(getPrefsSaveValues())).not.toContain('changed-key-value');
    expect(localStorage.getItem('secretaryLocalSettings')).not.toContain('changed-key-value');

    // A key that arrives later (from the keychain) is shown and survives an edit of another field.
    app.settings.ai.apiKey = 'loaded-key-value';
    fireEvent.change(byId('prefs-ai-model'), { target: { value: 'm3' } });
    expect(app.settings.ai.apiKey).toBe('loaded-key-value');
    act(() => app.renderPrefs());
    expect(byId('prefs-ai-key').value).toBe('loaded-key-value');
  });

  it('passes the entered connection to the test and the model scan', () => {
    render(<PrefsPanel />);
    app.testLocalLLMConnection = vi.fn();
    app.scanLocalModelsFromUI = vi.fn();
    fireEvent.click(byId('btn-test-ai-connection'));
    fireEvent.click(byId('btn-scan-models'));

    const connection = { provider: 'custom', endpoint: 'http://localhost:9/v1', model: 'm1', apiKey: 'test-key-value' };
    expect(app.testLocalLLMConnection).toHaveBeenCalledWith(connection);
    expect(app.scanLocalModelsFromUI).toHaveBeenCalledWith(connection);

    act(() => prefsAiStoreBridge.setScanning(true));
    expect(byId<HTMLButtonElement>('btn-scan-models').disabled).toBe(true);
  });

  it('shows the progress of the bulk summaries', () => {
    render(<PrefsPanel />);
    app.runBulkAISummaries = vi.fn();
    fireEvent.change(byId('bulk-summary-weeks'), { target: { value: '7' } });
    fireEvent.click(byId('btn-run-bulk-summaries'));
    expect(app.runBulkAISummaries).toHaveBeenCalledWith({ weeks: '7' });

    act(() => prefsAiStoreBridge.patchBulkSummary({ isRunning: true, text: '1/2', percent: 50 }));
    expect(byId('bulk-summary-controls').style.display).toBe('none');
    expect(byId('bulk-summary-progress-container').style.display).toBe('flex');
    expect(byId('bulk-summary-progress-text').textContent).toBe('1/2');
    expect(byId('bulk-summary-progress-bar').style.width).toBe('50%');

    act(() => prefsAiStoreBridge.patchBulkSummary({ isRunning: false }));
    expect(byId('bulk-summary-controls').style.display).toBe('flex');
  });

  it('clears the calendar fields only after the feed was added', async () => {
    render(<PrefsPanel />);
    app.addCalendarFeedFromPrefs = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    fireEvent.change(byId('prefs-feed-name-input'), { target: { value: 'Work' } });
    fireEvent.change(byId('prefs-feed-url-input'), { target: { value: 'https://example.com/a.ics' } });
    const addButton = document.querySelector<HTMLButtonElement>('[data-i18n-title="prefs.addFeedTooltip"], #btn-add-calendar-feed')!;

    await act(async () => fireEvent.click(addButton));
    expect(app.addCalendarFeedFromPrefs).toHaveBeenCalledWith({ name: 'Work', url: 'https://example.com/a.ics' });
    expect(byId('prefs-feed-url-input').value).toBe('https://example.com/a.ics');

    await act(async () => fireEvent.click(addButton));
    expect(byId('prefs-feed-name-input').value).toBe('');
    expect(byId('prefs-feed-url-input').value).toBe('');
  });

  it('tells the start screen that the saved folder is forgotten', async () => {
    app.saveHandleIDB = vi.fn().mockResolvedValue(undefined);
    startScreenRepository.set('resumeFolderName', 'Vault');
    await app.clearSavedFolder();
    expect(startScreenRepository.get('resumeFolderName')).toBeNull();
    expect(app.settings.folder.last).toBeNull();
  });

  it('shows the passphrase and reconcile controls from the cloud repository', () => {
    render(<PrefsPanel />);
    expect(byId('prefs-sync-remember-row').style.display).toBe('none');

    act(() => {
      cloudSyncRepository.set('isRememberPassphraseVisible', true);
      cloudSyncRepository.set('isPassphraseRemembered', true);
    });
    expect(byId('prefs-sync-remember-row').style.display).toBe('flex');
    expect(byId('prefs-sync-remember-pass').checked).toBe(true);

    act(() => cloudSyncRepository.set('isPassphraseRemembered', false));
    expect(byId('prefs-sync-remember-pass').checked).toBe(false);
  });

  it('shows the calendar guide when the planner asks for it', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal('switchTab', vi.fn());
    render(<PrefsPanel />);
    act(() => app.openCalendarSettings());
    act(() => { vi.advanceTimersByTime(50); });

    expect(byId('prefs-sec-schedule').style.display).not.toBe('none');
    expect(app.switchTab).toHaveBeenCalledWith('prefs');
    expect(byId('prefs-calendar-guide-container').style.display).toBe('block');
    expect(scrollIntoView.mock.contexts).toContain(document.querySelector('.prefs-sync-methods-bar'));
    vi.unstubAllGlobals();
  });
});
