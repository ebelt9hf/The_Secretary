import type { SecretarySettings } from '../../types/secretary';
import { createRepositoryStore } from '../createRepositoryStore';

const store = createRepositoryStore(() => window.SecretaryState.settings);

export const getSettings = (): SecretarySettings => store.get('settings');
export const setSettings = (settings: SecretarySettings): void => store.set('settings', settings);
export const touchSettings = store.touch;
export const subscribeToSettings = store.subscribe;
export const useSettings = (): SecretarySettings => store.useValue('settings');
