import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Step 5 Workstreams tab switching, React workstream update list rendering & count badge,
 *      background workstream sync progress banner & cancellation, suggestion-to-todo/planner chip
 *      creation and single-click modal dispatch, Step 5 footer sync/wait/close transitions,
 *      suggest-workstreams toggle, and workstream creation confirmation chip + summary append.
 * 2. Regression Target:
 *    - Fails if React bridge syncs for Step 5 workstreams/suggestions/footer, background abort handling,
 *      todo deduplication/creation, planner scheduling, or onWorkstreamCreatedFromSuggestion break.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers Step 5 workstream & action chip workflows; distinct from core dedup & manual-mode tests.
 * 4. Production Code Footprint:
 *    - Zero test-only flags; mounts real React DailyReviewOverlay and cleans up in afterEach.
 */
describe('Daily Review Workstream Agent Integration', () => {
  let DailyReviewController;
  let mockEngine;
  let unmountDailyReview;
  let act;
  let endTimers;
  const timers = [];

  beforeEach(() => {
    global.t = (key) => key;
    global.escH = (str) => String(str || '');
    global.escA = (str) => String(str || '');
    global.jq = (str) => JSON.stringify(str || '');
    global.formatLocalDateValue = (d) => (d instanceof Date ? d.toISOString().split('T')[0] : String(d));
    global.parseLocalDateValue = (str) => new Date(str || Date.now());
    global.formatMinutesToHHMM = (m) => {
      const h = String(Math.floor(m / 60)).padStart(2, '0');
      const min = String(m % 60).padStart(2, '0');
      return `${h}:${min}`;
    };
    global.getAppLanguage = () => 'en';
    global.getAppLocale = () => 'en-US';
    global.plannerEvents = [];
    global.todosManifest = [];
    global.manifest = [
      { id: 'note-1', title: 'Untagged Meeting Note', summary: 'Discussed Release 2.9 milestones.', date: '2026-08-28' }
    ];

    const mounted = mountDailyReviewForTest();
    act = mounted.act;
    unmountDailyReview = mounted.unmount;

    mockEngine = {
      getTopicMemoriesCatalog: async () => [{ topicName: 'Release 2.9', key: 'release_2_9' }],
      getMajorTopicMemory: async () => ({ topicName: 'Release 2.9', oneSentenceSummary: 'Release 2.9 features' }),
      synthesizeWorkstreamMemoryWithAI: vi.fn().mockResolvedValue({ topicName: 'Release 2.9' })
    };
    global.WorkstreamMemoryEngine = mockEngine;
    window.WorkstreamMemoryEngine = mockEngine;

    let hasEnded = false;
    endTimers = () => {
      hasEnded = true;
      timers.splice(0).forEach((timer) => clearTimeout(timer)); // also clears intervals
    };
    const track = (schedule) => (...args) => {
      if (hasEnded) return 0;
      const timer = schedule(...args);
      timers.push(timer);
      return timer;
    };
    const code = fs.readFileSync(path.resolve(__dirname, '../../js/app-dailyreview.js'), 'utf8');
    const fn = new Function('window', 'document', 'StorageAPI', 'StashService', 'LLMService', 'WorkstreamMemoryEngine', 'setTimeout', 'setInterval', code + '\nreturn DailyReviewController;');
    DailyReviewController = fn(
      global,
      document,
      { readNotesManifest: async () => [], readNoteContent: async () => '' },
      { list: async () => [] },
      { isEnabled: () => true, chat: async () => ({ parsed: {} }), extractJsonPayloadFromText: () => ({ parsed: {} }) },
      mockEngine,
      track(setTimeout),
      track(setInterval)
    );
  });

  afterEach(() => {
    // Otherwise a delayed check runs after the test, without the test's globals.
    endTimers();
    unmountDailyReview?.();
    unmountDailyReview = null;
    document.getElementById('prefs-ai-suggest-workstreams')?.remove();
    vi.restoreAllMocks();
    delete global.DailyReviewController;
    delete global.WorkstreamMemoryEngine;
    delete global.t;
    delete global.escH;
    delete global.escA;
    delete global.jq;
    delete global.formatLocalDateValue;
    delete global.parseLocalDateValue;
    delete global.formatMinutesToHHMM;
    delete global.getAppLanguage;
    delete global.getAppLocale;
    delete global.plannerEvents;
    delete global.manifest;
    delete global.todosManifest;
    delete global.saveTodosManifest;
    delete global.refreshTodoViews;
    delete global.toast;
    delete global.savePlanner;
    delete global.renderPlanner;
    delete global.openPlanEventModal;
    delete global.openTodoOverlay;
    delete global.openCreateWorkstreamModal;
    delete global.settings;
  });

  it('switches to the workstreams tab correctly', () => {
    act(() => {
      DailyReviewController.switchStep5Tab('workstreams');
    });

    expect(document.getElementById('dr-tab-workstream-updates').classList.contains('active')).toBe(true);
    expect(document.getElementById('dr-tab-summary-note').classList.contains('active')).toBe(false);
    expect(document.getElementById('dr-step5-tab-workstreams').style.display).toBe('flex');
    expect(document.getElementById('dr-step5-tab-note').style.display).toBe('none');
  });

  it('renders extracted workstream updates list with React badges and count', () => {
    DailyReviewController.workstreamUpdateStatuses = [
      {
        workstream: 'Release 2.9',
        updates: 'Extracted milestone progress from untagged meeting note.',
        is_untagged_source: true,
        status: 'synced'
      }
    ];

    act(() => {
      DailyReviewController.renderStep5WorkstreamUpdatesList();
    });

    const listEl = document.getElementById('dr-ai-workstream-updates-list');
    expect(listEl.textContent).toContain('Release 2.9');
    expect(listEl.textContent).toContain('Extracted milestone progress');
    expect(document.getElementById('dr-step5-ws-count').textContent).toBe('1');
  });

  it('runs background workstream processing asynchronously and updates progress bar', async () => {
    let resolveSynthesis;
    const mockSynthesize = vi.fn().mockImplementation(() => new Promise((resolve) => {
      resolveSynthesis = resolve;
    }));
    mockEngine.synthesizeWorkstreamMemoryWithAI = mockSynthesize;

    act(() => {
      DailyReviewController.processWorkstreamUpdatesInBackground([
        { workstream: 'Release 2.9', updates: 'Backend update', is_untagged_source: false }
      ]);
    });

    expect(DailyReviewController.workstreamUpdateStatuses[0].status).toBe('syncing');
    const banner = document.getElementById('dr-workstream-sync-banner');
    const progressBar = document.getElementById('dr-ws-sync-progress-bar');

    expect(banner.style.display).toBe('flex');
    expect(progressBar.style.width).toBe('0%');

    await new Promise(r => setTimeout(r, 20));

    expect(mockSynthesize).toHaveBeenCalledWith('Release 2.9', expect.objectContaining({
      prompt: 'Backend update',
      mode: 'incremental'
    }));

    await act(async () => {
      resolveSynthesis({ topicName: 'Release 2.9' });
      await new Promise(r => setTimeout(r, 20));
    });

    expect(DailyReviewController.workstreamUpdateStatuses[0].status).toBe('synced');
    expect(progressBar.style.width).toBe('100%');
    expect(banner.classList.contains('dr-ws-sync-complete')).toBe(true);
  });

  it('aborts active workstream updates on cancellation', async () => {
    let abortSignalObserved = null;
    const mockSynthesize = vi.fn().mockImplementation((name, opts) => {
      abortSignalObserved = opts.signal;
      return new Promise((resolve, reject) => {
        if (opts.signal) {
          opts.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }
      });
    });

    mockEngine.synthesizeWorkstreamMemoryWithAI = mockSynthesize;

    act(() => {
      DailyReviewController.processWorkstreamUpdatesInBackground([
        { workstream: 'Release 2.9', updates: 'Ongoing update', is_untagged_source: true }
      ]);
    });

    expect(DailyReviewController.workstreamUpdatesAbortController).toBeInstanceOf(AbortController);

    act(() => {
      DailyReviewController.cancelWorkstreamUpdates();
    });

    expect(abortSignalObserved?.aborted).toBe(true);
    expect(DailyReviewController.workstreamUpdateStatuses[0].status).toBe('cancelled');
  });

  it('elevates importance and priority on existing todo when suggestion matches without duplicating', async () => {
    const existingTodo = {
      id: 'todo-existing-1',
      title: 'Review Q3 Security Audit',
      priority: 'Low',
      eisenhowerQuadrant: 'Q3',
      eisenhowerY: 75,
      created: '2026-08-01',
      modified: '2026-08-01'
    };
    global.todosManifest = [existingTodo];
    global.saveTodosManifest = vi.fn().mockResolvedValue(true);
    global.refreshTodoViews = vi.fn();
    global.toast = vi.fn();

    DailyReviewController.currentSuggestions = [
      {
        title: 'Review Q3 Security Audit',
        duration: 45,
        priority: 'High'
      }
    ];

    await act(async () => {
      await DailyReviewController.createTodoFromSuggestion(0);
    });

    expect(global.todosManifest.length).toBe(1);
    expect(existingTodo.priority).toBe('High');
    expect(existingTodo.eisenhowerQuadrant).toBe('Q1');
    expect(existingTodo.eisenhowerY).toBeLessThanOrEqual(25);
    expect(global.saveTodosManifest).toHaveBeenCalledTimes(1);
  });

  it('creates new todo if suggestion does not match any existing open todo', async () => {
    const existingTodo = {
      id: 'todo-existing-1',
      title: 'Review Q3 Security Audit',
      priority: 'Low'
    };
    global.todosManifest = [existingTodo];
    global.saveTodosManifest = vi.fn().mockResolvedValue(true);
    global.refreshTodoViews = vi.fn();
    global.toast = vi.fn();

    DailyReviewController.currentSuggestions = [
      {
        title: 'Completely Brand New Task',
        duration: 30,
        priority: 'Medium'
      }
    ];

    await act(async () => {
      await DailyReviewController.createTodoFromSuggestion(0);
    });

    expect(global.todosManifest.length).toBe(2);
    expect(global.todosManifest[1].title).toBe('Completely Brand New Task');
    expect(global.saveTodosManifest).toHaveBeenCalledTimes(1);
  });

  it('planTimeFromSuggestion creates planned event, renders clickable React chip, and clicking chip opens modal', async () => {
    global.plannerEvents = [];
    global.savePlanner = vi.fn().mockResolvedValue(true);
    global.renderPlanner = vi.fn();
    global.openPlanEventModal = vi.fn();
    global.toast = vi.fn();

    DailyReviewController.currentSuggestions = [
      {
        title: 'Plan Strategy Session',
        duration: 30,
        priority: 'High'
      }
    ];

    await act(async () => {
      await DailyReviewController.planTimeFromSuggestion(0);
    });

    const item = DailyReviewController.currentSuggestions[0];
    expect(typeof item.eventId).toBe('string');
    expect(item.eventId.startsWith('evt-')).toBe(true);
    expect(global.plannerEvents.length).toBe(1);
    expect(global.plannerEvents[0].id).toBe(item.eventId);
    expect(global.savePlanner).toHaveBeenCalledTimes(1);

    const actionsRow = document.getElementById('btn-dr-ai-actions-0');
    const chip = actionsRow.querySelector('[role="button"]');
    expect(chip).not.toBeNull();
    expect(chip.textContent).toContain('Plan Strategy Session');

    chip.click();
    expect(global.openPlanEventModal).toHaveBeenCalledWith(expect.objectContaining({ id: item.eventId }));
  });

  it('createTodoFromSuggestion renders clickable React chip that opens todo overlay on single click', async () => {
    global.todosManifest = [];
    global.saveTodosManifest = vi.fn().mockResolvedValue(true);
    global.refreshTodoViews = vi.fn();
    global.openTodoOverlay = vi.fn();
    global.toast = vi.fn();

    DailyReviewController.currentSuggestions = [
      {
        title: 'Call Supplier',
        duration: 15,
        priority: 'Medium'
      }
    ];

    await act(async () => {
      await DailyReviewController.createTodoFromSuggestion(0);
    });

    const actionsRow = document.getElementById('btn-dr-ai-actions-0');
    const chip = actionsRow.querySelector('[role="button"]');
    expect(chip).not.toBeNull();
    expect(chip.textContent).toContain('Call Supplier');

    chip.click();
    expect(global.openTodoOverlay).toHaveBeenCalledWith(DailyReviewController.currentSuggestions[0].todoId);
  });

  it('updateStep5SyncBanner updates React nextBtn label and tooltip while syncing and when synced', () => {
    act(() => {
      window.__secretaryDailyReviewBridge.setStep(5);
    });
    DailyReviewController.currentStep = 5;
    const nextBtn = document.getElementById('btn-dr-next');

    DailyReviewController.workstreamUpdateStatuses = [
      { workstream: 'Project Apollo', updates: 'Update 1', status: 'syncing' }
    ];
    act(() => {
      DailyReviewController.updateStep5SyncBanner();
    });

    expect(nextBtn.querySelector('.spinner')).not.toBeNull();
    expect(nextBtn.textContent).toContain('Updating folders...');
    expect(nextBtn.title).toBe('Topic folders are updating in the background. Click to finalize and close the day.');

    DailyReviewController.workstreamUpdateStatuses = [
      { workstream: 'Project Apollo', updates: 'Update 1', status: 'synced' }
    ];
    act(() => {
      DailyReviewController.updateStep5SyncBanner({ complete: true });
    });

    expect(nextBtn.textContent).toBe('✓ Close Day');
    expect(nextBtn.title).toBe('Save daily summary and close day');
  });

  it('navigateStep(1) in Step 5 waits for background workstream sync, displays waiting state, and commits', async () => {
    act(() => {
      window.__secretaryDailyReviewBridge.setStep(5);
    });
    const nextBtn = document.getElementById('btn-dr-next');
    const prevBtn = document.getElementById('btn-dr-prev');

    DailyReviewController.currentStep = 5;
    DailyReviewController.isClosingDay = false;
    DailyReviewController.saveAISummaryNote = vi.fn().mockResolvedValue(true);
    DailyReviewController.commitFinal = vi.fn().mockResolvedValue(true);

    let resolveSync;
    DailyReviewController.workstreamSyncPromise = new Promise(resolve => {
      resolveSync = resolve;
    });
    DailyReviewController.workstreamUpdateStatuses = [
      { workstream: 'Dossier Marketing', updates: 'Some notes', status: 'syncing' }
    ];

    let navPromise;
    act(() => {
      navPromise = DailyReviewController.navigateStep(1);
    });

    expect(nextBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.textContent).toContain('Finalizing workstreams...');

    await act(async () => {
      resolveSync();
      await navPromise;
    });

    expect(DailyReviewController.saveAISummaryNote).toHaveBeenCalledTimes(1);
    expect(DailyReviewController.commitFinal).toHaveBeenCalledTimes(1);
  });

  it('toggleSuggestWorkstreams updates settings, React checkboxes, and suggested workstreams section visibility', () => {
    const prefsCb = document.createElement('input');
    prefsCb.type = 'checkbox';
    prefsCb.id = 'prefs-ai-suggest-workstreams';
    prefsCb.checked = true;
    document.body.appendChild(prefsCb);

    global.settings = { ai: { suggestWorkstreams: true } };
    DailyReviewController.suggestedWorkstreams = [
      { topic_name: 'Platform Security', scope: 'Auth hardening' }
    ];
    DailyReviewController.currentSuggestions = [
      { title: 'Review IAM policies', duration: 30, priority: 'Medium' }
    ];
    act(() => {
      DailyReviewController.renderAISuggestionsList();
    });

    act(() => {
      DailyReviewController.toggleSuggestWorkstreams(false);
    });

    expect(global.settings.ai.suggestWorkstreams).toBe(false);
    expect(prefsCb.checked).toBe(false);
    expect(document.getElementById('dr-toggle-suggest-ws').checked).toBe(false);
    expect(document.getElementById('dr-ai-regen-suggest-workstreams').checked).toBe(false);
    expect(document.querySelector('.dr-suggested-workstreams-section').style.display).toBe('none');

    act(() => {
      DailyReviewController.toggleSuggestWorkstreams(true);
    });

    expect(global.settings.ai.suggestWorkstreams).toBe(true);
    expect(prefsCb.checked).toBe(true);
    expect(document.getElementById('dr-toggle-suggest-ws').checked).toBe(true);
    expect(document.getElementById('dr-ai-regen-suggest-workstreams').checked).toBe(true);
    expect(document.querySelector('.dr-suggested-workstreams-section').style.display).toBe('flex');
  });

  it('openCreateWorkstreamFromSuggestion passes onCreated callback to openCreateWorkstreamModal', () => {
    global.openCreateWorkstreamModal = vi.fn();
    DailyReviewController.suggestedWorkstreams = [
      {
        topic_name: 'Quantum Engine',
        scope: 'Quantum computing engine development',
        tags: { group: 'Tech', major: 'R&D', topic: 'Quantum' }
      }
    ];

    DailyReviewController.openCreateWorkstreamFromSuggestion(0);

    expect(global.openCreateWorkstreamModal).toHaveBeenCalledWith(expect.objectContaining({
      topicName: 'Quantum Engine',
      scope: 'Quantum computing engine development',
      tags: { group: 'Tech', major: 'R&D', topic: 'Quantum' },
      onCreated: expect.any(Function)
    }));
  });

  it('onWorkstreamCreatedFromSuggestion updates React card to confirmation chip, refreshes tab, and appends summary', () => {
    const summaryEl = document.getElementById('dr-ai-summary-content');
    summaryEl.innerHTML = '<h3>Pending/New Topics to Tackle</h3><ul></ul>';

    DailyReviewController.suggestedWorkstreams = [
      {
        topic_name: 'Quantum Engine',
        scope: 'Quantum computing engine development'
      }
    ];
    DailyReviewController.workstreamUpdateStatuses = [];

    act(() => {
      DailyReviewController.renderAISuggestionsList();
    });

    const dossierSpy = vi.spyOn(DailyReviewController, 'openWorkstreamDossier').mockImplementation(() => {});
    const todoSpy = vi.spyOn(DailyReviewController, 'createTodoForWorkstream').mockResolvedValue();
    const planSpy = vi.spyOn(DailyReviewController, 'planEventForWorkstream').mockResolvedValue();

    act(() => {
      DailyReviewController.onWorkstreamCreatedFromSuggestion(0, 'Quantum Engine');
    });

    expect(DailyReviewController.suggestedWorkstreams[0].created).toBe(true);
    expect(DailyReviewController.suggestedWorkstreams[0].createdName).toBe('Quantum Engine');

    const card = document.getElementById('dr-suggested-ws-0');
    expect(card.textContent).toContain('Quantum Engine');
    expect(card.textContent).toContain('Workstream Created');

    const clickableTitle = card.querySelector('[title="Click to open this workstream dossier"]');
    expect(clickableTitle).not.toBeNull();
    clickableTitle.click();
    expect(dossierSpy).toHaveBeenCalledWith('Quantum Engine');

    const buttons = card.querySelectorAll('button');
    expect(buttons.length).toBe(2);
    buttons[0].click();
    expect(todoSpy).toHaveBeenCalledWith('Quantum Engine');
    buttons[1].click();
    expect(planSpy).toHaveBeenCalledWith('Quantum Engine');

    expect(DailyReviewController.workstreamUpdateStatuses.length).toBe(1);
    expect(DailyReviewController.workstreamUpdateStatuses[0].workstream).toBe('Quantum Engine');
    expect(document.getElementById('dr-step5-ws-count').textContent).toBe('1');
    expect(summaryEl.innerHTML).toContain('Quantum Engine');
  });

  it('createTodoForWorkstream creates a task and opens overlay', async () => {
    global.todosManifest = [];
    global.saveTodosManifest = vi.fn().mockResolvedValue(true);
    global.refreshTodoViews = vi.fn();
    global.openTodoOverlay = vi.fn();
    global.toast = vi.fn();

    await DailyReviewController.createTodoForWorkstream('Project Genesis');

    expect(global.todosManifest.length).toBe(1);
    expect(global.todosManifest[0].title).toBe('Project Genesis: Follow-up');
    expect(global.todosManifest[0].context).toBe('Workstream: Project Genesis');
    expect(global.saveTodosManifest).toHaveBeenCalledTimes(1);
    expect(global.refreshTodoViews).toHaveBeenCalledTimes(1);
    expect(global.openTodoOverlay).toHaveBeenCalledWith(global.todosManifest[0].id);
  });
});
