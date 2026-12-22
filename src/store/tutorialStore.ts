import { createExternalStore } from './createExternalStore';
import type { SetupWizardViewState, TutorialOverlayState } from '../types/secretary';

export interface TutorialStoreSnapshot {
  tutorial: TutorialOverlayState;
  setupWizard: SetupWizardViewState | null;
}

const DEFAULT_TUTORIAL_STATE: TutorialOverlayState = {
  isActive: false,
  currentStep: 0,
  positionTick: 0,
  steps: [],
};

const store = createExternalStore<TutorialStoreSnapshot>({
  tutorial: DEFAULT_TUTORIAL_STATE,
  setupWizard: null,
});

export function setTutorialOverlayState(next: TutorialOverlayState | null): void {
  store.patchState({
    tutorial: next
      ? {
          ...next,
          steps: Array.isArray(next.steps) ? [...next.steps] : [],
        }
      : DEFAULT_TUTORIAL_STATE,
  });
}

export function setSetupWizardViewState(next: SetupWizardViewState | null): void {
  store.patchState({
    setupWizard: next
      ? {
          ...next,
          state: {
            ...next.state,
            workingDays: Array.isArray(next.state?.workingDays)
              ? [...next.state.workingDays]
              : [1, 2, 3, 4, 5],
          },
          languageOptions: Array.isArray(next.languageOptions) ? [...next.languageOptions] : [],
          accentPresets: Array.isArray(next.accentPresets) ? [...next.accentPresets] : [],
          providers: Array.isArray(next.providers) ? [...next.providers] : [],
        }
      : null,
  });
}

export function resetTutorialStore(): void {
  store.setState({
    tutorial: DEFAULT_TUTORIAL_STATE,
    setupWizard: null,
  });
}

export const useTutorialStore = store.useStore;
