import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest';
import React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { PrefsGeneralSection } from '../../src/components/prefs/PrefsGeneralSection';

describe('Landing Screen Onboarding & Language Flow', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-state.js',
      'js/app-utils.js',
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-platform.js',
      'js/app-fs.js',
      'js/app-storage.js',
      'js/app-init.js'
    ]);
  });

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="screen-connect" class="loading">
        <div id="screen-connect-card">
          <div class="landing-topbar" id="landing-topbar">
            <button type="button" class="landing-btn-back" id="btn-landing-back" onclick="showLandingStep('welcome')" style="display:none;">Back</button>
            <div class="landing-lang-wrapper" id="landing-lang-wrapper">
              <select id="landing-language-select" class="landing-lang-select" onchange="changeLandingLanguage(this.value)"></select>
            </div>
          </div>
          <div id="landing-step-welcome" class="landing-step-view">
            <h1>Secretary</h1>
            <p class="landing-desc" data-i18n="landing.description">Browse, edit, and manage your notes</p>
            <div id="startup-progress-wrap" class="startup-progress-container" style="display:none;">
              <div class="startup-progress-track">
                <div id="startup-progress-fill" class="startup-progress-fill"></div>
              </div>
              <div class="startup-progress-info">
                <div class="startup-progress-status">
                  <span id="startup-progress-icon" class="startup-progress-icon"></span>
                  <span id="startup-progress-step" class="startup-progress-step">Initializing workspace…</span>
                </div>
                <span id="startup-progress-pct" class="startup-progress-pct">0%</span>
              </div>
            </div>
            <div class="landing-actions-container">
              <button id="btn-landing-setup" onclick="showLandingStep('setup')"><span data-i18n="landing.getStarted">Set Up Workspace</span></button>
              <div id="landing-resume-wrap" style="display:none">
                <button id="btn-resume-folder"><span id="btn-resume-folder-label">Resume workspace</span><span id="btn-resume-folder-name"></span></button>
              </div>
            </div>
          </div>
          <div id="landing-step-setup" class="landing-step-view landing-step-setup" style="display:none;">
            <h2 class="landing-setup-title" data-i18n="landing.setupTitle">Choose Workspace Storage</h2>
            <p class="landing-setup-subtitle" data-i18n="landing.setupDesc">Select how and where you want Secretary to store and sync your notes</p>
            <div class="landing-storage-grid">
              <div class="landing-storage-card landing-storage-card-local is-recommended" id="landing-card-local">
                <span class="landing-card-badge is-primary" data-i18n="landing.recommendedBadge">Recommended</span>
                <h3 data-i18n="landing.localOptionTitle">Local Folder</h3>
                <p data-i18n="landing.localOptionDesc">Direct disk access</p>
                <button id="btn-open-folder"><span id="btn-open-folder-text" data-i18n="landing.localOptionBtn">Open Local Folder</span></button>
              </div>
              <div class="landing-storage-card landing-storage-card-cloud">
                <h3 data-i18n="landing.cloudOptionTitle">Encrypted Cloud Vault</h3>
                <p data-i18n="landing.cloudOptionDesc">End-to-end encrypted storage</p>
                <button id="btn-landing-cloud-link"><span data-i18n="landing.cloudOptionBtn">Connect Cloud Vault</span></button>
              </div>
              <div class="landing-storage-card landing-storage-card-demo">
                <h3 data-i18n="landing.sandboxOptionTitle">Quick Start / Demo</h3>
                <p data-i18n="landing.sandboxOptionDesc">Explore sample notes</p>
                <button id="btn-landing-sandbox"><span data-i18n="landing.sandboxOptionBtn">Launch Demo Workspace</span></button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div id="screen-main"></div>
      <select id="prefs-language"></select>
    `;
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    setAppLanguage('en', { persist: false });
  });

  describe('Default Language & Localization', () => {
    it('defaults appLanguage to browser language or "en", not hardcoded "fr"', () => {
      expect(typeof getBrowserLanguageCode).toBe('function');
      const browserCode = getBrowserLanguageCode();
      expect(browserCode).toBeTruthy();
      expect(typeof browserCode).toBe('string');
      // normalizeLanguageCode with undefined/empty should be 'en'
      expect(normalizeLanguageCode('')).toBe('en');
    });

    it('populates landing language selector with all 15 supported languages', () => {
      document.body.innerHTML = '';
      render(React.createElement(ConnectScreen));
      const select = document.getElementById('landing-language-select');
      expect(select).toBeTruthy();
      expect(select.options.length).toBe(15);

      const optionCodes = Array.from(select.options).map(o => o.value);
      expect(optionCodes).toContain('en');
      expect(optionCodes).toContain('fr');
      expect(optionCodes).toContain('de');
      expect(optionCodes).toContain('es');
      expect(optionCodes).toContain('it');
      expect(optionCodes).toContain('uk');
    });

    it('changes language immediately upon selecting another language and applies to UI', () => {
      document.body.innerHTML = '';
      render(React.createElement(ConnectScreen));
      act(() => {
        changeLandingLanguage('de');
      });
      expect(getAppLanguage()).toBe('de');
      expect(settings.language).toBe('de');

      const welcomeBtn = document.querySelector('#btn-landing-setup span');
      expect(welcomeBtn.textContent).toBe(t('landing.getStarted', { lang: 'de' }));
      expect(welcomeBtn.textContent).not.toBe('Set Up Workspace'); // Should be German: 'Arbeitsbereich einrichten'
    });

    it('syncs both landing and prefs language selectors simultaneously', () => {
      document.body.innerHTML = '';
      render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(ConnectScreen),
          React.createElement(PrefsGeneralSection),
        ),
      );
      act(() => {
        changeLandingLanguage('es');
      });
      const landingSelect = document.getElementById('landing-language-select');
      const prefsSelect = document.getElementById('prefs-language');
      expect(landingSelect.value).toBe('es');
      expect(prefsSelect.value).toBe('es');
    });
  });

  describe('2-Step Landing Navigation', () => {
    it('initializes on Step 1 (Welcome Screen)', () => {
      const welcomeStep = document.getElementById('landing-step-welcome');
      const setupStep = document.getElementById('landing-step-setup');
      const btnBack = document.getElementById('btn-landing-back');
      
      expect(welcomeStep.style.display).not.toBe('none');
      expect(setupStep.style.display).toBe('none');
      expect(btnBack.style.display).toBe('none');
    });

    it('transitions to Step 2 (Setup Screen) when showLandingStep("setup") is called', () => {
      showLandingStep('setup');
      const welcomeStep = document.getElementById('landing-step-welcome');
      const setupStep = document.getElementById('landing-step-setup');
      const btnBack = document.getElementById('btn-landing-back');
      const card = document.getElementById('screen-connect-card');
      
      expect(welcomeStep.style.display).toBe('none');
      expect(setupStep.style.display).toBe('flex');
      expect(btnBack.style.display).toBe('inline-flex');
      expect(card.classList.contains('is-setup-step')).toBe(true);
    });

    it('returns to Step 1 (Welcome Screen) when showLandingStep("welcome") is called', () => {
      showLandingStep('setup');
      showLandingStep('welcome');
      const welcomeStep = document.getElementById('landing-step-welcome');
      const setupStep = document.getElementById('landing-step-setup');
      const btnBack = document.getElementById('btn-landing-back');
      const card = document.getElementById('screen-connect-card');
      
      expect(welcomeStep.style.display).toBe('flex');
      expect(setupStep.style.display).toBe('none');
      expect(btnBack.style.display).toBe('none');
      expect(card.classList.contains('is-setup-step')).toBe(false);
    });
  });

  describe('Workspace Storage Options in Step 2', () => {
    it('presents 3 distinct storage options on Step 2', () => {
      showLandingStep('setup');
      const localCard = document.querySelector('.landing-storage-card-local');
      const cloudCard = document.querySelector('.landing-storage-card-cloud');
      const demoCard = document.querySelector('.landing-storage-card-demo');
      
      expect(localCard).toBeTruthy();
      expect(cloudCard).toBeTruthy();
      expect(demoCard).toBeTruthy();

      expect(document.getElementById('btn-open-folder')).toBeTruthy();
      expect(document.getElementById('btn-landing-cloud-link')).toBeTruthy();
      expect(document.getElementById('btn-landing-sandbox')).toBeTruthy();
    });

    it('localizes all storage option card titles and descriptions across languages', () => {
      document.body.innerHTML = '';
      render(React.createElement(ConnectScreen));
      act(() => {
        changeLandingLanguage('fr');
      });
      const setupTitle = document.querySelector('.landing-setup-title');
      const localBtn = document.getElementById('btn-open-folder-text');

      expect(setupTitle.textContent).toBe('Choisir le stockage de l\'espace de travail');
      expect(localBtn.textContent).toBe('Ouvrir un dossier local');
    });
  });

  describe('Interactive Demo Workspace Sandbox', () => {
    it('creates an in-memory virtual directory handle with standard FileSystemDirectoryHandle methods', async () => {
      expect(typeof createDemoVirtualDirectoryHandle).toBe('function');
      const demoHandle = createDemoVirtualDirectoryHandle();
      expect(demoHandle).toBeTruthy();
      expect(demoHandle.kind).toBe('directory');
      expect(demoHandle.name).toBe('Demo Workspace (Sandbox)');

      // Verify getFileHandle and file reading
      const settingsFile = await demoHandle.getFileHandle('settings.json');
      expect(settingsFile).toBeTruthy();
      expect(settingsFile.kind).toBe('file');
      const file = await settingsFile.getFile();
      const content = await file.text();
      const parsed = JSON.parse(content);
      expect(parsed.firstRunSetupDone).toBe(true);
      expect(parsed.workstreams.some(w => w.name === 'Quality & Bug Fixes')).toBe(true);

      // Verify notes manifest contains current week dates and bug tracking note
      const notesDir = await demoHandle.getDirectoryHandle('notes');
      expect(notesDir).toBeTruthy();
      expect(notesDir.kind).toBe('directory');
      const manifestFile = await notesDir.getFileHandle('manifest.json');
      const manifestContent = await (await manifestFile.getFile()).text();
      const manifest = JSON.parse(manifestContent);
      expect(Array.isArray(manifest)).toBe(true);
      expect(manifest.length).toBeGreaterThanOrEqual(5);

      const noteIds = manifest.map(n => n.id);
      expect(noteIds).toContain('welcome-demo-note');
      expect(noteIds).toContain('strategy-roadmap-note');
      expect(noteIds).toContain('bug-tracking-note');
      expect(noteIds).toContain('weekly-sync-notes');
      expect(noteIds).toContain('security-zero-knowledge');

      // Verify dates are aligned to current week (YYYY-MM-DD)
      const now = new Date();
      const year = now.getFullYear();
      manifest.forEach(n => {
        expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(n.date.startsWith(String(year))).toBe(true);
      });

      // Verify planner events are pre-populated for current week
      const plannerFile = await demoHandle.getFileHandle('planner.json');
      const plannerData = JSON.parse(await (await plannerFile.getFile()).text());
      expect(Array.isArray(plannerData.events)).toBe(true);
      expect(plannerData.events.length).toBe(11);
      plannerData.events.forEach(ev => {
        expect(ev.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(ev.date.startsWith(String(year))).toBe(true);
        expect(ev.startTime).toBeTruthy();
        expect(ev.endTime).toBeTruthy();
      });

      // Verify writable stream simulation
      const writable = await settingsFile.createWritable();
      await writable.write('{"updated":true}');
      await writable.close();
      const updatedFile = await settingsFile.getFile();
      expect(await updatedFile.text()).toBe('{"updated":true}');
    });

    it('mounts demo workspace via startDemoWorkspaceFromLanding', async () => {
      const origMount = window.mountFolder;
      let mountedHandle = null;
      window.mountFolder = async (h) => { mountedHandle = h; };
      let toastShown = false;
      window.showToast = () => { toastShown = true; };

      try {
        await startDemoWorkspaceFromLanding();
        expect(mountedHandle).toBeTruthy();
        expect(mountedHandle.name).toBe('Demo Workspace (Sandbox)');
        expect(toastShown).toBe(true);
      } finally {
        window.mountFolder = origMount;
      }
    });
  });

  describe('Startup Progress Bar & Workspace Initialization Flow', () => {
    it('hides startup progress bar when landing screen is not busy and workspace is not yet setup', () => {
      setLandingBusy(false);
      const wrap = document.getElementById('startup-progress-wrap');
      expect(wrap.style.display).toBe('none');
      const setupBtn = document.getElementById('btn-landing-setup');
      expect(setupBtn).toBeTruthy();
    });

    it('shows startup progress bar and updates fill and percent when updateStartupProgress is called', () => {
      updateStartupProgress(45, 'Preloading notes…');
      const wrap = document.getElementById('startup-progress-wrap');
      const fill = document.getElementById('startup-progress-fill');
      const pct = document.getElementById('startup-progress-pct');
      const step = document.getElementById('startup-progress-step');

      expect(wrap.style.display).toBe('flex');
      expect(fill.style.width).toBe('45%');
      expect(pct.textContent).toBe('45%');
      expect(step.textContent).toBe('Preloading notes…');
    });

    it('returns from setup step to welcome screen and displays progress bar during mountFolder', async () => {
      globalThis.switchTab = async () => {};
      globalThis.loadManifest = async () => [];
      globalThis.loadTodosManifest = async () => [];
      globalThis.loadPlanner = async () => {};
      globalThis.toast = () => {};

      showLandingStep('setup');
      expect(document.getElementById('landing-step-setup').style.display).toBe('flex');
      expect(document.getElementById('landing-step-welcome').style.display).toBe('none');

      // Create dummy virtual handle to mount
      const demoHandle = createDemoVirtualDirectoryHandle();
      await mountFolder(demoHandle);

      // Welcome step should be restored, progress bar displayed during load, and main screen activated
      expect(document.getElementById('landing-step-welcome').style.display).toBe('flex');
      expect(document.getElementById('screen-main').classList.contains('active')).toBe(true);
    });

    it('mountFolder transitions to main screen without deadlocking when checkSavedFolderPromise is pending and hash contains note', async () => {
      globalThis.switchTab = async () => {};
      globalThis.loadManifest = async () => [];
      globalThis.loadTodosManifest = async () => [];
      globalThis.loadPlanner = async () => {};
      globalThis.toast = () => {};
      globalThis.openNoteOverlay = async () => {};
      globalThis.getNoteById = () => null;
      globalThis.getNoteByPath = () => null;

      const demoHandle = createDemoVirtualDirectoryHandle();
      window.location.hash = '#tab=notes&note=test-note';

      // Simulate checkSavedFolder awaiting mountFolder
      let resolveSavedFolder;
      const pendingPromise = new Promise(resolve => {
        resolveSavedFolder = resolve;
      });
      window.checkSavedFolderPromise = pendingPromise;
      globalThis.checkSavedFolderPromise = pendingPromise;

      const mountPromise = mountFolder(demoHandle);

      // In the fixed architecture, mountFolder does not wait on pending checkSavedFolderPromise,
      // avoiding deadlock and activating screen-main in under 400ms.
      const raceResult = await Promise.race([
        mountPromise.then(() => 'MOUNTED'),
        new Promise(r => setTimeout(() => r('DEADLOCKED'), 400))
      ]);

      expect(raceResult).toBe('MOUNTED');
      expect(document.getElementById('screen-main').classList.contains('active')).toBe(true);
      expect(document.getElementById('screen-connect').style.display).toBe('none');

      resolveSavedFolder();
      await mountPromise;
      window.location.hash = '';
    });

    it('aborts in-flight checkSavedFolder without clobbering active demo workspace when IDB returns no saved handle or a stale handle', async () => {
      const origLoadHandleIDB = globalThis.loadHandleIDB;
      const origSwitchTab = globalThis.switchTab;
      const origLoadManifest = globalThis.loadManifest;
      const origLoadTodosManifest = globalThis.loadTodosManifest;
      const origLoadPlanner = globalThis.loadPlanner;
      const origToast = globalThis.toast;
      const origShowToast = window.showToast;
      const origRootHandle = globalThis.rootHandle;
      const origRemembered = globalThis.rememberedFolderHandle;
      const origStartupState = globalThis.startupState;
      const origIsMounting = globalThis._isMountingFolder;
      const origStorageLast = globalThis.settings?.folder?.last;

      try {
        globalThis.switchTab = async () => {};
        globalThis.loadManifest = async () => [];
        globalThis.loadTodosManifest = async () => [];
        globalThis.loadPlanner = async () => {};
        globalThis.toast = () => {};
        window.showToast = () => {};

        // Reset workspace state as on initial cold startup
        globalThis.rootHandle = null;
        globalThis.rememberedFolderHandle = null;
        globalThis.startupState = 'BOOT_MINIMAL';
        globalThis._isMountingFolder = false;

        // Case 1: IDB probe resolves with null while demo workspace is already active
        let resolveNoHandle;
        const idbNoHandleCalled = new Promise(r => {
          globalThis.loadHandleIDB = () => {
            r();
            return new Promise(resolve => { resolveNoHandle = resolve; });
          };
        });
        window.loadHandleIDB = globalThis.loadHandleIDB;

        const probeNoHandle = checkSavedFolder();
        await idbNoHandleCalled;

        await startDemoWorkspaceFromLanding();

        expect(document.getElementById('screen-main').classList.contains('active')).toBe(true);
        expect(document.getElementById('screen-connect').style.display).toBe('none');
        expect(globalThis.rootHandle.isDemo).toBe(true);

        resolveNoHandle(null);
        await probeNoHandle;

        expect(document.getElementById('screen-main').classList.contains('active')).toBe(true);
        expect(document.getElementById('screen-connect').style.display).toBe('none');
        expect(document.getElementById('landing-resume-wrap').style.display).toBe('none');
        expect(globalThis.rootHandle.isDemo).toBe(true);

        // Case 2: IDB probe resolves with a previously saved handle while demo workspace becomes active mid-flight
        globalThis.rootHandle = null;
        globalThis.rememberedFolderHandle = null;
        globalThis.startupState = 'BOOT_MINIMAL';
        globalThis._isMountingFolder = false;
        document.getElementById('screen-main').classList.remove('active');
        document.getElementById('screen-connect').style.display = '';

        let resolveStaleHandle;
        const idbStaleHandleCalled = new Promise(r => {
          globalThis.loadHandleIDB = () => {
            r();
            return new Promise(resolve => { resolveStaleHandle = resolve; });
          };
        });
        window.loadHandleIDB = globalThis.loadHandleIDB;

        const probeStaleHandle = checkSavedFolder();
        await idbStaleHandleCalled;

        await startDemoWorkspaceFromLanding();

        const staleHandle = {
          name: 'Stale Old Workspace',
          queryPermission: vi.fn().mockResolvedValue('prompt')
        };
        resolveStaleHandle(staleHandle);
        await probeStaleHandle;

        expect(staleHandle.queryPermission).not.toHaveBeenCalled();
        expect(document.getElementById('screen-main').classList.contains('active')).toBe(true);
        expect(document.getElementById('screen-connect').style.display).toBe('none');
        expect(document.getElementById('landing-resume-wrap').style.display).toBe('none');
        expect(globalThis.rootHandle.isDemo).toBe(true);
        expect(globalThis.rememberedFolderHandle.name).toBe('Demo Workspace (Sandbox)');
      } finally {
        globalThis.loadHandleIDB = origLoadHandleIDB;
        window.loadHandleIDB = origLoadHandleIDB;
        globalThis.switchTab = origSwitchTab;
        globalThis.loadManifest = origLoadManifest;
        globalThis.loadTodosManifest = origLoadTodosManifest;
        globalThis.loadPlanner = origLoadPlanner;
        globalThis.toast = origToast;
        window.showToast = origShowToast;
        globalThis.rootHandle = origRootHandle;
        globalThis.rememberedFolderHandle = origRemembered;
        globalThis.startupState = origStartupState;
        globalThis._isMountingFolder = origIsMounting;
        if (globalThis.settings?.folder) {
          globalThis.settings.folder.last = origStorageLast;
        }
        vi.restoreAllMocks();
      }
    });

    it('verifies app.html and ConnectScreen contain LCP optimizations for landing logo icon.svg', () => {
      const fs = require('fs');
      const html = fs.readFileSync('app.html', 'utf8');

      // Preload link in <head> for LCP discovery
      expect(html).toMatch(/<link\s+rel="preload"\s+href="icon\.svg"\s+as="image"\s+type="image\/svg\+xml"\s+fetchpriority="high">/);

      // katex.min.css is loaded cleanly without inline onload handlers
      expect(html).toMatch(/<link\s+rel="stylesheet"\s+href="css\/vendor\/katex\.min\.css\?v=[^"]+">/);
      expect(html).not.toMatch(/\son[a-z]+=/i);

      // landing-logo <img> rendered by ConnectScreen has explicit width/height and fetchpriority="high"
      document.body.innerHTML = '<div id="screen-connect"></div>';
      const mount = render(React.createElement(ConnectScreen));
      try {
        const logo = document.querySelector('#screen-connect img.landing-logo');
        expect(logo).not.toBeNull();
        expect(logo.getAttribute('src')).toBe('icon.svg');
        expect(logo.getAttribute('alt')).toBe('Secretary Logo');
        expect(logo.getAttribute('width')).toBe('64');
        expect(logo.getAttribute('height')).toBe('64');
        expect(logo.getAttribute('fetchpriority')).toBe('high');
      } finally {
        mount.unmount();
        cleanup();
        document.body.innerHTML = '';
      }
    });

    it('opens cloud sync modal with custom firebase section when openCustomFirebaseSetupFromLanding is called', () => {
      document.body.innerHTML += `
        <div class="modal-overlay" id="modal-cloud-sync-setup" style="display:none;">
          <div id="sync-custom-firebase-body" style="display:none;"></div>
          <textarea id="sync-custom-firebase-json"></textarea>
          <input id="sync-setup-passphrase" />
        </div>
      `;
      let openedModalId = null;
      globalThis.openModal = (id) => {
        openedModalId = id;
        const m = document.getElementById(id);
        if (m) m.style.display = 'flex';
      };

      openCustomFirebaseSetupFromLanding();
      expect(openedModalId).toBe('modal-cloud-sync-setup');
      const body = document.getElementById('sync-custom-firebase-body');
      expect(body.style.display).toBe('block');
    });

    it('opens cloud sync modal with managed vault section when openManagedFirebaseSetupFromLanding is called', () => {
      document.body.innerHTML += `
        <div class="modal-overlay" id="modal-cloud-sync-setup" style="display:none;">
          <div id="sync-custom-firebase-body" style="display:block;"></div>
          <input id="sync-setup-passphrase" />
        </div>
      `;
      let openedModalId = null;
      globalThis.openModal = (id) => {
        openedModalId = id;
        const m = document.getElementById(id);
        if (m) m.style.display = 'flex';
      };

      openManagedFirebaseSetupFromLanding();
      expect(openedModalId).toBe('modal-cloud-sync-setup');
      const body = document.getElementById('sync-custom-firebase-body');
      expect(body.style.display).toBe('none');
    });

    it('navigates back to welcome step when Escape is pressed on Step 2 and no modal is active', () => {
      showLandingStep('setup');
      const card = document.getElementById('screen-connect-card');
      expect(card.classList.contains('is-setup-step')).toBe(true);

      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      document.dispatchEvent(event);

      expect(card.classList.contains('is-setup-step')).toBe(false);
      expect(document.getElementById('landing-step-welcome').style.display).toBe('flex');
      expect(document.getElementById('landing-step-setup').style.display).toBe('none');
    });

    it('safely calls copyWebAppUrl when btn-open-folder is clicked without File System Access API', () => {
      const origPicker = window.showDirectoryPicker;
      try {
        let copyCalled = false;
        window.copyWebAppUrl = () => { copyCalled = true; };
        delete window.showDirectoryPicker;

        const btnOpen = document.getElementById('btn-open-folder');
        expect(btnOpen).toBeTruthy();
        btnOpen.click();

        expect(copyCalled).toBe(true);
      } finally {
        if (origPicker !== undefined) {
          window.showDirectoryPicker = origPicker;
        }
      }
    });

    it('does not inject storage options onto Step 1 welcome screen when 2-step setup layout exists', () => {
      const origPicker = window.showDirectoryPicker;
      try {
        delete window.showDirectoryPicker;
        renderBrowserCompatibilityOptions();

        // Compatibility options should NOT be inserted into Step 1
        expect(document.getElementById('browser-compatibility-options')).toBeNull();

        // Step 1 Welcome Screen should remain clean
        expect(document.getElementById('landing-step-welcome').style.display).not.toBe('none');
        expect(document.getElementById('landing-step-setup').style.display).toBe('none');
      } finally {
        if (origPicker !== undefined) {
          window.showDirectoryPicker = origPicker;
        }
      }
    });

    it('grays out local storage option on Step 2 in Safari and when File System Access API is unavailable', () => {
      const origPicker = window.showDirectoryPicker;
      const origUserAgent = navigator.userAgent;
      try {
        delete window.showDirectoryPicker;
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
          configurable: true
        });

        document.body.innerHTML = '';
        render(React.createElement(ConnectScreen));
        showLandingStep('setup');

        const localCard = document.getElementById('landing-card-local');
        expect(localCard).toBeTruthy();
        expect(localCard.classList.contains('is-disabled')).toBe(true);
        expect(localCard.classList.contains('is-recommended')).toBe(false);

        const badge = localCard.querySelector('.landing-card-badge');
        expect(badge.textContent).toBe(t('landing.badgeUnsupportedSafari'));

        const title = localCard.querySelector('h3');
        expect(title.textContent).toBe(t('landing.localOptionTitle'));

        const desc = localCard.querySelector('p');
        expect(desc.textContent).toBe(t('landing.localOptionSafariDesc'));

        const btn = document.getElementById('btn-open-folder');
        expect(btn.disabled).toBe(true);
        expect(btn.classList.contains('is-disabled')).toBe(true);
        expect(btn.title).toBe(t('landing.localUnsupportedSafariTooltip'));

        const btnText = document.getElementById('btn-open-folder-text');
        expect(btnText.textContent).toBe(t('landing.localUnavailableBtn'));

        // The unavailable copy must follow a language change, not revert to the available copy
        act(() => {
          changeLandingLanguage('fr');
        });
        expect(btnText.textContent).toBe(t('landing.localUnavailableBtn', { lang: 'fr' }));
        expect(desc.textContent).toBe(t('landing.localOptionSafariDesc', { lang: 'fr' }));
        expect(btn.disabled).toBe(true);

        // Step 1 must NOT have any injected browser-compatibility-options
        expect(document.getElementById('browser-compatibility-options')).toBeNull();
      } finally {
        if (origPicker !== undefined) {
          window.showDirectoryPicker = origPicker;
        }
        Object.defineProperty(navigator, 'userAgent', {
          value: origUserAgent,
          configurable: true
        });
      }
    });

    it('keeps local storage option active and recommended when File System Access API is supported (e.g. Chrome)', () => {
      const origPicker = window.showDirectoryPicker;
      const origUserAgent = navigator.userAgent;
      try {
        window.showDirectoryPicker = vi.fn();
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          configurable: true
        });

        document.body.innerHTML = '';
        render(React.createElement(ConnectScreen));
        showLandingStep('setup');

        const localCard = document.getElementById('landing-card-local');
        expect(localCard).toBeTruthy();
        expect(localCard.classList.contains('is-disabled')).toBe(false);
        expect(localCard.classList.contains('is-recommended')).toBe(true);

        const badge = localCard.querySelector('.landing-card-badge');
        expect(badge.textContent).toBe(t('landing.recommendedBadge'));

        const btn = document.getElementById('btn-open-folder');
        expect(btn.disabled).toBe(false);
        expect(btn.classList.contains('is-disabled')).toBe(false);
      } finally {
        if (origPicker !== undefined) {
          window.showDirectoryPicker = origPicker;
        } else {
          delete window.showDirectoryPicker;
        }
        Object.defineProperty(navigator, 'userAgent', {
          value: origUserAgent,
          configurable: true
        });
      }
    });
  });
});


