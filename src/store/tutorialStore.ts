import { useSyncExternalStore } from 'react';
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

let snapshot: TutorialStoreSnapshot = {
  tutorial: DEFAULT_TUTORIAL_STATE,
  setupWizard: null,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setTutorialOverlayState(next: TutorialOverlayState | null): void {
  snapshot = {
    ...snapshot,
    tutorial: next
      ? {
          ...next,
          steps: Array.isArray(next.steps) ? [...next.steps] : [],
        }
      : DEFAULT_TUTORIAL_STATE,
  };
  emit();
}

export function setSetupWizardViewState(next: SetupWizardViewState | null): void {
  snapshot = {
    ...snapshot,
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
  };
  emit();
}

export function resetTutorialStore(): void {
  snapshot = {
    tutorial: DEFAULT_TUTORIAL_STATE,
    setupWizard: null,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): TutorialStoreSnapshot {
  return snapshot;
}

export function useTutorialStore(): TutorialStoreSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
