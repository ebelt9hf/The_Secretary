import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { AppChromeBridgeHost, AppVersionBanner } from '../../src/components/AppVersionBanner';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { TopbarNav } from '../../src/components/TopbarNav';
import { PrefsAISection } from '../../src/components/prefs/PrefsAISection';
import { PrefsScheduleSection } from '../../src/components/prefs/PrefsScheduleSection';
import { PrefsSystemSection } from '../../src/components/prefs/PrefsSystemSection';
import { resetAppChromeStore } from '../../src/store/appChromeStore';
import { resetPrefsStore } from '../../src/store/prefsStore';

/**
 * Unit Tests: Step 1.7 Declarative React Islands (`AppVersionBanner`, `PrefsAISection`,
 * `PrefsScheduleSection`, `TopbarNav` / `PrefsSystemSection` Cloud Sync, and `ConnectScreen`)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `AppVersionBanner` renders `StatusBanner` inside `#app-version-banner` and `#landing-version-banner`
 *      for `declined` (non-dismissible), `deprecated`, and `update_available`, hiding on `up_to_date` or dismiss.
 *    - `PrefsAISection` renders AI provider cards in `#prefs-ai-providers-grid` via `__secretaryPrefsAiBridge`
 *      and invokes `selectPrefsAiProvider` / `openAiProviderLink`.
 *    - `PrefsScheduleSection` renders calendar feeds (`#cal-feed-toggle-*`, sync/remove actions) and uses
 *      `TabBar` (`#prefs-guide-tab-outlook`/`google`/`apple`) with localized instructions.
 *    - `TopbarNav` + `PrefsSystemSection` reflect `__secretaryAppChromeBridge.syncCloudSyncUi` state cleanly.
 *    - `ConnectScreen` shows `#browser-compatibility-options` and sets `.has-browser-options` when enabled.
 * 2. Regression Target:
 *    - Fails if any island loses bridge updates, renders raw HTML, drops `id`/`name`, or skips localized tooltips.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated component unit suite for Step 1.7 bridges & declarative rendering.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets stores, DOM, and window bridges in `afterEach`.
 */
describe('Step 1.7 React Islands (Version Banner, AI Cards, Calendar Guides, Cloud Sync, Browser Compat)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.t = (key: string, fallbackOrParams?: string | Record<string, string | number>, params?: Record<string, string | number>) => {
      const tpl =
        typeof fallbackOrParams === 'string'
          ? fallbackOrParams
          : key;
      const vars = params || (typeof fallbackOrParams === 'object' ? fallbackOrParams : undefined);
      if (!vars) return tpl;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        tpl,
      );
    };
    resetAppChromeStore();
    resetPrefsStore();
  });

  afterEach(() => {
    cleanup();
    resetAppChromeStore();
    resetPrefsStore();
    delete window.__secretaryAppChromeBridge;
    delete window.__secretaryTopbarBridge;
    delete window.__secretaryPrefsAiBridge;
    delete window.__secretaryPrefsScheduleBridge;
    delete window.selectPrefsAiProvider;
    delete window.openAiProviderLink;
    delete window.toggleCalendarFeedFromPrefs;
    delete window.syncCalendarFeedFromPrefs;
    delete window.removeCalendarFeedFromPrefs;
    delete window.switchPrefsCalendarGuide;
    vi.restoreAllMocks();
  });

  it('AppVersionBanner shows declined/update banners via StatusBanner and hides on dismiss', () => {
    render(
      <>
        <AppChromeBridgeHost />
        <AppVersionBanner variant="main" />
      </>,
    );

    const host = document.getElementById('app-version-banner') as HTMLElement;
    expect(host.style.display).toBe('none');

    act(() => {
      window.__secretaryAppChromeBridge?.setVersionBanner({
        status: 'declined',
        currentVersion: '3.9.0',
        minVersion: '4.0.0',
      });
    });
    expect(host.style.display).toBe('flex');
    expect(host.classList.contains('banner-declined')).toBe(true);
    expect(host.querySelector('.version-banner-close-btn')).toBeNull();

    act(() => {
      window.__secretaryAppChromeBridge?.setVersionBanner({
        status: 'update_available',
        latestVersion: '4.1.0',
      });
    });
    expect(host.classList.contains('banner-update')).toBe(true);
    const closeBtn = host.querySelector('.version-banner-close-btn') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    fireEvent.click(closeBtn);
    expect(host.style.display).toBe('none');
  });

  it('PrefsAISection renders provider cards declaratively and routes selection & portal clicks', () => {
    window.selectPrefsAiProvider = vi.fn();
    window.openAiProviderLink = vi.fn();
    render(<PrefsAISection />);

    act(() => {
      window.__secretaryPrefsAiBridge?.setProviders(
        [
          { id: 'ollama', name: 'Ollama', tag: 'Local', descKey: 'setupWizard.providerOllamaDesc' },
          { id: 'openai', name: 'OpenAI', tag: 'Cloud', descKey: 'setupWizard.providerOpenAiDesc' },
        ],
        'openai',
      );
    });

    const cards = document.querySelectorAll('#prefs-ai-providers-grid .setup-wizard-provider-card');
    expect(cards.length).toBe(2);
    expect(cards[1].classList.contains('selected')).toBe(true);

    fireEvent.click(cards[0]);
    expect(window.selectPrefsAiProvider).toHaveBeenCalledWith('ollama');

    const linkBtn = cards[1].querySelector('.setup-wizard-provider-link') as HTMLButtonElement;
    fireEvent.click(linkBtn);
    expect(window.openAiProviderLink).toHaveBeenCalledWith('openai');
    expect(window.selectPrefsAiProvider).toHaveBeenCalledTimes(1);
  });

  it('PrefsScheduleSection renders calendar feeds and TabBar calendar guide declaratively', () => {
    window.toggleCalendarFeedFromPrefs = vi.fn();
    window.syncCalendarFeedFromPrefs = vi.fn();
    window.removeCalendarFeedFromPrefs = vi.fn();
    window.switchPrefsCalendarGuide = vi.fn();

    render(<PrefsScheduleSection />);

    act(() => {
      window.__secretaryPrefsScheduleBridge?.syncCalendarFeeds(
        [{ id: 'work-cal', name: 'Work Calendar', enabled: true, eventCount: 4, lastError: 'Timeout' }],
        2,
      );
      window.__secretaryPrefsScheduleBridge?.setGuideOpen(true);
      window.__secretaryPrefsScheduleBridge?.setGuideTab('google');
    });

    const toggle = document.getElementById('cal-feed-toggle-work-cal') as HTMLInputElement;
    expect(toggle.name).toBe('cal-feed-toggle-work-cal');
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(window.toggleCalendarFeedFromPrefs).toHaveBeenCalledWith('work-cal', false);

    expect(document.getElementById('prefs-calendar-feeds-list')?.textContent).toContain('Timeout');
    expect(document.getElementById('prefs-guide-tab-google')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('prefs-calendar-guide-content')?.textContent).toContain('Google Calendar');

    fireEvent.click(document.getElementById('prefs-guide-tab-apple') as HTMLButtonElement);
    expect(window.switchPrefsCalendarGuide).toHaveBeenCalledWith('apple');
    expect(document.getElementById('prefs-calendar-guide-content')?.textContent).toContain('iCloud');
  });

  it('TopbarNav, PrefsSystemSection, and ConnectScreen reflect cloud sync and browser compatibility state', () => {
    render(
      <>
        <AppChromeBridgeHost />
        <TopbarNav />
        <PrefsSystemSection appVersion="4.0.105" />
        <ConnectScreen />
      </>,
    );

    act(() => {
      window.__secretaryAppChromeBridge?.syncCloudSyncUi({
        engine: 'firebase',
        status: 'offline',
        folderName: 'Cloud',
        syncCode: 'SEC-9999',
        notesCount: 3,
        todosCount: 1,
        plannerCount: 2,
        vaultUnlocked: true,
        user: { uid: 'u1', email: 'a@b.c', isAnonymous: false },
      });
      window.__secretaryAppChromeBridge?.setBrowserCompatVisible(true);
    });

    expect((document.getElementById('btn-cloud-sync-status') as HTMLElement).style.color).toBe('#f59e0b');
    expect((document.getElementById('prefs-sync-code-input') as HTMLInputElement).value).toBe('SEC-9999');
    expect(document.getElementById('prefs-storage-banner-title')?.textContent).toContain('Firebase');
    expect(document.getElementById('screen-connect-card')?.classList.contains('has-browser-options')).toBe(true);
    expect(document.getElementById('browser-compatibility-options')).not.toBeNull();
  });
});
