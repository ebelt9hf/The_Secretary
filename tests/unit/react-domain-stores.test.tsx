import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDecisions, setDecisions, touchCollabData, useDecisions } from '../../src/store/domain/collabDataStore';
import { getNotes, setNotes, touchNotes, useNotes } from '../../src/store/domain/notesStore';
import {
  getPlannerEvents,
  plannerDataRepository,
  setPlannerEvents,
  touchPlannerEvents,
  usePlannerEvents,
  usePlannerLoadState,
} from '../../src/store/domain/plannerDataStore';
import { getSettings, setSettings, touchSettings, useSettings } from '../../src/store/domain/settingsStore';
import { getTodos, setTodos, touchTodos, useTodos } from '../../src/store/domain/todosStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const note = { path: 'notes/a.html', title: 'A' };
const todo = { id: 'todo-1', title: 'Task', priority: 'High' };

describe('Typed domain stores', () => {
  beforeAll(() => loadScriptsIntoGlobal(['js/app-state.js']));

  beforeEach(() => {
    setNotes([]);
    setTodos([]);
    setPlannerEvents([]);
    setDecisions([]);
    setSettings({});
  });

  afterEach(cleanup);

  it('re-renders when a classic script replaces a value', () => {
    const { result } = renderHook(() => useNotes());
    act(() => {
      window.manifest = [note];
    });
    expect(result.current).toEqual([note]);
    expect(result.current).toBe(getNotes());
  });

  it.each([
    ['notes', () => useNotes().length, () => getNotes().push(note), touchNotes],
    ['todos', () => useTodos().length, () => getTodos().push(todo), touchTodos],
    ['planner', () => usePlannerEvents().length, () => getPlannerEvents().push({ id: 'evt-1' }), touchPlannerEvents],
    ['collab', () => useDecisions().length, () => getDecisions().push({ text: 'Go' }), touchCollabData],
    ['settings', () => Object.keys(useSettings()).length, () => (getSettings().username = 'Sam'), touchSettings],
  ])('%s: re-renders after an in-place change is announced', (_domain, useSize, change, touch) => {
    const { result } = renderHook(useSize);
    expect(result.current).toBe(0);
    act(() => {
      change();
      touch();
    });
    expect(result.current).toBe(1);
  });

  it('writes are visible to classic scripts', () => {
    setTodos([todo]);
    expect(window.todosManifest).toEqual([todo]);
  });

  it('exposes the load state next to the data', () => {
    const { result } = renderHook(() => usePlannerLoadState());
    act(() => plannerDataRepository.set('plannerLoadState', 'loading'));
    expect(result.current).toBe('loading');
    act(() => plannerDataRepository.set('plannerLoadState', 'idle'));
  });
});
