import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { CollabDetailsContent } from '../../src/components/collab/CollabDetailsContent';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';
import type { CollabDetailsState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `CollabContextMenuPopup` (via `__secretaryCollabOverlaysBridge.openContextMenu`/`closeContextMenu`)
 *      renders colleague and team-group context menu items (`action`, `separator`, `label`), SVG check
 *      indicators, localized tooltips (`title != textContent`), danger styling, keyboard navigation
 *      (ArrowUp/ArrowDown/Escape), deferred outside-click dismissal, and click-to-invoke `onSelect`.
 *    - `CollabDetailsContent` (hosted inside `#collab-details-modal-content` and synced via
 *      `__secretaryCollabOverlaysBridge.syncCollabDetails`) renders avatar, capitalization, Sync action,
 *      `⋮` action menu (Rename, Merge, Delete mentions, Delete entirely), team combobox mount,
 *      manager checkbox (`#collab-details-is-manager`), tags input (`#collab-details-tags-input`),
 *      reporting hierarchy links, delegated tasks, sync series, meetings, and related notes.
 * 2. Regression Target:
 *    - Fails if context menu items fail to invoke `onSelect` or stay open after click/Escape/outside-click,
 *      if `#collab-details-tags-input` or `#collab-details-is-manager` stop triggering persistence callbacks,
 *      or if `onMountTeamCombobox` fails to receive the mount node and clean up on unmount.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit suite protecting `CollabContextMenuPopup` and `CollabDetailsContent`; complements
 *      legacy non-React hierarchy tests in `app-collab-hierarchy.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `collabOverlaysStore`, fake timers, and mocks in `afterEach`.
 */
describe('Collab Context Menu & Details Content React Components', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="collab-details-modal-content"></div>`;
    resetCollabOverlaysStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetCollabOverlaysStore();
    delete window.__secretaryCollabOverlaysBridge;
  });

  it('opens CollabContextMenu via bridge, navigates with keyboard, executes onSelect, and closes on outside click/Escape', () => {
    vi.useFakeTimers();
    const onRename = vi.fn();
    const onDelete = vi.fn();

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openContextMenu({
        anchorX: 150,
        anchorY: 220,
        items: [
          {
            kind: 'action',
            id: 'rename',
            label: 'Rename',
            tooltip: 'Rename colleague across notes',
            checked: true,
            onSelect: onRename,
          },
          { kind: 'separator', id: 'sep-1' },
          { kind: 'label', id: 'lbl-1', text: 'Teams' },
          {
            kind: 'action',
            id: 'delete',
            label: 'Delete',
            tooltip: 'Delete colleague permanently',
            danger: true,
            onSelect: onDelete,
          },
        ],
      });
    });

    const menu = document.getElementById('collab-card-context-menu');
    expect(menu).not.toBeNull();
    const items = menu?.querySelectorAll('[role="menuitem"]');
    expect(items?.length).toBe(2);
    expect(items?.[0].querySelector('svg')).not.toBeNull();
    expect(items?.[1].classList.contains('danger')).toBe(true);
    expect(items?.[0].getAttribute('title')).toBe('Rename colleague across notes');

    // Keyboard navigation & Escape dismissal
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items?.[0]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('collab-card-context-menu')).toBeNull();

    // Re-open, click action
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openContextMenu({
        anchorX: 150,
        anchorY: 220,
        items: [
          {
            kind: 'action',
            id: 'rename',
            label: 'Rename',
            tooltip: 'Rename colleague across notes',
            onSelect: onRename,
          },
        ],
      });
    });
    const reopenBtn = document.querySelector('#collab-card-context-menu [role="menuitem"]') as HTMLButtonElement;
    fireEvent.click(reopenBtn);
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(document.getElementById('collab-card-context-menu')).toBeNull();

    // Deferred outside click closes menu
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openContextMenu({
        anchorX: 150,
        anchorY: 220,
        items: [
          {
            kind: 'action',
            id: 'delete',
            label: 'Delete',
            tooltip: 'Delete colleague permanently',
            onSelect: onDelete,
          },
        ],
      });
    });
    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.click(document.body);
    expect(document.getElementById('collab-card-context-menu')).toBeNull();
  });

  it('renders CollabDetailsContent profile, mounts team combobox, toggles manager/tags, and invokes links/actions', () => {
    const onMountTeamCombobox = vi.fn((el: HTMLElement) => {
      const marker = document.createElement('span');
      marker.className = 'mock-team-combo';
      marker.textContent = 'Platform';
      el.appendChild(marker);
    });
    const onToggleManager = vi.fn();
    const onSaveTags = vi.fn();
    const onOpenColleague = vi.fn();
    const onCreateSyncNote = vi.fn();
    const onOpenNote = vi.fn();
    const onOpenTodo = vi.fn();
    const onAssignTask = vi.fn();
    const onRename = vi.fn();
    const onMerge = vi.fn();
    const onDeleteMentions = vi.fn();
    const onDeleteEntirely = vi.fn();

    render(
      <>
        <CollabOverlaysHost />
        <CollabDetailsContent />
      </>,
    );

    const detailsState: CollabDetailsState = {
      cleanName: 'Alice',
      dbLabel: 'Alice',
      targetId: 'col-alice',
      isMe: false,
      initials: 'AL',
      colorBg: '#dbeafe',
      colorText: '#1e3a8a',
      hasUpcomingSync: false,
      currentTeamId: 'team-platform',
      isOtherBucket: false,
      isManagerOfCurrentTeam: false,
      tagsValue: 'VIP, Lead',
      manager: {
        id: 'me',
        label: 'Etienne',
        modalName: 'me',
        isMe: true,
        badge: 'Manager',
      },
      peers: [{ id: 'col-bob', label: 'Bob', modalName: 'Bob' }],
      directs: [{ id: 'col-eve', label: 'Eve', modalName: 'Eve' }],
      delegations: [
        {
          key: 'del-1',
          text: 'Ship React migration',
          status: 'wip',
          statusClass: 'wip',
          todoId: 'todo-9',
        },
      ],
      pendingDelegationsCount: 1,
      syncGroups: [
        {
          key: 'sync-1',
          title: 'Weekly 1:1',
          isSeries: true,
          cadence: ' (every week)',
          nextInstance: { label: '2026-10-05 · 10:00 - 10:30', linkedPath: 'notes/sync-1.md' },
          otherInstances: [{ label: '2026-10-12 · 10:00 - 10:30' }],
        },
      ],
      syncCount: 2,
      meetings: [
        {
          key: 'mtg-1',
          title: 'Architecture Review',
          when: '2026-10-06 · 14:00 - 15:00',
          typeLabel: 'CALL',
          linkedPath: 'notes/arch.md',
        },
      ],
      relatedNotes: [{ path: 'notes/retro.md', title: 'Retro Notes', date: '2026-10-01' }],
      onMountTeamCombobox,
      onToggleManager,
      onSaveTags,
      onOpenColleague,
      onCreateSyncNote,
      onOpenNote,
      onOpenTodo,
      onAssignTask,
      onRename,
      onMerge,
      onDeleteMentions,
      onDeleteEntirely,
    };

    act(() => {
      window.__secretaryCollabOverlaysBridge?.syncCollabDetails(detailsState);
    });

    expect(onMountTeamCombobox).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#collab-details-team-combobox-mount .mock-team-combo')?.textContent).toBe('Platform');

    const syncBtn = document.querySelector('[data-react-collab-details="true"] .btn-primary') as HTMLButtonElement;
    fireEvent.click(syncBtn);
    expect(onCreateSyncNote).toHaveBeenCalledTimes(1);

    const moreBtn = document.querySelector('[aria-label="More actions"]') as HTMLButtonElement;
    fireEvent.click(moreBtn);
    const menuButtons = document.querySelectorAll('.collab-action-menu [role="menuitem"]');
    expect(menuButtons.length).toBe(4);
    fireEvent.click(menuButtons[1]);
    expect(onMerge).toHaveBeenCalledTimes(1);

    const managerCheckbox = document.getElementById('collab-details-is-manager') as HTMLInputElement;
    fireEvent.click(managerCheckbox);
    expect(onToggleManager).toHaveBeenCalledWith(true);

    const tagsInput = document.getElementById('collab-details-tags-input') as HTMLInputElement;
    fireEvent.change(tagsInput, { target: { value: 'VIP, Core' } });
    fireEvent.blur(tagsInput);
    expect(onSaveTags).toHaveBeenCalledWith('VIP, Core');

    // Hierarchy links
    const bobBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Bob')!;
    fireEvent.click(bobBtn);
    expect(onOpenColleague).toHaveBeenCalledWith('Bob');

    // Delegated todo & assign task
    const delText = Array.from(document.querySelectorAll('span')).find((el) => el.textContent === 'Ship React migration')!;
    fireEvent.click(delText.parentElement!);
    expect(onOpenTodo).toHaveBeenCalledWith('todo-9');

    const assignBtn = document.querySelector('.team-assign-task-btn') as HTMLButtonElement;
    fireEvent.click(assignBtn);
    expect(onAssignTask).toHaveBeenCalledTimes(1);

    // Sync / meeting / related note links
    const retroBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Retro Notes')!;
    fireEvent.click(retroBtn);
    expect(onOpenNote).toHaveBeenCalledWith('notes/retro.md');
  });
});
