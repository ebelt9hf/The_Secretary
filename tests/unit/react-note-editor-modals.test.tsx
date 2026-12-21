import '../helpers/load-app-state.js';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import {
  NoteHistoryListContent,
  NoteRecoveryModalsHost,
  TemplatePickerGridContent,
} from '../../src/components/note-editor/NoteEditorModalsContent';
import { resetNoteEditorModalsStore } from '../../src/store/noteEditorModalsStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `TemplatePickerGridContent` renders template cards via `window.__secretaryNoteEditorModalsBridge.syncTemplatePicker`
 *      with SVG icons (no emoji text), `.template-header-pill` badges, and invokes `onSelectTemplate` with the live
 *      state of `#template-picker-merge-checkbox`.
 *    - `NoteHistoryListContent` renders snapshot cards with localized reasons and invokes `onRestore` on button click.
 *    - `NoteRecoveryModalsHost` renders `#recovered-notes-modal` rows (preview, link-bloc, finalize, finalize-all,
 *      duplicate warnings, finalized status) and `#recovered-bloc-picker-modal` with live `#recovered-bloc-picker-search`
 *      filtering and `onAssign` selection.
 * 2. Regression Target:
 *    - Fails if bridge registration is missing on mount, merge checkbox state is ignored on template click,
 *      snapshot restore drops its snapshot ID, duplicate/finalized row disable rules regress, or bloc search
 *      fails to filter calendar blocs case-insensitively.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `TemplatePickerGridContent`, `NoteHistoryListContent`, and
 *      `NoteRecoveryModalsHost` React components.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `noteEditorModalsStore`, DOM, mocks, and window bridge in `afterEach`.
 */

describe('NoteEditorModals React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetNoteEditorModalsStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetNoteEditorModalsStore();
    delete window.__secretaryNoteEditorModalsBridge;
    delete window.closeModal;
    document.body.innerHTML = '';
  });

  it('renders template picker cards with SVG icons and invokes onSelectTemplate with checkbox state', () => {
    const onSelectTemplate = vi.fn();
    render(
      <>
        <NoteRecoveryModalsHost />
        <input id="template-picker-merge-checkbox" name="template-picker-merge-checkbox" type="checkbox" defaultChecked />
        <div id="template-picker-grid">
          <TemplatePickerGridContent />
        </div>
      </>,
    );

    const bridge = window.__secretaryNoteEditorModalsBridge!;
    expect(bridge).toBeDefined();

    act(() => {
      bridge.syncTemplatePicker({
        activeLang: 'en',
        templates: [
          {
            id: '1on1',
            name: '1-on-1 Meeting',
            description: 'Weekly check-in template',
            headers: ['Checkin', 'Feedback'],
          },
          {
            id: 'standup',
            name: 'Daily Standup',
            description: 'Quick sync notes',
            headers: [],
          },
        ],
        onSelectTemplate,
      });
    });

    const cards = document.querySelectorAll('#template-picker-grid .template-picker-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector('svg')).not.toBeNull();
    expect(Array.from(cards[0].querySelectorAll('.template-header-pill')).map((el) => el.textContent)).toEqual([
      'Checkin',
      'Feedback',
    ]);

    window.SecretaryUI.templatePicker.set('isMerge', true);
    fireEvent.click(cards[0]);
    expect(onSelectTemplate).toHaveBeenCalledWith('1on1', 'en', true);

    window.SecretaryUI.templatePicker.set('isMerge', false);
    fireEvent.click(cards[1]);
    expect(onSelectTemplate).toHaveBeenCalledWith('standup', 'en', false);
  });

  it('renders note history snapshot cards and invokes onRestore with the snapshot id', () => {
    const onRestore = vi.fn();
    render(
      <>
        <NoteRecoveryModalsHost />
        <div id="note-history-list">
          <NoteHistoryListContent />
        </div>
      </>,
    );

    const bridge = window.__secretaryNoteEditorModalsBridge!;
    act(() => {
      bridge.syncNoteHistory({
        snapshots: [
          {
            id: 'snap-42',
            dateStr: '2026-12-01 10:00',
            localizedReason: 'Automatic backup (Save failed)',
            size: 1024,
          },
        ],
        onRestore,
      });
    });

    const listEl = document.getElementById('note-history-list')!;
    expect(listEl.textContent).toContain('2026-12-01 10:00 (Automatic backup (Save failed))');
    expect(listEl.textContent).toContain('1024 bytes · ID: snap-42');

    const restoreBtn = listEl.querySelector('button')!;
    fireEvent.click(restoreBtn);
    expect(onRestore).toHaveBeenCalledWith('snap-42');
  });

  it('renders recovered notes modal rows, badges, disabled states, and wires action handlers', () => {
    const closeModalSpy = vi.fn();
    window.closeModal = closeModalSpy;

    const onPreview = vi.fn();
    const onLinkBloc = vi.fn();
    const onFinalize = vi.fn();
    const onFinalizeAll = vi.fn();

    render(<NoteRecoveryModalsHost />);
    const bridge = window.__secretaryNoteEditorModalsBridge!;

    act(() => {
      bridge.syncRecoveredNotes({
        hasAssignableBlocs: true,
        onPreview,
        onLinkBloc,
        onFinalize,
        onFinalizeAll,
        items: [
          {
            rowId: 'recovered-note-row-0',
            id: 'note-1',
            path: 'notes/note-1.html',
            title: 'Orphan Strategy Note',
            date: '2026-12-10',
            sourceLabel: 'IndexedDB',
            duplicateTooltip: '',
            finalized: false,
            assignedBlocTitle: '',
          },
          {
            rowId: 'recovered-note-row-1',
            id: 'note-2',
            path: 'notes/note-2.html',
            title: 'Duplicate Weekly Note',
            date: '2026-12-09',
            sourceLabel: 'Local',
            duplicateTooltip: 'Already exists in index',
            finalized: true,
            assignedBlocTitle: 'Weekly Sync',
          },
        ],
      });
    });

    expect(document.getElementById('recovered-notes-modal-count')!.textContent).toBe('2');
    const row0 = document.getElementById('recovered-note-row-0')!;
    const row1 = document.getElementById('recovered-note-row-1')!;
    expect(row0.classList.contains('is-finalized')).toBe(false);
    expect(row1.classList.contains('is-finalized')).toBe(true);
    expect(row1.querySelector('.recovered-note-dup-hint')!.textContent).toBe('Already exists in index');
    expect(row1.querySelector('.recovered-note-status')!.textContent).toContain('Weekly Sync');
    expect((row1.querySelector('.recovered-note-merge-btn') as HTMLButtonElement).disabled).toBe(true);

    const mergeAllBtn = document.getElementById('recovered-notes-merge-all-btn') as HTMLButtonElement;
    expect(mergeAllBtn.disabled).toBe(false);

    fireEvent.click(row0.querySelector('.recovered-note-preview-btn')!);
    expect(onPreview).toHaveBeenCalledWith('notes/note-1.html');

    fireEvent.click(row0.querySelector('.recovered-note-link-bloc-btn')!);
    expect(onLinkBloc).toHaveBeenCalledWith('note-1', 'recovered-note-row-0');

    fireEvent.click(row0.querySelector('.recovered-note-merge-btn')!);
    expect(onFinalize).toHaveBeenCalledWith('note-1', 'recovered-note-row-0');

    fireEvent.click(mergeAllBtn);
    expect(onFinalizeAll).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('recovered-notes-close-btn')!);
    expect(closeModalSpy).toHaveBeenCalledWith('recovered-notes-modal');
  });

  it('filters recovered bloc picker rows via search input and invokes onAssign on selection', () => {
    const onAssign = vi.fn();
    render(<NoteRecoveryModalsHost />);
    const bridge = window.__secretaryNoteEditorModalsBridge!;

    act(() => {
      bridge.syncRecoveredBlocPicker({
        noteId: 'note-rec-9',
        noteTitle: 'Budget Review Notes',
        noteDate: '2026-12-12',
        rowId: 'recovered-note-row-0',
        onAssign,
        items: [
          {
            id: 'ev-1',
            title: 'Finance Alignment',
            type: 'sync',
            typeLabel: 'Sync',
            date: '2026-12-12',
            timeRange: '10:00–11:00',
            isSameDate: true,
            hasNoteDate: true,
            hasLinked: false,
            linkedText: '',
          },
          {
            id: 'ev-2',
            title: 'Engineering Architecture',
            type: 'call',
            typeLabel: 'Call',
            date: '2026-12-11',
            timeRange: '14:00–15:00',
            isSameDate: false,
            hasNoteDate: true,
            hasLinked: true,
            linkedText: 'Already linked: Arch Doc',
          },
        ],
      });
    });

    expect(document.querySelectorAll('#recovered-bloc-picker-list .recovered-bloc-picker-row')).toHaveLength(2);
    const searchInput = document.getElementById('recovered-bloc-picker-search') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'finance' } });

    const filteredRows = document.querySelectorAll('#recovered-bloc-picker-list .recovered-bloc-picker-row');
    expect(filteredRows).toHaveLength(1);
    expect(filteredRows[0].getAttribute('data-event-id')).toBe('ev-1');

    fireEvent.click(filteredRows[0].querySelector('.recovered-bloc-picker-select-btn')!);
    expect(onAssign).toHaveBeenCalledWith('note-rec-9', 'ev-1', 'recovered-note-row-0');
  });
});
