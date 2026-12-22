import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, render, cleanup } from '@testing-library/react';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../helpers/load-app-state.js';
import { readExpandedHtml } from '../helpers/load-html.js';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import '../helpers/install-secretary-ui.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../../');

describe('Version Management and Main Branch Parity', () => {
  it('verifies bump_version.py --check passes cleanly', () => {
    const output = execSync('python3 development/bump_version.py --check', {
      cwd: ROOT,
      encoding: 'utf-8'
    });
    expect(output).toContain('All files consistent with version');
  });

  it('ensures package.json, package-lock.json, and app.html have identical version numbers', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const pkgLock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
    const appHtml = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
    const expandedAppHtml = readExpandedHtml('app.html');

    const expectedVersion = pkg.version;
    expect(expectedVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkgLock.version).toBe(expectedVersion);
    expect(pkgLock.packages[''].version).toBe(expectedVersion);

    // Version meta tag in app.html propagates into React ConnectScreen
    const metaMatch = appHtml.match(/<meta\s+name="secretary-version"\s+content="([^"]+)"/);
    expect(metaMatch).not.toBeNull();
    expect(metaMatch[1]).toBe(expectedVersion);

    const prevMeta = document.head.querySelector('meta[name="secretary-version"]');
    const metaEl = document.createElement('meta');
    metaEl.setAttribute('name', 'secretary-version');
    metaEl.setAttribute('content', expectedVersion);
    document.head.appendChild(metaEl);
    document.body.innerHTML = '<div id="screen-connect"></div>';
    const rendered = render(React.createElement(ConnectScreen));
    try {
      const hintEl = document.getElementById('connect-version-hint');
      expect(hintEl).not.toBeNull();
      expect(hintEl.getAttribute('data-version')).toBe(expectedVersion);
    } finally {
      rendered.unmount();
      cleanup();
      metaEl.remove();
      if (prevMeta) document.head.appendChild(prevMeta);
      document.body.innerHTML = '';
    }

    // Cache-busting queries across app.html and its included templates
    const cacheBusters = [...expandedAppHtml.matchAll(/\?v=([0-9]+\.[0-9]+\.[0-9]+)/g)].map(m => m[1]);
    expect(cacheBusters.length).toBeGreaterThan(0);
    const staleTags = cacheBusters.filter(v => v !== expectedVersion);
    expect(staleTags).toEqual([]);
  });

  it.each(['app.html', 'note-window.html', 'secretary-window.html'])(
    'gives %s a secretary-version tag matching package.json so cloud sync never falls back to 4.0.0',
    (file) => {
      const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
      const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
      expect(html.match(/<meta\s+name="secretary-version"\s+content="([^"]+)"/)?.[1]).toBe(version);
    }
  );

  it('ensures .githooks/pre-commit exists and is executable', () => {
    const hookPath = path.join(ROOT, '.githooks/pre-commit');
    expect(fs.existsSync(hookPath)).toBe(true);

    const stat = fs.statSync(hookPath);
    // Bit 0o111 means executable
    expect((stat.mode & 0o111) !== 0).toBe(true);

    const hookContent = fs.readFileSync(hookPath, 'utf8');
    expect(hookContent).toContain('bump_version.py');
    expect(hookContent).toContain('CURRENT_BRANCH');
  });

  it('ensures package.json exposes version verification and bump scripts', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(pkg.scripts['check:version']).toBeDefined();
    expect(pkg.scripts['bump:patch']).toBeDefined();
    expect(pkg.scripts['test']).toContain('npm run check:version');
  });

  it('includes an About section in rendered PrefsPanel and populates version in switchPrefsTab', () => {
    const prevMeta = document.head.querySelector('meta[name="secretary-version"]');
    const metaEl = document.createElement('meta');
    metaEl.setAttribute('name', 'secretary-version');
    metaEl.setAttribute('content', '4.0.101');
    document.head.appendChild(metaEl);
    document.body.innerHTML = '<div id="prefs-panel"></div>';
    const mount = render(React.createElement(PrefsPanel));
    try {
      expect(document.getElementById('prefs-sec-about')).not.toBeNull();
      expect(document.getElementById('prefs-about-version')).not.toBeNull();

      globalThis.t = globalThis.t || ((k) => k);
      globalThis.normalizeLanguageCode = globalThis.normalizeLanguageCode || ((c) => c || 'en');
      loadScriptsIntoGlobal([
        'js/translations.js',
        'js/app-i18n.js',
        'js/app-utils.js',
        'js/app-fs.js',
        'js/app-state.js',
        'js/app-platform.js',
        'js/app-init.js'
      ]);

      act(() => window.switchPrefsTab('system'));
      expect(document.getElementById('prefs-sec-about').style.display).toBe('block');
      expect(document.getElementById('prefs-about-version').textContent).toBe('4.0.101');

      act(() => window.switchPrefsTab('general'));
      expect(document.getElementById('prefs-sec-about').style.display).toBe('none');
    } finally {
      mount.unmount();
      cleanup();
      metaEl.remove();
      if (prevMeta) document.head.appendChild(prevMeta);
      document.body.innerHTML = '';
    }
  });
});
