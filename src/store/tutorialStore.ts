import { createExternalStore } from './createExternalStore';
import type { SetupWizardViewState, TutorialOverlayState } from '../types/secretary';

export interface TutorialStoreSnapshot {
  tutorial: TutorialOverlayState;
  setupWizard: SetupWizardViewState | null;
  createBlockTargetDate: string | null;
  openBlockTargetActive: boolean;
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
  createBlockTargetDate: null,
  openBlockTargetActive: false,
});

let wizardExternalFilePickerEl: HTMLInputElement | null = null;

export function registerWizardExternalFilePicker(el: HTMLInputElement | null): void {
  wizardExternalFilePickerEl = el;
}

export function getWizardExternalFilePicker(): HTMLInputElement | null {
  return wizardExternalFilePickerEl;
}

export function setTutorialCreateBlockTarget(dateStr: string | null): void {
  if (store.getState().createBlockTargetDate === dateStr) return;
  store.patchState({ createBlockTargetDate: dateStr });
}

export function setTutorialOpenBlockTarget(active: boolean): void {
  const next = Boolean(active);
  if (store.getState().openBlockTargetActive === next) return;
  store.patchState({ openBlockTargetActive: next });
}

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
  wizardExternalFilePickerEl = null;
  store.setState({
    tutorial: DEFAULT_TUTORIAL_STATE,
    setupWizard: null,
    createBlockTargetDate: null,
    openBlockTargetActive: false,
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

export const useTutorialCreateBlockTargetDate = (): string | null =>
  store.useSelector((s) => s.createBlockTargetDate);

export const useTutorialOpenBlockTargetActive = (): boolean =>
  store.useSelector((s) => s.openBlockTargetActive);
