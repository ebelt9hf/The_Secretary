(function() {
  'use strict';
  var docEl = document.documentElement;
  try {
    docEl.classList.add('theme-no-transition');

    var raw = null;
    try {
      raw = localStorage.getItem('secretaryLocalSettings');
    } catch (storageErr) {}
    var parsed = raw ? JSON.parse(raw) : null;
    var theme = (parsed && parsed.ui && parsed.ui.theme) || 'system';

    var colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.content = (theme === 'dark' || theme === 'light') ? theme : 'light dark';
    }

    var resolved = theme === 'dark'
      ? 'dark'
      : (theme === 'light'
        ? 'light'
        : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    docEl.setAttribute('data-theme', resolved);

    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = resolved === 'dark' ? '#090e18' : '#1e1b4b';
    }

    if (parsed && parsed.ui && parsed.ui.accent) {
      docEl.style.setProperty('--accent', parsed.ui.accent);
    }

    var ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    var isElectron = !!(
      (window.electronAPI && window.electronAPI.isElectron) ||
      /Electron/i.test(ua)
    );
    var platClass = null;

    if (isElectron) {
      var navPlatform = typeof navigator !== 'undefined' ? (navigator.platform || '') : '';
      var platform = (window.electronAPI && window.electronAPI.platform) ||
        ((/Mac/i.test(ua) && !/iPhone|iPad/i.test(ua))
          ? 'darwin'
          : (/Win/i.test(ua) || /Win/i.test(navPlatform) ? 'win32' : 'linux'));
      platClass = platform === 'darwin'
        ? 'is-electron-mac'
        : (platform === 'win32' ? 'is-electron-win' : 'is-electron-linux');
      docEl.classList.add('is-electron', platClass);
    } else if (
      typeof navigator !== 'undefined' &&
      navigator.windowControlsOverlay &&
      navigator.windowControlsOverlay.visible
    ) {
      docEl.classList.add('is-pwa-wco');
    }

    var releaseTransitionLock = function() {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function() {
          requestAnimationFrame(function() {
            docEl.classList.remove('theme-no-transition');
          });
        });
      } else {
        docEl.classList.remove('theme-no-transition');
      }
    };

    var applyBodyAttributes = function() {
      if (document.body) {
        document.body.setAttribute('data-theme', resolved);
        if (isElectron && platClass) {
          document.body.classList.add('is-electron', platClass);
        }
      }
      releaseTransitionLock();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', applyBodyAttributes, { once: true });
    } else {
      applyBodyAttributes();
    }
  } catch (e) {
    docEl.classList.remove('theme-no-transition');
  }

  if (typeof window !== 'undefined' && typeof window.__onSecretaryReactMounted !== 'function') {
    window.__onSecretaryReactMounted = function(fn) {
      if (typeof fn !== 'function') return;
      if (window.__SECRETARY_REACT_MOUNTED__) {
        fn();
      } else {
        (window.__secretaryReactMountQueue = window.__secretaryReactMountQueue || []).push(fn);
      }
    };
  }
})();
