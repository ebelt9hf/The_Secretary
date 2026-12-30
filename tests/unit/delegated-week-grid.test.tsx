import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DelegatedGanttView, headingDates, WeekGrid } from '../../src/components/board/DelegatedGanttView';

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

  it('has weeks as headings while there is room, and months or years at their real place otherwise', () => {
    const from = (count: number) => Array.from({ length: count }, (_, i) => {
      const day = new Date(Date.UTC(2024, 0, 22 + i * 7)).toISOString().slice(0, 10);
      return { key: `W${i}`, dateLabel: '', startDateStr: day, isCurrentWeek: false };
    });
    expect(headingDates(from(12), 900)).toBeNull();
    expect(headingDates(from(12), 0)).toBeNull(); // not measured yet

    const months = headingDates(from(30), 900)!;
    expect(months.map(({ label }) => label)).toEqual(['Feb 2024', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']);
    expect(months[0].left).toBeCloseTo((10 / 210) * 100, 1); // 1 February, 10 of 210 days later

    expect(headingDates(from(32), 900)!.at(-1)).toMatchObject({ label: '' }); // 1 September, too close to the end

    for (const count of [30, 60, 156, 520]) {
      const lefts = headingDates(from(count), 900)!.map(({ left }) => left);
      expect(lefts.length).toBeGreaterThan(1);
      expect(lefts[0] / 100 * 900).toBeLessThan(80); // the start has a name as well
      lefts.slice(1).forEach((left, i) => expect(((left - lefts[i]) / 100) * 900).toBeGreaterThan(64));
    }
  });

  it('shows the day a task was delegated without its time, and keeps the time for dragging', () => {
    const row = {
      todoId: 'a', quadrant: 'Q2', quadrantColor: '', quadrantActionTitle: '', cleanTitle: 'Task', ownerName: 'Ana', askedByName: '',
      createdDate: '2026-01-06T08:00:00.000Z', delegatedDate: '2026-01-07T13:15:00.000Z', dueDate: '', isBounded: false, isOverdue: false,
      daysDelegated: 1, durationDays: 1, barLeftPct: 0, barWidthPct: 10, inlineStatusLeftPct: 10, latestUpdateText: '', milestoneFlags: [],
    };
    const gantt = {
      scope: 'delegated', timeScale: '4w', metrics: { totalCount: 1, overdueCount: 0, awaitingFeedbackCount: 0 }, todayPct: 50,
      weeks: weeks.map((week) => ({ ...week, key: 'W', dateLabel: '' })), collapsedGroups: [], groups: [{ workstream: 'A', rows: [row] }],
    } as unknown as React.ComponentProps<typeof DelegatedGanttView>['gantt'];
    const callbacks = {} as React.ComponentProps<typeof DelegatedGanttView>['callbacks'];
    const { container } = render(<DelegatedGanttView gantt={gantt} callbacks={callbacks} />);
    expect([...container.querySelectorAll('.date-val')].map((el) => el.textContent)).toEqual(['2026-01-06', '2026-01-07']);
    expect(container.querySelector<HTMLElement>('.delegated-gantt-bar-wrap')!.dataset.startDate).toBe(row.delegatedDate);
  });
});
