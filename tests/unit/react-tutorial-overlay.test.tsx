/**
 * 4-Point Unit Test Audit:
 * 1. Protected Behavior: Verifies TutorialOverlay renders the interactive spotlight popover,
 *    positions the focus ring around target elements, dispatches tutorial step actions, and renders
 *    the declarative Setup Wizard across Calendar Sync tabs, AI test connection badges, and completion summary.
 * 2. Regression Target: Catches missing __secretaryTutorialBridge registration, broken button wiring to
 *    TutorialController/SetupWizardController, missing custom-folder reset controls, or broken AI status badges.
 * 3. Coverage Overlap & Redundancy: Covers the React UI presentation layer replacing js/app-tutorial.js
 *    createElement/innerHTML builders; pure TutorialController/SetupWizardController logic stays covered in
 *    tests/unit/app-tutorial.test.js and tests/unit/app-calendar-sync.test.js.
 * 4. Production Code Footprint: Uses standard public React component exports and store reset helper only.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { TutorialOverlay } from '../../src/components/TutorialOverlay';
import { resetTutorialStore } from '../../src/store/tutorialStore';
import type { SetupWizardViewState } from '../../src/types/secretary';

function buildWizardState(overrides: Partial<SetupWizardViewState> = {}): SetupWizardViewState {
  return {
    isOpen: true,
    currentStep: 0,
    stepTransitionKey: 1,
    isTestingConnection: false,
    testStatusMessage: '',
    testStatusType: '',
    isTestingCalendar: false,
    calendarTestMessage: '',
    calendarTestType: '',
    languageOptions: [{ code: 'en', name: 'English', flag: '🇬🇧' }],
    accentPresets: [{ color: '#4f46e5', name: 'Indigo' }],
    providers: [
      {
        id: 'lmstudio',
        name: 'LM Studio',
        tag: 'Local • 100% Private',
        descKey: 'setupWizard.providerLmStudioDesc',
        linkUrl: 'https://lmstudio.ai',
        endpoint: 'http://127.0.0.1:1234/v1',
        model: 'qwen2.5-coder-7b-instruct',
        apiKey: 'lm-studio',
        icon: '🖥️',
      },
    ],
    corporateCalendar: {
      watchedName: 'Local Notes Folder',
      watchedType: 'notes',
      watchedMode: 'local',
      watchedPath: '/Users/demo/Notes',
      isWin: false,
      localCmd: 'bash sync_local_calendar.sh',
      linkedDisplay: 'none',
      linkedText: '',
      badgeText: '0 proposals',
      badgeBg: 'var(--bg-tag)',
      badgeColor: 'var(--text-muted)',
    },
    externalAgentNotice: 'Writing into Local Notes Folder',
    externalAgentPrompt: 'Agent prompt instructions',
    state: {
      username: 'Alex',
      language: 'en',
      theme: 'system',
      accent: '#4f46e5',
      workStartTime: '08:30',
      workEndTime: '18:30',
      workingDays: [1, 2, 3, 4, 5],
      defaultDuration: 30,
      calendarFeedUrl: '',
      activeCalendarGuideTab: 'outlook',
      aiEnabled: true,
      aiProvider: 'lmstudio',
      aiEndpoint: 'http://127.0.0.1:1234/v1',
      aiApiKey: 'lm-studio',
      aiModel: 'qwen2.5-coder-7b-instruct',
    },
    ...overrides,
  };
}

describe('React TutorialOverlay & SetupWizardModal', () => {
  beforeEach(() => {
    resetTutorialStore();
    window.t = (k: string) => k;
    window.TutorialController = {
      skip: vi.fn(),
      next: vi.fn(),
      prev: vi.fn(),
      stop: vi.fn(),
      scheduleIntroBlock: vi.fn(),
      openIntroBlock: vi.fn(),
    };
    window.SetupWizardController = {
      skip: vi.fn(),
      next: vi.fn(),
      prev: vi.fn(),
      goToStep: vi.fn(),
      finish: vi.fn(),
      openCloudSignIn: vi.fn(),
      selectCalendarGuide: vi.fn(),
      openCalendarProviderPortal: vi.fn(),
      resetWatchedFolderToDefault: vi.fn(),
      testConnection: vi.fn(),
      updateField: vi.fn(),
    };
    render(React.createElement(TutorialOverlay));
  });

  afterEach(() => {
    cleanup();
    resetTutorialStore();
    delete window.TutorialController;
    delete window.SetupWizardController;
    delete window.t;
    vi.restoreAllMocks();
  });

  it('registers __secretaryTutorialBridge, renders spotlight ring when target is visible, and dispatches step buttons', () => {
    const target = document.createElement('button');
    target.id = 'tab-planner';
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      top: 20,
      left: 100,
      width: 120,
      height: 40,
      right: 220,
      bottom: 60,
      x: 100,
      y: 20,
      toJSON: () => ({}),
    });
    document.body.appendChild(target);

    act(() => {
      window.__secretaryTutorialBridge?.syncTutorial({
        isActive: true,
        currentStep: 1,
        positionTick: 1,
        steps: [
          { id: 'welcome', titleKey: 'tutorial.step1Title', textKey: 'tutorial.step1Text', selector: null, tab: null },
          { id: 'planner-tab', titleKey: 'tutorial.step2Title', textKey: 'tutorial.step2Text', selector: '#tab-planner', tab: 'planner' },
          { id: 'create-block', titleKey: 'tutorial.createBlocTitle', textKey: 'tutorial.createBlocText', selector: null, tab: 'planner' },
        ],
      });
    });

    const ring = document.body.querySelector('.tutorial-focus-ring') as HTMLElement | null;
    expect(ring).not.toBeNull();
    expect(ring?.style.display).toBe('block');
    expect(document.body.querySelector('.tutorial-popover-title')?.textContent).toBe('tutorial.step2Title');

    const nextBtn = document.body.querySelector('.tutorial-btn-primary') as HTMLButtonElement | null;
    nextBtn?.click();
    expect(window.TutorialController?.next).toHaveBeenCalledTimes(1);

    act(() => {
      window.__secretaryTutorialBridge?.syncTutorial({
        isActive: true,
        currentStep: 2,
        positionTick: 2,
        steps: [
          { id: 'welcome', titleKey: 'tutorial.step1Title', textKey: 'tutorial.step1Text', selector: null, tab: null },
          { id: 'planner-tab', titleKey: 'tutorial.step2Title', textKey: 'tutorial.step2Text', selector: '#tab-planner', tab: 'planner' },
          { id: 'create-block', titleKey: 'tutorial.createBlocTitle', textKey: 'tutorial.createBlocText', selector: null, tab: 'planner' },
        ],
      });
    });

    const accentBtn = document.body.querySelector('.tutorial-btn-accent') as HTMLButtonElement | null;
    expect(accentBtn?.textContent).toBe('tutorial.scheduleBlockBtn');
    accentBtn?.click();
    expect(window.TutorialController?.scheduleIntroBlock).toHaveBeenCalledTimes(1);

    target.remove();
  });

  it('renders Setup Wizard calendar guides, AI test badge states, and Step 4 completion actions declaratively', () => {
    act(() => {
      window.__secretaryTutorialBridge?.syncSetupWizard(
        buildWizardState({
          currentStep: 2,
          corporateCalendar: {
            watchedName: 'My Custom Folder',
            watchedType: 'custom',
            watchedMode: 'local',
            watchedPath: '/Custom/Notes',
            isWin: false,
            localCmd: 'bash custom.sh',
            linkedDisplay: 'flex',
            linkedText: 'My Custom Folder (2)',
            badgeText: '2 active',
            badgeBg: 'var(--accent)',
            badgeColor: '#fff',
          },
          state: {
            ...buildWizardState().state,
            activeCalendarGuideTab: 'corporate',
          },
        })
      );
    });

    const overlay = document.getElementById('setup-wizard-overlay');
    expect(overlay?.classList.contains('active')).toBe(true);
    const resetBtn = document.getElementById('wizard-btn-reset-watched-folder');
    expect(resetBtn).not.toBeNull();
    resetBtn?.click();
    expect(window.SetupWizardController?.resetWatchedFolderToDefault).toHaveBeenCalledTimes(1);

    act(() => {
      window.__secretaryTutorialBridge?.syncSetupWizard(
        buildWizardState({
          currentStep: 3,
          testStatusType: 'success',
          testStatusMessage: 'Connected cleanly',
        })
      );
    });

    const badge = document.body.querySelector('.setup-wizard-test-badge--success');
    expect(badge?.textContent).toContain('Connected cleanly');

    act(() => {
      window.__secretaryTutorialBridge?.syncSetupWizard(
        buildWizardState({
          currentStep: 4,
        })
      );
    });

    const summaryCards = document.body.querySelectorAll('.setup-wizard-summary-card');
    expect(summaryCards.length).toBe(4);
    const startTourBtn = document.body.querySelector('.setup-wizard-btn-secondary') as HTMLButtonElement | null;
    startTourBtn?.click();
    expect(window.SetupWizardController?.finish).toHaveBeenCalledWith(true);
  });
});
