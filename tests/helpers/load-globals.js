import fs from 'fs';
import path from 'path';
import vm from 'vm';
// For tests that do not load js/app-state.js themselves: the scripts need `SecretaryUI`.
import './install-secretary-ui.js';
import { ES_MODULE_SHIMS } from './esModuleShims.ts';

const loadedScripts = new Set();

/**
 * Registry of classic `js/app-*.js` paths that have been migrated to ES modules under `src/`.
 * Each entry installs the module's runtime bindings synchronously when requested by legacy tests.
 */
const esModuleShims = new Map(ES_MODULE_SHIMS.map((entry) => [entry.legacyPath, entry.install]));
const migratedSourcePaths = new Map(
  ES_MODULE_SHIMS.map((entry) => [entry.legacyPath, entry.migratedPath]),
);

export function registerEsModuleShim(legacyRelPath, installer, migratedRelPath = null) {
  const norm = String(legacyRelPath || '').replace(/^\.\//, '');
  esModuleShims.set(norm, installer);
  if (migratedRelPath) {
    migratedSourcePaths.set(norm, String(migratedRelPath).replace(/^\.\//, ''));
  }
}

const COMPANION_SCRIPTS = {
  'js/app-overlay.js': ['js/app-overlay-media.js', 'js/app-overlay-modals.js'],
  'js/app-llm.js': ['js/app-llm-refactor.js'],
  'js/app-collab.js': ['js/app-collab-links.js'],
  'js/app-planner.js': ['js/app-planner-autobalance.js', 'js/app-planner-proposals.js'],
  'js/app-storage.js': ['js/storage-migration.js'],
};

// Scripts that js/app-init.js, which starts the app, needs before it.
const PRECEDING_SCRIPTS = {
  'js/app-firebase-sync.js': ['js/app-idb.js'],
  'js/app-init.js': [
    'js/app-settings.js',
    'js/app-shell.js',
    'js/app-prefs.js',
    'js/app-cloud-setup.js',
    'js/app-cloud-account.js',
    'js/app-window-sync.js',
    'js/app-workspace.js',
    'js/app-demo-workspace.js',
    'js/app-exit.js',
  ],
};

/**
 * Reads a browser script together with any extracted companion scripts in browser load order.
 * @param {string} relPath - Relative file path from project root
 * @returns {string}
 */
export function readScriptWithCompanions(relPath) {
  const projectRoot = process.cwd();
  const norm = String(relPath || '').replace(/^\.\//, '');
  const paths = [...(PRECEDING_SCRIPTS[norm] || []), norm, ...(COMPANION_SCRIPTS[norm] || [])]
    .map((p) => migratedSourcePaths.get(p) || p)
    .filter((p) => p !== 'js/app-init.js' || fs.existsSync(path.resolve(projectRoot, p)));
  return paths.map((p) => fs.readFileSync(path.resolve(projectRoot, p), 'utf-8')).join('\n');
}

/**
 * Loads classic browser scripts into globalThis / window environment for unit testing.
 * @param {string[]} relativePaths - Array of relative file paths from project root
 */
export function loadScriptsIntoGlobal(relativePaths) {
  const projectRoot = process.cwd();

  if (!globalThis.window) {
    globalThis.window = globalThis;
  }
  if (!globalThis.settings) {
    globalThis.settings = { username: 'Me' };
  }
  if (!globalThis.todosManifest) {
    globalThis.todosManifest = [];
  }
  if (!globalThis.decisionsList) {
    globalThis.decisionsList = [];
  }
  if (!globalThis.pendingDecisionsList) {
    globalThis.pendingDecisionsList = [];
  }
  if (!globalThis.document) {
    globalThis.document = window.document;
  }

  const expandedPaths = [];
  for (const relPath of relativePaths) {
    const norm = String(relPath || '').replace(/^\.\//, '');
    expandedPaths.push(...(PRECEDING_SCRIPTS[norm] || []), norm);
    const companions = COMPANION_SCRIPTS[norm];
    if (companions) {
      for (const c of companions) {
        expandedPaths.push(c);
      }
    }
  }

  for (const relPath of expandedPaths) {
    const shimInstaller = esModuleShims.get(relPath);
    if (shimInstaller) {
      if (!loadedScripts.has(`esm:${relPath}`)) {
        shimInstaller();
        loadedScripts.add(`esm:${relPath}`);
      }
      continue;
    }

    const fullPath = path.resolve(projectRoot, relPath);
    if (relPath === 'js/app-init.js' && !fs.existsSync(fullPath)) {
      continue;
    }
    if (loadedScripts.has(fullPath)) {
      continue;
    }

    let code = fs.readFileSync(fullPath, 'utf-8');
    
    // Replace top-level 'const ' and 'let ' declarations with 'var ' for vm context safety
    code = code.replace(/^(const|let)\s+([a-zA-Z0-9_$]+)/gm, 'var $2');

    const { settings } = globalThis;
    vm.runInThisContext(code, { filename: fullPath });
    // app-state.js leaves `settings` empty for app-settings.js, which many tests do not load.
    if (!globalThis.settings) globalThis.settings = settings;
    loadedScripts.add(fullPath);
  }
}
