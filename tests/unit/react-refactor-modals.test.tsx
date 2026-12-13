import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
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
});
