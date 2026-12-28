import React, { act } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { WorkstreamHeader } from '../../src/components/collab/WorkstreamHeader';
import type { WorkstreamHeaderState } from '../../src/types/secretary';

function makeState(overrides: Partial<WorkstreamHeaderState> = {}): WorkstreamHeaderState {
  return {
    topicName: 'Phoenix <b>2</b>',
    isPinned: false,
    isArchived: false,
    onOpenSynthesis: vi.fn(),
    onTogglePin: vi.fn(),
    onToggleArchive: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
}

describe('WorkstreamHeader', () => {
  afterEach(cleanup);

  it('shows the name as text, the status, and wires every action', () => {
    const state = makeState();
    const { container } = render(<WorkstreamHeader load={() => state} />);

    expect(container.textContent).toContain('Phoenix <b>2</b>');
    expect(container.querySelector('.badge')?.textContent).toBe('Active');

    fireEvent.click(container.querySelector('#btn-generate-ai-ws')!);
    fireEvent.click(container.querySelector('#btn-pin-ws')!);
    fireEvent.click(container.querySelector('#btn-toggle-archive-ws')!);
    fireEvent.click(container.querySelector('#btn-delete-ws')!);
    for (const action of [state.onOpenSynthesis, state.onTogglePin, state.onToggleArchive, state.onDelete]) {
      expect(action).toHaveBeenCalledTimes(1);
    }
  });

  it('keeps the current header while a refresh loads and ignores superseded answers', async () => {
    const pending: Array<(s: WorkstreamHeaderState) => void> = [];
    const loadLater = () => new Promise<WorkstreamHeaderState>((resolve) => pending.push(resolve));

    const { container, rerender } = render(<WorkstreamHeader load={() => makeState()} />);
    rerender(<WorkstreamHeader load={loadLater} />);
    expect(container.querySelector('.badge')?.textContent).toBe('Active');

    rerender(<WorkstreamHeader load={() => loadLater()} />);
    await act(async () => {
      pending[1](makeState({ isArchived: true }));
      pending[0](makeState({ isArchived: false }));
    });
    expect(container.querySelector('#btn-toggle-archive-ws')?.textContent).toContain('Reactivate');
  });
});
