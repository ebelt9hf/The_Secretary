import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { TutorialOverlay } from '../../src/components/TutorialOverlay';
import { SetupWizardController, TutorialController } from '../../src/modules/tutorial';
import { resetTutorialStore } from '../../src/store/tutorialStore';

/** The wizard as the user sees it: the real controller, view and texts. */
describe('Setup wizard', () => {
  const wizard = SetupWizardController;
  const $ = (selector) => document.querySelector(selector);
  const run = (fn) => act(async () => { await fn(); });
  const press = (key, options = {}) =>
    run(() => (document.activeElement || document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }),
    ));
  const openWizard = () => run(async () => {
    wizard.open();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-state.js', 'js/app-utils.js', 'js/translations.js', 'js/app-i18n.js', 'js/app-tutorial.js',
    ]);
  });

  beforeEach(() => {
    localStorage.clear();
    resetTutorialStore();
    wizard.isOpen = false;
    window.SetupWizardController = wizard;
    window.settings = { language: 'en', ui: {}, ai: {} };
    vi.stubGlobal('saveLocalSettings', vi.fn());
    document.body.innerHTML = '<button id="behind">Behind</button>';
    render(React.createElement(TutorialOverlay));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe('leaving early', () => {
    it.each([
      ['Skip Setup', () => run(() => $('.setup-wizard-btn-subtle').click())],
      ['the close button', () => run(() => $('.setup-wizard-close').click())],
      ['Escape', () => press('Escape')],
    ])('%s keeps what was entered and marks the setup as done', async (_name, leave) => {
      await openWizard();
      await run(() => {
        wizard.updateField('username', 'Alex');
        wizard.onAccentChange('#e11d48');
      });
      await leave();
      expect($('#setup-wizard-overlay')).toBeNull();
      expect(window.settings).toMatchObject({
        username: 'Alex', firstRunSetupDone: true, folderInitialized: true, ui: { colors: { accent: '#e11d48' } },
      });
      expect(saveLocalSettings).toHaveBeenCalled();
    });
  });

  describe('last step', () => {
    const footer = () => [...document.querySelectorAll('.setup-wizard-footer-right button')];
    const finishWith = async (index) => {
      vi.useFakeTimers();
      try {
        await run(() => footer()[index].click());
        expect($('#setup-wizard-overlay')).toBeNull();
        await vi.advanceTimersByTimeAsync(400);
      } finally {
        vi.useRealTimers();
      }
    };

    beforeEach(async () => {
      vi.stubGlobal('showNewNote', vi.fn());
      vi.spyOn(TutorialController, 'start').mockImplementation(() => {});
      await openWizard();
      await run(() => wizard.next());
    });
    afterEach(() => vi.restoreAllMocks());

    it('is the second one, and says where a calendar and an AI are connected', () => {
      expect(document.querySelectorAll('.setup-wizard-step-pill')).toHaveLength(2);
      expect($('.setup-wizard-later-note').textContent).toBe(t('setupWizard.connectLaterNote'));
      wizard.goToStep(2);
      expect(wizard.currentStep).toBe(1);
    });

    it.each([
      ['Enter Workspace', 0, 0, 0],
      ['Take Interactive Tour', 1, 1, 0],
      ['Write your first note', 2, 0, 1],
    ])('%s saves the setup and goes on there', async (label, index, tours, notes) => {
      expect(footer()[index].textContent).toBe(label);
      await finishWith(index);
      expect(window.settings.firstRunSetupDone).toBe(true);
      expect(TutorialController.start).toHaveBeenCalledTimes(tours);
      expect(showNewNote).toHaveBeenCalledTimes(notes);
    });

    it('leaves the AI connection alone', async () => {
      window.settings.ai = { enabled: true, provider: 'groq', apiKey: 'saved-key', model: 'm1' };
      await finishWith(0);
      expect(window.settings.ai).toEqual({ enabled: true, provider: 'groq', apiKey: 'saved-key', model: 'm1', language: 'en' });
    });
  });

  describe('working hours', () => {
    it('warns when the end is not after the start', async () => {
      await openWizard();
      await run(() => wizard.goToStep(1));
      expect($('.setup-wizard-hours-warning')).toBeNull();
      await run(() => {
        wizard.updateField('workStartTime', '18:00');
        wizard.updateField('workEndTime', '09:00');
      });
      expect($('.setup-wizard-hours-warning').textContent).toBe(t('setupWizard.workHoursWarning'));
    });
  });

  describe('keyboard focus', () => {
    it('starts in the name field, stays in the window and returns on close', async () => {
      $('#behind').focus();
      await openWizard();
      await vi.waitFor(() => expect(document.activeElement.id).toBe('wizard-username-input'));

      const buttons = document.querySelectorAll('.setup-wizard-modal button');
      buttons[buttons.length - 1].focus();
      await press('Tab');
      expect(document.activeElement).toBe($('.setup-wizard-close'));
      await press('Tab', { shiftKey: true });
      expect(document.activeElement).toBe(buttons[buttons.length - 1]);

      await press('Escape');
      expect(document.activeElement.id).toBe('behind');
    });

    it('stays on Next when the step changes', async () => {
      await openWizard();
      const next = () => $('.setup-wizard-footer .setup-wizard-btn-primary');
      next().focus();
      await run(() => next().click());
      expect(wizard.currentStep).toBe(1);
      expect(document.activeElement).toBe(next());
    });
  });
});
