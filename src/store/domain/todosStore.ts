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
export const setTodos = (todos: RetroTodoEntry[]): void => todosRepository.set('todosManifest', todos);
export const touchTodos = todosRepository.touch;
export const subscribeToTodos = todosRepository.subscribe;
export const useTodos = (): RetroTodoEntry[] => todosRepository.useValue('todosManifest');

export const getTodosLoadState = (): LoadState => todosRepository.get('todosLoadState');
export const setTodosLoadState = (state: LoadState): void => todosRepository.set('todosLoadState', state);
export const useTodosLoadState = (): LoadState => todosRepository.useValue('todosLoadState');
