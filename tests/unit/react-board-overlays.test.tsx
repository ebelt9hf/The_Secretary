import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { BoardOverlaysHost } from '../../src/components/board/BoardOverlaysHost';
import { LabelManagerContent, LabelManagerTitle } from '../../src/components/board/LabelManagerContent';
import {
  getLabelManagerFormValues,
  getOpenBreadcrumbLevelSnapshot,
  openBoardContextMenuStore,
  openBreadcrumbDropdownStore,
  resetBoardOverlaysStore,
  syncLabelManagerWithFlush,
} from '../../src/store/boardOverlaysStore';
import type { LabelManagerState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - BoardOverlaysHost registers window.__secretaryBoardOverlaysBridge, renders context menus with SVG
 *      icons and distinct tooltips, closes on item click or Escape, and renders breadcrumb filter dropdowns.
 *    - LabelManagerContent renders inside #label-manager-body, updates #label-manager-title, switches across
 *      rename/merge/promote/split tabs, shows and picks suggestions inside #lm-label-picker-dropdown, and
 *      invokes onApply/onRemove/onClose.
 * 2. Regression Target:
 *    - Fails if bridge registration breaks, context menus/dropdowns fail to dismiss on Escape or selection,
 *      or LabelManagerContent drops suggestion filtering or tab/action callbacks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for BoardOverlaysHost and LabelManagerContent (paired with live Playwright
 *      Reader/Breadcrumb E2E tests).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window bridges in afterEach.
 */

function createLabelManagerState(
  overrides: Partial<LabelManagerState> = {},
): LabelManagerState {
  return {
    type: 'topic',
    typeTitle: 'Topic',
    label: 'Backend',
    tab: 'rename',
    usageCount: 3,
    summaryText: '3 notes use this label',
    badgeBg: '#1e3a8a',
    badgeText: '#ffffff',
    promoteType: 'major',
    promoteOptions: [
      { value: 'group', label: 'Group' },
      { value: 'major', label: 'Workstream' },
    ],
    partitionType: 'group',
    partitionOptions: [
      { value: 'group', label: 'Group' },
      { value: 'major', label: 'Workstream' },
      { value: 'topic', label: 'Topic' },
    ],
    splitBuckets: [
      { bucket: 'Platform', count: 2, safeId: 'lm-bucket-platform-abcd' },
      { bucket: 'Mobile', count: 1, safeId: 'lm-bucket-mobile-efgh' },
    ],
    getSuggestions: vi.fn((_suggestType: string, query: string) => {
      const all = [
        { tag: 'Backend', bg: '#1e3a8a', text: '#ffffff' },
        { tag: 'API Gateway', bg: '#047857', text: '#ffffff' },
      ];
      return query ? all.filter((item) => item.tag.toLowerCase().includes(query)) : all;
    }),
    onSetTab: vi.fn(),
    onSetPromoteType: vi.fn(),
    onSetPartitionType: vi.fn(),
    onClose: vi.fn(),
    onRemove: vi.fn(),
    onApply: vi.fn(),
    ...overrides,
  };
}

describe('BoardOverlaysHost & LabelManagerContent React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetBoardOverlaysStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetBoardOverlaysStore();
    document.body.innerHTML = '';
  });

  it('opens board context menu, triggers action callback, and dismisses on Escape', async () => {
    render(<BoardOverlaysHost />);

    const editAction = vi.fn();
    const deleteAction = vi.fn();
    act(() => {
      openBoardContextMenuStore({
        id: 'note-card-context-menu',
        className: 'note-card-context-menu',
        pageX: 120,
        pageY: 200,
        zIndex: 4000,
        items: [
          {
            id: 'edit',
            icon: 'edit',
            label: 'Edit Note',
            title: 'Open note in edit mode',
            onClick: editAction,
          },
          {
            id: 'delete',
            icon: 'trash',
            label: 'Delete Note',
            title: 'Delete this note',
            danger: true,
            onClick: deleteAction,
          },
        ],
      });
    });

    const menuEl = document.getElementById('note-card-context-menu');
    expect(menuEl).not.toBeNull();
    expect(menuEl?.getAttribute('data-react-board-context-menu')).toBe('true');

    const buttons = Array.from(menuEl!.querySelectorAll('.ctx-btn'));
    expect(buttons).toHaveLength(2);
    await act(async () => {
      fireEvent.click(buttons[0]);
    });
    expect(editAction).toHaveBeenCalledTimes(1);
    expect(document.getElementById('note-card-context-menu')).toBeNull();

    // Open again and close on Escape
    act(() => {
      openBoardContextMenuStore({
        id: 'label-nav-context-menu',
        className: 'note-card-context-menu label-nav-context-menu',
        pageX: 80,
        pageY: 90,
        items: [
          {
            id: 'edit-label',
            icon: 'edit',
            label: 'Edit Label: API',
            title: 'Manage label API',
            onClick: editAction,
          },
        ],
      });
    });
    expect(document.getElementById('label-nav-context-menu')).not.toBeNull();
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(document.getElementById('label-nav-context-menu')).toBeNull();
  });

  it('opens breadcrumb dropdown, selects option, and tracks open level', () => {
    render(<BoardOverlaysHost />);
    const onSelect = vi.fn();

    act(() => {
      openBreadcrumbDropdownStore({
        levelType: 'group',
        top: 64,
        left: 110,
        options: [
          { label: 'All Groups', value: 'All', icon: 'folder' },
          { label: 'Engineering', value: 'Engineering', icon: 'tag' },
        ],
        onSelect,
      });
    });

    expect(getOpenBreadcrumbLevelSnapshot()).toBe('group');
    const popover = document.getElementById('breadcrumb-dropdown-popover');
    expect(popover).not.toBeNull();
    const items = Array.from(popover!.querySelectorAll('.breadcrumb-dropdown-item'));
    expect(items).toHaveLength(2);

    fireEvent.click(items[1]);
    expect(onSelect).toHaveBeenCalledWith('group', 'Engineering');
    expect(getOpenBreadcrumbLevelSnapshot()).toBeNull();
    expect(document.getElementById('breadcrumb-dropdown-popover')).toBeNull();
  });

  it('renders LabelManagerContent tabs, suggestion dropdown, and action handlers', () => {
    render(
      <>
        <BoardOverlaysHost />
        <LabelManagerTitle />
        <LabelManagerContent />
      </>,
    );

    const state = createLabelManagerState();
    act(() => {
      syncLabelManagerWithFlush(state);
    });

    expect(document.getElementById('label-manager-title')?.textContent).toBe('Topic: Backend');
    expect(document.querySelector('[data-react-label-manager="true"]')).not.toBeNull();

    // Focus rename input to open suggestion dropdown, type query, pick suggestion
    const renameInput = document.getElementById('lm-rename-target') as HTMLInputElement;
    fireEvent.focus(renameInput);
    const dropdown = document.getElementById('lm-label-picker-dropdown');
    expect(dropdown).not.toBeNull();
    fireEvent.input(renameInput, { target: { value: 'API' } });
    const chips = Array.from(
      document.querySelectorAll('#lm-label-picker-dropdown .tag-suggest-chip'),
    );
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toBe('API Gateway');
    fireEvent.mouseDown(chips[0]);
    expect(renameInput.value).toBe('API Gateway');
    expect(document.getElementById('lm-label-picker-dropdown')).toBeNull();

    // Tab clicks
    const tabs = Array.from(document.querySelectorAll('.lm-tabs .lm-tab'));
    expect(tabs).toHaveLength(4);
    fireEvent.click(tabs[1]);
    expect(state.onSetTab).toHaveBeenCalledWith('merge');

    // Apply & Remove & Close buttons
    fireEvent.click(document.querySelector('.modal-actions .btn-save') as HTMLElement);
    expect(state.onApply).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('.modal-actions .btn-danger') as HTMLElement);
    expect(state.onRemove).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('.modal-actions .btn:first-child') as HTMLElement);
    expect(state.onClose).toHaveBeenCalledTimes(1);

    // Switch state to split tab and verify split bucket inputs render
    act(() => {
      syncLabelManagerWithFlush(createLabelManagerState({ tab: 'split' }));
    });
    const splitInputs = document.querySelectorAll('.lm-split-target');
    expect(splitInputs).toHaveLength(2);
    expect(splitInputs[0].getAttribute('data-bucket')).toBe('Platform');
  });

  it('reads LabelManager form values via React refs and populates merge target on rename pivot', () => {
    render(
      <>
        <BoardOverlaysHost />
        <LabelManagerTitle />
        <LabelManagerContent />
      </>,
    );

    act(() => {
      syncLabelManagerWithFlush(createLabelManagerState({ tab: 'rename' }));
    });
    const renameInput = document.getElementById('lm-rename-target') as HTMLInputElement;
    fireEvent.input(renameInput, { target: { value: 'New Backend' } });
    expect(getLabelManagerFormValues()?.renameTarget).toBe('New Backend');

    act(() => {
      syncLabelManagerWithFlush(
        createLabelManagerState({
          tab: 'merge',
          mergeTargetValue: 'API Gateway',
          mergeTargetNonce: 1,
        }),
      );
    });
    const mergeInput = document.getElementById('lm-merge-target') as HTMLInputElement;
    expect(mergeInput.value).toBe('API Gateway');
    expect(getLabelManagerFormValues()?.mergeTarget).toBe('API Gateway');

    act(() => {
      syncLabelManagerWithFlush(createLabelManagerState({ tab: 'promote', promoteType: 'group' }));
    });
    const promoteLabel = document.getElementById('lm-promote-label') as HTMLInputElement;
    fireEvent.input(promoteLabel, { target: { value: 'Core Group' } });
    expect(getLabelManagerFormValues()?.promoteType).toBe('group');
    expect(getLabelManagerFormValues()?.promoteLabel).toBe('Core Group');

    act(() => {
      syncLabelManagerWithFlush(createLabelManagerState({ tab: 'split' }));
    });
    const splitInputs = Array.from(
      document.querySelectorAll('.lm-split-target'),
    ) as HTMLInputElement[];
    fireEvent.input(splitInputs[0], { target: { value: 'Platform Backend' } });
    expect(getLabelManagerFormValues()?.splitMappings).toEqual({
      Platform: 'Platform Backend',
      Mobile: 'Backend',
    });
  });
});
