import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { WeekGrid } from '../../src/components/board/DelegatedGanttView';

describe('the weeks behind a delegated task', () => {
  const weeks = ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26'].map((startDateStr, i) => ({ startDateStr, isCurrentWeek: i === 1 }));

  it('chooses the week under the pointer with a double-click, and marks the current one', () => {
    const onChooseWeek = vi.fn();
    const { container } = render(<WeekGrid weeks={weeks} title="" onChooseWeek={onChooseWeek} />);
    const grid = container.querySelector<HTMLElement>('.delegated-timeline-grid-bg')!;
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ left: 100, width: 400 } as DOMRect);
    for (const clientX of [100, 199, 350, 500]) fireEvent.doubleClick(grid, { clientX });
    expect(onChooseWeek.mock.calls.flat()).toEqual(['2026-01-05', '2026-01-05', '2026-01-19', '2026-01-26']);
    expect(container.querySelector<HTMLElement>('.is-current-week')!.style.left).toBe('25%');
    fireEvent.mouseMove(grid, { clientX: 310 });
    expect(container.querySelector<HTMLElement>('.is-hovered')!.style.left).toBe('50%');
    expect(grid.children).toHaveLength(2);
  });
});
