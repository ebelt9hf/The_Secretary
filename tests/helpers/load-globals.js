import fs from 'fs';
import path from 'path';
import vm from 'vm';

const loadedScripts = new Set();

const COMPANION_SCRIPTS = {
  'js/app-overlay.js': ['js/app-overlay-media.js', 'js/app-overlay-modals.js'],
  'js/app-llm.js': ['js/app-llm-refactor.js'],
  'js/app-collab.js': ['js/app-collab-links.js'],
  'js/app-planner.js': ['js/app-planner-autobalance.js', 'js/app-planner-proposals.js'],
};

/**
 * Reads a browser script together with any extracted companion scripts in browser load order.
 * @param {string} relPath - Relative file path from project root
 * @returns {string}
 */
export function readScriptWithCompanions(relPath) {
  const projectRoot = process.cwd();
  const norm = String(relPath || '').replace(/^\.\//, '');
  const paths = [norm, ...(COMPANION_SCRIPTS[norm] || [])];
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
    expandedPaths.push(norm);
    const companions = COMPANION_SCRIPTS[norm];
    if (companions) {
      for (const c of companions) {
        expandedPaths.push(c);
      }
    }
  }

  for (const relPath of expandedPaths) {
    const fullPath = path.resolve(projectRoot, relPath);
    if (loadedScripts.has(fullPath)) {
      continue;
    }

    let code = fs.readFileSync(fullPath, 'utf-8');
    
    // Replace top-level 'const ' and 'let ' declarations with 'var ' for vm context safety
    code = code.replace(/^(const|let)\s+([a-zA-Z0-9_$]+)/gm, 'var $2');

    const { settings } = globalThis;
    vm.runInThisContext(code, { filename: fullPath });
    // app-state.js leaves `settings` empty for app-init.js, which many tests do not load.
    if (!globalThis.settings) globalThis.settings = settings;
    loadedScripts.add(fullPath);
  }
}
