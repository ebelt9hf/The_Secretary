import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { act, render, fireEvent, cleanup } from '@testing-library/react';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { startScreenRepository } from '../../src/store/ui/startScreenRepository';
import '../helpers/install-secretary-ui.js';

/**
 * Unit Tests: React ConnectScreen (Landing & Storage Selection)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - ConnectScreen portals into `#screen-connect` with `data-react-connect-screen="true"` on `#screen-connect-card`.
 *    - Preserves welcome and setup DOM IDs, initial `display: none` states from `SecretaryUI.startScreen`, declarative `<option>` elements on `#landing-language-select`, and reads `<meta name="secretary-version">` into `#connect-version-hint`.
 *    - Dispatches button/select handlers cleanly (`showLandingStep`, `changeLandingLanguage`, `startDemoWorkspaceFromLanding`, `openCustomFirebaseSetupFromLanding`, `openManagedFirebaseSetupFromLanding`, `PwaManager.promptInstall`).
 * 2. Regression Target:
 *    - Fails if any landing control loses its DOM ID, initial hidden style, localized `title` tooltip, or callback wiring, or if `<meta name="secretary-version">` stops populating `#connect-version-hint`.
 * 3. Coverage Overlap & Redundancy:
 *    - Complementary to `app-landing-onboarding-flow.test.js` (which tests `js/app-init.js` onboarding functions against mock DOM) and `app-startup-screen-ui.test.js` (which verifies FOUC prevention and layout CSS).
 * 4. Production Code Footprint:
 *    - Zero test-only helpers or flags in production code; exercises `<ConnectScreen />` with stubbed `window` bridges.
 */
describe('React ConnectScreen', () => {
  const originalGlobals: Record<string, unknown> = {};

  beforeEach(() => {
    document.body.innerHTML = '<div id="screen-connect" class="loading"></div>';
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'secretary-version');
    meta.setAttribute('content', '4.0.105');
    document.head.appendChild(meta);

    window.t = (key: string, params?: Record<string, string | number> | string) => {
      if (key === 'landing.versionHint') {
        const ver = typeof params === 'object' && params ? params.version ?? '' : '';
        return `Version ${ver}`.trim();
      }
      return `tr:${key}`;
    };

    for (const k of [
      't',
      'showLandingStep',
      'changeLandingLanguage',
      'startDemoWorkspaceFromLanding',
      'openCustomFirebaseSetupFromLanding',
      'openManagedFirebaseSetupFromLanding',
      'updateLandingVersionBanner',
      'PwaManager',
    ]) {
      originalGlobals[k] = (window as unknown as Record<string, unknown>)[k];
    }
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    document.head.querySelectorAll('meta[name="secretary-version"]').forEach((m) => m.remove());
    for (const [k, v] of Object.entries(originalGlobals)) {
      if (v === undefined) {
        delete (window as unknown as Record<string, unknown>)[k];
      } else {
        (window as unknown as Record<string, unknown>)[k] = v;
      }
    }
    vi.restoreAllMocks();
  });

  it('portals into #screen-connect with expected structure, initial hidden sections, and version meta', () => {
    const bannerSpy = vi.fn();
    const updateInstallSpy = vi.fn();
    window.updateLandingVersionBanner = bannerSpy;
    window.PwaManager = { promptInstall: vi.fn(), updateInstallUI: updateInstallSpy };

    render(<ConnectScreen />);

    const card = document.getElementById('screen-connect-card');
    expect(card?.getAttribute('data-react-connect-screen')).toBe('true');

    expect(document.getElementById('btn-landing-back')?.style.display).toBe('none');
    expect(document.getElementById('landing-version-banner')?.style.display).toBe('none');
    expect(document.getElementById('startup-progress-wrap')?.style.display).toBe('none');
    expect(document.getElementById('landing-resume-wrap')?.style.display).toBe('none');
    expect(document.getElementById('btn-landing-install')?.style.display).toBe('none');
    expect(document.getElementById('landing-step-setup')?.style.display).toBe('none');
    expect(document.getElementById('landing-divider')?.style.display).toBe('none');

    const versionHint = document.getElementById('connect-version-hint');
    expect(versionHint?.getAttribute('data-version')).toBe('4.0.105');
    expect(versionHint?.textContent).toBe('Version 4.0.105');

    const langSelect = document.getElementById('landing-language-select') as HTMLSelectElement | null;
    expect(langSelect).not.toBeNull();
    expect(langSelect?.name).toBe('landingLanguage');
    expect(langSelect?.options.length).toBe(15);
    expect(langSelect?.value).toBe('en');

    expect(bannerSpy).toHaveBeenCalledTimes(1);
    expect(updateInstallSpy).toHaveBeenCalledTimes(1);
  });

  it('wires landing step, language, demo, Firebase, and PWA install callbacks', () => {
    const showStepSpy = vi.fn();
    const changeLangSpy = vi.fn();
    const demoSpy = vi.fn();
    const customFbSpy = vi.fn();
    const managedFbSpy = vi.fn();
    const promptInstallSpy = vi.fn();

    window.showLandingStep = showStepSpy;
    window.changeLandingLanguage = changeLangSpy;
    window.startDemoWorkspaceFromLanding = demoSpy;
    window.openCustomFirebaseSetupFromLanding = customFbSpy;
    window.openManagedFirebaseSetupFromLanding = managedFbSpy;
    window.PwaManager = { promptInstall: promptInstallSpy };

    render(<ConnectScreen />);

    fireEvent.click(document.getElementById('btn-landing-setup')!);
    expect(showStepSpy).toHaveBeenCalledWith('setup');

    fireEvent.click(document.getElementById('btn-landing-back')!);
    expect(showStepSpy).toHaveBeenCalledWith('welcome');

    fireEvent.click(document.getElementById('btn-landing-welcome-demo')!);
    fireEvent.click(document.getElementById('btn-landing-sandbox')!);
    expect(demoSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(document.getElementById('btn-landing-own-firebase')!);
    expect(customFbSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-landing-cloud-link')!);
    expect(managedFbSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-landing-install')!);
    expect(promptInstallSpy).toHaveBeenCalledTimes(1);

    const langSelect = document.getElementById('landing-language-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'fr' } });
    expect(changeLangSpy).toHaveBeenCalledWith('fr');
  });

  it('ensures interactive controls expose distinct localized tooltips (title != textContent)', () => {
    render(<ConnectScreen />);

    const buttons = [
      'btn-landing-back',
      'btn-resume-folder',
      'btn-landing-setup',
      'btn-landing-welcome-demo',
      'btn-landing-install',
      'btn-open-folder',
      'btn-landing-own-firebase',
      'btn-landing-cloud-link',
      'btn-landing-sandbox',
    ];
    for (const id of buttons) {
      const el = document.getElementById(id)!;
      expect(el.title).toBeTruthy();
      expect(el.title).not.toBe(el.textContent?.trim());
    }
  });

  it('renders loading, progress, step and resume button from SecretaryUI.startScreen', () => {
    const resumeSpy = vi.fn();
    const openSpy = vi.fn();
    window.resumeSavedFolder = resumeSpy;
    window.openLocalFolderFromLanding = openSpy;
    (window as { showDirectoryPicker?: unknown }).showDirectoryPicker = () => {};
    const el = (id: string) => document.getElementById(id)!;
    document.body.innerHTML = '';
    render(<ConnectScreen />);
    expect(el('screen-connect').className).toBe('loading');

    try {
      act(() => {
        startScreenRepository.set('statusText', 'Loading folder');
        startScreenRepository.set('isProgressVisible', true);
        startScreenRepository.set('progressPercent', 40);
        startScreenRepository.set('progressText', 'Loading tasks');
      });
      expect(el('connect-status-hint').textContent).toBe('Loading folder');
      expect(el('startup-progress-wrap').style.display).toBe('flex');
      expect(el('startup-progress-fill').style.width).toBe('40%');
      expect(el('startup-progress-pct').textContent).toBe('40%');
      expect(el('startup-progress-step').textContent).toBe('Loading tasks');
      expect(document.querySelector('#startup-progress-icon .icon-spin')).not.toBeNull();

      // The scripts hide the whole screen themselves; a new render must not bring it back.
      el('screen-connect').style.display = 'none';
      act(() => {
        startScreenRepository.set('progressPercent', 100);
        startScreenRepository.set('isBusy', false);
        startScreenRepository.set('step', 'setup');
        startScreenRepository.set('resumeFolderName', 'MyNotes');
      });
      expect(el('screen-connect').style.display).toBe('none');
      expect(el('screen-connect').hasAttribute('aria-busy')).toBe(false);
      expect(el('screen-connect').className).toBe('');
      expect(document.querySelector('#startup-progress-icon .icon-ready')).not.toBeNull();
      expect(el('landing-step-welcome').style.display).toBe('none');
      expect(el('landing-step-setup').style.display).toBe('flex');
      expect(el('screen-connect-card').className).toBe('is-setup-step');
      expect(el('landing-resume-wrap').style.display).toBe('');
      expect(el('landing-divider').style.display).toBe('');
      expect(el('btn-resume-folder-name').textContent).toBe('MyNotes');

      fireEvent.click(el('btn-resume-folder'));
      fireEvent.click(el('btn-open-folder'));
      expect(resumeSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).toHaveBeenCalledTimes(1);

      // Preferences > forget the saved folder
      act(() => startScreenRepository.set('resumeFolderName', null));
      expect(el('landing-resume-wrap').style.display).toBe('none');
      expect(el('landing-divider').style.display).toBe('none');
    } finally {
      delete window.resumeSavedFolder;
      delete window.openLocalFolderFromLanding;
    }
  });
});
