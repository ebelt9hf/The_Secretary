import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const SHARED_VALUES = [
  ['SecretaryState', 'notes', 'manifest'],
  ['SecretaryState', 'todos', 'todosManifest'],
  ['SecretaryState', 'todos', 'todosLoadState'],
  ['SecretaryState', 'planner', 'plannerEvents'],
  ['SecretaryState', 'planner', 'plannerLoadState'],
  ['SecretaryState', 'collab', 'colleaguesDb'],
  ['SecretaryState', 'collab', 'colleaguesById'],
  ['SecretaryState', 'collab', 'colleaguesByNormLabel'],
  ['SecretaryState', 'collab', 'colleaguesLoadState'],
  ['SecretaryState', 'collab', 'decisionsList'],
  ['SecretaryState', 'collab', 'pendingDecisionsList'],
  ['SecretaryState', 'settings', 'settings'],
  ['SecretaryUI', 'navigation', 'activeTab'],
  ['SecretaryUI', 'navigation', 'boardMode'],
  ['SecretaryUI', 'navigation', 'notesViewMode'],
  ['SecretaryUI', 'navigation', 'plannerViewMode'],
  ['SecretaryUI', 'filter', 'activeFilter'],
  ['SecretaryUI', 'filter', 'activeGroup'],
  ['SecretaryUI', 'filter', 'searchQuery'],
  ['SecretaryUI', 'filter', 'searchInContent'],
  ['SecretaryUI', 'filter', 'searchCaseSensitive'],
  ['SecretaryUI', 'filter', 'searchRegex'],
  ['SecretaryUI', 'filter', 'showDoneTodos'],
  ['SecretaryUI', 'selection', 'currentNote'],
  ['SecretaryUI', 'selection', 'selectedPlannerEventId'],
  ['SecretaryUI', 'selection', 'notesReaderTarget'],
  ['SecretaryUI', 'selection', 'expandedLaneVal'],
];

const bare = (expression) => vm.runInThisContext(expression);

describe('Shared state repositories (js/app-state.js)', () => {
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

  it.each(SHARED_VALUES)('%s.%s: bare, window and repository access to %s agree and notify', (area, section, name) => {
    const repository = window[area][section];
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
    const { notes, todos } = window.SecretaryState;
    const onTodos = listen(todos, vi.fn());
    const onNotes = vi.fn();
    const unsubscribe = notes.subscribe(onNotes);

    window.manifest = [];
    unsubscribe();
    window.manifest = [];

    expect(onNotes).toHaveBeenCalledTimes(1);
    expect(onTodos).not.toHaveBeenCalled();
  });

  it('touch() announces an in-place change without copying the list', () => {
    const { planner } = window.SecretaryState;
    window.plannerEvents = [];
    const events = window.plannerEvents;
    const version = planner.getVersion();
    const listener = listen(planner, vi.fn());

    events.push({ id: 'evt-1' });
    planner.touch();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(planner.getVersion()).toBeGreaterThan(version);
    expect(window.plannerEvents).toBe(events);
    window.plannerEvents = [];
  });

  it('keeps notifying other listeners when one throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    listen(window.SecretaryState.notes, () => { throw new Error('broken listener'); });
    const healthy = listen(window.SecretaryState.notes, vi.fn());

    expect(() => { window.manifest = []; }).not.toThrow();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it('no classic script declares a variable that would hide a repository value', () => {
    const names = SHARED_VALUES.map(([, , name]) => name);
    const declaration = new RegExp(`^(?:let|const|var|function|class)\\s+(?:${names.join('|')})\\b.*`, 'gm');
    const jsDir = path.resolve(process.cwd(), 'js');
    const hidden = fs.readdirSync(jsDir)
      .filter((file) => file.endsWith('.js'))
      .flatMap((file) => fs.readFileSync(path.join(jsDir, file), 'utf-8').match(declaration) || []);
    expect(hidden).toEqual([]);
  });
});
