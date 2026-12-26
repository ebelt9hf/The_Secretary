import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ES_MODULE_SHIMS } from '../helpers/esModuleShims.ts';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/**
 * The classic scripts shared their top-level variables. As ES modules they only share what
 * they put on the window, and `typeof name !== 'undefined'` guards hide a missing one.
 */
describe('State that modules read from each other', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-state.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-storage.js',
      'js/app-notes.js',
      'js/app-topic-memory.js',
      'js/app-board.js',
      'js/app-collab.js',
      'js/app-overlay.js',
      'js/app-window-sync.js',
      'js/app-prefs.js',
      'js/app-llm.js'
    ]);
  });

  beforeEach(() => {
    localStorage.clear();
    globalThis.currentNote = null;
    globalThis._topicMemoriesIndexCache = { topics: [] };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('waits for a todo save that is still running before a workspace is left', async () => {
    let finishWrite;
    const written = vi.fn();
    vi.spyOn(StorageAPI, 'writeTodosManifest').mockImplementation(() => new Promise((resolve) => {
      finishWrite = () => { written(); resolve(true); };
    }));
    globalThis.rootHandle = { name: 'Workspace' };
    globalThis.todosManifest = [{ id: 'todo-1', title: 'Ship', priority: 'High' }];
    StorageAPI.allowListSaves?.('todos');

    const save = saveTodosManifest();
    await vi.waitFor(() => expect(finishWrite).toBeTypeOf('function'));
    let isFlushed = false;
    const flush = StorageAPI.flushPendingSaves().then(() => { isFlushed = true; });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(isFlushed).toBe(false);

    finishWrite();
    await Promise.all([save, flush]);
    expect(written).toHaveBeenCalled();
    expect(isFlushed).toBe(true);
  });

  it('lists workstreams everywhere in the order set by dragging them', () => {
    globalThis._topicMemoriesIndexCache = {
      topics: ['Alpha', 'Beta', 'Gamma'].map((topicName) => ({ key: topicName, topicName, status: 'active' }))
    };
    saveWorkstreamOrder(['Gamma', 'Alpha', 'Beta']);
    expect(getKnownWorkstreamsList([])).toEqual(['Gamma', 'Alpha', 'Beta']);
  });

  it('keeps the order of the other workstreams when one is deleted', async () => {
    saveWorkstreamOrder(['Gamma', 'Alpha', 'Beta']);
    await WorkstreamMemoryEngine.deleteTopicMemory('Alpha');
    expect(workstreamCustomOrder).toEqual(['Gamma', 'Beta']);
    expect(JSON.parse(localStorage.getItem('secretaryWorkstreamOrder'))).toEqual(['Gamma', 'Beta']);
  });

  it('asks the scoping questions of a new workstream', async () => {
    const result = await LLMService.generateWorkstreamClarifyingQuestions('Atlas', { notes: [] });
    expect(result.questions.length).toBeGreaterThan(0);
  });

  it.each(['_activeSavePromise', '_activeEditorImage', '_unsubscribeElectronSync', 'activePrefsTab', 'favoriteRegistryProjects'])(
    'shares %s with the modules that read it',
    (name) => {
      expect(name in globalThis).toBe(true);
    }
  );

  it('shares the open preferences tab as it changes', () => {
    switchPrefsTab('ai');
    expect(globalThis.activePrefsTab).toBe('ai');
  });

  it('names the retrospective week in the language of the app', () => {
    loadScriptsIntoGlobal(['js/app-retro.js']);
    vi.spyOn(globalThis, 'getAppLocale').mockReturnValue('fr-FR');
    const { rangeLabel, startStr } = getRetroWeekBounds(new Date(2026, 11, 16));
    expect(`${rangeLabel ?? ''} ${startStr ?? ''}`).toContain('décembre');
  });

  it('puts everything on the window that one module declares and another one defines', () => {
    loadScriptsIntoGlobal(ES_MODULE_SHIMS.map((entry) => entry.legacyPath));
    const dir = path.resolve(process.cwd(), 'src/modules');
    const sources = fs.readdirSync(dir).filter((name) => name.endsWith('.ts'))
      .map((name) => [name, fs.readFileSync(path.join(dir, name), 'utf-8')]);
    const definedIn = new Map();
    for (const [name, source] of sources) {
      for (const [, id] of source.matchAll(/^(?:export )?(?:async )?(?:let|const|var|function|class) (\w+)/gm)) {
        definedIn.set(id, name);
      }
    }
    const missing = [];
    for (const [name, source] of sources) {
      for (const [, id] of source.matchAll(/^declare (?:let|const|var|function) (\w+)/gm)) {
        if (definedIn.has(id) && !(id in globalThis)) missing.push(`${id}: ${definedIn.get(id)} -> ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
