import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { SystemDialogHost } from '../../src/components/SystemDialogHost';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { TodosOverlaysHost } from '../../src/components/board/TodosOverlaysHost';
import {
  collabOverlaysStoreBridge,
  resetCollabOverlaysStore,
} from '../../src/store/collabOverlaysStore';
import {
  plannerDialogsStoreBridge,
  resetPlannerDialogsStore,
} from '../../src/store/plannerDialogsStore';

// Escape with the real global handler of js/app-init.js. It used to remove nodes of React, which
// then crashed when it closed the dialog, and it closed what was below an overlay of React as well.

const escape = () => act(async () => { fireEvent.keyDown(document.body, { key: 'Escape' }); });
const openMerge = () => act(() => collabOverlaysStoreBridge.openMergeModal({
  primaryName: 'Alice', candidates: [{ id: 'c-1', label: 'Bob' }], onConfirm: async () => {},
}));
const openAutoBalance = () => act(() => plannerDialogsStoreBridge.openAutoBalance({
  candidates: [], initialScope: 'today', initialLimit: 'top3', initialBufferEnabled: true, initialSelectedIds: [],
  simulate: () => [], getPresetIds: () => [], onApply: async () => {},
} as never));
const app = globalThis as unknown as {
  requestCloseNoteOverlay: () => void;
  requestCloseTodoOverlay: () => void;
  openPlannerAutoBalanceModal: () => void;
  showConfirmDialog: (message: string) => Promise<boolean>;
};
const has = (id: string) => document.getElementById(id) !== null;

let closeNote: unknown;

beforeAll(() => {
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/app-overlay.js', 'js/app-overlay-modals.js',
    'js/app-planner.js', 'js/app-planner-autobalance.js', 'js/app-todos-board.js', 'js/app-init.js',
  ]);
});

beforeEach(() => {
  resetPlannerDialogsStore();
  resetCollabOverlaysStore();
  document.body.innerHTML = '<div id="note-edit-overlay" class="active" style="display:flex"></div>';
  (globalThis as unknown as { SecretaryUI?: { overlays?: { set?: (k: string, v: boolean) => void } } }).SecretaryUI?.overlays?.set?.('noteEdit', true);
  closeNote = vi.spyOn(app, 'requestCloseNoteOverlay').mockImplementation(() => {});
  render(<><PlannerDialogsHost /><CollabOverlaysHost /><TodosOverlaysHost /><SystemDialogHost /></>);
});

afterEach(() => {
  (globalThis as unknown as { SecretaryUI?: { overlays?: { set?: (k: string, v: boolean) => void } } }).SecretaryUI?.overlays?.set?.('noteEdit', false);
  (globalThis as unknown as { SecretaryUI?: { overlays?: { set?: (k: string, v: boolean) => void } } }).SecretaryUI?.overlays?.set?.('todoEdit', false);
  cleanup();
  vi.restoreAllMocks();
});

describe('Escape', () => {
  it.each([
    ['merge', openMerge, 'collab-merge-modal'],
    ['auto-balance', openAutoBalance, 'planner-autobalance-modal'],
  ])('closes the %s dialog, then the note below it', async (_name, open, id) => {
    await open();
    expect(has(id)).toBe(true);
    await escape();
    expect(has(id)).toBe(false);
    expect(closeNote).not.toHaveBeenCalled();
    await open();
    expect(has(id)).toBe(true);
    await escape();
    await escape();
    expect(closeNote).toHaveBeenCalledTimes(1);
  });

  it('answers the question for a series and can ask again', async () => {
    for (let i = 0; i < 2; i++) {
      let answer: Promise<unknown>;
      await act(async () => { answer = plannerDialogsStoreBridge.openScopePrompt({ isDelete: false } as never); });
      expect(document.querySelector('[data-react-planner-scope-dialog]')).not.toBeNull();
      await escape();
      expect(await answer!).toBeNull();
      expect(document.querySelector('[data-react-planner-scope-dialog]')).toBeNull();
    }
  });

  it('leaves a progress dialog open until React closes it', async () => {
    await act(async () => plannerDialogsStoreBridge.showProgress({ title: 'Saving' } as never));
    await escape();
    expect(document.querySelector('[data-react-planner-progress]')).not.toBeNull();
    await act(async () => plannerDialogsStoreBridge.hideProgress());
    expect(document.querySelector('[data-react-planner-progress]')).toBeNull();
  });

  it('closes only the question on top of another dialog', async () => {
    await openMerge();
    let answer: Promise<unknown>;
    await act(async () => { answer = app.showConfirmDialog('Sure?'); });
    await escape();
    expect(await answer!).toBe(false);
    expect(has('collab-merge-modal')).toBe(true);
    await escape();
    expect(has('collab-merge-modal')).toBe(false);
  });

  it('closes a todo that was opened from the quadrant, not the quadrant', async () => {
    const { openTodoQuadrantOverlayWithFlush } = await import('../../src/store/todosOverlaysStore');
    await act(async () => openTodoQuadrantOverlayWithFlush({
      qKey: 'Q1', color: '#ef4444', actionTitle: 'Do First', count: 0, cards: [], callbacks: {}, onCreateInQuadrant: () => {},
    } as never));
    document.body.insertAdjacentHTML('beforeend', '<div id="todo-edit-overlay" style="display:flex"></div>');
    (globalThis as unknown as { SecretaryUI?: { overlays?: { set?: (k: string, v: boolean) => void } } }).SecretaryUI?.overlays?.set?.('todoEdit', true);
    const closeTodo = vi.spyOn(app, 'requestCloseTodoOverlay').mockImplementation(() => {
      (globalThis as unknown as { SecretaryUI?: { overlays?: { set?: (k: string, v: boolean) => void } } }).SecretaryUI?.overlays?.set?.('todoEdit', false);
      document.getElementById('todo-edit-overlay')!.remove();
    });
    await escape();
    expect(closeTodo).toHaveBeenCalledTimes(1);
    expect(has('eisenhower-quadrant-overlay')).toBe(true);
    await escape();
    expect(has('eisenhower-quadrant-overlay')).toBe(false);
    expect(closeNote).not.toHaveBeenCalled();
  });

  it('closes the note when nothing of React is on top', async () => {
    await escape();
    expect(closeNote).toHaveBeenCalledTimes(1);
  });
});

describe('Opening the auto-balance dialog again', () => {
  it('does not remove the open one from under React', async () => {
    await openAutoBalance();
    await act(async () => app.openPlannerAutoBalanceModal());
    expect(has('planner-autobalance-modal')).toBe(true);
    await escape();
    expect(has('planner-autobalance-modal')).toBe(false);
  });
});
