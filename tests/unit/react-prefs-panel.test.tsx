import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { resetPrefsStore } from '../../src/store/prefsStore';
import '../helpers/load-app-state.js';

/**
 * Unit Tests: React PrefsPanel & Modular Preference Sections
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - PrefsPanel portals into `#prefs-panel` with `data-react-prefs-panel="true"` and renders `<PrefsTabsNav inline />` inside `#prefs-tabs-bar`.
 *    - Mounts all sections (`Appearance`, `Schedule` with deduplicated `<WatchedFolderCard />`, `General` with `#prefs-sec-user-info` before `#prefs-sec-profile`, `AI` with `<PasswordField id="prefs-ai-key" />`, `System` with `#prefs-sec-about` & `#prefs-about-version`, `#prefs-sec-sync`).
 *    - Renders `<option>` elements declaratively for `#prefs-language`, `#prefs-working-language`, and `#prefs-ai-language`, and shows only the sections of the active tab.
 *    - Invokes mount hydration (`PwaManager.updateInstallUI`, `updateCloudSyncUI`, `populatePrefs`) and wires preference callbacks and tooltips.
 * 2. Regression Target:
 *    - Fails if any section, tab button, watched folder card, PasswordField, version display, callback, or localized tooltip (`title != textContent`) regresses.
 * 3. Coverage Overlap & Redundancy:
 *    - Complements `app-prefs-user-settings.test.js` and `react-prefs-tabs-nav.test.tsx`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; cleans up DOM and `window` bindings in `afterEach`.
 */
describe('React PrefsPanel', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="prefs-panel" class="prefs-panel"></div>';
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'secretary-version');
    meta.setAttribute('content', '4.0.105');
    document.head.appendChild(meta);

    window.t = (key: string) => `tr:${key}`;
    resetPrefsStore();
  });

  afterEach(() => {
    cleanup();
    resetPrefsStore();
    document.body.innerHTML = '';
    document.head.querySelectorAll('meta[name="secretary-version"]').forEach((m) => m.remove());
    delete window.__secretaryPrefsBridge;
    delete window.__secretaryPrefsAiBridge;
    delete window.prefsAiSettingChanged;
    delete window.toast;
    delete window.t;
    delete window.PwaManager;
    delete window.updateCloudSyncUI;
    delete window.populatePrefs;
    delete window.switchPrefsTab;
    delete window.prefsThemeChanged;
    delete window.switchCalendarSyncTab;
    delete window.CalendarSyncService;
    delete window.openPassphraseRotateUI;
    delete window.testLocalLLMConnection;
    delete window.savePrefs;
    vi.restoreAllMocks();
  });

  it('portals all modular sections, hydrates on mount, and preserves childless imperative containers', () => {
    const pwaUpdateSpy = vi.fn();
    const cloudUpdateSpy = vi.fn();
    const populatePrefsSpy = vi.fn();

    window.PwaManager = { promptInstall: vi.fn(), updateInstallUI: pwaUpdateSpy };
    window.updateCloudSyncUI = cloudUpdateSpy;
    window.populatePrefs = populatePrefsSpy;

    render(<PrefsPanel />);

    expect(document.querySelector('#prefs-panel [data-react-prefs-panel="true"]')).not.toBeNull();
    expect(document.querySelectorAll('#prefs-tabs-bar [data-react-prefs-tab="true"]').length).toBe(6);
    expect(document.getElementById('prefs-about-version')?.textContent).toBe('4.0.105');

    // Watched folder cards exist in both Pane 2 & Pane 3
    expect(document.getElementById('prefs-watched-folder-badge')).not.toBeNull();
    expect(document.getElementById('prefs-agent-watched-folder-badge')).not.toBeNull();

    // Language selects, AI providers, and calendar feeds are all declaratively rendered in React
    const prefsLang = document.getElementById('prefs-language') as HTMLSelectElement | null;
    const prefsWorkingLang = document.getElementById('prefs-working-language') as HTMLSelectElement | null;
    const prefsAiLang = document.getElementById('prefs-ai-language') as HTMLSelectElement | null;
    expect(prefsLang?.options.length).toBe(15);
    expect(prefsWorkingLang?.options.length).toBe(15);
    expect(prefsAiLang?.options.length).toBe(16);
    expect(prefsAiLang?.options[0]?.value).toBe('auto');
    expect(prefsAiLang?.options[0]?.textContent).toBe('tr:prefs.aiLanguageAuto');
    expect(
      document.querySelectorAll('#prefs-ai-providers-grid .setup-wizard-provider-card').length,
    ).toBe(7);
    expect(document.getElementById('prefs-calendar-feeds-list')?.textContent).toContain(
      'tr:prefs.noFeedsConfigured',
    );

    // Hidden-by-default sections & panels
    for (const id of [
      'prefs-sec-sync',
      'prefs-cal-pane-folder',
      'prefs-cal-pane-agent',
      'prefs-sync-remember-row',
      'btn-prefs-pwa-install',
      'prefs-pwa-installed-status',
    ]) {
      expect(document.getElementById(id)?.style.display).toBe('none');
    }

    expect(document.getElementById('prefs-sec-user-info')?.style.display).toBe('block');

    expect(pwaUpdateSpy).toHaveBeenCalledTimes(1);
    expect(cloudUpdateSpy).toHaveBeenCalledTimes(1);
    expect(populatePrefsSpy).toHaveBeenCalledTimes(1);
  });

  it('wires preferences callbacks across tabs, sections, PasswordField, and save actions', () => {
    window.switchPrefsTab = vi.fn();
    window.prefsThemeChanged = vi.fn();
    window.switchCalendarSyncTab = vi.fn();
    window.CalendarSyncService = { linkExternalAgentFolder: vi.fn() };
    window.openPassphraseRotateUI = vi.fn();
    window.testLocalLLMConnection = vi.fn();
    window.savePrefs = vi.fn();

    render(<PrefsPanel />);

    fireEvent.click(document.getElementById('prefs-tab-ai-btn')!);
    expect(window.switchPrefsTab).toHaveBeenCalledWith('ai');

    fireEvent.change(document.getElementById('prefs-theme')!, { target: { value: 'dark' } });
    expect(window.prefsThemeChanged).toHaveBeenCalledWith('dark');

    fireEvent.click(document.getElementById('prefs-sync-tab-folder')!);
    expect(window.switchCalendarSyncTab).toHaveBeenCalledWith('folder');

    fireEvent.click(document.getElementById('btn-change-watched-folder')!);
    expect(window.CalendarSyncService.linkExternalAgentFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-auth-change-pass')!);
    expect(window.openPassphraseRotateUI).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-test-ai-connection')!);
    expect(window.testLocalLLMConnection).toHaveBeenCalledTimes(1);

    expect((document.getElementById('prefs-ai-key') as HTMLInputElement).type).toBe('password');
    expect((document.getElementById('prefs-sync-pass-input') as HTMLInputElement).readOnly).toBe(true);

    fireEvent.click(document.querySelector('.prefs-global-actions .btn-save')!);
    expect(window.savePrefs).toHaveBeenCalledTimes(1);
  });

  it('shows and hides the vault passphrase with the eye button', () => {
    render(<PrefsPanel />);
    const input = document.getElementById('prefs-sync-pass-input') as HTMLInputElement;
    const button = document.getElementById('btn-prefs-sync-pass-visibility')!;
    expect(input.type).toBe('password');
    fireEvent.click(button);
    expect(input.type).toBe('text');
    fireEvent.click(button);
    expect(input.type).toBe('password');
  });

  it('disables the reconcile button and shows its progress while it runs', () => {
    render(<PrefsPanel />);
    const button = document.getElementById('btn-prefs-reconcile-backup') as HTMLButtonElement;
    const label = button.textContent;
    act(() => window.SecretaryUI.cloudSync.set('reconcileProgress', 'Note 3 of 9'));
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Note 3 of 9');
    act(() => window.SecretaryUI.cloudSync.set('reconcileProgress', ''));
    expect(button.disabled).toBe(false);
    expect(button.textContent).toBe(label);
  });

  it('provides distinct localized hover tooltips on interactive controls', () => {
    render(<PrefsPanel />);

    for (const id of [
      'btn-user-switch-account',
      'btn-user-signout',
      'btn-auth-change-pass',
      'btn-user-delete-account',
      'btn-test-ai-connection',
      'btn-copy-ai-schema',
      'btn-run-bulk-summaries',
      'prefs-setup-wizard-btn',
      'prefs-tutorial-btn',
      'btn-prefs-sync-now',
      'btn-copy-sync-code',
      'btn-change-sync-pass',
    ]) {
      const el = document.getElementById(id)!;
      expect(el.title).toBeTruthy();
      expect(el.title).not.toBe(el.textContent?.trim());
    }
  });

  it('renders AI connection test states, copy action, and discovered model picker via __secretaryPrefsAiBridge', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const toastSpy = vi.fn();
    const settingChangedSpy = vi.fn();
    window.toast = toastSpy;
    window.prefsAiSettingChanged = settingChangedSpy;

    render(<PrefsPanel />);

    act(() => {
      window.__secretaryPrefsAiBridge?.setTestState({ status: 'testing' });
    });

    const testBtn = document.getElementById('btn-test-ai-connection') as HTMLButtonElement;
    const statusBadge = document.getElementById('prefs-ai-test-status') as HTMLElement;
    const resultCard = document.getElementById('prefs-ai-test-result') as HTMLElement;
    expect(testBtn.disabled).toBe(true);
    expect(statusBadge.className).toContain('prefs-ai-status-badge--testing');
    expect(resultCard.style.display).toBe('none');

    act(() => {
      window.__secretaryPrefsAiBridge?.setTestState({
        status: 'success',
        elapsedMs: 42,
        endpoint: 'http://localhost:11434',
        model: 'qwen2.5',
        provider: 'ollama',
        reply: 'pong',
      });
    });

    expect(testBtn.disabled).toBe(false);
    expect(statusBadge.className).toContain('prefs-ai-status-badge--success');
    expect(resultCard.style.display).toBe('block');
    expect(resultCard.textContent).toContain('42 ms');
    expect(resultCard.textContent).toContain('http://localhost:11434');
    expect(resultCard.textContent).toContain('qwen2.5');
    expect(resultCard.textContent).toContain('"pong"');

    act(() => {
      window.__secretaryPrefsAiBridge?.setTestState({
        status: 'error',
        errorMsg: 'Connection refused',
        httpStatus: 503,
        endpoint: 'http://localhost:11434',
        model: 'qwen2.5',
        suggestionText: 'Check server',
        errorDetails: 'Error: Connection refused\nHTTP 503',
      });
    });

    expect(statusBadge.className).toContain('prefs-ai-status-badge--error');
    expect(resultCard.textContent).toContain('HTTP 503');
    expect(resultCard.textContent).toContain('Connection refused');
    expect(resultCard.textContent).toContain('Check server');

    const copyBtn = document.getElementById('btn-copy-ai-test-error') as HTMLButtonElement;
    expect(copyBtn.title).toBeTruthy();
    expect(copyBtn.title).not.toBe(copyBtn.textContent?.trim());
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledWith('Error: Connection refused\nHTTP 503');
    expect(toastSpy).toHaveBeenCalledWith('tr:llm.errorCopied');

    act(() => {
      window.__secretaryPrefsAiBridge?.setDiscoveredModels(['qwen2.5-coder', 'llama3.2']);
    });

    const modelList = document.getElementById('prefs-ai-model-list') as HTMLElement;
    expect(modelList.style.display).toBe('block');
    const items = modelList.querySelectorAll('button');
    expect(items.length).toBe(2);
    expect(items[0].title).toBeTruthy();
    expect(items[0].title).not.toBe(items[0].textContent?.trim());

    fireEvent.click(items[1]);
    expect((document.getElementById('prefs-ai-model') as HTMLInputElement).value).toBe('llama3.2');
    expect(settingChangedSpy).toHaveBeenCalledTimes(1);
    expect(modelList.style.display).toBe('none');
  });
});
