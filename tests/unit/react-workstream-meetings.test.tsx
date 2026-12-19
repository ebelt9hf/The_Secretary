import React, { act } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { WorkstreamMeetings } from '../../src/components/collab/WorkstreamMeetings';
import type { WorkstreamMeetingItem, WorkstreamMeetingsState } from '../../src/types/secretary';

const meeting: WorkstreamMeetingItem = {
  key: 'evt-1',
  title: 'Weekly sync',
  date: '2026-12-22',
  startTime: '10:00',
  endTime: '11:00',
  summary: 'Agenda',
  status: 'prepNeeded',
  collaborators: ['Ana'],
  linkedNotes: [{ path: 'notes/a.html', title: 'Kickoff' }],
  rawEvent: { id: 'evt-1' },
};

function makeState(overrides: Partial<WorkstreamMeetingsState> = {}): WorkstreamMeetingsState {
  return {
    topicName: 'Phoenix',
    participants: ['Ana'],
    meetingCount: 1,
    weekGroups: [{ key: '2026-W52', label: 'W52', meetings: [meeting] }],
    suggestions: null,
    requestSuggestions: vi.fn(async () => []),
    onRemoveSuggestion: vi.fn(),
    onApplyContext: vi.fn(async () => true),
    onSchedule: vi.fn(),
    onOpenMeeting: vi.fn(),
    onSyncMeeting: vi.fn(),
    onPrepareMeeting: vi.fn(),
    onOpenNote: vi.fn(),
    onOpenPlanner: vi.fn(),
    ...overrides,
  };
}

function mount(state: WorkstreamMeetingsState) {
  const view = render(<WorkstreamMeetings load={() => state} />);
  const titles = () =>
    Array.from(view.container.querySelectorAll('.workstream-suggested-card')).map(
      (card) => card.querySelector('span')?.textContent?.trim(),
    );
  return { ...view, titles };
}

describe('WorkstreamMeetings', () => {
  afterEach(cleanup);

  it('shows progress during a review, then its suggestions, or the error', async () => {
    let finish!: (list: object[]) => void;
    const requestSuggestions = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockRejectedValueOnce(new Error('Model offline'));
    const { container, titles } = mount(makeState({ requestSuggestions }));

    fireEvent.click(container.querySelector('#btn-request-ai-meeting-review')!);
    expect(container.querySelector('.workstream-ai-progressbar-container')).not.toBeNull();
    fireEvent.click(container.querySelector('#btn-refresh-meeting-sug')!);
    expect(requestSuggestions).toHaveBeenCalledTimes(1);

    await act(async () => finish([{ title: 'Budget' }]));
    expect(titles()).toEqual(['Budget']);

    await act(async () => {
      fireEvent.click(container.querySelector('#btn-refresh-meeting-sug')!);
    });
    expect(container.textContent).toContain('Model offline');
  });

  it('dismisses exactly the chosen suggestions, one after another', () => {
    const [a, b, c] = [{ title: 'A' }, { title: 'B' }, { title: 'C' }];
    const state = makeState({ suggestions: [a, b, c] });
    const { container, titles } = mount(state);
    const dismissFirst = () =>
      fireEvent.click(container.querySelector('.btn-dismiss-proposal') as HTMLElement);

    dismissFirst();
    expect(titles()).toEqual(['B', 'C']);
    dismissFirst();
    expect(titles()).toEqual(['C']);
    expect(vi.mocked(state.onRemoveSuggestion).mock.calls).toEqual([[a], [b]]);
  });

  it('keeps a suggestion until it is really booked', () => {
    const suggestion = { title: 'Budget' };
    const state = makeState({ suggestions: [suggestion] });
    const { container, titles, rerender } = mount(state);

    fireEvent.click(container.querySelector('.btn-book-suggested')!);
    expect(state.onSchedule).toHaveBeenCalledWith(suggestion);
    expect(titles()).toEqual(['Budget']);

    const booked = makeState();
    rerender(<WorkstreamMeetings load={() => booked} />);
    expect(titles()).toEqual([]);
    expect(container.querySelector('#btn-request-ai-meeting-review')).toBeNull();
  });

  it('keeps a context suggestion when its meeting no longer exists', async () => {
    const suggestion = { title: 'Enrich', proposalType: 'enrich_existing' };
    const onApplyContext = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { container, titles } = mount(makeState({ suggestions: [suggestion], onApplyContext }));
    const apply = () =>
      act(async () => {
        fireEvent.click(container.querySelector('.btn-apply-context')!);
      });

    await apply();
    expect(titles()).toEqual(['Enrich']);
    await apply();
    expect(titles()).toEqual([]);
  });

  it('opens the meeting from its card but not from its buttons and note links', () => {
    const state = makeState();
    const { container } = mount(state);

    fireEvent.click(container.querySelector('.btn-sync-meeting')!);
    fireEvent.click(container.querySelector('.btn-prep-meeting')!);
    fireEvent.click(container.querySelector('.btn-jump-planner')!);
    fireEvent.click(container.querySelector('.linked-note-pill')!);
    expect(state.onOpenMeeting).not.toHaveBeenCalled();
    expect(state.onSyncMeeting).toHaveBeenCalledWith(meeting);
    expect(state.onPrepareMeeting).toHaveBeenCalledWith(meeting);
    expect(state.onOpenPlanner).toHaveBeenCalledTimes(1);
    expect(state.onOpenNote).toHaveBeenCalledWith('notes/a.html');

    fireEvent.click(container.querySelector('.workstream-meeting-card')!);
    expect(state.onOpenMeeting).toHaveBeenCalledWith(meeting);
  });
});
