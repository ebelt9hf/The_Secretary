import type { SecretarySettings } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const settingsRepository = createStateRepository({
  settings: (globalThis as Record<string, unknown>).settings as SecretarySettings,
});

export const getSettings = (): SecretarySettings => settingsRepository.get('settings');
export const setSettings = (settings: SecretarySettings): void =>
  settingsRepository.set('settings', settings);
export const touchSettings = settingsRepository.touch;
export const subscribeToSettings = settingsRepository.subscribe;
export const useSettings = (): SecretarySettings => settingsRepository.useValue('settings');
