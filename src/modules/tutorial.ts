/**
 * Interactive Tutorial Controller & First Startup Setup Wizard Controller.
 * Replaces legacy `js/app-tutorial.js`.
 */

import {
  getTutorialCreateBlockTarget,
  setSetupWizardViewState,
  setTutorialCreateBlockTarget,
  setTutorialOpenBlockTarget,
  setTutorialOverlayState,
} from '../store/tutorialStore';
import { getNoteEditOverlayElement, isNoteEditOverlayOpen } from '../store/noteEditorHostStore';
import { getLanguageNamesMap } from '../services/constants';
import { getTourLabels } from '../services/tourLabels';
import { escapeHtml } from '../services/richText';
import { parseTimeToMinutes } from '../services/dateTime';
import { translate } from '../bridge/useI18n';
import { requestPlannerInitialScrollStore } from '../store/plannerStore';
import { getPlannerDaysToDisplay, initPlannerWeek } from './planner/days';
import { findNextAvailablePlannerSlot } from './planner/slots';
import type {
  SetupWizardViewState,
  TutorialBlockSlot,
  TutorialStepDescriptor,
} from '../types/secretary';
import { setPlannerEvents } from '../store/domain/plannerDataStore';
import { setNotes } from '../store/domain/notesStore';

// Legacy globals from unmigrated scripts (retired progressively in 3.8c-3.8h)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const host = (): Record<string, any> => window as unknown as Record<string, any>;

interface TutorialStepInternal extends TutorialStepDescriptor {
  /** Shown over the open guide note. Every other step closes the note. */
  isInNote?: boolean;
  onShow?: () => Promise<void>;
}

const GUIDE_NOTE_ID = 'note-secretary-guide';
const GUIDE_EVENT_ID = 'evt-intro-tutorial';
const GUIDE_BLOCK_MINUTES = 15;

interface GuideNote {
  id: string;
  path: string;
  title: string;
  [key: string]: unknown;
}

interface GuideEvent extends TutorialBlockSlot {
  id: string;
  noteId?: string;
  [key: string]: unknown;
}

function localDate(date: Date): string {
  const w = host();
  return typeof w.formatLocalDateValue === 'function' ? w.formatLocalDateValue(date) : date.toISOString().slice(0, 10);
}

function findGuideSlot(): TutorialBlockSlot {
  return findNextAvailablePlannerSlot(GUIDE_BLOCK_MINUTES);
}

function isNoteOverlayVisible(): boolean {
  const overlay = getNoteEditOverlayElement();
  return isNoteEditOverlayOpen() || Boolean(overlay && overlay.style.display !== 'none');
}

const guideStep = (
  id: string,
  selector: string | null,
  tab: string | null,
  extra: Partial<TutorialStepInternal> = {},
): TutorialStepInternal => ({
  id,
  titleKey: `tutorial.${id}.title`,
  textKey: `tutorial.${id}.text`,
  selector,
  tab,
  ...extra,
});

export const TutorialController = {
  currentStep: 0,
  isActive: false,
  positionTick: 0,
  _positionTimer: null as ReturnType<typeof setTimeout> | null,
  boundUpdatePosition: null as unknown as () => void,

  /** First the user plans a block and opens its note, then the tour stops at the buttons that start something. */
  steps: [
    guideStep('welcome', null, null),
    guideStep('createBlock', '.planner-empty-slot.tutorial-target-slot, #planner-grid-body', 'planner', {
      onShow: async (): Promise<void> => TutorialController.setupCreateBlockTargetSlot(),
    }),
    guideStep('openBlock', '.planner-event-card[data-event-id="evt-intro-tutorial"]', 'planner', {
      onShow: async (): Promise<void> => {
        const event = await TutorialController.ensureGuideBlock();
        TutorialController.showPlannerAt(event.date, event.startTime);
        setTutorialOpenBlockTarget(true);
      },
    }),
    guideStep('guideNote', '#edit-textarea', null, { isInNote: true }),
    guideStep('insert', '#btn-insert-items', null, { isInNote: true, opensMenu: true }),
    guideStep('quickBar', '.topbar-title', 'planner'),
    guideStep('calendar', '#planner-more-menu-btn', 'planner', { opensMenu: true }),
    guideStep('newTask', '.eisenhower-add-btn, #tab-todos-mode', 'todos'),
    guideStep('findNotes', '#note-search, #tab-notes', 'notes'),
    guideStep('workstreams', '#tab-decisions', 'decisions'),
    guideStep('team', '#tab-team', 'team'),
    guideStep('dailyReview', '.planner-header-reviewed, #tab-retro', 'planner', {
      onShow: async (): Promise<void> => TutorialController.showPlannerAt(localDate(new Date()), '09:00'),
    }),
    guideStep('assistant', '#btn-topbar-ai', 'planner', { opensMenu: true }),
    guideStep('finish', null, 'planner'),
  ] as TutorialStepInternal[],

  getStepDescriptors(): TutorialStepDescriptor[] {
    return this.steps.map((step) => ({
      id: step.id,
      titleKey: step.titleKey,
      textKey: step.textKey,
      selector: step.selector || null,
      tab: step.tab || null,
      opensMenu: step.opensMenu,
    }));
  },

  syncTutorialUI(): void {
    setTutorialOverlayState({
      isActive: Boolean(this.isActive),
      currentStep: this.currentStep,
      positionTick: this.positionTick,
      steps: this.getStepDescriptors(),
    });
  },

  startDayOnboarding(): void {
    this.start();
  },

  start(): void {
    if (this.isActive) return;
    this.isActive = true;
    this.currentStep = 0;

    this.syncTutorialUI();
    void this.goToStep(0);
  },

  stop(): void {
    if (!this.isActive) return;
    this.isActive = false;

    if (this._positionTimer) {
      clearTimeout(this._positionTimer);
      this._positionTimer = null;
    }

    setTutorialCreateBlockTarget(null);
    setTutorialOpenBlockTarget(false);
    this.syncTutorialUI();
  },

  /** The note that explains the parts of the app. It is written once and then belongs to the user. */
  async ensureGuideNote(): Promise<GuideNote> {
    const w = host();
    const existing: GuideNote | null | undefined =
      typeof w.getNoteById === 'function'
        ? w.getNoteById(GUIDE_NOTE_ID)
        : Array.isArray(w.manifest) && w.manifest.find((m: { id?: string }) => m?.id === GUIDE_NOTE_ID);
    if (existing) return existing;

    const labels = getTourLabels(translate);
    const title = labels.title;
    const text = (key: string): string => escapeHtml(translate(`tutorial.guide.${key}`, undefined, labels));
    const list = (...keys: string[]): string => `<ul>${keys.map((key) => `<li>${text(key)}</li>`).join('')}</ul>`;
    const section = (heading: string, ...keys: string[]): string => `<h2>${escapeHtml(heading)}</h2>\n${list(...keys)}`;

    const mainHTML = [
      `<h1>${escapeHtml(title)}</h1>`,
      `<p>${text('intro')}</p>`,
      `<h2>${text('tryHeading')}</h2>`,
      `<p>${text('tryTask')}</p>`,
      `<p><strong>${text('sampleTask')}</strong></p>`,
      `<p>${text('tryDecision')}</p>`,
      `<p><strong>${text('sampleDecision')}</strong></p>`,
      section(labels.planner, 'plannerCreate', 'plannerTasks', 'plannerCalendar'),
      section(labels.notes, 'notesInsert', 'notesSearch'),
      section(labels.todos, 'todos'),
      section(labels.workstreams, 'workstreams'),
      section(labels.team, 'team'),
      section(labels.dailyReview, 'dailyReview', 'retro'),
      section(labels.shortcut, 'quickBar'),
      section(labels.assistant, 'assistant'),
      section(labels.prefs, 'prefs'),
    ].join('\n');

    const date = localDate(new Date());
    const note: GuideNote = {
      id: GUIDE_NOTE_ID,
      path:
        typeof w.getCanonicalNotePath === 'function'
          ? w.getCanonicalNotePath(GUIDE_NOTE_ID)
          : `notes/${GUIDE_NOTE_ID}.html`,
      title,
      date,
      group_tags: ['General'],
      major_topic_tags: ['Secretary'],
      topic_tags: ['Tutorial'],
      extra_tags: [],
      summary: `<p>${text('summary')}</p>`,
      mainHTML,
    };

    try {
      const fileContent = typeof w.buildNewNoteHTML === 'function' ? w.buildNewNoteHTML(note) : mainHTML;
      await w.StorageAPI?.writeNoteContent?.(note.path, fileContent);
    } catch (e) {
      console.warn('Tutorial: Error writing note file:', e);
    }
    if (typeof w.upsertManifest === 'function') w.upsertManifest(note);
    else if (Array.isArray(w.manifest)) setNotes([...w.manifest, note]);
    try {
      await w.saveManifest?.({ force: true });
    } catch {}
    return note;
  },

  findGuideBlock(): GuideEvent | undefined {
    const events: GuideEvent[] = Array.isArray(host().plannerEvents) ? host().plannerEvents : [];
    return events.find((e) => e?.id === GUIDE_EVENT_ID);
  },

  /** Plans the block at the given time. There is only one: from an earlier tour, it moves here. */
  async planGuideBlock(slot: TutorialBlockSlot): Promise<GuideEvent> {
    const w = host();
    const note = await this.ensureGuideNote();
    const event: GuideEvent = {
      id: GUIDE_EVENT_ID,
      isIntroTutorial: true,
      title: translate('tutorial.introBlockTitle'),
      type: 'work',
      ...slot,
      duration: GUIDE_BLOCK_MINUTES,
      noteId: note.id,
      linkedNoteIds: [note.id],
      group_tags: ['General'],
      major_topic_tags: ['Secretary'],
      topic_tags: ['Tutorial'],
      tags: ['General', 'Secretary', 'Tutorial'],
    };
    const others = (Array.isArray(w.plannerEvents) ? w.plannerEvents : []).filter(
      (e: GuideEvent) => e?.id !== GUIDE_EVENT_ID,
    );
    setPlannerEvents([...others, event]);
    try {
      await w.savePlanner?.();
    } catch {}
    w.renderPlanner?.();
    return event;
  },

  async ensureGuideBlock(): Promise<GuideEvent> {
    const planned = this.findGuideBlock();
    return planned?.noteId === GUIDE_NOTE_ID ? planned : this.planGuideBlock(findGuideSlot());
  },

  /** Shows the week of a day in the planner, scrolled to a time. */
  showPlannerAt(date: string, startTime: string): void {
    const w = host();
    const isShown = getPlannerDaysToDisplay().some((day) => localDate(day) === date);
    if (!isShown) {
      initPlannerWeek(new Date(`${date}T00:00:00`));
      w.renderPlanner?.();
    }
    // An hour of what comes before stays in view
    requestPlannerInitialScrollStore(Math.max(0, parseTimeToMinutes(startTime) - 60), date);
  },

  setupCreateBlockTargetSlot(): void {
    const slot = findGuideSlot();
    this.showPlannerAt(slot.date, slot.startTime);
    setTutorialCreateBlockTarget(slot);
  },

  /** The user clicked the highlighted time, or the button in the tour. */
  async scheduleIntroBlock(): Promise<void> {
    await this.planGuideBlock(getTutorialCreateBlockTarget() || findGuideSlot());
    await this.goToStepById('openBlock');
  },

  async openIntroBlock(): Promise<void> {
    await this.goToStepById('guideNote');
  },

  async ensureGuideNoteOpen(): Promise<void> {
    const w = host();
    const note = await this.ensureGuideNote();
    const isOpen = isNoteOverlayVisible() && w.currentNote && w.currentNote.id === GUIDE_NOTE_ID;
    if (!isOpen && typeof w.openNoteOverlay === 'function') {
      await w.openNoteOverlay(note.path, null, null, false, null, {
        sameWindow: true,
        collapseMetadata: true,
        fromBloc: true,
        sourceEvent: this.findGuideBlock(),
      });
    }
  },

  async closeNote(): Promise<void> {
    if (isNoteOverlayVisible()) await host().closeNoteOverlay?.(true);
  },

  async goToStepById(id: string): Promise<void> {
    await this.goToStep(this.steps.findIndex((step) => step.id === id));
  },

  async goToStep(index: number): Promise<void> {
    const w = host();
    if (index < 0 || index >= this.steps.length) return;
    this.currentStep = index;

    const step = this.steps[index];
    setTutorialCreateBlockTarget(null);
    setTutorialOpenBlockTarget(false);

    if (step.isInNote) await this.ensureGuideNoteOpen();
    else await this.closeNote();
    if (step.tab && typeof w.switchTab === 'function') {
      await w.switchTab(step.tab);
    }
    await step.onShow?.();
    // The user went on or left while the screen was changing
    if (!this.isActive || this.currentStep !== index) return;

    this.syncTutorialUI();

    if (this._positionTimer) {
      clearTimeout(this._positionTimer);
    }
    this._positionTimer = setTimeout(() => {
      this._positionTimer = null;
      this.updatePosition();
    }, step.tab || step.isInNote ? 180 : 50);
  },

  next(): void {
    if (this.currentStep < this.steps.length - 1) {
      void this.goToStep(this.currentStep + 1);
    } else {
      try {
        localStorage.setItem('secretary_tutorial_completed', 'true');
      } catch {}
      this.stop();
    }
  },

  prev(): void {
    if (this.currentStep > 0) {
      void this.goToStep(this.currentStep - 1);
    }
  },

  skip(): void {
    void this.closeNote();
    this.stop();
  },

  updatePosition(): void {
    if (!this.isActive) return;
    this.positionTick += 1;
    this.syncTutorialUI();
  },
};

TutorialController.boundUpdatePosition = TutorialController.updatePosition.bind(TutorialController);

export function startTutorial(): void {
  TutorialController.start();
}

// ── Secretary: First Startup Setup Wizard Controller ──

/** Index of the last step: 0 is the profile, 1 the working hours. */
const LAST_WIZARD_STEP = 1;

export const SetupWizardController = {
  currentStep: 0,
  lastStep: -1,
  isOpen: false,
  state: {
    username: '',
    language: 'en',
    theme: 'system',
    accent: '#4f46e5',
    workStartTime: '08:30',
    workEndTime: '18:30',
    workingDays: [1, 2, 3, 4, 5],
    defaultDuration: 30,
  },

  accentPresets: [
    { color: '#4f46e5', name: 'Indigo' },
    { color: '#2563eb', name: 'Blue' },
    { color: '#059669', name: 'Emerald' },
    { color: '#d97706', name: 'Amber' },
    { color: '#e11d48', name: 'Rose' },
    { color: '#7c3aed', name: 'Violet' },
    { color: '#06b6d4', name: 'Cyan' },
  ],

  getLanguageOptions(): SetupWizardViewState['languageOptions'] {
    const langNames = getLanguageNamesMap();
    const langFlags: Record<string, string> = {
      en: '🇬🇧',
      de: '🇩🇪',
      fr: '🇫🇷',
      es: '🇪🇸',
      it: '🇮🇹',
      pt: '🇵🇹',
      nl: '🇳🇱',
      pl: '🇵🇱',
      ru: '🇷🇺',
      uk: '🇺🇦',
      sv: '🇸🇪',
      tr: '🇹🇷',
      cs: '🇨🇿',
      ro: '🇷🇴',
      hu: '🇭🇺',
    };
    return Object.entries(langNames).map(([code, name]) => ({
      code,
      name,
      flag: langFlags[code] || '🌐',
    }));
  },

  getViewState(): SetupWizardViewState {
    const isStepChange = this.lastStep !== this.currentStep;
    return {
      isOpen: Boolean(this.isOpen),
      currentStep: this.currentStep,
      stepTransitionKey: isStepChange ? this.currentStep + 1 : 0,
      languageOptions: this.getLanguageOptions(),
      accentPresets: this.accentPresets,
      state: {
        ...this.state,
        workingDays: Array.isArray(this.state.workingDays) ? [...this.state.workingDays] : [1, 2, 3, 4, 5],
      },
    };
  },

  open(): void {
    const w = host();
    if (this.isOpen) return;
    this.isOpen = true;
    this.currentStep = 0;
    this.lastStep = -1;

    const curUi = (typeof w.settings === 'object' && w.settings?.ui) || {};

    this.state = {
      username: (w.settings && w.settings.username) || '',
      language: (w.settings && w.settings.language) || (typeof w.appLanguage !== 'undefined' ? w.appLanguage : 'en'),
      theme: (w.settings && w.settings.theme) || curUi.theme || 'system',
      accent: (curUi.colors && curUi.colors.accent) || '#4f46e5',
      workStartTime: curUi.workStartTime || '08:30',
      workEndTime: curUi.workEndTime || '18:30',
      workingDays: Array.isArray(curUi.workingDays) ? [...curUi.workingDays] : [1, 2, 3, 4, 5],
      defaultDuration: curUi.defaultPlannerDuration || 30,
    };

    this.render();
  },

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.lastStep = -1;
    this.render();
  },

  updateField(field: string, value: unknown): void {
    if (!field || !(field in this.state)) return;
    (this.state as Record<string, unknown>)[field] = value;
    this.render();
  },

  goToStep(index: number): void {
    if (index < 0 || index > LAST_WIZARD_STEP) return;
    this.currentStep = index;
    this.render();
  },

  next(): void {
    if (this.currentStep < LAST_WIZARD_STEP) {
      this.goToStep(this.currentStep + 1);
    } else {
      this.finish();
    }
  },

  prev(): void {
    if (this.currentStep > 0) {
      this.goToStep(this.currentStep - 1);
    }
  },

  /** Leaves out the steps that are left. What was entered so far is kept. */
  skip(): void {
    this.finish();
  },

  /** Saves what was entered, closes the wizard and, if asked, goes on with the tour or an empty note. */
  finish(then?: 'tour' | 'note'): void {
    const w = host();
    if (typeof w.settings === 'object' && w.settings) {
      if (!w.settings.ui) w.settings.ui = {};
      if (!w.settings.ui.colors) w.settings.ui.colors = {};
      if (!w.settings.ai) w.settings.ai = {};

      w.settings.username = String(this.state.username || '').trim();
      w.settings.language = this.state.language;
      w.settings.theme = this.state.theme;
      w.settings.ui.theme = this.state.theme;
      w.settings.ui.colors.accent = this.state.accent;
      w.settings.ui.workStartTime = this.state.workStartTime;
      w.settings.ui.workEndTime = this.state.workEndTime;
      w.settings.ui.workingDays = [...this.state.workingDays];
      w.settings.ui.defaultPlannerDuration = parseInt(String(this.state.defaultDuration), 10) || 30;

      w.settings.ai.language = this.state.language;

      w.settings.firstRunSetupDone = true;
      w.settings.folderInitialized = true;

      if (typeof w.appLanguage !== 'undefined') w.appLanguage = this.state.language;
      if (typeof w.workStartTime !== 'undefined') w.workStartTime = this.state.workStartTime;
      if (typeof w.workEndTime !== 'undefined') w.workEndTime = this.state.workEndTime;
      if (typeof w.defaultPlannerDuration !== 'undefined') {
        w.defaultPlannerDuration = w.settings.ui.defaultPlannerDuration;
      }

      try {
        localStorage.setItem('secretaryWorkStart', this.state.workStartTime);
        localStorage.setItem('secretaryWorkEnd', this.state.workEndTime);
        localStorage.setItem('secretaryDefaultDuration', String(w.settings.ui.defaultPlannerDuration));
      } catch {}

      if (typeof w.applyTheme === 'function') w.applyTheme(this.state.theme);
      if (typeof w.applyAccentColor === 'function') w.applyAccentColor(this.state.accent);
      if (typeof w.applyLocalizedUI === 'function') w.applyLocalizedUI();
      if (typeof w.saveLocalSettings === 'function') w.saveLocalSettings();
      if (typeof w.saveFolderSettingsDebounced === 'function') w.saveFolderSettingsDebounced();
      if (typeof w.updateLLMToolbarVisibility === 'function') w.updateLLMToolbarVisibility();
      if (typeof w.renderPrefs === 'function') w.renderPrefs();
      if (typeof w.rebuildCollaborativeAggregates === 'function') w.rebuildCollaborativeAggregates();
    }

    const folderName = typeof w.rootHandle !== 'undefined' && w.rootHandle && w.rootHandle.name ? w.rootHandle.name : 'default';
    try {
      localStorage.setItem('secretary_folder_init_' + folderName, 'true');
    } catch {}

    this.close();

    if (then) {
      setTimeout(() => {
        if (then === 'tour') TutorialController.start();
        else void w.showNewNote?.();
      }, 350);
    }
  },

  onLanguageChange(newLang: string): void {
    const w = host();
    this.state.language = newLang;
    if (typeof w.appLanguage !== 'undefined') w.appLanguage = newLang;
    if (typeof w.settings === 'object' && w.settings) w.settings.language = newLang;
    if (typeof w.applyLocalizedUI === 'function') w.applyLocalizedUI();
    this.render();
  },

  onThemeChange(newTheme: string): void {
    const w = host();
    this.state.theme = newTheme;
    if (typeof w.applyTheme === 'function') {
      w.applyTheme(newTheme);
    } else if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute('data-theme', newTheme === 'system' ? '' : newTheme);
    }
    this.render();
  },

  onAccentChange(newColor: string): void {
    const w = host();
    this.state.accent = newColor;
    if (typeof w.applyAccentColor === 'function') {
      w.applyAccentColor(newColor);
    } else if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--accent', newColor);
    }
    this.render();
  },

  toggleWorkingDay(day: number): void {
    const idx = this.state.workingDays.indexOf(day);
    if (idx >= 0) {
      if (this.state.workingDays.length > 1) {
        this.state.workingDays.splice(idx, 1);
      }
    } else {
      this.state.workingDays.push(day);
      this.state.workingDays.sort((a, b) => a - b);
    }
    this.render();
  },

  render(): void {
    setSetupWizardViewState(this.isOpen ? this.getViewState() : null);
    this.lastStep = this.isOpen ? this.currentStep : -1;
  },
};

export function installTutorialModule(): void {
  const w = host();
  w.TutorialController = TutorialController;
  w.SetupWizardController = SetupWizardController;
  w.startTutorial = startTutorial;
}
