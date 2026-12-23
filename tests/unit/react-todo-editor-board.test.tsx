import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { TodoEditOverlay } from '../../src/components/todo-editor/TodoEditOverlay';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import { TodoMatrixPickerModal } from '../../src/components/todo-editor/TodoMatrixPickerModal';
import { getTodoEditorState, resetTodoEditorStore } from '../../src/store/todosOverlaysStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const board = globalThis as unknown as Record<string, (...args: unknown[]) => unknown>;

/** The rendered todo editor together with the real js/app-todos-board.js (no mocked handlers). */
describe('Todo editor driven by js/app-todos-board.js', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/app-todos-board.js']);
  });

  beforeEach(() => {
    resetTodoEditorStore();
    window.t = (key: string, vars?: Record<string, string | number> | string) =>
      typeof vars === 'object' && vars.fallback ? String(vars.fallback) : key;
    Object.assign(globalThis, {
      toast: vi.fn(),
      refreshTodoViews: vi.fn(),
      updateTodoLinkedNote: vi.fn(async () => {}),
      saveTodosManifest: vi.fn(async () => {}),
    });
    window.manifest = [
      { id: 'n1', title: 'Origin', date: '2026-01-01', path: 'n1.html' },
      { id: 'n2', title: 'Other <b>', date: '2026-01-02', path: 'n2.html' },
    ] as never;
    window.todosManifest = [
      { id: 't1', title: 'First', priority: 'Q1', status: 'WIP', noteId: 'n1', dueDate: '2026-03-04', context: 'Ctx',
        checklist: [{ id: 'c1', text: 'Step', done: false }] },
      { id: 't2', title: 'Second', priority: 'Q3' },
    ] as never;
  });

  afterEach(() => {
    cleanup();
  });

  it('fills the form, edits every kind of list, and saves what the user typed', async () => {
    render(<TodoEditOverlay />);
    await act(async () => { await board.openTodoOverlay('t1'); });

    expect(byId('todo-edit-overlay').style.display).toBe('flex');
    expect(byId<HTMLInputElement>('todo-edit-title').value).toBe('First');
    expect(byId('todo-status-combo').dataset.status).toBe('wip');
    expect(byId('todo-due-display-text').textContent).toContain('2026-03-04');
    expect(byId('todo-edit-assoc-notes-container').textContent).toContain('Origin');

    fireEvent.click(byId('todo-edit-checklist-items').querySelector('input')!);
    expect(byId('todo-edit-checklist-badge').textContent).toBe('(1/1)');

    fireEvent.focus(byId('todo-edit-assoc-notes-search'));
    expect(byId('todo-edit-assoc-notes-list').style.display).toBe('block');
    await act(async () => { fireEvent.click(document.querySelector('#todo-edit-assoc-notes-list .planner-dropdown-item')!); });
    expect(byId('todo-edit-assoc-notes-container').textContent).toContain('Other <b>');
    expect(byId('todo-edit-assoc-notes-list').style.display).toBe('none');

    fireEvent.focus(byId('todo-edit-depends-search'));
    fireEvent.change(byId('todo-edit-depends-search'), { target: { value: 'sec' } });
    fireEvent.mouseDown(document.body);
    expect(byId('todo-edit-depends-list').style.display).toBe('none');
    fireEvent.click(document.querySelector('#todo-edit-depends-list .planner-dropdown-item')!);
    expect(byId('todo-edit-depends-container').textContent).toContain('Second');

    fireEvent.change(byId('todo-edit-title'), { target: { value: 'Renamed' } });
    fireEvent.change(byId('todo-edit-context'), { target: { value: 'New context' } });
    fireEvent.change(byId('todo-edit-quadrant'), { target: { value: 'Q3' } });
    fireEvent.click(byId('todo-edit-recurrence-enabled'));
    fireEvent.change(byId('todo-edit-recurrence-freq'), { target: { value: 'monthly' } });
    fireEvent.change(byId('todo-edit-delegated-date'), { target: { value: '2026-02-02' } });
    await act(async () => { await board.saveTodoFromOverlay(); });

    expect((window.todosManifest as unknown[])[0]).toMatchObject({
      title: 'Renamed', context: 'New context', priority: 'Q3', status: 'WIP', depends_on: ['t2'],
      linkedNoteIds: ['n2'], delegatedDate: '2026-02-02', recurrence: { enabled: true, freq: 'monthly' },
    });
    expect(byId('todo-edit-overlay').style.display).toBe('none');
    expect(overlaysRepository.get('todoEdit')).toBe(false);
  });

  it('disables the controls while busy and shows the save indicator', () => {
    render(<TodoEditOverlay />);
    act(() => { board.setTodoOverlayBusy(true); });
    const controls = Array.from(byId('todo-edit-overlay').querySelectorAll<HTMLButtonElement>('button, input, select, textarea'));
    expect(controls.filter((el) => !el.disabled)).toEqual([]);
    expect(byId('todo-overlay-indicator').className).toBe('save-indicator saving');
    act(() => { board.setTodoOverlayBusy(false); });
    expect(controls.filter((el) => el.disabled)).toEqual([]);
    expect(byId('todo-overlay-indicator').className).toBe('save-indicator');
  });

  it('moves the matrix dot, snaps it near a quadrant centre and applies the quadrant', async () => {
    render(<><TodoEditOverlay /><TodoMatrixPickerModal /></>);
    await act(async () => { await board.openTodoOverlay('t1'); });
    fireEvent.click(byId('todo-matrix-picker-btn'));
    expect(byId('todo-matrix-picker-overlay').style.display).toBe('flex');
    expect(byId('todo-matrix-picker-label').textContent).toBe('First');

    const canvas = byId('todo-matrix-picker-canvas');
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    fireEvent.pointerDown(canvas, { clientX: 60, clientY: 60 });
    expect(byId('todo-matrix-picker-dot').style.left).toBe('60.0%');
    act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX: 73, clientY: 77 })); });
    act(() => { window.dispatchEvent(new MouseEvent('pointerup')); });
    expect(byId('todo-matrix-picker-dot').style.left).toBe('75.0%');
    expect(byId('todo-matrix-picker-dot').classList.contains('snapped')).toBe(true);

    fireEvent.click(byId('todo-matrix-picker-confirm-btn'));
    expect(byId('todo-matrix-picker-overlay').style.display).toBe('none');
    expect(byId<HTMLSelectElement>('todo-edit-quadrant').value).toBe('Q4');
    expect(getTodoEditorState().quadrant).toBe('Q4');
  });
});
