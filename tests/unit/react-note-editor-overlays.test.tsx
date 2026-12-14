import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import {
  NoteAssociatedBlocksContent,
  NoteEditorOverlaysHost,
  NoteMainBlockContent,
  NoteWorkstreamSelectorContent,
} from '../../src/components/note-editor/NoteEditorOverlaysHost';
import { resetNoteEditorOverlaysStore } from '../../src/store/noteEditorOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `NoteEditorOverlaysHost` registers `window.__secretaryNoteEditorOverlaysBridge` and renders:
 *      (a) blocking progress overlay (`showProgress`/`updateProgress`/`hideProgress`),
 *      (b) `#todo-link-picker` with search filter, `#todo-link-include-done` toggle, mousedown selection, and Escape dismissal,
 *      (c) floating `#editor-table-toolbar` with SVG buttons wired to row/column/table mutations,
 *      (d) `.editor-img-active-overlay` & `.img-resize-toolbar` with `#img-width-range`, `#img-width-number`, presets,
 *          caption button (with SVG icon, no emoji), quality selectors, corner resize handles, and delete triggers.
 *    - `NoteWorkstreamSelectorContent`, `NoteMainBlockContent`, and `NoteAssociatedBlocksContent` render metadata
 *      chips and SVG controls (no emojis) and wire workstream/planner actions.
 * 2. Regression Target:
 *    - Fails if progress bar updates drop percent/message, workstream dropdown stops toggling or calling remove/assign/toast,
 *      associated block action icons revert to emojis or drop callbacks, todo picker ignores `#todo-link-include-done`,
 *      or floating table/image toolbars lose `#img-width-range`/`#img-width-number` sync or delete handlers.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `NoteEditorOverlaysHost`, `NoteWorkstreamSelectorContent`,
 *      `NoteMainBlockContent`, and `NoteAssociatedBlocksContent`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `noteEditorOverlaysStore`, DOM, mocks, and window bridge in `afterEach`.
 */

describe('NoteEditorOverlays React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetNoteEditorOverlaysStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetNoteEditorOverlaysStore();
    delete window.__secretaryNoteEditorOverlaysBridge;
    document.body.innerHTML = '';
  });

  it('shows, updates, and hides blocking note progress overlay via bridge', () => {
    render(<NoteEditorOverlaysHost />);
    const bridge = window.__secretaryNoteEditorOverlaysBridge!;

    act(() => {
      bridge.showProgress({
        id: 'note-close-progress-overlay',
        className: 'dialog-overlay planner-progress-overlay',
        zIndex: 100010,
        title: 'Closing note',
        message: 'Saving changes...',
        percent: 20,
      });
    });

    const overlay = document.getElementById('note-close-progress-overlay')!;
    expect(overlay).not.toBeNull();
    expect(overlay.querySelector('.planner-progress-title')!.textContent).toBe('Closing note');
    expect(overlay.querySelector('.planner-progress-message')!.textContent).toBe('Saving changes...');
    expect((overlay.querySelector('.planner-progress-bar-fill') as HTMLElement).style.width).toBe('20%');

    act(() => {
      bridge.updateProgress('Updating index...', 85);
    });
    expect(overlay.querySelector('.planner-progress-message')!.textContent).toBe('Updating index...');
    expect((overlay.querySelector('.planner-progress-bar-fill') as HTMLElement).style.width).toBe('85%');

    act(() => {
      bridge.hideProgress('note-close-progress-overlay');
    });
    expect(document.getElementById('note-close-progress-overlay')).toBeNull();
  });

  it('renders workstream selector chips and dropdown actions cleanly', () => {
    const onRemoveWorkstream = vi.fn();
    const onAssignWorkstream = vi.fn();
    const onClearAll = vi.fn();
    const onCreateWorkstream = vi.fn();
    const onAutoMatchedBlockedToast = vi.fn();

    render(
      <>
        <NoteEditorOverlaysHost />
        <div id="workstream-chip-selector">
          <NoteWorkstreamSelectorContent />
        </div>
      </>,
    );

    const bridge = window.__secretaryNoteEditorOverlaysBridge!;
    act(() => {
      bridge.syncWorkstreamEditor({
        chips: [
          { name: 'Platform', isAuto: false, tooltip: 'Manual chip' },
          { name: 'Security', isAuto: true, tooltip: 'Auto-matched chip' },
        ],
        allWorkstreams: ['Platform', 'Security', 'Growth'],
        onRemoveWorkstream,
        onAssignWorkstream,
        onClearAll,
        onCreateWorkstream,
        onAutoMatchedBlockedToast,
      });
    });

    const manualClearBtn = document.querySelector('#workstream-chip-selector .workstream-chip-clear-btn')!;
    expect(manualClearBtn).not.toBeNull();
    expect(manualClearBtn.querySelector('svg')).not.toBeNull();
    fireEvent.click(manualClearBtn);
    expect(onRemoveWorkstream).toHaveBeenCalledWith('Platform');

    fireEvent.click(document.querySelector('#workstream-chip-selector .workstream-add-btn')!);
    const menuItems = Array.from(document.querySelectorAll('.workstream-dropdown-item'));
    const growthBtn = menuItems.find((el) => el.textContent?.includes('Growth'))!;
    fireEvent.click(growthBtn);
    expect(onAssignWorkstream).toHaveBeenCalledWith('Growth');

    fireEvent.click(document.querySelector('#workstream-chip-selector .workstream-add-btn')!);
    const securityBtn = Array.from(document.querySelectorAll('.workstream-dropdown-item')).find((el) =>
      el.textContent?.includes('Security'),
    )!;
    fireEvent.click(securityBtn);
    expect(onAutoMatchedBlockedToast).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('#workstream-chip-selector .workstream-add-btn')!);
    fireEvent.click(document.querySelector('.workstream-dropdown-create-btn')!);
    expect(onCreateWorkstream).toHaveBeenCalledTimes(1);
  });

  it('renders main and associated planner blocks with SVG buttons and wires callbacks', () => {
    const onOpenMainBlock = vi.fn();
    const onEditBlock = vi.fn();
    const onJumpToPlanner = vi.fn();
    const onUnlinkBlock = vi.fn();
    const onScheduleBlock = vi.fn();

    render(
      <>
        <NoteEditorOverlaysHost />
        <div id="editor-main-block-container">
          <NoteMainBlockContent />
        </div>
        <div id="overlay-planner-blocks">
          <NoteAssociatedBlocksContent />
        </div>
      </>,
    );

    const bridge = window.__secretaryNoteEditorOverlaysBridge!;
    act(() => {
      bridge.syncPlannerBlocks({
        ready: true,
        mainBlock: {
          id: 'ev-main',
          startTime: '10:00',
          endTime: '11:00',
          title: 'Architecture Sync',
          isSeries: true,
        },
        associatedBlocks: [
          {
            id: 'ev-assoc',
            type: 'prep',
            date: '2026-12-14',
            startTime: '09:30',
            endTime: '10:00',
            isSeries: false,
          },
        ],
        onOpenMainBlock,
        onEditBlock,
        onJumpToPlanner,
        onUnlinkBlock,
        onScheduleBlock,
      });
    });

    fireEvent.click(document.querySelector('#editor-main-block-container .main-block-chip')!);
    expect(onOpenMainBlock).toHaveBeenCalledWith('ev-main', true);

    const chipBtns = document.querySelectorAll('#overlay-planner-blocks .opb-chip-btn');
    expect(chipBtns).toHaveLength(3);
    chipBtns.forEach((btn) => expect(btn.querySelector('svg')).not.toBeNull());

    fireEvent.click(chipBtns[0]);
    expect(onEditBlock).toHaveBeenCalledWith('ev-assoc');
    fireEvent.click(chipBtns[1]);
    expect(onJumpToPlanner).toHaveBeenCalledTimes(1);
    fireEvent.click(chipBtns[2]);
    expect(onUnlinkBlock).toHaveBeenCalledWith('ev-assoc');

    fireEvent.click(document.querySelector('#overlay-planner-blocks .opb-add-btn')!);
    expect(onScheduleBlock).toHaveBeenCalledTimes(1);
  });

  it('filters todo link picker, toggles done todos, selects on mousedown, and closes on Escape', () => {
    const onSelectTodo = vi.fn();
    const onClose = vi.fn();
    const rawTodo1 = { id: 't-1', title: 'Ship release' };
    const rawTodo2 = { id: 't-2', title: 'Completed audit' };

    render(<NoteEditorOverlaysHost />);
    const bridge = window.__secretaryNoteEditorOverlaysBridge!;

    act(() => {
      bridge.openTodoLinkPicker({
        top: 64,
        left: 120,
        todos: [
          {
            id: 't-1',
            title: 'Ship release',
            priority: 'High',
            quadrant: 'Q1',
            isWip: true,
            isDone: false,
            rawTodo: rawTodo1,
          },
          {
            id: 't-2',
            title: 'Completed audit',
            priority: 'Done',
            quadrant: 'Done',
            isWip: false,
            isDone: true,
            rawTodo: rawTodo2,
          },
        ],
        onSelectTodo,
        onClose,
      });
    });

    expect(bridge.isTodoLinkPickerOpen()).toBe(true);
    expect(document.querySelectorAll('.todo-link-picker-item')).toHaveLength(1);

    const includeDone = document.getElementById('todo-link-include-done') as HTMLInputElement;
    fireEvent.click(includeDone);
    expect(document.querySelectorAll('.todo-link-picker-item')).toHaveLength(2);

    const search = document.getElementById('todo-link-picker-search') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'audit' } });
    const filtered = document.querySelectorAll('.todo-link-picker-item');
    expect(filtered).toHaveLength(1);

    fireEvent.mouseDown(filtered[0]);
    expect(onSelectTodo).toHaveBeenCalledWith(rawTodo2);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders floating table toolbar and image resize overlay/toolbar with callbacks', () => {
    const onAddRowAbove = vi.fn();
    const onDeleteTable = vi.fn();
    const onApplyWidth = vi.fn();
    const onPresetPercent = vi.fn();
    const onToggleCaption = vi.fn();
    const onChangeQuality = vi.fn();
    const onDelete = vi.fn();
    const onCornerMouseDown = vi.fn();

    render(<NoteEditorOverlaysHost />);
    const bridge = window.__secretaryNoteEditorOverlaysBridge!;

    act(() => {
      bridge.showTableToolbar({
        top: 50,
        left: 80,
        onAddRowAbove,
        onAddRowBelow: vi.fn(),
        onDeleteRow: vi.fn(),
        onAddColLeft: vi.fn(),
        onAddColRight: vi.fn(),
        onDeleteCol: vi.fn(),
        onDeleteTable,
      });

      bridge.showImageOverlay({
        visible: true,
        overlayTop: 100,
        overlayLeft: 40,
        overlayWidth: 300,
        overlayHeight: 200,
        toolbarTop: 310,
        toolbarLeft: 40,
        widthPx: 300,
        quality: 'standard',
        hasCaption: false,
        onApplyWidth,
        onPresetPercent,
        onToggleCaption,
        onChangeQuality,
        onDelete,
        onCornerMouseDown,
      });
    });

    const tableButtons = document.querySelectorAll('#editor-table-toolbar button');
    expect(tableButtons).toHaveLength(7);
    fireEvent.click(tableButtons[0]);
    expect(onAddRowAbove).toHaveBeenCalledTimes(1);
    fireEvent.click(document.querySelector('#editor-table-toolbar button.btn-danger')!);
    expect(onDeleteTable).toHaveBeenCalledTimes(1);

    const rangeInput = document.getElementById('img-width-range') as HTMLInputElement;
    const numInput = document.getElementById('img-width-number') as HTMLInputElement;
    expect(rangeInput.value).toBe('300');
    expect(numInput.value).toBe('300');

    fireEvent.change(numInput, { target: { value: '480' } });
    expect(onApplyWidth).toHaveBeenCalledWith(480);

    fireEvent.click(document.querySelector('.img-preset-btn[data-preset="50"]')!);
    expect(onPresetPercent).toHaveBeenCalledWith(50);

    const captionBtn = document.querySelector('.img-caption-btn')!;
    expect(captionBtn.querySelector('svg')).not.toBeNull();
    fireEvent.click(captionBtn);
    expect(onToggleCaption).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('.img-quality-btn[data-quality="high"]')!);
    expect(onChangeQuality).toHaveBeenCalledWith('high');

    fireEvent.mouseDown(document.querySelector('.editor-img-handle.se')!, {
      clientX: 250,
      clientY: 220,
    });
    expect(onCornerMouseDown).toHaveBeenCalledWith('se', 250, 220);

    fireEvent.click(document.querySelector('.img-delete-toolbar-btn')!);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
