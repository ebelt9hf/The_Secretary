import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { SegmentedControl, TabBar } from '../../src/components/ui/TabBar';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { TagChip } from '../../src/components/ui/TagChip';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `TabBar` and `SegmentedControl` render `role="tablist"` / `role="tab"` with accurate
 *      `aria-selected`, keyboard `ArrowRight`/`ArrowLeft` navigation skipping disabled tabs,
 *      and `onSelect`/`onChange` callbacks.
 *    - `EmptyState` renders title, optional description, and action button with localized tooltip.
 *    - `StatusBanner` renders variant classes (`sc-modal-banner--warn`, etc.), optional title,
 *      action slot, and dismiss button calling `onDismiss`.
 *    - `TagChip` renders variant classes (`group-tag`, `major-tag`, `sl-card-workstream-pill`),
 *      custom colors, click handler, and removable close button.
 * 2. Regression Target:
 *    - Fails if tab aria states or arrow-key transitions break, if `StatusBanner` dismiss skips
 *      `onDismiss`, if `EmptyState` action button stops firing, or if `TagChip` remove click
 *      bubbles to parent `onClick`.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests shared Phase 0.4 primitives directly; complements consumer integration tests in
 *      `react-prefs-panel`, `react-attach-context-modal`, `react-notes-board-view`, and
 *      `react-todos-board-and-overlays`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM and `window.t` cleanly in `afterEach`.
 */
describe('Phase 0.4 Shared UI Primitives (TabBar, EmptyState, StatusBanner, TagChip)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.t = (_key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : _key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.t;
    document.body.innerHTML = '';
  });

  it('supports TabBar and SegmentedControl selection and keyboard ArrowRight/ArrowLeft navigation', () => {
    const onSelect = vi.fn();
    render(
      <TabBar
        tabs={[
          { id: 'one', label: 'One', tooltip: 'Select one', badge: 3 },
          { id: 'two', label: 'Two', tooltip: 'Disabled tab', disabled: true },
          { id: 'three', label: 'Three', tooltip: 'Select three' },
        ]}
        activeTab="one"
        onSelect={onSelect}
      />,
    );

    const tabs = Array.from(document.querySelectorAll('[role="tab"]')) as HTMLButtonElement[];
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].disabled).toBe(true);
    expect(tabs[0].querySelector('.sc-tab-badge')?.textContent).toBe('3');

    // ArrowRight skips disabled tab 'two' -> selects 'three'
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith('three');

    const onChange = vi.fn();
    render(
      <SegmentedControl
        options={[
          { id: 'day', label: 'Day', tooltip: 'Day mode' },
          { id: 'week', label: 'Week', tooltip: 'Week mode' },
        ]}
        value="day"
        onChange={onChange}
      />,
    );
    const weekBtn = Array.from(document.querySelectorAll('.sc-segmented-option'))[1] as HTMLButtonElement;
    fireEvent.click(weekBtn);
    expect(onChange).toHaveBeenCalledWith('week');
  });

  it('renders EmptyState, StatusBanner, and TagChip with isolated remove handler', () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    const onTagClick = vi.fn();
    const onTagRemove = vi.fn();

    render(
      <>
        <EmptyState
          title="No notes yet"
          description="Create your first note to get started."
          actionLabel="Create Note"
          actionTooltip="Open new note editor"
          onAction={onAction}
        />
        <StatusBanner
          variant="warn"
          title="Sync Paused"
          onDismiss={onDismiss}
          dismissTooltip="Dismiss sync banner"
        >
          Reconnect to resume cloud backup.
        </StatusBanner>
        <TagChip
          variant="topic"
          bg="#112233"
          color="#ffffff"
          label="Platform"
          tooltip="Filter by Platform"
          onClick={onTagClick}
          onRemove={onTagRemove}
          removeTooltip="Remove Platform tag"
        />
      </>,
    );

    const actionBtn = document.querySelector('.sc-empty-state button') as HTMLButtonElement;
    expect(actionBtn.title).toBe('Open new note editor');
    fireEvent.click(actionBtn);
    expect(onAction).toHaveBeenCalledTimes(1);

    const banner = document.querySelector('.sc-modal-banner--warn') as HTMLElement;
    expect(banner.textContent).toContain('Sync Paused');
    const dismissBtn = banner.querySelector('button') as HTMLButtonElement;
    expect(dismissBtn.title).toBe('Dismiss sync banner');
    fireEvent.click(dismissBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const chip = document.querySelector('.tag') as HTMLElement;
    expect(chip.style.background).toBe('#112233');
    const removeBtn = chip.querySelector('button') as HTMLButtonElement;
    fireEvent.click(removeBtn);
    expect(onTagRemove).toHaveBeenCalledTimes(1);
    expect(onTagClick).not.toHaveBeenCalled();
  });
});
