'use strict';

// ── Secretary: Interactive Tutorial Controller & Setup Wizard Controller ──

const TutorialController = {
  currentStep: 0,
  isActive: false,
  positionTick: 0,
  _positionTimer: null,

  steps: [
    // ── STAGE 1: Lead Through the Navigation Tabs ──
    {
      id: 'welcome',
      titleKey: 'tutorial.step1Title',
      textKey: 'tutorial.step1Text',
      selector: null,
      tab: null
    },
    {
      id: 'planner-tab',
      titleKey: 'tutorial.step2Title',
      textKey: 'tutorial.step2Text',
      selector: '#tab-planner',
      tab: 'planner'
    },
    {
      id: 'todos-tab',
      titleKey: 'tutorial.step5Title',
      textKey: 'tutorial.step5Text',
      selector: '#tab-todos-mode',
      tab: 'todos'
    },
    {
      id: 'retro-tab',
      titleKey: 'tutorial.step7Title',
      textKey: 'tutorial.step7Text',
      selector: '#tab-retro',
      tab: 'retro'
    },
    {
      id: 'notes-tab',
      titleKey: 'tutorial.step3Title',
      textKey: 'tutorial.step3Text',
      selector: '#tab-notes',
      tab: 'notes'
    },
    {
      id: 'decisions-tab',
      titleKey: 'tutorial.workstreamsTitle',
      textKey: 'tutorial.workstreamsText',
      selector: '#tab-decisions',
      tab: 'decisions'
    },
    {
      id: 'team-tab',
      titleKey: 'tutorial.step6Title',
      textKey: 'tutorial.step6Text',
      selector: '#tab-team',
      tab: 'team'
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
      }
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
      }
    },
    {
      id: 'note-todos',
      titleKey: 'tutorial.noteTodosTitle',
      textKey: 'tutorial.noteTodosText',
      selector: '#edit-textarea',
      tab: null,
      onShow: async () => {
        await TutorialController.ensureIntroNoteOpen();
      }
    },
    {
      id: 'note-decisions',
      titleKey: 'tutorial.noteDecisionTitle',
      textKey: 'tutorial.noteDecisionText',
      selector: '#btn-insert-items, #edit-textarea',
      tab: null,
      onShow: async () => {
        await TutorialController.ensureIntroNoteOpen();
      }
    },
    {
      id: 'finish',
      titleKey: 'tutorial.step11Title',
      textKey: 'tutorial.step11Text',
      selector: null,
      tab: null
    }
  ],

  getStepDescriptors() {
    return this.steps.map(step => ({
      id: step.id,
      titleKey: step.titleKey,
      textKey: step.textKey,
      selector: step.selector || null,
      tab: step.tab || null
    }));
  },

  syncTutorialUI() {
    if (typeof window !== 'undefined' && window.__secretaryTutorialBridge && typeof window.__secretaryTutorialBridge.syncTutorial === 'function') {
      window.__secretaryTutorialBridge.syncTutorial({
        isActive: Boolean(this.isActive),
        currentStep: this.currentStep,
        positionTick: this.positionTick,
        steps: this.getStepDescriptors()
      });
    }
  },

  startDayOnboarding() {
    this.start();
  },

  start() {
    if (this.isActive) return;
    this.isActive = true;
    this.currentStep = 0;

    const btn = typeof document !== 'undefined' ? document.getElementById('btn-tutorial-icon') : null;
    if (btn) btn.classList.add('active');

    this.syncTutorialUI();
    this.goToStep(0);
  },

  stop() {
    if (!this.isActive) return;
    this.isActive = false;

    if (this._positionTimer) {
      clearTimeout(this._positionTimer);
      this._positionTimer = null;
    }

    const btn = typeof document !== 'undefined' ? document.getElementById('btn-tutorial-icon') : null;
    if (btn) btn.classList.remove('active');

    this.syncTutorialUI();
  },

  async ensureIntroNotePrepared() {
    const todayStr = (typeof formatLocalDateValue === 'function')
      ? formatLocalDateValue(new Date())
      : new Date().toISOString().slice(0, 10);

    const noteId = 'note-intro-tutorial';
    const notePath = (typeof getCanonicalNotePath === 'function')
      ? getCanonicalNotePath(noteId)
      : `notes/${todayStr}_intro_tutorial.html`;

    const noteTitle = (typeof t === 'function' ? t('tutorial.introBlockTitle') : '') || 'Introduction to Secretary';

    let note = (typeof getNoteById === 'function') ? getNoteById(noteId) : null;
    const curManifest = (typeof manifest !== 'undefined' && Array.isArray(manifest))
      ? manifest
      : ((typeof window !== 'undefined' && Array.isArray(window.manifest)) ? window.manifest : null);

    if (!note && curManifest) {
      note = curManifest.find(m => m && (m.id === noteId || m.path === notePath));
    }

    if (!note) {
      const noteSummaryHTML = `<p>${(typeof t === 'function' ? t('tutorial.introNoteSummary') : '') || '15-minute orientation session introducing Secretary planning, tasks, and decisions.'}</p>`;
      const noteMainHTML = `
<h1>${(typeof t === 'function' ? t('tutorial.introNoteHeading') : '') || 'Welcome to Secretary'}</h1>
<p>${(typeof t === 'function' ? t('tutorial.introNoteP1') : '') || 'This 15-minute introductory block helps you discover how time blocking, notes, actionable tasks, and strategic decisions connect together seamlessly.'}</p>

<h2>${(typeof t === 'function' ? t('tutorial.introNoteTasksHeading') : '') || 'Tasks and Action Items'}</h2>
<p>${(typeof t === 'function' ? t('tutorial.introNoteTasksDesc') : '') || 'Secretary turns notes into tracked items. Try selecting the text below with your cursor and clicking the Task button to convert it into a Todo:'}</p>
<p><strong>${(typeof t === 'function' ? t('tutorial.introNoteSampleTodo') : '') || 'Select and create a todo: Review weekly priorities'}</strong></p>

<h2>${(typeof t === 'function' ? t('tutorial.introNoteDecisionHeading') : '') || 'Strategic Decisions'}</h2>
<p>${(typeof t === 'function' ? t('tutorial.introNoteDecisionDesc') : '') || 'Whenever an agreement or decision is reached, select the sentence and click the Decision button:'}</p>
<p><strong>${(typeof t === 'function' ? t('tutorial.introNoteSampleDecision') : '') || 'Select and define a decision (I will use the secretary from now on)'}</strong></p>

<h2>${(typeof t === 'function' ? t('tutorial.introNoteTipsHeading') : '') || 'Next Steps'}</h2>
<p>${(typeof t === 'function' ? t('tutorial.introNoteTipsDesc') : '') || 'Keep taking notes during your focus blocks. All action items and decisions will automatically sync across the Planner, Todos, and Workstreams tabs.'}</p>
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
        mainHTML: noteMainHTML
      };

      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeNoteContent === 'function') {
        try {
          const fileContent = (typeof buildNewNoteHTML === 'function') ? buildNewNoteHTML(note) : noteMainHTML;
          await StorageAPI.writeNoteContent(notePath, fileContent);
        } catch (e) {
          console.warn('Tutorial: Error writing note file:', e);
        }
      }
      if (typeof upsertManifest === 'function') {
        upsertManifest(note);
      } else if (curManifest) {
        curManifest.push(note);
      }
      if (typeof saveManifest === 'function') {
        try { await saveManifest({ force: true }); } catch (e) {}
      }
    }

    return note;
  },

  async ensureIntroBlockAndNote() {
    const note = await this.ensureIntroNotePrepared();

    const todayStr = (typeof formatLocalDateValue === 'function')
      ? formatLocalDateValue(new Date())
      : new Date().toISOString().slice(0, 10);

    const noteId = 'note-intro-tutorial';
    const noteTitle = (typeof t === 'function' ? t('tutorial.introBlockTitle') : '') || 'Introduction to Secretary';

    let eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
      ? plannerEvents
      : ((typeof window !== 'undefined' && Array.isArray(window.plannerEvents)) ? window.plannerEvents : null);

    let introEvent = eventsList ? eventsList.find(e => e && (e.id === 'evt-intro-tutorial' || e.isIntroTutorial)) : null;

    if (!introEvent && eventsList) {
      let startTime = '09:00';
      let endTime = '09:15';

      if (typeof findNextAvailablePlannerSlot === 'function') {
        try {
          const slot = findNextAvailablePlannerSlot(15);
          if (slot && slot.startTime && slot.endTime) {
            startTime = slot.startTime;
            endTime = slot.endTime;
          }
        } catch (e) {}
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
        noteId: noteId,
        linkedNoteIds: [noteId],
        group_tags: ['General'],
        major_topic_tags: ['Secretary'],
        topic_tags: ['Tutorial'],
        tags: ['General', 'Secretary', 'Tutorial']
      };

      eventsList.push(introEvent);
      if (typeof savePlanner === 'function') {
        try { await savePlanner(); } catch (e) {}
      }
      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }
    }

    return { note, event: introEvent };
  },

  setupCreateBlockTargetSlot() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.planner-empty-slot.tutorial-target-slot').forEach(el => el.classList.remove('tutorial-target-slot'));

    const todayStr = (typeof formatLocalDateValue === 'function')
      ? formatLocalDateValue(new Date())
      : new Date().toISOString().slice(0, 10);

    const dayCol = document.querySelector(`.planner-day-col[data-date="${todayStr}"]`) || document.querySelector('.planner-day-col.today');
    let slotEl = null;

    if (dayCol) {
      const emptySlots = Array.from(dayCol.querySelectorAll('.planner-empty-slot'));
      slotEl = emptySlots.find(s => {
        const title = s.getAttribute('title') || '';
        return title.includes('09:00') || title.includes('09:30') || title.includes('10:00');
      }) || emptySlots[0];
    }

    if (!slotEl) {
      slotEl = document.querySelector('.planner-empty-slot');
    }

    if (slotEl) {
      slotEl.classList.add('tutorial-target-slot');
      slotEl.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        TutorialController.scheduleIntroBlock();
      };
    }
  },

  setupOpenBlockTargetCard() {
    if (typeof document === 'undefined') return;
    const card = document.querySelector('.planner-event-card[data-event-id="evt-intro-tutorial"]') || document.querySelector('.planner-event-card');
    if (card) {
      card.onclick = (e) => {
        e.stopPropagation();
        TutorialController.openIntroBlock();
      };
      card.ondblclick = (e) => {
        e.stopPropagation();
        TutorialController.openIntroBlock();
      };
    }
  },

  async scheduleIntroBlock() {
    await this.ensureIntroBlockAndNote();
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.planner-empty-slot.tutorial-target-slot').forEach(el => el.classList.remove('tutorial-target-slot'));
    }
    await this.goToStep(8);
  },

  async openIntroBlock() {
    await this.ensureIntroNoteOpen();
    await this.goToStep(9);
  },

  async ensureIntroNoteOpen() {
    await this.ensureIntroBlockAndNote();
    const noteId = 'note-intro-tutorial';
    const note = (typeof getNoteById === 'function') ? getNoteById(noteId) : null;
    const todayStr = (typeof formatLocalDateValue === 'function')
      ? formatLocalDateValue(new Date())
      : new Date().toISOString().slice(0, 10);
    const path = note ? note.path : ((typeof getCanonicalNotePath === 'function') ? getCanonicalNotePath(noteId) : `notes/${todayStr}_intro_tutorial.html`);
    const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
      ? plannerEvents
      : ((typeof window !== 'undefined' && Array.isArray(window.plannerEvents)) ? window.plannerEvents : []);
    const ev = eventsList.find(e => e && (e.id === 'evt-intro-tutorial' || e.isIntroTutorial));

    const overlay = typeof document !== 'undefined' ? document.getElementById('note-edit-overlay') : null;
    const isAlreadyOpen = overlay && overlay.style.display !== 'none' && typeof currentNote !== 'undefined' && currentNote && (currentNote.id === noteId || currentNote.path === path);

    if (!isAlreadyOpen && typeof openNoteOverlay === 'function') {
      await openNoteOverlay(path, null, null, false, null, { sameWindow: true, collapseMetadata: true, fromBloc: true, sourceEvent: ev });
    }
  },

  closeIntroNote() {
    const overlay = typeof document !== 'undefined' ? document.getElementById('note-edit-overlay') : null;
    if (overlay && overlay.style.display !== 'none' && typeof closeNoteOverlay === 'function') {
      closeNoteOverlay(true);
    }
  },

  async goToStep(index) {
    if (index < 0 || index >= this.steps.length) return;
    this.currentStep = index;

    const step = this.steps[index];

    if (step.tab && typeof switchTab === 'function') {
      await switchTab(step.tab);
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
    }, (step.tab || index >= 9) ? 180 : 50);
  },

  next() {
    if (this.currentStep < this.steps.length - 1) {
      this.goToStep(this.currentStep + 1);
    } else {
      try {
        localStorage.setItem('secretary_tutorial_completed', 'true');
      } catch (e) {}
      this.stop();
    }
  },

  prev() {
    if (this.currentStep > 0) {
      this.goToStep(this.currentStep - 1);
    }
  },

  skip() {
    this.closeIntroNote();
    this.stop();
  },

  updatePosition() {
    if (!this.isActive) return;
    this.positionTick += 1;
    this.syncTutorialUI();
  }
};

TutorialController.boundUpdatePosition = TutorialController.updatePosition.bind(TutorialController);

if (typeof window !== 'undefined') {
  window.TutorialController = TutorialController;
  window.startTutorial = function() {
    TutorialController.start();
  };
}

// ── Secretary: First Startup Setup Wizard Controller ──

const SetupWizardController = {
  currentStep: 0,
  lastStep: -1,
  isOpen: false,
  isTestingConnection: false,
  testStatusMessage: '',
  testStatusType: '', // 'success' | 'error' | 'testing' | ''
  isTestingCalendar: false,
  calendarTestMessage: '',
  calendarTestType: '',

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
    aiModel: 'qwen2.5-coder-7b-instruct'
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
      icon: '🖥️'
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
      icon: '🦙'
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
      icon: '🟢'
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
      icon: '🧠'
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
      icon: '✨'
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
      icon: '⚡'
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
      icon: '🌐'
    }
  ],

  accentPresets: [
    { color: '#4f46e5', name: 'Indigo' },
    { color: '#2563eb', name: 'Blue' },
    { color: '#059669', name: 'Emerald' },
    { color: '#d97706', name: 'Amber' },
    { color: '#e11d48', name: 'Rose' },
    { color: '#7c3aed', name: 'Violet' },
    { color: '#06b6d4', name: 'Cyan' }
  ],

  getLanguageOptions() {
    const langNames = (typeof APP_LANGUAGE_NAMES === 'object' && Object.keys(APP_LANGUAGE_NAMES).length > 0)
      ? APP_LANGUAGE_NAMES
      : {
          en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano',
          pt: 'Português', nl: 'Nederlands', pl: 'Polski', ru: 'Русский', uk: 'Українська',
          sv: 'Svenska', tr: 'Türkçe', cs: 'Čeština', ro: 'Română', hu: 'Magyar'
        };
    const langFlags = {
      en: '🇬🇧', de: '🇩🇪', fr: '🇫🇷', es: '🇪🇸', it: '🇮🇹', pt: '🇵🇹', nl: '🇳🇱',
      pl: '🇵🇱', ru: '🇷🇺', uk: '🇺🇦', sv: '🇸🇪', tr: '🇹🇷', cs: '🇨🇿', ro: '🇷🇴', hu: '🇭🇺'
    };
    return Object.entries(langNames).map(([code, name]) => ({
      code,
      name,
      flag: langFlags[code] || '🌐'
    }));
  },

  getCorporateCalendarViewModel() {
    const extInfo = (typeof CalendarSyncService !== 'undefined') ? CalendarSyncService._externalLoadedInfo : null;
    const extFolder = (typeof CalendarSyncService !== 'undefined') ? CalendarSyncService._externalFolderHandle : null;
    const watchedInfo = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderInfo === 'function')
      ? CalendarSyncService.getWatchedFolderInfo()
      : { type: 'notes', name: 'Local Notes Folder', isDefault: true, mode: 'local' };
    const watchedPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function')
      ? CalendarSyncService.getWatchedFolderPath()
      : '';
    const platformOverride = (typeof CalendarSyncService !== 'undefined') ? CalendarSyncService._platformOverride : null;
    const isWin = (platformOverride === 'win') || (platformOverride !== 'mac' && (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.isWindows === 'function' && CalendarSyncService.isWindows()));
    const localCmd = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getLocalSyncCommand === 'function')
      ? CalendarSyncService.getLocalSyncCommand(watchedPath, platformOverride, true)
      : '';

    let linkedDisplay = 'none';
    let linkedText = '';
    let badgeText = (typeof t === 'function') ? t('prefs.externalZeroProposals') : '0 proposals';
    let badgeBg = 'var(--bg-tag)';
    let badgeColor = 'var(--text-muted)';

    if (extFolder) {
      linkedDisplay = 'flex';
      linkedText = `📁 ${extFolder.name} (${extInfo?.count || 0})`;
      badgeText = (typeof t === 'function') ? t('prefs.externalActiveBadge', { count: extInfo?.count || 0 }) : `${extInfo?.count || 0} active`;
      badgeBg = 'var(--accent)';
      badgeColor = '#fff';
    } else if (extInfo) {
      linkedDisplay = 'flex';
      linkedText = `📄 ${extInfo.name} (${extInfo.count})`;
      badgeText = (typeof t === 'function') ? t('prefs.externalImportedBadge', { count: extInfo.count }) : `${extInfo.count} imported`;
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
      badgeColor
    };
  },

  getExternalAgentViewModel() {
    const watchedInfo = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderInfo === 'function')
      ? CalendarSyncService.getWatchedFolderInfo()
      : { name: 'Local Notes Folder' };
    const watchedPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function')
      ? CalendarSyncService.getWatchedFolderPath()
      : '';
    const activeUserName = (typeof settings !== 'undefined' && settings && settings.username) || '';
    let promptVal = '';
    if (typeof AppPrompts !== 'undefined' && typeof AppPrompts.buildExternalAgentEmailProposalPrompt === 'function') {
      promptVal = AppPrompts.buildExternalAgentEmailProposalPrompt({
        userName: activeUserName,
        workspacePath: watchedPath,
        watchedFolderName: watchedInfo.name,
        isFirebase: watchedInfo.mode === 'firebase',
        isDefaultLocal: Boolean(watchedInfo.isDefault)
      });
    }
    const notice = (typeof t === 'function' ? t('prefs.agentWatchedFolderNotice', { folder: watchedInfo.name || 'Local Notes Folder' }) : null)
      || ('Guidelines configured to write directly into watched folder: ' + (watchedInfo.name || 'Local Notes Folder'));
    return {
      externalAgentNotice: notice,
      externalAgentPrompt: promptVal
    };
  },

  getViewState() {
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
        workingDays: Array.isArray(this.state.workingDays) ? [...this.state.workingDays] : [1, 2, 3, 4, 5]
      }
    };
  },

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.currentStep = 0;
    this.lastStep = -1;
    this.testStatusMessage = '';
    this.testStatusType = '';
    this.calendarTestMessage = '';
    this.calendarTestType = '';

    const curUi = (typeof settings === 'object' && settings?.ui) || {};
    const curAi = (typeof settings === 'object' && settings?.ai) || {};

    this.state = {
      username: (settings && settings.username) || '',
      language: (settings && settings.language) || (typeof appLanguage !== 'undefined' ? appLanguage : 'en'),
      theme: (settings && settings.theme) || curUi.theme || 'system',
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
      aiModel: curAi.model || 'qwen2.5-coder-7b-instruct'
    };

    this.render();
  },

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.lastStep = -1;
    this.render();
  },

  updateField(field, value) {
    if (!field || !(field in this.state)) return;
    this.state[field] = value;
    this.render();
  },

  goToStep(index) {
    if (index < 0 || index > 4) return;
    this.currentStep = index;
    this.testStatusMessage = '';
    this.testStatusType = '';
    this.calendarTestMessage = '';
    this.calendarTestType = '';
    this.render();
  },

  next() {
    if (this.currentStep < 4) {
      this.goToStep(this.currentStep + 1);
    } else {
      this.finish(false);
    }
  },

  selectCalendarGuide(tabId) {
    this.state.activeCalendarGuideTab = tabId;
    this.render();
  },

  openCalendarProviderPortal(providerId) {
    const urls = {
      outlook: 'https://outlook.office.com/mail/options/calendar/SharedCalendars',
      google: 'https://calendar.google.com/calendar/r/settings',
      apple: 'https://www.icloud.com/calendar/'
    };
    const targetUrl = urls[providerId] || 'https://outlook.office.com/mail/options/calendar/SharedCalendars';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  },

  openCloudSignIn() {
    this.close();
    if (typeof openModal === 'function') {
      openModal('modal-cloud-sync-setup');
    }
    if (typeof switchSyncSetupTab === 'function') {
      switchSyncSetupTab('signin');
    }
  },

  downloadSyncScript() {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.downloadSyncScript === 'function') {
      CalendarSyncService.downloadSyncScript();
    }
  },

  async placeSyncScriptInWatchedFolder() {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.placeSyncScriptInWatchedFolder === 'function') {
      await CalendarSyncService.placeSyncScriptInWatchedFolder();
      this.render();
    }
  },

  resetWatchedFolderToDefault() {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.resetWatchedFolderToDefault === 'function') {
      CalendarSyncService.resetWatchedFolderToDefault();
      this.render();
    }
  },

  setPlatformOverride(platform) {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.setPlatformOverride === 'function') {
      CalendarSyncService.setPlatformOverride(platform);
      this.render();
    }
  },

  handleCustomFolderPathInput(val) {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.handleCustomFolderPathInput === 'function') {
      CalendarSyncService.handleCustomFolderPathInput(val);
      this.render();
    }
  },

  async connectCorporateFolder() {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.linkExternalAgentFolder === 'function') {
      await CalendarSyncService.linkExternalAgentFolder();
      this.render();
    }
  },

  selectCorporateFile() {
    const input = typeof document !== 'undefined' ? document.getElementById('wizard-external-file-picker') : null;
    if (input) {
      input.click();
    } else if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.selectExternalAgentFile === 'function') {
      CalendarSyncService.selectExternalAgentFile();
    }
  },

  async handleCorporateFileInput(event) {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.handleFileInputChange === 'function') {
      await CalendarSyncService.handleFileInputChange(event);
      this.render();
    }
  },

  disconnectCorporateFolder() {
    if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.disconnectExternalAgentFolder === 'function') {
      CalendarSyncService.disconnectExternalAgentFolder();
      this.render();
    }
  },

  copyCorporateCmd() {
    const corp = this.getCorporateCalendarViewModel();
    const cmd = (corp.localCmd || '').trim();
    if (!cmd) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cmd).then(() => {
        if (typeof showToast === 'function') {
          showToast((typeof t === 'function' ? t('prefs.localScriptCopied') : '') || 'Command copied to clipboard!');
        } else if (typeof toast === 'function') {
          toast((typeof t === 'function' ? t('prefs.localScriptCopied') : '') || 'Command copied to clipboard!');
        }
      }).catch(() => {});
    }
  },

  copyAgentPrompt() {
    const { externalAgentPrompt } = this.getExternalAgentViewModel();
    if (!externalAgentPrompt) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(externalAgentPrompt).then(() => {
        if (typeof showToast === 'function') {
          showToast((typeof t === 'function' ? t('prefs.agentPromptCopied') : '') || 'External agent guidelines copied to clipboard!');
        } else if (typeof toast === 'function') {
          toast((typeof t === 'function' ? t('prefs.agentPromptCopied') : '') || 'External agent guidelines copied to clipboard!');
        }
      }).catch(() => {});
    }
  },

  prev() {
    if (this.currentStep > 0) {
      this.goToStep(this.currentStep - 1);
    }
  },

  skip() {
    if (typeof settings === 'object' && settings) {
      settings.firstRunSetupDone = true;
      settings.folderInitialized = true;
      if (typeof saveLocalSettings === 'function') saveLocalSettings();
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    this.close();
  },

  finish(startTour = false) {
    if (typeof settings === 'object' && settings) {
      if (!settings.ui) settings.ui = {};
      if (!settings.ui.colors) settings.ui.colors = {};
      if (!settings.ai) settings.ai = {};

      settings.username = String(this.state.username || '').trim();
      settings.language = this.state.language;
      settings.theme = this.state.theme;
      settings.ui.theme = this.state.theme;
      settings.ui.colors.accent = this.state.accent;
      settings.ui.workStartTime = this.state.workStartTime;
      settings.ui.workEndTime = this.state.workEndTime;
      settings.ui.workingDays = [...this.state.workingDays];
      settings.ui.defaultPlannerDuration = parseInt(this.state.defaultDuration, 10) || 30;

      settings.ai.enabled = this.state.aiEnabled;
      settings.ai.provider = this.state.aiProvider;
      settings.ai.endpoint = String(this.state.aiEndpoint || '').trim();
      settings.ai.apiKey = String(this.state.aiApiKey || '').trim();
      settings.ai.model = String(this.state.aiModel || '').trim();
      settings.ai.language = this.state.language;

      settings.firstRunSetupDone = true;
      settings.folderInitialized = true;

      if (typeof appLanguage !== 'undefined') appLanguage = this.state.language;
      if (typeof workStartTime !== 'undefined') workStartTime = this.state.workStartTime;
      if (typeof workEndTime !== 'undefined') workEndTime = this.state.workEndTime;
      if (typeof defaultPlannerDuration !== 'undefined') defaultPlannerDuration = settings.ui.defaultPlannerDuration;

      try {
        localStorage.setItem('secretaryWorkStart', this.state.workStartTime);
        localStorage.setItem('secretaryWorkEnd', this.state.workEndTime);
        localStorage.setItem('secretaryDefaultDuration', String(settings.ui.defaultPlannerDuration));
      } catch (e) {}

      if (typeof applyTheme === 'function') applyTheme(this.state.theme);
      if (typeof applyAccentColor === 'function') applyAccentColor(this.state.accent);
      if (typeof applyLocalizedUI === 'function') applyLocalizedUI();
      if (typeof saveLocalSettings === 'function') saveLocalSettings();
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
      if (typeof renderPrefs === 'function') renderPrefs();
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();

      if (typeof CalendarSyncService !== 'undefined' && this.state.calendarFeedUrl && this.state.calendarFeedUrl.trim()) {
        CalendarSyncService.addFeed({ name: 'Work Calendar', url: this.state.calendarFeedUrl.trim() }).catch(e => console.warn('Could not add wizard feed:', e));
      }
    }

    const folderName = (typeof rootHandle !== 'undefined' && rootHandle && rootHandle.name) ? rootHandle.name : 'default';
    try { localStorage.setItem('secretary_folder_init_' + folderName, 'true'); } catch (e) {}

    this.close();

    if (startTour && typeof TutorialController !== 'undefined') {
      setTimeout(() => {
        TutorialController.start();
      }, 350);
    }
  },

  selectProvider(providerId) {
    const found = this.providers.find(p => p.id === providerId);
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

  openProviderLink(providerId) {
    const found = this.providers.find(p => p.id === providerId);
    if (found && found.linkUrl) {
      window.open(found.linkUrl, '_blank', 'noopener,noreferrer');
    }
  },

  onLanguageChange(newLang) {
    this.state.language = newLang;
    if (typeof appLanguage !== 'undefined') appLanguage = newLang;
    if (typeof settings === 'object' && settings) settings.language = newLang;
    if (typeof applyLocalizedUI === 'function') applyLocalizedUI();
    this.render();
  },

  onThemeChange(newTheme) {
    this.state.theme = newTheme;
    if (typeof applyTheme === 'function') {
      applyTheme(newTheme);
    } else if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute('data-theme', newTheme === 'system' ? '' : newTheme);
    }
    this.render();
  },

  onAccentChange(newColor) {
    this.state.accent = newColor;
    if (typeof applyAccentColor === 'function') {
      applyAccentColor(newColor);
    } else if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--accent', newColor);
    }
    this.render();
  },

  toggleWorkingDay(day) {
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

  toggleAi(enabled) {
    this.state.aiEnabled = enabled;
    this.render();
  },

  async testConnection() {
    if (this.isTestingConnection) return;
    this.isTestingConnection = true;
    this.testStatusType = 'testing';
    this.testStatusMessage = (typeof t === 'function' ? t('setupWizard.testConnectionTesting') : '') || 'Connecting…';
    this.render();

    try {
      const endpoint = String(this.state.aiEndpoint || '').trim();
      const apiKey = String(this.state.aiApiKey || '').trim();
      const model = String(this.state.aiModel || '').trim();
      const provider = this.state.aiProvider;

      if (!endpoint) throw new Error('Endpoint URL is empty');
      if (!model) throw new Error('Model name is empty');

      if (typeof LLMService !== 'undefined' && typeof LLMService.testConnection === 'function') {
        const requestUrl = (typeof LLMService.normalizeEndpoint === 'function')
          ? LLMService.normalizeEndpoint(endpoint, provider)
          : endpoint;
        const completionsUrl = requestUrl.replace(/\/+$/, '') + '/chat/completions';

        const headers = { 'Content-Type': 'application/json' };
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
            max_tokens: 10
          })
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          this.testStatusType = 'success';
          this.testStatusMessage = (typeof t === 'function' ? t('setupWizard.testConnectionSuccess') : '') || 'Connection successful! AI assistant is ready.';
        } else {
          const raw = await res.text();
          throw new Error(`HTTP ${res.status}: ${raw.slice(0, 100)}`);
        }
      } else {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(endpoint.replace(/\/+$/, '') + '/models', {
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          this.testStatusType = 'success';
          this.testStatusMessage = (typeof t === 'function' ? t('setupWizard.testConnectionSuccess') : '') || 'Connection successful! AI assistant is ready.';
        } else {
          throw new Error(`HTTP ${res.status}`);
        }
      }
    } catch (err) {
      this.testStatusType = 'error';
      this.testStatusMessage = ((typeof t === 'function' ? t('setupWizard.testConnectionFail') : '') || 'Connection failed.') + (err?.message ? ` (${err.message})` : '');
    } finally {
      this.isTestingConnection = false;
      this.render();
    }
  },

  async testCalendarFeed() {
    const url = String(this.state.calendarFeedUrl || '').trim();
    this.state.calendarFeedUrl = url;
    if (!url) {
      this.calendarTestMessage = (typeof t === 'function' ? t('setupWizard.testFeedError') : '') || 'Please enter a calendar URL';
      this.calendarTestType = 'error';
      this.render();
      return;
    }

    this.isTestingCalendar = true;
    this.calendarTestMessage = '';
    this.calendarTestType = 'testing';
    this.render();

    try {
      if (typeof CalendarSyncService !== 'undefined') {
        const res = await CalendarSyncService.testCalendarFeed(url);
        this.calendarTestType = 'success';
        const template = (typeof t === 'function' ? t('setupWizard.testFeedSuccess') : '') || 'Feed verified! Found {count} upcoming events.';
        this.calendarTestMessage = template.replace('{count}', res.eventCount);
      } else {
        this.calendarTestType = 'success';
        this.calendarTestMessage = 'Feed format valid!';
      }
    } catch (err) {
      this.calendarTestType = 'error';
      this.calendarTestMessage = err.message || ((typeof t === 'function' ? t('setupWizard.testFeedError') : '') || 'Could not read feed.');
    } finally {
      this.isTestingCalendar = false;
      this.render();
    }
  },

  render() {
    if (typeof window !== 'undefined' && window.__secretaryTutorialBridge && typeof window.__secretaryTutorialBridge.syncSetupWizard === 'function') {
      window.__secretaryTutorialBridge.syncSetupWizard(this.isOpen ? this.getViewState() : null);
    }
    this.lastStep = this.isOpen ? this.currentStep : -1;
  }
};

if (typeof window !== 'undefined') {
  window.SetupWizardController = SetupWizardController;
}
