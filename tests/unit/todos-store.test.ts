import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addTodos, changeTodo, getTodos, setTodos, subscribeToTodos } from '../../src/store/domain/todosStore';

const g = globalThis as unknown as { todosManifest: unknown };

describe('the one place that changes tasks', () => {
  beforeEach(() => setTodos([{ id: 'a', title: 'A' }, { id: 'b' }]));

  it('replaces and extends the list, which everyone sees, and tells the listeners', () => {
    const before = getTodos();
    const listener = vi.fn();
    const stop = subscribeToTodos(listener);
    addTodos({ id: 'c' }, { id: 'd' });
    expect(getTodos().map((todo) => todo.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(g.todosManifest).toBe(getTodos());
    expect(before).toHaveLength(2); // a list that someone is still going through does not change
    expect(listener).toHaveBeenCalledTimes(1);
    setTodos([]);
    expect(g.todosManifest).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it('extends a list that was put on the window directly', () => {
    Object.defineProperty(globalThis, 'todosManifest', { configurable: true, writable: true, value: [{ id: 'x' }] });
    addTodos({ id: 'y' });
    expect(getTodos().map((todo) => todo.id)).toEqual(['x', 'y']);
    expect(g.todosManifest).toBe(getTodos());
  });

  it('changes a task with values or a function, keeps the object, and tells the listeners once', () => {
    const todo = getTodos()[0];
    const listener = vi.fn();
    const stop = subscribeToTodos(listener);
    changeTodo(todo, { title: 'New', owner: 'me' });
    expect(listener).toHaveBeenCalledTimes(1);
    changeTodo(todo, (draft) => {
      draft.title = 'Newer';
      delete draft.owner;
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getTodos()[0]).toBe(todo);
    expect(todo).toEqual({ id: 'a', title: 'Newer' });
    stop();
  });
});
