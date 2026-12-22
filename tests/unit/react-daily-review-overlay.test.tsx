import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { DailyReviewOverlay } from '../../src/components/daily-review/DailyReviewOverlay';
import { resetDailyReviewStore } from '../../src/store/dailyReviewStore';
import '../helpers/install-secretary-ui.js';

/**
 * Unit Tests: React DailyReviewOverlay
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals the full Daily Review wizard shell into `#daily-review-overlay` with `data-react-daily-review="true"` on `#dr-shell`.
 *    - Mounts `<DailyReviewFooter inline />` inside `#dr-footer-bar` and registers `window.__secretaryDailyReviewBridge`.
 *    - Keeps imperative list/editor containers strictly childless (`#stash-routing-grid`, `#dr-planner-qa-content`, `#dr-notes-to-review-list`, `#dr-note-review-editor-container`, `#dr-step5-editor-container`, `#dr-ai-suggestions-list`) and initializes hidden panels with `display: none`.
 *    - Wires shared `<FormatToolbar id="dr-integrated-format-toolbar">` and controller actions cleanly.
 * 2. Regression Target:
 *    - Fails if any step container, toolbar format dispatch, footer bridge, childless slot, or localized tooltip regresses.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the overlay shell and integrated toolbar/tabs; `react-daily-review-footer.test.tsx` tests step/footer bridge transitions in detail.
 * 4. Production Code Footprint:
 *    - Zero test-only helpers or flags; cleans up DOM, store, and `window` bindings in `afterEach`.
 */
describe('React DailyReviewOverlay', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="daily-review-overlay" id="daily-review-overlay"></div>';
    resetDailyReviewStore();
    window.t = (key: string, varsOrFallback?: Record<string, string | number> | string) => {
      if (typeof varsOrFallback === 'object' && varsOrFallback && 'current' in varsOrFallback) {
        return `Step ${varsOrFallback.current} of ${varsOrFallback.total}`;
      }
      return `tr:${key}`;
    };
  });

  afterEach(() => {
    cleanup();
    resetDailyReviewStore();
    delete window.__secretaryDailyReviewBridge;
    delete window.DailyReviewController;
    delete window.startDailyReviewForSelectedDate;
    delete window.confirmQuitDailyReview;
    delete window.switchStep5Tab;
    delete window.t;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('portals wizard shell, inline footer bridge, and empty imperative containers', () => {
    render(<DailyReviewOverlay />);

    const shell = document.getElementById('dr-shell');
    expect(shell?.getAttribute('data-react-daily-review')).toBe('true');
    expect(window.__secretaryDailyReviewBridge).toBeDefined();

    expect(document.getElementById('dr-footer-bar')?.querySelector('[data-react-dr-footer="true"]')).not.toBeNull();
    expect(document.getElementById('dr-step-date-select')?.classList.contains('active')).toBe(true);

    for (const hostId of [
      'stash-routing-grid',
      'dr-planner-qa-content',
      'dr-notes-to-review-list',
      'dr-note-review-editor-container',
      'dr-step5-editor-container',
      'dr-ai-meeting-summaries-list',
      'dr-ai-workstream-updates-list',
      'dr-ai-suggestions-list',
    ]) {
      const host = document.getElementById(hostId);
      expect(host).not.toBeNull();
      expect(host?.children.length).toBe(0);
    }

    for (const hiddenId of [
      'dr-batch-progress-container',
      'dr-integrated-proposal-container',
      'dr-tab-proposal-c',
      'dr-integrated-tags-container',
      'dr-integrated-questions-container',
      'dr-integrated-feedback-drawer',
      'dr-ai-loading',
      'dr-ai-summary-title',
      'dr-ai-summary-content',
      'dr-workstream-sync-banner',
      'dr-step5-tab-list',
      'dr-step5-tab-workstreams',
    ]) {
      expect(document.getElementById(hiddenId)?.style.display).toBe('none');
    }
  });

  it('dispatches header, step, format toolbar, integrated action, and Step 5 tab callbacks', () => {
    const startGuidedTour = vi.fn();
    const startBatchPerfectNotes = vi.fn();
    const cancelBatchPerfectNotes = vi.fn();
    const toggleStep3EditorPane = vi.fn();
    const switchIntegratedTab = vi.fn();
    const switchToRawEditor = vi.fn();
    const formatProposal = vi.fn();
    const applyIntegratedProposal = vi.fn();
    const keepOriginalNote = vi.fn();
    const toggleSuggestWorkstreams = vi.fn();

    window.DailyReviewController = {
      startGuidedTour,
      startBatchPerfectNotes,
      cancelBatchPerfectNotes,
      toggleStep3EditorPane,
      switchIntegratedTab,
      switchToRawEditor,
      formatProposal,
      applyIntegratedProposal,
      keepOriginalNote,
      toggleSuggestWorkstreams,
    };
    window.confirmQuitDailyReview = vi.fn();
    window.startDailyReviewForSelectedDate = vi.fn();
    window.switchStep5Tab = vi.fn();

    render(<DailyReviewOverlay />);

    fireEvent.click(document.getElementById('btn-dr-guide')!);
    expect(startGuidedTour).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-dr-quit')!);
    expect(window.confirmQuitDailyReview).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-dr-start')!);
    expect(window.startDailyReviewForSelectedDate).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-dr-batch-perfect')!);
    expect(startBatchPerfectNotes).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-dr-step3-note-toggle')!);
    expect(toggleStep3EditorPane).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('dr-tab-proposal-b')!);
    expect(switchIntegratedTab).toHaveBeenCalledWith('B');

    fireEvent.click(document.getElementById('btn-dr-switch-raw-editor')!);
    expect(switchToRawEditor).toHaveBeenCalledTimes(1);

    const boldBtn = document.querySelector('#dr-integrated-format-toolbar .fmt-bold')!;
    fireEvent.click(boldBtn);
    expect(formatProposal).toHaveBeenCalledWith('bold');

    fireEvent.click(document.getElementById('btn-dr-integrated-apply')!);
    expect(applyIntegratedProposal).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-dr-integrated-keep-orig')!);
    expect(keepOriginalNote).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('dr-tab-workstream-updates')!);
    expect(window.switchStep5Tab).toHaveBeenCalledWith('workstreams');

    const toggleWs = document.getElementById('dr-toggle-suggest-ws') as HTMLInputElement;
    fireEvent.click(toggleWs);
    expect(toggleSuggestWorkstreams).toHaveBeenCalledWith(false);
  });

  it('assigns distinct localized tooltips across interactive buttons', () => {
    render(<DailyReviewOverlay />);

    for (const id of [
      'btn-dr-guide',
      'btn-dr-quit',
      'btn-dr-start',
      'btn-dr-batch-perfect',
      'btn-dr-switch-raw-editor',
      'btn-dr-integrated-decline',
      'btn-dr-integrated-copy',
      'btn-dr-integrated-keep-orig',
      'btn-dr-integrated-apply',
      'btn-dr-ai-cancel',
      'dr-ws-sync-view-btn',
    ]) {
      const el = document.getElementById(id)!;
      expect(el.title).toBeTruthy();
      expect(el.title).not.toBe(el.textContent?.trim());
    }
  });

  it('opens DailyReviewGuidedTourModal via bridge, steps forward/backward, and closes or finishes', () => {
    const onFinish = vi.fn();
    render(<DailyReviewOverlay />);
    expect(document.getElementById('dr-guided-tour-modal')).toBeNull();

    act(() => {
      window.__secretaryDailyReviewBridge?.openGuidedTour?.(
        [
          { title: 'Step One', text: 'First step text' },
          { title: 'Step Two', text: 'Second step text' },
        ],
        onFinish,
      );
    });

    const modal = document.getElementById('dr-guided-tour-modal')!;
    expect(modal).not.toBeNull();
    expect(modal.getAttribute('data-react-dr-tour')).toBe('true');
    expect(modal.querySelector('.dr-tour-title')?.textContent).toBe('Step One');
    expect(document.getElementById('dr-tour-prev')).toBeNull();

    // Advance to step 2
    fireEvent.click(document.getElementById('dr-tour-next')!);
    expect(modal.querySelector('.dr-tour-title')?.textContent).toBe('Step Two');
    expect(document.getElementById('dr-tour-prev')).not.toBeNull();

    // Go back to step 1
    fireEvent.click(document.getElementById('dr-tour-prev')!);
    expect(modal.querySelector('.dr-tour-title')?.textContent).toBe('Step One');

    // Step forward and finish on final step
    fireEvent.click(document.getElementById('dr-tour-next')!);
    fireEvent.click(document.getElementById('dr-tour-next')!);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(document.getElementById('dr-guided-tour-modal')).toBeNull();

    // Reopen and close via Escape key & close button
    act(() => {
      window.__secretaryDailyReviewBridge?.openGuidedTour?.([
        { title: 'Only Step', text: 'Only text' },
      ]);
    });
    expect(document.getElementById('dr-guided-tour-modal')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('dr-guided-tour-modal')).toBeNull();

    act(() => {
      window.__secretaryDailyReviewBridge?.openGuidedTour?.([
        { title: 'Close Btn Step', text: 'Close text' },
      ]);
    });
    fireEvent.click(document.querySelector('#dr-guided-tour-modal .dr-tour-close')!);
    expect(document.getElementById('dr-guided-tour-modal')).toBeNull();
  });

  it('rewords the review date and Step 5 on a language change without any controller call', () => {
    const listeners = new Set<() => void>();
    const originalBus = window.StateBus;
    const originalLanguage = window.getAppLanguage;
    const originalLocale = window.getAppLocale;
    let lang = 'en';
    window.StateBus = {
      on: (_topic: string, cb: () => void) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      emit: () => listeners.forEach((cb) => cb()),
    } as unknown as typeof window.StateBus;
    window.getAppLanguage = () => lang;
    window.getAppLocale = () => (lang === 'fr' ? 'fr-FR' : 'en-US');
    window.t = (key: string) => `${lang}:${key}`;

    try {
      render(<DailyReviewOverlay />);
      const text = (id: string) => document.getElementById(id)?.textContent;
      expect(text('dr-date-title')).toBe('');

      act(() => {
        window.__secretaryDailyReviewBridge?.syncReviewContext?.({
          aiEnabled: false,
          reviewDateValue: '2026-09-07',
        });
      });
      expect(text('dr-date-title')).toBe('Mon, Sep 7, 2026');
      expect(text('dr-step5-title')).toBe('en:dailyreview.stepManualSummaryTitle');

      lang = 'fr';
      act(() => window.StateBus?.emit?.('i18n:change', { lang }));
      expect(text('dr-date-title')).toBe('lun. 7 sept. 2026');
      expect(text('dr-step5-title')).toBe('fr:dailyreview.stepManualSummaryTitle');
      expect(text('dr-step5-desc')).toBe('fr:dailyreview.stepManualSummaryDesc');
      expect((document.getElementById('dr-ai-summary-title') as HTMLInputElement).placeholder).toBe(
        'fr:dailyreview.noteTitlePlaceholder',
      );

      act(() => {
        window.__secretaryDailyReviewBridge?.syncReviewContext?.({
          aiEnabled: true,
          reviewDateValue: '2026-09-07',
        });
      });
      expect(text('dr-step5-title')).toBe('fr:dailyreview.stepAITitle');
    } finally {
      cleanup();
      window.StateBus = originalBus;
      window.getAppLanguage = originalLanguage;
      window.getAppLocale = originalLocale;
    }
  });

  it('renders Step 5 meeting summaries and workstream updates via bridge and delegates card actions', () => {
    const openStandaloneNoteReader = vi.fn();
    const insertNoteIntoSummary = vi.fn();
    const openWorkstreamDossier = vi.fn();
    window.DailyReviewController = {
      openStandaloneNoteReader,
      insertNoteIntoSummary,
      openWorkstreamDossier,
    };

    render(<DailyReviewOverlay />);

    // Empty state for both lists
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep5MeetingSummaries?.([]);
      window.__secretaryDailyReviewBridge?.syncStep5WorkstreamUpdates?.([]);
    });

    const summariesList = document.getElementById('dr-ai-meeting-summaries-list')!;
    const wsList = document.getElementById('dr-ai-workstream-updates-list')!;
    expect(document.getElementById('dr-step5-notes-count')?.textContent).toBe('0');
    expect(document.getElementById('dr-step5-ws-count')?.textContent).toBe('0');
    expect(summariesList.textContent).toContain('tr:dailyreview.noNotesReviewedToday');
    expect(wsList.textContent).toContain('tr:dailyreview.noWorkstreamUpdates');

    // Populated state
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep5MeetingSummaries?.([
        {
          path: 'notes/standup.html',
          title: 'Daily Standup',
          group: 'Engineering',
          summaryHtml: '<p>Aligned on Q4 goals</p>',
        },
        {
          path: 'notes/1on1.html',
          title: '1:1 Sync',
          summaryHtml: '',
        },
      ]);
      window.__secretaryDailyReviewBridge?.syncStep5WorkstreamUpdates?.([
        {
          workstream: 'Platform Migration',
          updates: 'Completed chat & modal migration',
          status: 'synced',
          isUntaggedSource: true,
        },
        {
          workstream: 'Mobile App',
          updates: 'Pending sync',
          status: 'syncing',
        },
      ]);
    });

    expect(document.getElementById('dr-step5-notes-count')?.textContent).toBe('2');
    expect(document.getElementById('dr-step5-ws-count')?.textContent).toBe('2');

    const summaryCards = summariesList.querySelectorAll('.dr-meeting-summary-card');
    expect(summaryCards.length).toBe(2);
    expect(summaryCards[0].querySelector('.dr-card-group-tag')?.textContent).toBe('Engineering');
    expect(summaryCards[0].querySelector('.dr-card-body')?.innerHTML).toBe(
      '<p>Aligned on Q4 goals</p>',
    );
    expect(summaryCards[1].querySelector('.dr-card-body')?.textContent).toContain(
      'tr:dailyreview.noSummaryAvailable',
    );

    fireEvent.click(summaryCards[0].querySelector('.dr-open-note-btn')!);
    expect(openStandaloneNoteReader).toHaveBeenCalledWith('notes/standup.html');

    fireEvent.click(summaryCards[0].querySelector('.dr-insert-note-btn')!);
    expect(insertNoteIntoSummary).toHaveBeenCalledWith('notes/standup.html');

    const wsCards = wsList.querySelectorAll('.retro-item-card');
    expect(wsCards.length).toBe(2);
    expect(wsCards[0].textContent).toContain('Platform Migration');
    expect(wsCards[0].textContent).toContain('tr:dailyreview.workstreamExtractedFromUntagged');
    expect(wsCards[0].textContent).toContain('tr:dailyreview.workstreamAgentSynced');
    expect(wsCards[1].textContent).toContain('tr:dailyreview.workstreamAgentSyncing');

    fireEvent.click(wsCards[0].querySelector('button.btn-secondary')!);
    expect(openWorkstreamDossier).toHaveBeenCalledWith('Platform Migration');
  });

  it('renders Step 1 stash routing grid and Step 5 AI suggestions via bridge and delegates card actions', () => {
    const routeStashToTodo = vi.fn();
    const routeStashToNote = vi.fn();
    const routeStashToBloc = vi.fn();
    const discardStashItem = vi.fn();
    const openCreateWorkstreamFromSuggestion = vi.fn();
    const createTodoForWorkstream = vi.fn();
    const planEventForWorkstream = vi.fn();
    const createTodoFromSuggestion = vi.fn();
    const planTimeFromSuggestion = vi.fn();
    const openPlanEventFromSuggestion = vi.fn();
    const openTodoOverlay = vi.fn();
    const openWorkstreamDossier = vi.fn();

    window.openTodoOverlay = openTodoOverlay;
    window.DailyReviewController = {
      routeStashToTodo,
      routeStashToNote,
      routeStashToBloc,
      discardStashItem,
      openCreateWorkstreamFromSuggestion,
      createTodoForWorkstream,
      planEventForWorkstream,
      createTodoFromSuggestion,
      planTimeFromSuggestion,
      openPlanEventFromSuggestion,
      openWorkstreamDossier,
    };

    render(<DailyReviewOverlay />);

    // Step 1 Stash routing cards
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep1StashItems?.([
        { id: 'st-1', text: 'Follow up with design team' },
      ]);
    });
    const grid = document.getElementById('stash-routing-grid')!;
    const stashCard = grid.querySelector('.stash-routing-card')!;
    expect(stashCard).not.toBeNull();
    expect(stashCard.querySelector('.stash-routing-text')?.textContent).toBe(
      'Follow up with design team',
    );
    const stashBtns = Array.from(
      stashCard.querySelectorAll('.stash-routing-actions button'),
    ) as HTMLButtonElement[];
    expect(stashBtns.length).toBe(4);
    stashBtns.forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });
    fireEvent.click(stashBtns[0]);
    expect(routeStashToTodo).toHaveBeenCalledWith('st-1', 'Follow up with design team');
    fireEvent.click(stashBtns[1]);
    expect(routeStashToNote).toHaveBeenCalledWith('st-1', 'Follow up with design team');
    fireEvent.click(stashBtns[2]);
    expect(routeStashToBloc).toHaveBeenCalledWith('st-1', 'Follow up with design team');
    fireEvent.click(stashBtns[3]);
    expect(discardStashItem).toHaveBeenCalledWith('st-1');

    // Step 5 regenerate prompt
    const sugList = document.getElementById('dr-ai-suggestions-list')!;
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep5Suggestions?.({
        mode: 'regenerate-prompt',
        showWorkstreams: false,
        suggestedWorkstreams: [],
        suggestions: [],
      });
    });
    expect(sugList.textContent).toContain('tr:dailyreview.regeneratePrompt');

    // Step 5 suggested workstreams (pending + created) and suggestion cards (action buttons + chips)
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep5Suggestions?.({
        mode: 'list',
        showWorkstreams: true,
        suggestedWorkstreams: [
          {
            topicName: 'API Hardening',
            reason: 'Multiple security notes this week',
            scope: 'Auth and rate limits',
            tagDisplay: 'Platform / Security',
            created: false,
          },
          {
            topicName: 'Mobile Sync',
            createdName: 'Mobile Sync v2',
            scope: 'Offline queue',
            created: true,
          },
        ],
        suggestions: [
          {
            title: 'Write threat model',
            duration: 45,
            priority: 'High',
            isUpdate: true,
            dependsOn: 'todo-0',
            reason: 'Blocking release',
          },
          {
            title: 'Send recap mail',
            duration: 15,
            priority: 'Low',
            actionState: {
              kind: 'todo-created',
              label: '✓ Created',
              displayText: 'Send recap mail',
              todoId: 'todo-99',
            },
          },
          {
            title: 'Architecture review',
            duration: 60,
            priority: 'Medium',
            actionState: {
              kind: 'planned',
              label: '✓ Created',
              displayText: '14:00–15:00: Architecture review',
              eventId: 'ev-88',
              todoId: 'todo-88',
            },
          },
        ],
      });
    });

    fireEvent.click(document.getElementById('btn-dr-create-ws-0')!);
    expect(openCreateWorkstreamFromSuggestion).toHaveBeenCalledWith(0);

    const createdWsCard = document.getElementById('dr-suggested-ws-1')!;
    const wsActionBtns = createdWsCard.querySelectorAll('button.btn-secondary');
    fireEvent.click(wsActionBtns[0]);
    expect(createTodoForWorkstream).toHaveBeenCalledWith('Mobile Sync v2');
    fireEvent.click(wsActionBtns[1]);
    expect(planEventForWorkstream).toHaveBeenCalledWith('Mobile Sync v2');

    fireEvent.click(document.getElementById('btn-dr-ai-todo-0')!);
    expect(createTodoFromSuggestion).toHaveBeenCalledWith(0);
    fireEvent.click(document.getElementById('btn-dr-ai-plan-0')!);
    expect(planTimeFromSuggestion).toHaveBeenCalledWith(0);

    // Click created task chip and planned event chip
    fireEvent.click(document.querySelector('#btn-dr-ai-actions-1 [role="button"]')!);
    expect(openTodoOverlay).toHaveBeenCalledWith('todo-99');
    fireEvent.click(document.querySelector('#btn-dr-ai-actions-2 [role="button"]')!);
    expect(openPlanEventFromSuggestion).toHaveBeenCalledWith('ev-88', 'todo-88', 2);
  });

  it('renders Step 3 notes list, unassociated blocks, and integrated questions/actions via bridge', () => {
    const selectNoteForReview = vi.fn();
    const toggleNoteReviewed = vi.fn();
    const openBlockAssociationModal = vi.fn();
    const toggleBlockIgnored = vi.fn();
    const associateNoteToBlock = vi.fn();
    const openAssociatedBlockNote = vi.fn();

    window.DailyReviewController = {
      selectNoteForReview,
      toggleNoteReviewed,
      openBlockAssociationModal,
      toggleBlockIgnored,
      associateNoteToBlock,
      openAssociatedBlockNote,
    };

    render(<DailyReviewOverlay />);

    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep3NotesList?.({
        emptyAll: false,
        emptyNotesMessage: false,
        notes: [
          {
            path: 'notes/a.html',
            displayTitle: 'Architecture Sync',
            active: true,
            reviewed: false,
            finalizing: false,
            hasSummary: true,
            isOpenInWindow: true,
            proposalStatus: 'ready',
          },
          {
            path: 'notes/b.html',
            displayTitle: 'Retrospective',
            active: false,
            reviewed: true,
            finalizing: false,
            hasSummary: false,
            isOpenInWindow: false,
            proposalStatus: 'processing',
          },
        ],
        unassociatedEvents: [
          {
            id: 'ev-unlinked',
            title: 'Client Call',
            timeRange: '10:00 - 11:00',
            context: 'Roadmap check-in',
            isAssociated: false,
            isIgnored: false,
            linkedNoteTitle: '',
          },
          {
            id: 'ev-ignored',
            title: 'Lunch',
            timeRange: '12:00 - 13:00',
            context: '',
            isAssociated: false,
            isIgnored: true,
            linkedNoteTitle: '',
          },
        ],
      });
    });

    const listEl = document.getElementById('dr-notes-to-review-list')!;
    const noteBtns = listEl.querySelectorAll('.dr-note-item-btn');
    expect(noteBtns.length).toBe(2);
    expect(noteBtns[0].classList.contains('active')).toBe(true);
    expect(noteBtns[0].classList.contains('has-open-window')).toBe(true);
    expect(noteBtns[0].querySelector('.dr-batch-badge')?.classList.contains('status-ready')).toBe(
      true,
    );
    expect(noteBtns[1].classList.contains('reviewed')).toBe(true);

    // Click note selection vs checkbox toggle (which stops propagation)
    fireEvent.click(noteBtns[1]);
    expect(selectNoteForReview).toHaveBeenCalledWith('notes/b.html');

    fireEvent.click(noteBtns[0].querySelector('.dr-note-checkbox-indicator')!);
    expect(toggleNoteReviewed).toHaveBeenCalledWith('notes/a.html', true);
    expect(selectNoteForReview).toHaveBeenCalledTimes(1);

    // Unassociated block card buttons
    const blockCards = listEl.querySelectorAll('.dr-unassociated-block-card');
    expect(blockCards.length).toBe(2);
    fireEvent.click(blockCards[0].querySelector('button.btn-primary')!);
    expect(openBlockAssociationModal).toHaveBeenCalledWith('ev-unlinked');
    fireEvent.click(blockCards[0].querySelector('.btn-dr-direct-ignore')!);
    expect(toggleBlockIgnored).toHaveBeenCalledWith('ev-unlinked');
    fireEvent.click(blockCards[1].querySelector('button.btn-secondary')!);
    expect(toggleBlockIgnored).toHaveBeenCalledWith('ev-ignored');

    // Integrated questions & actions subpanels
    act(() => {
      window.__secretaryDailyReviewBridge?.syncStep3IntegratedQuestions?.([
        { question: 'Target launch quarter?', context: 'Mentioned Q4' },
      ]);
      window.__secretaryDailyReviewBridge?.syncStep3IntegratedActions?.({
        tabKey: 'A',
        decisions: [{ text: 'Adopt React store pattern' }],
        todos: [{ title: 'Benchmark render pass' }],
      });
    });

    const qContainer = document.getElementById('dr-integrated-questions-container')!;
    expect(qContainer.style.display).toBe('block');
    expect(qContainer.textContent).toContain('Target launch quarter?');
    expect(qContainer.textContent).toContain('Mentioned Q4');

    const aContainer = document.getElementById('dr-integrated-actions-container')!;
    expect(aContainer.style.display).toBe('block');
    expect((document.getElementById('dr-int-dec-A-0') as HTMLInputElement).checked).toBe(true);
    expect((document.getElementById('dr-int-dec-input-A-0') as HTMLInputElement).value).toBe(
      'Adopt React store pattern',
    );
    expect((document.getElementById('dr-int-todo-title-A-0') as HTMLInputElement).value).toBe(
      'Benchmark render pass',
    );
  });
});
