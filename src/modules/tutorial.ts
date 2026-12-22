/**
 * Interactive Tutorial Controller & First Startup Setup Wizard Controller.
 * Replaces legacy `js/app-tutorial.js`.
 */

import { setSetupWizardViewState, setTutorialOverlayState } from '../store/tutorialStore';
import type {
  SetupWizardCorporateCalendarState,
  SetupWizardProviderOption,
  SetupWizardViewState,
  TutorialStepDescriptor,
} from '../types/secretary';

// Legacy globals from unmigrated scripts (retired progressively in 3.8c-3.8h)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const host = (): Record<string, any> => window as unknown as Record<string, any>;

interface TutorialStepInternal extends TutorialStepDescriptor {
  onShow?: () => Promise<void>;
}

export const TutorialController = {
  currentStep: 0,
  isActive: false,
  positionTick: 0,
  _positionTimer: null as ReturnType<typeof setTimeout> | null,
  boundUpdatePosition: null as unknown as () => void,

  steps: [
    // ── STAGE 1: Lead Through the Navigation Tabs ──
    {
      id: 'welcome',
      titleKey: 'tutorial.step1Title',
      textKey: 'tutorial.step1Text',
      selector: null,
      tab: null,
    },
    {
      id: 'planner-tab',
      titleKey: 'tutorial.step2Title',
      textKey: 'tutorial.step2Text',
      selector: '#tab-planner',
      tab: 'planner',
    },
    {
      id: 'todos-tab',
      titleKey: 'tutorial.step5Title',
      textKey: 'tutorial.step5Text',
      selector: '#tab-todos-mode',
      tab: 'todos',
    },
    {
      id: 'retro-tab',
      titleKey: 'tutorial.step7Title',
      textKey: 'tutorial.step7Text',
      selector: '#tab-retro',
      tab: 'retro',
    },
    {
      id: 'notes-tab',
      titleKey: 'tutorial.step3Title',
      textKey: 'tutorial.step3Text',
      selector: '#tab-notes',
      tab: 'notes',
    },
    {
      id: 'decisions-tab',
      titleKey: 'tutorial.workstreamsTitle',
      textKey: 'tutorial.workstreamsText',
      selector: '#tab-decisions',
      tab: 'decisions',
    },
    {
      id: 'team-tab',
      titleKey: 'tutorial.step6Title',
      textKey: 'tutorial.step6Text',
      selector: '#tab-team',
      tab: 'team',
    },

    // ── STAGE 2: 15-Minute Block Creation, Opening & Interactive Note ──
    {
      id: 'create-block',
      titleKey: 'tutorial.createBlocTitle',
      textKey: 'tutorial.createBlocText',
      selector: '.planner-empty-slot.tutorial-target-slot, #planner-grid-body',
      tab: 'planner',
      onShow: async () => {
        TutorialController.closeIntroNote();
        await TutorialController.ensureIntroNotePrepared();
        TutorialController.setupCreateBlockTargetSlot();
      },
    },
    {
      id: 'open-block',
      titleKey: 'tutorial.openBlocTitle',
      textKey: 'tutorial.openBlocText',
      selector: '.planner-event-card[data-event-id="evt-intro-tutorial"], .planner-event-card',
      tab: 'planner',
      onShow: async () => {
        TutorialController.closeIntroNote();
        await TutorialController.ensureIntroBlockAndNote();
        TutorialController.setupOpenBlockTargetCard();
      },
    },
    {
      id: 'note-todos',
      titleKey: 'tutorial.noteTodosTitle',
      textKey: 'tutorial.noteTodosText',
      selector: '#edit-textarea',
      tab: null,
      onShow: async () => {
        await TutorialController.ensureIntroNoteOpen();
      },
    },
    {
      id: 'note-decisions',
      titleKey: 'tutorial.noteDecisionTitle',
      textKey: 'tutorial.noteDecisionText',
      selector: '#btn-insert-items, #edit-textarea',
      tab: null,
      onShow: async () => {
        await TutorialController.ensureIntroNoteOpen();
      },
    },
    {
      id: 'finish',
      titleKey: 'tutorial.step11Title',
      textKey: 'tutorial.step11Text',
      selector: null,
      tab: null,
    },
  ] as TutorialStepInternal[],

  getStepDescriptors(): TutorialStepDescriptor[] {
    return this.steps.map((step) => ({
      id: step.id,
      titleKey: step.titleKey,
      textKey: step.textKey,
      selector: step.selector || null,
      tab: step.tab || null,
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

    this.syncTutorialUI();
  },

  async ensureIntroNotePrepared() {
    const w = host();
    const todayStr =
      typeof w.formatLocalDateValue === 'function'
        ? w.formatLocalDateValue(new Date())
        : new Date().toISOString().slice(0, 10);

    const noteId = 'note-intro-tutorial';
    const notePath =
      typeof w.getCanonicalNotePath === 'function'
        ? w.getCanonicalNotePath(noteId)
        : `notes/${todayStr}_intro_tutorial.html`;

    const tr = (key: string): string => (typeof w.t === 'function' ? w.t(key) : '') || '';
    const noteTitle = tr('tutorial.introBlockTitle') || 'Introduction to Secretary';

    let note = typeof w.getNoteById === 'function' ? w.getNoteById(noteId) : null;
    if (!note && Array.isArray(w.manifest)) {
      note = w.manifest.find((m: { id?: string; path?: string }) => m && (m.id === noteId || m.path === notePath));
    }

    if (!note) {
      const noteSummaryHTML = `<p>${tr('tutorial.introNoteSummary') || '15-minute orientation session introducing Secretary planning, tasks, and decisions.'}</p>`;
      const noteMainHTML = `
<h1>${tr('tutorial.introNoteHeading') || 'Welcome to Secretary'}</h1>
<p>${tr('tutorial.introNoteP1') || 'This 15-minute introductory block helps you discover how time blocking, notes, actionable tasks, and strategic decisions connect together seamlessly.'}</p>

<h2>${tr('tutorial.introNoteTasksHeading') || 'Tasks and Action Items'}</h2>
<p>${tr('tutorial.introNoteTasksDesc') || 'Secretary turns notes into tracked items. Try selecting the text below with your cursor and clicking the Task button to convert it into a Todo:'}</p>
<p><strong>${tr('tutorial.introNoteSampleTodo') || 'Select and create a todo: Review weekly priorities'}</strong></p>

<h2>${tr('tutorial.introNoteDecisionHeading') || 'Strategic Decisions'}</h2>
<p>${tr('tutorial.introNoteDecisionDesc') || 'Whenever an agreement or decision is reached, select the sentence and click the Decision button:'}</p>
<p><strong>${tr('tutorial.introNoteSampleDecision') || 'Select and define a decision (I will use the secretary from now on)'}</strong></p>

<h2>${tr('tutorial.introNoteTipsHeading') || 'Next Steps'}</h2>
<p>${tr('tutorial.introNoteTipsDesc') || 'Keep taking notes during your focus blocks. All action items and decisions will automatically sync across the Planner, Todos, and Workstreams tabs.'}</p>
      `.trim();

      note = {
        id: noteId,
        path: notePath,
        title: noteTitle,
        date: todayStr,
        group_tags: ['General'],
        major_topic_tags: ['Secretary'],
        topic_tags: ['Tutorial'],
        extra_tags: [],
        summaryHTML: noteSummaryHTML,
        mainHTML: noteMainHTML,
      };

      if (typeof w.StorageAPI !== 'undefined' && typeof w.StorageAPI.writeNoteContent === 'function') {
        try {
          const fileContent = typeof w.buildNewNoteHTML === 'function' ? w.buildNewNoteHTML(note) : noteMainHTML;
          await w.StorageAPI.writeNoteContent(notePath, fileContent);
        } catch (e) {
          console.warn('Tutorial: Error writing note file:', e);
        }
      }
      if (typeof w.upsertManifest === 'function') {
        w.upsertManifest(note);
      } else if (Array.isArray(w.manifest)) {
        w.manifest = [...w.manifest, note];
      }
      if (typeof w.saveManifest === 'function') {
        try {
          await w.saveManifest({ force: true });
        } catch {}
      }
    }

    return note;
  },

  async ensureIntroBlockAndNote() {
    const w = host();
    const note = await this.ensureIntroNotePrepared();

    const todayStr =
      typeof w.formatLocalDateValue === 'function'
        ? w.formatLocalDateValue(new Date())
        : new Date().toISOString().slice(0, 10);

    const noteId = 'note-intro-tutorial';
    const noteTitle = (typeof w.t === 'function' ? w.t('tutorial.introBlockTitle') : '') || 'Introduction to Secretary';

    const events: Array<Record<string, unknown>> = Array.isArray(w.plannerEvents) ? w.plannerEvents : [];
    let introEvent = events.find((e) => e && (e.id === 'evt-intro-tutorial' || e.isIntroTutorial));

    if (!introEvent) {
      let startTime = '09:00';
      let endTime = '09:15';

      if (typeof w.findNextAvailablePlannerSlot === 'function') {
        try {
          const slot = w.findNextAvailablePlannerSlot(15);
          if (slot && slot.startTime && slot.endTime) {
            startTime = slot.startTime;
            endTime = slot.endTime;
          }
        } catch {}
      }

      introEvent = {
        id: 'evt-intro-tutorial',
        isIntroTutorial: true,
        title: noteTitle,
        type: 'work',
        date: todayStr,
        startTime,
        endTime,
        duration: 15,
        noteId,
        linkedNoteIds: [noteId],
        group_tags: ['General'],
        major_topic_tags: ['Secretary'],
        topic_tags: ['Tutorial'],
        tags: ['General', 'Secretary', 'Tutorial'],
      };

      w.plannerEvents = [...events, introEvent];
      if (typeof w.savePlanner === 'function') {
        try {
          await w.savePlanner();
        } catch {}
      }
      if (typeof w.renderPlanner === 'function') {
        w.renderPlanner();
      }
    }

    return { note, event: introEvent };
  },

  setupCreateBlockTargetSlot(): void {
    const w = host();
    if (typeof document === 'undefined') return;
    document
      .querySelectorAll('.planner-empty-slot.tutorial-target-slot')
      .forEach((el) => el.classList.remove('tutorial-target-slot'));

    const todayStr =
      typeof w.formatLocalDateValue === 'function'
        ? w.formatLocalDateValue(new Date())
        : new Date().toISOString().slice(0, 10);

    const dayCol =
      document.querySelector(`.planner-day-col[data-date="${todayStr}"]`) ||
      document.querySelector('.planner-day-col.today');
    let slotEl: HTMLElement | null = null;

    if (dayCol) {
      const emptySlots = Array.from(dayCol.querySelectorAll<HTMLElement>('.planner-empty-slot'));
      slotEl =
        emptySlots.find((s) => {
          const title = s.getAttribute('title') || '';
          return title.includes('09:00') || title.includes('09:30') || title.includes('10:00');
        }) ||
        emptySlots[0] ||
        null;
    }

    if (!slotEl) {
      slotEl = document.querySelector<HTMLElement>('.planner-empty-slot');
    }

    if (slotEl) {
      slotEl.classList.add('tutorial-target-slot');
      slotEl.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        void TutorialController.scheduleIntroBlock();
      };
    }
  },

  setupOpenBlockTargetCard(): void {
    if (typeof document === 'undefined') return;
    const card =
      document.querySelector<HTMLElement>('.planner-event-card[data-event-id="evt-intro-tutorial"]') ||
      document.querySelector<HTMLElement>('.planner-event-card');
    if (card) {
      card.onclick = (e) => {
        e.stopPropagation();
        void TutorialController.openIntroBlock();
      };
      card.ondblclick = (e) => {
        e.stopPropagation();
        void TutorialController.openIntroBlock();
      };
    }
  },

  async scheduleIntroBlock(): Promise<void> {
    await this.ensureIntroBlockAndNote();
    if (typeof document !== 'undefined') {
      document
        .querySelectorAll('.planner-empty-slot.tutorial-target-slot')
        .forEach((el) => el.classList.remove('tutorial-target-slot'));
    }
    await this.goToStep(8);
  },

  async openIntroBlock(): Promise<void> {
    await this.ensureIntroNoteOpen();
    await this.goToStep(9);
  },

  async ensureIntroNoteOpen(): Promise<void> {
    const w = host();
    await this.ensureIntroBlockAndNote();
    const noteId = 'note-intro-tutorial';
    const note = typeof w.getNoteById === 'function' ? w.getNoteById(noteId) : null;
    const todayStr =
      typeof w.formatLocalDateValue === 'function'
        ? w.formatLocalDateValue(new Date())
        : new Date().toISOString().slice(0, 10);
    const notePath = note
      ? note.path
      : typeof w.getCanonicalNotePath === 'function'
        ? w.getCanonicalNotePath(noteId)
        : `notes/${todayStr}_intro_tutorial.html`;
    const eventsList: Array<Record<string, unknown>> = Array.isArray(w.plannerEvents) ? w.plannerEvents : [];
    const ev = eventsList.find((e) => e && (e.id === 'evt-intro-tutorial' || e.isIntroTutorial));

    const overlay = typeof document !== 'undefined' ? document.getElementById('note-edit-overlay') : null;
    const isAlreadyOpen =
      overlay &&
      overlay.style.display !== 'none' &&
      typeof w.currentNote !== 'undefined' &&
      w.currentNote &&
      (w.currentNote.id === noteId || w.currentNote.path === notePath);

    if (!isAlreadyOpen && typeof w.openNoteOverlay === 'function') {
      await w.openNoteOverlay(notePath, null, null, false, null, {
        sameWindow: true,
        collapseMetadata: true,
        fromBloc: true,
        sourceEvent: ev,
      });
    }
  },

  closeIntroNote(): void {
    const w = host();
    const overlay = typeof document !== 'undefined' ? document.getElementById('note-edit-overlay') : null;
    if (overlay && overlay.style.display !== 'none' && typeof w.closeNoteOverlay === 'function') {
      w.closeNoteOverlay(true);
    }
  },

  async goToStep(index: number): Promise<void> {
    const w = host();
    if (index < 0 || index >= this.steps.length) return;
    this.currentStep = index;

    const step = this.steps[index];

    if (step.tab && typeof w.switchTab === 'function') {
      await w.switchTab(step.tab);
    }

    if (step.onShow && typeof step.onShow === 'function') {
      await step.onShow();
    } else if (index < 9) {
      this.closeIntroNote();
    }

    this.syncTutorialUI();

    if (this._positionTimer) {
      clearTimeout(this._positionTimer);
    }
    this._positionTimer = setTimeout(() => {
      this._positionTimer = null;
      this.updatePosition();
    }, step.tab || index >= 9 ? 180 : 50);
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
    this.closeIntroNote();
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

export const SetupWizardController = {
  currentStep: 0,
  lastStep: -1,
  isOpen: false,
  isTestingConnection: false,
  testStatusMessage: '',
  testStatusType: '' as 'success' | 'error' | 'testing' | '',
  isTestingCalendar: false,
  calendarTestMessage: '',
  calendarTestType: '' as 'success' | 'error' | 'testing' | '',

  state: {
    username: '',
    language: 'en',
    theme: 'system',
    accent: '#4f46e5',
    workStartTime: '08:30',
    workEndTime: '18:30',
    workingDays: [1, 2, 3, 4, 5],
    defaultDuration: 30,
    calendarFeedUrl: '',
    activeCalendarGuideTab: 'outlook',
    aiEnabled: false,
    aiProvider: 'lmstudio',
    aiEndpoint: 'http://127.0.0.1:1234/v1',
    aiApiKey: '',
    aiModel: 'qwen2.5-coder-7b-instruct',
  },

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
    {
      id: 'ollama',
      name: 'Ollama',
      tag: 'Local • Open Source',
      descKey: 'setupWizard.providerOllamaDesc',
      linkUrl: 'https://ollama.com',
      endpoint: 'http://127.0.0.1:11434/v1',
      model: 'llama3.1',
      apiKey: 'ollama',
      icon: '🦙',
    },
    {
      id: 'openai',
      name: 'OpenAI',
      tag: 'Cloud • GPT-4o',
      descKey: 'setupWizard.providerOpenAiDesc',
      linkUrl: 'https://platform.openai.com/api-keys',
      endpoint: 'https://api.openai.com/v1',
      model: 'gpt-4o',
      apiKey: '',
      icon: '🟢',
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      tag: 'Cloud • Claude',
      descKey: 'setupWizard.providerAnthropicDesc',
      linkUrl: 'https://console.anthropic.com/settings/keys',
      endpoint: 'https://api.anthropic.com/v1',
      model: 'claude-3-5-sonnet-20241022',
      apiKey: '',
      icon: '🧠',
    },
    {
      id: 'google',
      name: 'Google Gemini',
      tag: 'Cloud • Gemini 2.0',
      descKey: 'setupWizard.providerGoogleDesc',
      linkUrl: 'https://aistudio.google.com/app/apikey',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/',
      model: 'gemini-2.0-flash-exp',
      apiKey: '',
      icon: '✨',
    },
    {
      id: 'groq',
      name: 'Groq',
      tag: 'Cloud • Ultra-Fast',
      descKey: 'setupWizard.providerGroqDesc',
      linkUrl: 'https://console.groq.com/keys',
      endpoint: 'https://api.groq.com/openai/v1',
      model: 'llama-3.3-70b-versatile',
      apiKey: '',
      icon: '⚡',
    },
    {
      id: 'custom',
      name: 'Custom / OpenRouter',
      tag: 'Compatible API',
      descKey: 'setupWizard.providerCustomDesc',
      linkUrl: 'https://openrouter.ai/keys',
      endpoint: 'https://openrouter.ai/api/v1',
      model: 'openai/gpt-4o-mini',
      apiKey: '',
      icon: '🌐',
    },
  ] as SetupWizardProviderOption[],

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
    const w = host();
    const langNames: Record<string, string> =
      typeof w.APP_LANGUAGE_NAMES === 'object' && w.APP_LANGUAGE_NAMES && Object.keys(w.APP_LANGUAGE_NAMES).length > 0
        ? w.APP_LANGUAGE_NAMES
        : {
            en: 'English',
            de: 'Deutsch',
            fr: 'Français',
            es: 'Español',
            it: 'Italiano',
            pt: 'Português',
            nl: 'Nederlands',
            pl: 'Polski',
            ru: 'Русский',
            uk: 'Українська',
            sv: 'Svenska',
            tr: 'Türkçe',
            cs: 'Čeština',
            ro: 'Română',
            hu: 'Magyar',
          };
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

  getCorporateCalendarViewModel(): SetupWizardCorporateCalendarState {
    const w = host();
    const cs = w.CalendarSyncService;
    const t = typeof w.t === 'function' ? w.t : null;
    const extInfo = cs ? cs._externalLoadedInfo : null;
    const extFolder = cs ? cs._externalFolderHandle : null;
    const watchedInfo =
      cs && typeof cs.getWatchedFolderInfo === 'function'
        ? cs.getWatchedFolderInfo()
        : { type: 'notes', name: 'Local Notes Folder', isDefault: true, mode: 'local' };
    const watchedPath = cs && typeof cs.getWatchedFolderPath === 'function' ? cs.getWatchedFolderPath() : '';
    const platformOverride = cs ? cs._platformOverride : null;
    const isWin =
      platformOverride === 'win' ||
      (platformOverride !== 'mac' && Boolean(cs && typeof cs.isWindows === 'function' && cs.isWindows()));
    const localCmd =
      cs && typeof cs.getLocalSyncCommand === 'function'
        ? cs.getLocalSyncCommand(watchedPath, platformOverride, true)
        : '';

    let linkedDisplay: 'flex' | 'none' = 'none';
    let linkedText = '';
    let badgeText = t ? t('prefs.externalZeroProposals') : '0 proposals';
    let badgeBg = 'var(--bg-tag)';
    let badgeColor = 'var(--text-muted)';

    if (extFolder) {
      linkedDisplay = 'flex';
      linkedText = `📁 ${extFolder.name} (${extInfo?.count || 0})`;
      badgeText = t ? t('prefs.externalActiveBadge', { count: extInfo?.count || 0 }) : `${extInfo?.count || 0} active`;
      badgeBg = 'var(--accent)';
      badgeColor = '#fff';
    } else if (extInfo) {
      linkedDisplay = 'flex';
      linkedText = `📄 ${extInfo.name} (${extInfo.count})`;
      badgeText = t ? t('prefs.externalImportedBadge', { count: extInfo.count }) : `${extInfo.count} imported`;
      badgeBg = 'var(--accent)';
      badgeColor = '#fff';
    }

    return {
      watchedName: watchedInfo.name || 'Local Notes Folder',
      watchedType: watchedInfo.type || 'notes',
      watchedMode: watchedInfo.mode || 'local',
      watchedPath: watchedPath || '',
      isWin: Boolean(isWin),
      localCmd: localCmd || '',
      linkedDisplay,
      linkedText,
      badgeText,
      badgeBg,
      badgeColor,
    };
  },

  getExternalAgentViewModel() {
    const w = host();
    const cs = w.CalendarSyncService;
    const watchedInfo =
      cs && typeof cs.getWatchedFolderInfo === 'function' ? cs.getWatchedFolderInfo() : { name: 'Local Notes Folder' };
    const watchedPath = cs && typeof cs.getWatchedFolderPath === 'function' ? cs.getWatchedFolderPath() : '';
    const activeUserName = (w.settings && w.settings.username) || '';
    let promptVal = '';
    if (typeof w.AppPrompts !== 'undefined' && typeof w.AppPrompts.buildExternalAgentEmailProposalPrompt === 'function') {
      promptVal = w.AppPrompts.buildExternalAgentEmailProposalPrompt({
        userName: activeUserName,
        workspacePath: watchedPath,
        watchedFolderName: watchedInfo.name,
        isFirebase: watchedInfo.mode === 'firebase',
        isDefaultLocal: Boolean(watchedInfo.isDefault),
      });
    }
    const notice =
      (typeof w.t === 'function'
        ? w.t('prefs.agentWatchedFolderNotice', { folder: watchedInfo.name || 'Local Notes Folder' })
        : null) || 'Guidelines configured to write directly into watched folder: ' + (watchedInfo.name || 'Local Notes Folder');
    return {
      externalAgentNotice: notice,
      externalAgentPrompt: promptVal,
    };
  },

  getViewState(): SetupWizardViewState {
    const isStepChange = this.lastStep !== this.currentStep;
    const { externalAgentNotice, externalAgentPrompt } = this.getExternalAgentViewModel();
    return {
      isOpen: Boolean(this.isOpen),
      currentStep: this.currentStep,
      stepTransitionKey: isStepChange ? this.currentStep + 1 : 0,
      isTestingConnection: Boolean(this.isTestingConnection),
      testStatusMessage: this.testStatusMessage || '',
      testStatusType: this.testStatusType || '',
      isTestingCalendar: Boolean(this.isTestingCalendar),
      calendarTestMessage: this.calendarTestMessage || '',
      calendarTestType: this.calendarTestType || '',
      languageOptions: this.getLanguageOptions(),
      accentPresets: this.accentPresets,
      providers: this.providers,
      corporateCalendar: this.getCorporateCalendarViewModel(),
      externalAgentNotice,
      externalAgentPrompt,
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
    this.testStatusMessage = '';
    this.testStatusType = '';
    this.calendarTestMessage = '';
    this.calendarTestType = '';

    const curUi = (typeof w.settings === 'object' && w.settings?.ui) || {};
    const curAi = (typeof w.settings === 'object' && w.settings?.ai) || {};

    this.state = {
      username: (w.settings && w.settings.username) || '',
      language: (w.settings && w.settings.language) || (typeof w.appLanguage !== 'undefined' ? w.appLanguage : 'en'),
      theme: (w.settings && w.settings.theme) || curUi.theme || 'system',
      accent: (curUi.colors && curUi.colors.accent) || '#4f46e5',
      workStartTime: curUi.workStartTime || '08:30',
      workEndTime: curUi.workEndTime || '18:30',
      workingDays: Array.isArray(curUi.workingDays) ? [...curUi.workingDays] : [1, 2, 3, 4, 5],
      defaultDuration: curUi.defaultPlannerDuration || 30,
      calendarFeedUrl: '',
      activeCalendarGuideTab: 'outlook',
      aiEnabled: !!curAi.enabled,
      aiProvider: curAi.provider || 'lmstudio',
      aiEndpoint: curAi.endpoint || 'http://127.0.0.1:1234/v1',
      aiApiKey: curAi.apiKey || '',
      aiModel: curAi.model || 'qwen2.5-coder-7b-instruct',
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
    if (index < 0 || index > 4) return;
    this.currentStep = index;
    this.testStatusMessage = '';
    this.testStatusType = '';
    this.calendarTestMessage = '';
    this.calendarTestType = '';
    this.render();
  },

  next(): void {
    if (this.currentStep < 4) {
      this.goToStep(this.currentStep + 1);
    } else {
      this.finish(false);
    }
  },

  selectCalendarGuide(tabId: string): void {
    this.state.activeCalendarGuideTab = tabId;
    this.render();
  },

  openCalendarProviderPortal(providerId: string): void {
    const urls: Record<string, string> = {
      outlook: 'https://outlook.office.com/mail/options/calendar/SharedCalendars',
      google: 'https://calendar.google.com/calendar/r/settings',
      apple: 'https://www.icloud.com/calendar/',
    };
    const targetUrl = urls[providerId] || 'https://outlook.office.com/mail/options/calendar/SharedCalendars';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  },

  openCloudSignIn(): void {
    const w = host();
    this.close();
    if (typeof w.openModal === 'function') {
      w.openModal('modal-cloud-sync-setup');
    }
    if (typeof w.switchSyncSetupTab === 'function') {
      w.switchSyncSetupTab('signin');
    }
  },

  downloadSyncScript(): void {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.downloadSyncScript === 'function') {
      cs.downloadSyncScript();
    }
  },

  async placeSyncScriptInWatchedFolder(): Promise<void> {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.placeSyncScriptInWatchedFolder === 'function') {
      await cs.placeSyncScriptInWatchedFolder();
      this.render();
    }
  },

  resetWatchedFolderToDefault(): void {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.resetWatchedFolderToDefault === 'function') {
      cs.resetWatchedFolderToDefault();
      this.render();
    }
  },

  setPlatformOverride(platform: string): void {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.setPlatformOverride === 'function') {
      cs.setPlatformOverride(platform);
      this.render();
    }
  },

  handleCustomFolderPathInput(val: string): void {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.handleCustomFolderPathInput === 'function') {
      cs.handleCustomFolderPathInput(val);
      this.render();
    }
  },

  async connectCorporateFolder(): Promise<void> {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.linkExternalAgentFolder === 'function') {
      await cs.linkExternalAgentFolder();
      this.render();
    }
  },

  selectCorporateFile(): void {
    const cs = host().CalendarSyncService;
    const input = typeof document !== 'undefined' ? document.getElementById('wizard-external-file-picker') : null;
    if (input) {
      input.click();
    } else if (cs && typeof cs.selectExternalAgentFile === 'function') {
      cs.selectExternalAgentFile();
    }
  },

  async handleCorporateFileInput(event: Event): Promise<void> {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.handleFileInputChange === 'function') {
      await cs.handleFileInputChange(event);
      this.render();
    }
  },

  disconnectCorporateFolder(): void {
    const cs = host().CalendarSyncService;
    if (cs && typeof cs.disconnectExternalAgentFolder === 'function') {
      cs.disconnectExternalAgentFolder();
      this.render();
    }
  },

  copyCorporateCmd(): void {
    const w = host();
    const corp = this.getCorporateCalendarViewModel();
    const cmd = (corp.localCmd || '').trim();
    if (!cmd) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(cmd)
        .then(() => {
          const msg = (typeof w.t === 'function' ? w.t('prefs.localScriptCopied') : '') || 'Command copied to clipboard!';
          if (typeof w.showToast === 'function') {
            w.showToast(msg);
          } else if (typeof w.toast === 'function') {
            w.toast(msg);
          }
        })
        .catch(() => {});
    }
  },

  copyAgentPrompt(): void {
    const w = host();
    const { externalAgentPrompt } = this.getExternalAgentViewModel();
    if (!externalAgentPrompt) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(externalAgentPrompt)
        .then(() => {
          const msg =
            (typeof w.t === 'function' ? w.t('prefs.agentPromptCopied') : '') ||
            'External agent guidelines copied to clipboard!';
          if (typeof w.showToast === 'function') {
            w.showToast(msg);
          } else if (typeof w.toast === 'function') {
            w.toast(msg);
          }
        })
        .catch(() => {});
    }
  },

  prev(): void {
    if (this.currentStep > 0) {
      this.goToStep(this.currentStep - 1);
    }
  },

  skip(): void {
    const w = host();
    if (typeof w.settings === 'object' && w.settings) {
      w.settings.firstRunSetupDone = true;
      w.settings.folderInitialized = true;
      if (typeof w.saveLocalSettings === 'function') w.saveLocalSettings();
      if (typeof w.saveFolderSettingsDebounced === 'function') w.saveFolderSettingsDebounced();
    }
    this.close();
  },

  finish(startTour = false): void {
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

      w.settings.ai.enabled = this.state.aiEnabled;
      w.settings.ai.provider = this.state.aiProvider;
      w.settings.ai.endpoint = String(this.state.aiEndpoint || '').trim();
      w.settings.ai.apiKey = String(this.state.aiApiKey || '').trim();
      w.settings.ai.model = String(this.state.aiModel || '').trim();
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

      if (
        typeof w.CalendarSyncService !== 'undefined' &&
        this.state.calendarFeedUrl &&
        this.state.calendarFeedUrl.trim()
      ) {
        w.CalendarSyncService.addFeed({ name: 'Work Calendar', url: this.state.calendarFeedUrl.trim() }).catch(
          (e: unknown) => console.warn('Could not add wizard feed:', e),
        );
      }
    }

    const folderName = typeof w.rootHandle !== 'undefined' && w.rootHandle && w.rootHandle.name ? w.rootHandle.name : 'default';
    try {
      localStorage.setItem('secretary_folder_init_' + folderName, 'true');
    } catch {}

    this.close();

    if (startTour) {
      setTimeout(() => {
        TutorialController.start();
      }, 350);
    }
  },

  selectProvider(providerId: string): void {
    const found = this.providers.find((p) => p.id === providerId);
    if (!found) return;

    this.state.aiProvider = found.id;
    this.state.aiEndpoint = found.endpoint;
    this.state.aiModel = found.model;
    if (found.apiKey) {
      this.state.aiApiKey = found.apiKey;
    }
    this.testStatusMessage = '';
    this.testStatusType = '';
    this.render();
  },

  openProviderLink(providerId: string): void {
    const found = this.providers.find((p) => p.id === providerId);
    if (found && found.linkUrl) {
      window.open(found.linkUrl, '_blank', 'noopener,noreferrer');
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

  toggleAi(enabled: boolean): void {
    this.state.aiEnabled = enabled;
    this.render();
  },

  async testConnection(): Promise<void> {
    const w = host();
    if (this.isTestingConnection) return;
    this.isTestingConnection = true;
    this.testStatusType = 'testing';
    this.testStatusMessage = (typeof w.t === 'function' ? w.t('setupWizard.testConnectionTesting') : '') || 'Connecting…';
    this.render();

    try {
      const endpoint = String(this.state.aiEndpoint || '').trim();
      const apiKey = String(this.state.aiApiKey || '').trim();
      const model = String(this.state.aiModel || '').trim();
      const provider = this.state.aiProvider;

      if (!endpoint) throw new Error('Endpoint URL is empty');
      if (!model) throw new Error('Model name is empty');

      if (typeof w.LLMService !== 'undefined' && typeof w.LLMService.testConnection === 'function') {
        const requestUrl =
          typeof w.LLMService.normalizeEndpoint === 'function'
            ? w.LLMService.normalizeEndpoint(endpoint, provider)
            : endpoint;
        const completionsUrl = requestUrl.replace(/\/+$/, '') + '/chat/completions';

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
        if (provider === 'anthropic') headers['x-api-key'] = apiKey;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);

        const res = await fetch(completionsUrl, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'Ping' }],
            max_tokens: 10,
          }),
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          this.testStatusType = 'success';
          this.testStatusMessage =
            (typeof w.t === 'function' ? w.t('setupWizard.testConnectionSuccess') : '') ||
            'Connection successful! AI assistant is ready.';
        } else {
          const raw = await res.text();
          throw new Error(`HTTP ${res.status}: ${raw.slice(0, 100)}`);
        }
      } else {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(endpoint.replace(/\/+$/, '') + '/models', {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          this.testStatusType = 'success';
          this.testStatusMessage =
            (typeof w.t === 'function' ? w.t('setupWizard.testConnectionSuccess') : '') ||
            'Connection successful! AI assistant is ready.';
        } else {
          throw new Error(`HTTP ${res.status}`);
        }
      }
    } catch (err) {
      this.testStatusType = 'error';
      this.testStatusMessage =
        ((typeof w.t === 'function' ? w.t('setupWizard.testConnectionFail') : '') || 'Connection failed.') +
        ((err as Error)?.message ? ` (${(err as Error).message})` : '');
    } finally {
      this.isTestingConnection = false;
      this.render();
    }
  },

  async testCalendarFeed(): Promise<void> {
    const w = host();
    const url = String(this.state.calendarFeedUrl || '').trim();
    this.state.calendarFeedUrl = url;
    if (!url) {
      this.calendarTestMessage = (typeof w.t === 'function' ? w.t('setupWizard.testFeedError') : '') || 'Please enter a calendar URL';
      this.calendarTestType = 'error';
      this.render();
      return;
    }

    this.isTestingCalendar = true;
    this.calendarTestMessage = '';
    this.calendarTestType = 'testing';
    this.render();

    try {
      if (typeof w.CalendarSyncService !== 'undefined') {
        const res = await w.CalendarSyncService.testCalendarFeed(url);
        this.calendarTestType = 'success';
        const template =
          (typeof w.t === 'function' ? w.t('setupWizard.testFeedSuccess') : '') ||
          'Feed verified! Found {count} upcoming events.';
        this.calendarTestMessage = template.replace('{count}', String(res.eventCount));
      } else {
        this.calendarTestType = 'success';
        this.calendarTestMessage = 'Feed format valid!';
      }
    } catch (err) {
      this.calendarTestType = 'error';
      this.calendarTestMessage =
        (err as Error).message || ((typeof w.t === 'function' ? w.t('setupWizard.testFeedError') : '') || 'Could not read feed.');
    } finally {
      this.isTestingCalendar = false;
      this.render();
    }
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
