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

export interface TutorialTargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Resolves the bounding rect of a visible tutorial spotlight target element
 * so `TutorialOverlay` stays free of direct `document.querySelector` calls.
 */
export function resolveTutorialTargetRect(selector: string | null | undefined): TutorialTargetRect | null {
  if (!selector || typeof document === 'undefined') return null;
  const targetEl = document.querySelector<HTMLElement>(selector);
  if (!targetEl) return null;
  const rect = targetEl.getBoundingClientRect();
  const computed = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(targetEl) : null;
  const isVisible =
    rect.width > 0 &&
    rect.height > 0 &&
    (!computed || (computed.display !== 'none' && computed.visibility !== 'hidden'));
  if (!isVisible) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
}

export const useTutorialStore = store.useStore;
