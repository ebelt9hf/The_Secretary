import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import '../helpers/install-secretary-ui.js';
import { readScriptWithCompanions } from '../helpers/load-globals.js';
import { NoteEditorBanners } from '../../src/components/note-editor/NoteEditorBanners';
import { RefactorModals } from '../../src/components/modals/RefactorModals';
import { resetRefactorModalStore } from '../../src/store/refactorModalStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `RefactorModals` registers `window.__secretaryRefactorModalBridge` on mount and deletes it
 *      on unmount, starts with empty/hidden subpanels (`#refactor-topic-memory-badge`,
 *      `#refactor-topic-split-container`, `#refactor-tags-container`, `#refactor-questions-list`,
 *      `#refactor-scratchpad-content`), and renders clarification questions (`Ctrl+Enter` submits),
 *      topic memory badges, topic split callouts, workstream/tag recommendation banners with accept
 *      state toggling, and scratchpad logs/buffer with copy delegation.
 * 2. Regression Target:
 *    - Fails if bridge mount/cleanup breaks, initial hidden/empty state leaks visible elements,
 *      question inputs drop `id`/`name`/`data-question-id` or `Ctrl+Enter` submit wiring, topic split
 *      or tag accept buttons stop delegating, or scratchpad buffer copy action fails.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated unit suite for `RefactorModals` dynamic subpanels and `refactorModalStore`
 *      (`react-workspace-modals.test.tsx` tests only initial modal shell bounds and ref persistence).
 * 4. Production Code Footprint:
 *    - Uses `resetRefactorModalStore()` in `beforeEach`/`afterEach`; zero test-only code paths in
 *      production modules.
 */

describe('RefactorModals dynamic subpanels & refactorModalStore', () => {
  beforeEach(() => {
    resetRefactorModalStore();
    document.body.innerHTML = `
      <div id="modal-refactor-clarifications" class="modal-backdrop"></div>
      <div id="modal-refactor-proposals" class="modal-backdrop"></div>
    `;
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetRefactorModalStore();
    vi.restoreAllMocks();
    delete window.RefactorModalController;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('registers __secretaryRefactorModalBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<RefactorModals />);
    expect(window.__secretaryRefactorModalBridge).toBeDefined();
    expect(typeof window.__secretaryRefactorModalBridge?.syncClarificationQuestions).toBe(
      'function',
    );
    expect(typeof window.__secretaryRefactorModalBridge?.syncTopicMemoryNames).toBe('function');
    expect(typeof window.__secretaryRefactorModalBridge?.syncTopicSplits).toBe('function');
    expect(typeof window.__secretaryRefactorModalBridge?.syncTagsBanner).toBe('function');
    expect(typeof window.__secretaryRefactorModalBridge?.setTagsAccepted).toBe('function');
    expect(typeof window.__secretaryRefactorModalBridge?.syncScratchpad).toBe('function');

    unmount();
    expect(window.__secretaryRefactorModalBridge).toBeUndefined();
  });

  it('renders clarification questions, delegates Ctrl+Enter submit, and updates proposals subpanels', () => {
    const submitClarifications = vi.fn();
    const confirmCreateTopicSplit = vi.fn();
    const toggleAcceptTags = vi.fn();
    const copyScratchpadBuffer = vi.fn();

    window.RefactorModalController = {
      submitClarifications,
      confirmCreateTopicSplit,
      toggleAcceptTags,
      copyScratchpadBuffer,
    };

    render(<RefactorModals />);

    // Initial hidden/empty subpanels
    expect(document.getElementById('refactor-topic-memory-badge')?.style.display).toBe('none');
    expect(document.getElementById('refactor-topic-split-container')?.style.display).toBe('none');
    expect(document.getElementById('refactor-tags-container')?.style.display).toBe('none');
    expect(document.getElementById('refactor-questions-list')?.children.length).toBe(0);
    expect(document.getElementById('refactor-scratchpad-content')?.children.length).toBe(0);

    // Sync clarification questions
    act(() => {
      window.__secretaryRefactorModalBridge?.syncClarificationQuestions([
        { id: 'q_scope', question: 'Confirm launch scope?', context: 'Mentioned v4' },
      ]);
    });

    const qInput = document.getElementById('refactor-question-input-q_scope') as HTMLInputElement;
    expect(qInput).not.toBeNull();
    expect(qInput.name).toBe('refactor-question-input-q_scope');
    expect(qInput.getAttribute('data-question-id')).toBe('q_scope');
    fireEvent.keyDown(qInput, { key: 'Enter', ctrlKey: true });
    expect(submitClarifications).toHaveBeenCalledTimes(1);

    // Sync topic memory badge, topic splits, tags banner, and scratchpad
    act(() => {
      window.__secretaryRefactorModalBridge?.syncTopicMemoryNames('Platform Core');
      window.__secretaryRefactorModalBridge?.syncTopicSplits([
        { topicName: 'Auth Overhaul', reason: 'Large security scope' },
      ]);
      window.__secretaryRefactorModalBridge?.syncTagsBanner({
        currentWorkstreams: ['Legacy'],
        currentGroup: 'Ops',
        currentTopic: 'Infra',
        proposedWorkstreams: ['Platform'],
        proposedGroup: 'Engineering',
        proposedTopic: 'Auth',
        tagChangeReason: 'Better domain alignment',
        accepted: false,
      });
      window.__secretaryRefactorModalBridge?.syncScratchpad({
        thinkingHtml: '<div class="thought-preview">Analyzed context</div>',
        topicMemories: [
          { majorTopic: 'Auth', summary: 'OAuth migration pending', keyFactsText: 'PKCE enabled' },
        ],
        logs: [{ step: 1, title: 'Retrieve Notes', content: 'Loaded 3 notes' }],
        rawScratchpad: 'RAW BUFFER TEXT',
      });
    });

    const badge = document.getElementById('refactor-topic-memory-badge')!;
    expect(badge.style.display).toBe('inline-flex');
    expect(badge.textContent).toContain('Platform Core');

    const splits = document.getElementById('refactor-topic-split-container')!;
    expect(splits.style.display).toBe('block');
    expect(splits.textContent).toContain('Auth Overhaul');
    fireEvent.click(splits.querySelector('button.btn-secondary')!);
    expect(confirmCreateTopicSplit).toHaveBeenCalledWith('Auth Overhaul', '');

    const tags = document.getElementById('refactor-tags-container')!;
    expect(tags.style.display).toBe('block');
    expect(tags.textContent).toContain('Platform');
    expect(tags.textContent).toContain('Better domain alignment');
    const acceptBtn = tags.querySelector('.refactor-accept-tags-btn') as HTMLButtonElement;
    expect(acceptBtn.classList.contains('btn-secondary')).toBe(true);
    fireEvent.click(acceptBtn);
    expect(toggleAcceptTags).toHaveBeenCalledTimes(1);

    act(() => {
      window.__secretaryRefactorModalBridge?.setTagsAccepted(true);
    });
    expect(acceptBtn.classList.contains('btn-primary')).toBe(true);
    expect(acceptBtn.textContent).toContain('Accepted');

    const scratchpad = document.getElementById('refactor-scratchpad-content')!;
    expect(scratchpad.querySelector('.thought-preview')?.textContent).toBe('Analyzed context');
    expect(scratchpad.querySelector('.scratchpad-topic-memory-box')?.textContent).toContain(
      'OAuth migration pending',
    );
    expect(document.getElementById('scratchpad-raw-buffer')?.textContent).toBe('RAW BUFFER TEXT');
    fireEvent.click(scratchpad.querySelector('button.btn')!);
    expect(copyScratchpadBuffer).toHaveBeenCalledTimes(1);
  });

  describe('rendered from SecretaryUI.refactor', () => {
    const state = () => window.SecretaryUI.refactor;
    const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

    beforeEach(() => {
      state().set('progress', null);
      state().set('isProposalsOpen', false);
      state().set('isClarificationsOpen', false);
      state().set('clarificationAnswers', {});
      state().set('activeTab', null);
      state().set('isTabEdited', false);
      state().set('busyAction', null);
      state().set('feedbackText', '');
      state().set('actionsReview', null);
      window.SecretaryUI.noteEditor.set('isReloadBannerVisible', false);
      window.SecretaryUI.noteEditor.set('isConflictBannerVisible', false);
    });

    it('opens the proposals modal and closes it on Escape and on a backdrop click', () => {
      const closeProposalsModal = vi.fn();
      window.RefactorModalController = { closeProposalsModal };
      document.body.innerHTML = '';
      render(<RefactorModals />);
      expect(el('modal-refactor-proposals').classList.contains('active')).toBe(false);

      act(() => state().set('isProposalsOpen', true));
      expect(el('modal-refactor-proposals').classList.contains('active')).toBe(true);
      expect(el('modal-refactor-proposals').style.display).toBe('flex');

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(closeProposalsModal).toHaveBeenCalledTimes(1);
      fireEvent.click(el('modal-refactor-proposals'));
      expect(closeProposalsModal).toHaveBeenCalledTimes(2);
    });

    it('shows the progress in the editor, or in the proposals modal while it is open', () => {
      render(
        <>
          <NoteEditorBanners />
          <RefactorModals />
        </>,
      );
      act(() =>
        state().set('progress', { pct: 45, title: 'Reviewing', status: 'Parsing', thinkingHtml: '<b>Why</b>' }),
      );
      expect(el('note-editor-ai-progress').style.display).toBe('flex');
      expect(el('note-editor-ai-progress-bar').style.width).toBe('45%');
      expect(el('note-editor-ai-progress-pct').textContent).toBe('45%');
      expect(el('note-editor-ai-progress-title').textContent).toBe('Reviewing');
      expect(el('note-editor-ai-progress-status').textContent).toBe('Parsing');
      expect(el('note-editor-ai-progress-thinking').innerHTML).toBe('<b>Why</b>');
      expect(el('refactor-modal-progress-banner').style.display).toBe('none');

      act(() => state().set('isProposalsOpen', true));
      expect(el('note-editor-ai-progress').style.display).toBe('none');
      expect(el('refactor-modal-progress-banner').style.display).toBe('flex');
      expect(el('refactor-modal-progress-text').textContent).toBe('Parsing');
      expect(el('refactor-modal-progress-bar').style.width).toBe('45%');

      act(() => state().set('progress', null));
      expect(el('refactor-modal-progress-banner').style.display).toBe('none');
    });

    it('shows the reload and conflict banners from SecretaryUI.noteEditor', () => {
      render(<NoteEditorBanners />);
      expect(el('overlay-reload-banner').classList.contains('visible')).toBe(false);
      expect(el('overlay-conflict-banner').style.display).toBe('none');
      act(() => {
        window.SecretaryUI.noteEditor.set('isReloadBannerVisible', true);
        window.SecretaryUI.noteEditor.set('isConflictBannerVisible', true);
      });
      expect(el('overlay-reload-banner').classList.contains('visible')).toBe(true);
      expect(el('overlay-conflict-banner').style.display).toBe('flex');
    });

    it('renders the action buttons for the tab, its edits and the running action', () => {
      render(<RefactorModals />);
      act(() => state().set('activeTab', 'original'));
      expect(el('btn-refactor-apply').textContent).toContain('Keep Original');
      expect(el('btn-refactor-reperfect').style.display).toBe('none');
      act(() => state().set('isTabEdited', true));
      expect(el('btn-refactor-apply').textContent).toContain('Apply Original');
      expect(el('btn-refactor-reperfect').style.display).toBe('inline-flex');

      act(() => state().set('busyAction', 'optionC'));
      for (const id of ['btn-generate-option-c', 'btn-refactor-reperfect', 'btn-refactor-decline', 'btn-refactor-apply', 'btn-refactor-copy']) {
        expect(el<HTMLButtonElement>(id).disabled).toBe(true);
      }
      expect(el('btn-generate-option-c').textContent).toContain('Generating Option C...');
    });

    it('keeps typed answers, feedback and reviewed actions in the state', () => {
      const generateOptionC = vi.fn();
      const populateCollaboratorPicker = vi.fn();
      window.RefactorModalController = { generateOptionC };
      window.populateCollaboratorPicker = populateCollaboratorPicker;
      render(<RefactorModals />);
      act(() => {
        window.__secretaryRefactorModalBridge?.syncClarificationQuestions([{ id: 'q1', question: 'Who?' }]);
        state().set('actionsReview', {
          id: 1,
          tabKey: 'A',
          decisions: [{ text: 'Ship', checked: true }],
          todos: [{ title: 'Plan', importance: 'High', urgency: 'Low', owner: 'me', checked: true }],
          colleagues: ['Sarah'],
          notes: [],
        });
      });

      fireEvent.change(el('refactor-question-input-q1'), { target: { value: 'Ann' } });
      expect(state().get('clarificationAnswers')).toEqual({ q1: 'Ann' });

      fireEvent.change(el('refactor-feedback-input'), { target: { value: 'Shorter' } });
      expect(state().get('feedbackText')).toBe('Shorter');
      fireEvent.keyDown(el('refactor-feedback-input'), { key: 'Enter' });
      expect(generateOptionC).toHaveBeenCalledTimes(1);

      expect(populateCollaboratorPicker).toHaveBeenCalledTimes(1);
      fireEvent.click(el('refactor-dec-chk-A-0'));
      fireEvent.change(el('refactor-todo-title-A-0'), { target: { value: 'Plan Q3' } });
      fireEvent.change(el('refactor-todo-urg-A-0'), { target: { value: 'Medium' } });
      expect(state().get('actionsReview')?.decisions[0].checked).toBe(false);
      expect(state().get('actionsReview')?.todos[0]).toMatchObject({ title: 'Plan Q3', urgency: 'Medium' });
      expect(populateCollaboratorPicker).toHaveBeenCalledTimes(1);

      // A new list on the same tab, for example a regenerated Option C, fills its pickers again.
      act(() => state().set('actionsReview', { ...state().get('actionsReview')!, id: 2 }));
      expect(populateCollaboratorPicker).toHaveBeenCalledTimes(2);
      delete window.populateCollaboratorPicker;
    });

    it('submits the clarifications once on Ctrl+Enter in an answer', () => {
      new Function(readScriptWithCompanions('js/app-llm-refactor.js'))(); // sets window.RefactorModalController
      const controller = window.RefactorModalController as unknown as {
        submitClarifications: () => void;
        _bindModalKeys: (kind: string, onCtrlEnter: () => void) => void;
        _unbindModalKeys: () => void;
      };
      const submit = vi.spyOn(controller, 'submitClarifications').mockImplementation(() => {});
      render(<RefactorModals />);
      act(() =>
        window.__secretaryRefactorModalBridge?.syncClarificationQuestions([{ id: 'q1', question: 'Who?' }]),
      );
      controller._bindModalKeys('clarifications', () => controller.submitClarifications());
      fireEvent.keyDown(el('refactor-question-input-q1'), { key: 'Enter', ctrlKey: true });
      expect(submit).toHaveBeenCalledTimes(1);
      controller._unbindModalKeys();
    });
  });
});
