import React, { act } from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { WorkstreamOverview } from '../../src/components/collab/WorkstreamOverview';
import type { WorkstreamOverviewState } from '../../src/types/secretary';

function makeState(overrides: Partial<WorkstreamOverviewState> = {}): WorkstreamOverviewState {
  return {
    topicName: 'Phoenix',
    summary: 'First scope.',
    scratchpad: '',
    keyFacts: [],
    milestones: [],
    openThreads: [],
    tagGroups: [],
    matchesEverything: true,
    looseTags: [],
    synthesis: null,
    onSaveSummary: vi.fn(),
    onEditScratchpad: vi.fn(),
    onAddPoint: vi.fn(),
    onEditPoint: vi.fn(),
    onRemovePoint: vi.fn(),
    onOpenTagGroup: vi.fn(),
    onRemoveTagGroup: vi.fn(),
    onRemoveTag: vi.fn(),
    onSynthesisCompleted: vi.fn(),
    ...overrides,
  };
}

function type(editor: HTMLElement, html: string) {
  editor.innerHTML = html;
  fireEvent.input(editor);
}

describe('WorkstreamOverview', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal(['js/app-utils.js']);
  });

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function mount(state: WorkstreamOverviewState) {
    const view = render(<WorkstreamOverview load={() => state} />);
    const scope = view.container.querySelector('#ws-dossier-summary') as HTMLElement;
    return { ...view, scope };
  }

  it('autosaves the scope once typing pauses, and not again on blur', () => {
    const state = makeState();
    const { scope } = mount(state);

    type(scope, '<b>New</b> sco');
    vi.advanceTimersByTime(500);
    type(scope, '<b>New</b> scope');
    vi.advanceTimersByTime(799);
    expect(state.onSaveSummary).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    fireEvent.blur(scope);

    expect(state.onSaveSummary).toHaveBeenCalledTimes(1);
    expect(state.onSaveSummary).toHaveBeenCalledWith('<b>New</b> scope', 'New scope');
  });

  it('saves pending scope edits when the tab is left before the delay ends', () => {
    const state = makeState();
    const { scope, unmount } = mount(state);
    type(scope, 'Typed just before leaving');
    unmount();
    expect(state.onSaveSummary).toHaveBeenCalledWith(
      'Typed just before leaving',
      'Typed just before leaving',
    );
  });

  it('never overwrites unsaved scope text with a refresh, but applies one when idle', () => {
    const { scope, rerender } = mount(makeState());

    const refreshed = makeState({ summary: 'From AI synthesis.' });
    rerender(<WorkstreamOverview load={() => refreshed} />);
    expect(scope.textContent).toBe('From AI synthesis.');

    type(scope, 'My own words');
    const later = makeState({ summary: 'Another refresh.' });
    rerender(<WorkstreamOverview load={() => later} />);
    expect(scope.textContent).toBe('My own words');
  });

  it('strips scripts from stored scope and scratchpad HTML', () => {
    const unsafe = '<p>Safe</p><img src="x" onerror="alert(1)"><script>alert(2)</script>';
    const { container } = mount(makeState({ summary: unsafe, scratchpad: unsafe }));
    expect(container.textContent).toContain('Safe');
    expect(container.innerHTML).not.toMatch(/onerror|<script/);
  });

  it('follows synthesis progress for its own topic and refreshes on completion', () => {
    const state = makeState();
    const { container, unmount } = mount(state);
    const send = (topicName: string, progress: object) =>
      act(() => {
        window.dispatchEvent(
          new CustomEvent('workstream-synthesis-progress', {
            detail: { topicName, state: progress },
          }),
        );
      });

    send('Apollo', { status: 'running', percent: 80 });
    expect(container.querySelector('#ws-overview-synthesis-banner')).toBeNull();

    send('Phoenix', { status: 'running', percent: 40, label: 'Reading', logs: ['a', 'b'] });
    expect(container.querySelector('#ws-overview-progress-percent')?.textContent).toBe('40%');
    expect(container.querySelectorAll('.ws-console-line')).toHaveLength(2);

    send('Phoenix', { status: 'completed', percent: 100 });
    expect(container.querySelector('#ws-overview-synthesis-banner')).toBeNull();
    expect(state.onSynthesisCompleted).toHaveBeenCalledTimes(1);

    unmount();
    send('Phoenix', { status: 'completed', percent: 100 });
    expect(state.onSynthesisCompleted).toHaveBeenCalledTimes(1);
  });

  it('opens a selection group on click and removes it without opening it', () => {
    const state = makeState({
      matchesEverything: false,
      tagGroups: [{ group: 'Calls', major: '', topic: '', isActiveMatch: false, relation: null }],
    });
    const { container } = mount(state);
    fireEvent.click(container.querySelector('.workstream-selection-remove')!);
    expect(state.onRemoveTagGroup).toHaveBeenCalledWith(0);
    expect(state.onOpenTagGroup).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.workstream-selection-chip')!);
    expect(state.onOpenTagGroup).toHaveBeenCalledWith(0);
  });
});
