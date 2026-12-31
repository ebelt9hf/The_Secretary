import { createExternalStore } from './createExternalStore';
import { getInsertItemsButtonElement, getMainEditorElement } from './noteEditorHostStore';
import { getNoteSearchInputElement } from './notesToolbarStore';
import { getPlannerEventCardElement, getPlannerMoreButtonElement } from './plannerStore';
import { getTopbarAiButton } from './appChromeStore';
import type { SetupWizardViewState, TutorialBlockSlot, TutorialOverlayState } from '../types/secretary';

export interface TutorialStoreSnapshot {
  tutorial: TutorialOverlayState;
  setupWizard: SetupWizardViewState | null;
  createBlockTarget: TutorialBlockSlot | null;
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
  createBlockTarget: null,
  openBlockTargetActive: false,
});

const tutorialTargetEls = new Map<string, HTMLElement>();
const tutorialTargetRefRegistrars = new Map<string, (el: HTMLElement | null) => void>();

export function registerTutorialTargetElement(key: string, el: HTMLElement | null): void {
  if (!key) return;
  if (el) tutorialTargetEls.set(key, el);
  else tutorialTargetEls.delete(key);
}

export function getTutorialTargetRefRegistrar(key: string): (el: HTMLElement | null) => void {
  let registrar = tutorialTargetRefRegistrars.get(key);
  if (!registrar) {
    registrar = (el: HTMLElement | null) => {
      registerTutorialTargetElement(key, el);
    };
    tutorialTargetRefRegistrars.set(key, registrar);
  }
  return registrar;
}

export function setTutorialCreateBlockTarget(slot: TutorialBlockSlot | null): void {
  if (store.getState().createBlockTarget === slot) return;
  store.patchState({ createBlockTarget: slot });
}

export function getTutorialCreateBlockTarget(): TutorialBlockSlot | null {
  return store.getState().createBlockTarget;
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
        }
      : null,
  });
}

export function resetTutorialStore(): void {
  tutorialTargetEls.clear();
  store.setState({
    tutorial: DEFAULT_TUTORIAL_STATE,
    setupWizard: null,
    createBlockTarget: null,
    openBlockTargetActive: false,
  });
}

export interface TutorialTargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function resolveTutorialTargetElement(key: string): HTMLElement | null {
  const registered = tutorialTargetEls.get(key);
  if (registered) return registered;
  if (key === '#edit-textarea') return getMainEditorElement();
  if (key === '#btn-insert-items') return getInsertItemsButtonElement();
  if (key === '#planner-more-menu-btn') return getPlannerMoreButtonElement();
  if (key === '#btn-topbar-ai') return getTopbarAiButton();
  if (key === '#note-search') return getNoteSearchInputElement();
  if (key === '.planner-event-card[data-event-id="evt-intro-tutorial"]') {
    return getPlannerEventCardElement('evt-intro-tutorial');
  }
  return null;
}

/**
 * Resolves the bounding rect of a visible tutorial spotlight target element
 * using registered element refs instead of imperative DOM queries.
 */
export function resolveTutorialTargetRect(selector: string | null | undefined): TutorialTargetRect | null {
  if (!selector || typeof window === 'undefined') return null;
  const candidates = selector
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const candidate of candidates) {
    const targetEl = resolveTutorialTargetElement(candidate);
    if (!targetEl) continue;
    const rect = targetEl.getBoundingClientRect();
    const computed =
      typeof window.getComputedStyle === 'function' ? window.getComputedStyle(targetEl) : null;
    const isVisible =
      rect.width > 0 &&
      rect.height > 0 &&
      (!computed || (computed.display !== 'none' && computed.visibility !== 'hidden'));
    if (!isVisible) continue;
    return {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    };
  }
  return null;
}

export const useTutorialStore = store.useStore;

export const useTutorialCreateBlockTarget = (): TutorialBlockSlot | null =>
  store.useSelector((s) => s.createBlockTarget);

export const useTutorialOpenBlockTargetActive = (): boolean =>
  store.useSelector((s) => s.openBlockTargetActive);
