import type { Draft } from '../../types/draft';
import type { LoadState, RetroTodoEntry } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const initialTodos = Array.isArray((globalThis as Record<string, unknown>).todosManifest)
  ? ((globalThis as Record<string, unknown>).todosManifest as RetroTodoEntry[])
  : [];

export const todosRepository = createStateRepository({
  todosManifest: initialTodos,
  todosLoadState: 'idle' as LoadState,
});

export const getTodos = (): RetroTodoEntry[] => todosRepository.get('todosManifest');

// The only place that changes the tasks. Everything that shows them hears about each change.
// `ensureGlobals` takes over a list that was put on the window directly, as tests do.

/** Replaces the whole list, for example after loading, or without the tasks that were deleted. */
export function setTodos(todos: readonly object[]): void {
  todosRepository.ensureGlobals();
  todosRepository.set('todosManifest', todos as RetroTodoEntry[]);
}

export function addTodos(...todos: object[]): void {
  todosRepository.ensureGlobals();
  setTodos([...(getTodos() || []), ...todos]);
}

/**
 * Changes one task, with new values or with a function that changes it. The task stays the same object, because
 * the task window and the matrix hold on to it. Saving is up to the caller.
 */
export function changeTodo<T extends object>(todo: T, change: Partial<Draft<T>> | ((draft: Draft<T>) => void)): void {
  if (typeof change === 'function') change(todo as Draft<T>);
  else Object.assign(todo, change);
  touchTodos();
}

export const touchTodos = todosRepository.touch;
export const subscribeToTodos = todosRepository.subscribe;
export const useTodos = (): RetroTodoEntry[] => todosRepository.useValue('todosManifest');

export const getTodosLoadState = (): LoadState => todosRepository.get('todosLoadState');
export const setTodosLoadState = (state: LoadState): void => todosRepository.set('todosLoadState', state);
export const useTodosLoadState = (): LoadState => todosRepository.useValue('todosLoadState');
