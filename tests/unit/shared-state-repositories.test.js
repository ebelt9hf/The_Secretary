import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { collabDataRepository } from '../../src/store/domain/collabDataStore';
import { notesRepository } from '../../src/store/domain/notesStore';
import { plannerDataRepository } from '../../src/store/domain/plannerDataStore';
import { settingsRepository } from '../../src/store/domain/settingsStore';
import { todosRepository } from '../../src/store/domain/todosStore';
import { filterRepository } from '../../src/store/filterStore';
import { navigationRepository } from '../../src/store/navigationStore';
import { selectionRepository } from '../../src/store/selectionStore';

const REPOSITORIES = {
  notes: notesRepository,
  todos: todosRepository,
  planner: plannerDataRepository,
  collab: collabDataRepository,
  settings: settingsRepository,
  navigation: navigationRepository,
  filter: filterRepository,
  selection: selectionRepository,
};

const SHARED_VALUES = [
  ['notes', 'manifest'],
  ['todos', 'todosManifest'],
  ['todos', 'todosLoadState'],
  ['planner', 'plannerEvents'],
  ['planner', 'plannerLoadState'],
  ['collab', 'colleaguesDb'],
  ['collab', 'colleaguesById'],
  ['collab', 'colleaguesByNormLabel'],
  ['collab', 'colleaguesLoadState'],
  ['collab', 'decisionsList'],
  ['collab', 'pendingDecisionsList'],
  ['settings', 'settings'],
  ['navigation', 'activeTab'],
  ['navigation', 'boardMode'],
  ['navigation', 'notesViewMode'],
  ['navigation', 'plannerViewMode'],
  ['filter', 'activeFilter'],
  ['filter', 'activeGroup'],
  ['filter', 'searchQuery'],
  ['filter', 'searchInContent'],
  ['filter', 'searchCaseSensitive'],
  ['filter', 'searchRegex'],
  ['filter', 'showDoneTodos'],
  ['selection', 'currentNote'],
  ['selection', 'selectedPlannerEventId'],
  ['selection', 'notesReaderTarget'],
  ['selection', 'expandedLaneVal'],
];

const bare = (expression) => vm.runInThisContext(expression);

describe('Shared state repositories (src/modules/appState.ts & TS stores)', () => {
  const unsubscribers = [];
  const listen = (repository, listener) => {
    unsubscribers.push(repository.subscribe(listener));
    return listener;
  };

  beforeAll(() => loadScriptsIntoGlobal(['js/app-state.js']));

  afterEach(() => {
    unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
    vi.restoreAllMocks();
  });

  it.each(SHARED_VALUES)('%s: bare, window and repository access to %s agree and notify', (section, name) => {
    const repository = REPOSITORIES[section];
    const original = repository.get(name);
    const listener = listen(repository, vi.fn());

    window.__next = { from: 'bare' };
    bare(`${name} = __next`);
    expect(window[name]).toBe(window.__next);
    expect(repository.get(name)).toBe(window.__next);

    const viaWindow = { from: 'window' };
    window[name] = viaWindow;
    expect(bare(name)).toBe(viaWindow);

    repository.set(name, original);
    expect(bare(name)).toBe(original);
    expect(listener).toHaveBeenCalledTimes(3);
    delete window.__next;
  });

  it('only notifies the domain that changed, and stops after unsubscribing', () => {
    const onTodos = listen(todosRepository, vi.fn());
    const onNotes = vi.fn();
    const unsubscribe = notesRepository.subscribe(onNotes);

    window.manifest = [];
    unsubscribe();
    window.manifest = [];

    expect(onNotes).toHaveBeenCalledTimes(1);
    expect(onTodos).not.toHaveBeenCalled();
  });

  it('touch() announces an in-place change without copying the list', () => {
    window.plannerEvents = [];
    const events = window.plannerEvents;
    const version = plannerDataRepository.getVersion();
    const listener = listen(plannerDataRepository, vi.fn());

    events.push({ id: 'evt-1' });
    plannerDataRepository.touch();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(plannerDataRepository.getVersion()).toBeGreaterThan(version);
    expect(window.plannerEvents).toBe(events);
    window.plannerEvents = [];
  });

  it('keeps notifying other listeners when one throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    listen(notesRepository, () => { throw new Error('broken listener'); });
    const healthy = listen(notesRepository, vi.fn());

    expect(() => { window.manifest = []; }).not.toThrow();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it('no classic script declares a variable that would hide a repository value', () => {
    const names = SHARED_VALUES.map(([, name]) => name);
    const declaration = new RegExp(`^(?:let|const|var|function|class)\\s+(?:${names.join('|')})\\b.*`, 'gm');
    const jsDir = path.resolve(process.cwd(), 'js');
    const hidden = fs.readdirSync(jsDir)
      .filter((file) => file.endsWith('.js'))
      .flatMap((file) => fs.readFileSync(path.join(jsDir, file), 'utf-8').match(declaration) || []);
    expect(hidden).toEqual([]);
  });
});
