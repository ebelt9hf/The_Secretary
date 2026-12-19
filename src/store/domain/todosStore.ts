import type { LoadState, RetroTodoEntry } from '../../types/secretary';
import { createRepositoryStore } from '../createRepositoryStore';

const store = createRepositoryStore(() => window.SecretaryState.todos);

export const getTodos = (): RetroTodoEntry[] => store.get('todosManifest');
export const setTodos = (todos: RetroTodoEntry[]): void => store.set('todosManifest', todos);
export const touchTodos = store.touch;
export const subscribeToTodos = store.subscribe;
export const useTodos = (): RetroTodoEntry[] => store.useValue('todosManifest');

export const getTodosLoadState = (): LoadState => store.get('todosLoadState');
export const useTodosLoadState = (): LoadState => store.useValue('todosLoadState');
