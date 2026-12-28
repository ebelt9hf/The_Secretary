import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';
import { newNoteDraftRepository } from '../../src/store/ui/newNoteDraftRepository';
import { newTodoDraftRepository } from '../../src/store/ui/newTodoDraftRepository';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import { registerModalElement, resetModalStore } from '../../src/store/modalStore';

/**
 * The controller hands the wizard's state to React and does not touch these elements itself.
 * Fails if a patch is not rendered at once, or if React stops showing part of the state.
 */
describe('Daily Review view state (app-dailyreview.js to DailyReviewOverlay)', () => {
  const el = (id) => document.getElementById(id);
  let controller;
  let mounted;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    global.t = (key) => key;
    global.toast = vi.fn();
    mounted = mountDailyReviewForTest();
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/app-dailyreview.js', 'js/app-retro.js']);
    controller = global.DailyReviewController;
    controller.step3NotePaneVisible = true;
  });

  afterEach(() => {
    mounted.unmount();
    vi.restoreAllMocks();
    delete window.AppBridge;
  });

  it('shows a step before the controller measures it, so the saved pane width applies', () => {
    const split = el('dr-step3-split-container');
    split.getBoundingClientRect = () => ({ width: el('dr-step-3').style.display === 'none' ? 0 : 1200 });
    controller.step3NotePaneWidth = 400;

    controller.setView({ activeStepId: 'dr-step-3' });
    controller.toggleStep3EditorPane(true);
    expect(el('dr-step3-notes-pane').style.width).toBe('400px');

    controller.toggleStep3EditorPane();
    expect(el('dr-step3-notes-pane').style.display).toBe('none');
    expect(el('dr-step3-notes-pane').classList.contains('collapsed')).toBe(true);
    expect(split.classList.contains('left-collapsed')).toBe(true);
    expect(el('btn-dr-step3-note-toggle').getAttribute('aria-expanded')).toBe('false');
  });

  it('resizes the notes pane by dragging and saves the width', () => {
    el('dr-step3-split-container').getBoundingClientRect = () => ({ width: 1200 });
    const pane = el('dr-step3-notes-pane');
    pane.getBoundingClientRect = () => ({ width: parseInt(pane.style.width || '320', 10) });

    fireEvent.mouseDown(el('dr-step3-resize-handle'), { clientX: 100 });
    expect(el('dr-step3-resize-handle').classList.contains('dragging')).toBe(true);
    fireEvent.mouseMove(document, { clientX: 150 });
    expect(pane.style.width).toBe('370px');
    fireEvent.mouseUp(document);
    expect(el('dr-step3-resize-handle').classList.contains('dragging')).toBe(false);
    expect(localStorage.getItem('secretary_dr_step3_left_width')).toBe('370');
  });

  it('locks the embedded editor while the note is open in its own window', () => {
    const open = vi.fn();
    window.AppBridge = { noteWindow: { isNoteOpen: () => true, open } };
    controller.todayNotes = [{ id: 'n1', path: 'notes/n1.html' }];
    controller.updateNoteEditorLockState('notes/n1.html');

    const container = el('dr-note-review-editor-container');
    expect(container.classList.contains('dr-note-locked-external')).toBe(true);
    fireEvent.click(container.querySelector('#dr-note-focus-window-btn'));
    expect(open).toHaveBeenCalledWith('n1', 'notes/n1.html');

    controller.updateNoteEditorLockState(null);
    expect(container.classList.contains('dr-note-locked-external')).toBe(false);
    expect(el('dr-note-open-window-banner')).toBeNull();
  });

  it('changes the review date from the controlled input', () => {
    controller.setReviewDate('2026-09-04', { rerender: false });
    mounted.act(() => {});
    fireEvent.change(el('dr-target-date'), { target: { value: '2026-09-07' } });
    expect(controller.getReviewDateValue()).toBe('2026-09-07');
    expect(el('dr-target-date').value).toBe('2026-09-07');
  });

  it('prefills the task and note dialogs through their draft repositories', () => {
    global.openModal = vi.fn();
    controller.setReviewDate('2026-09-04', { rerender: false });
    controller.routeStashToTodo('s1', 'Call Ann');
    controller.routeStashToNote('s2', 'Idea');
    expect(newTodoDraftRepository.get('text')).toBe('Call Ann');
    expect(newNoteDraftRepository.get('content')).toBe('Idea');
    expect(newNoteDraftRepository.get('date')).toBe('2026-09-04');
  });

  it('adds suggestions to one translated section of the summary', () => {
    const spanish = {
      'dailyreview.summarySectionPending': 'Temas pendientes o nuevos a abordar',
      'dailyreview.workSession': 'Sesión de trabajo',
      'team.taskFallback': 'Tarea',
    };
    global.t = window.t = (key) => spanish[key] || key;
    vi.spyOn(controller, 'scheduleAutosaveAISummaryNote').mockImplementation(() => {});
    controller.aiSummaryHtml = '<p>Resumen</p>';
    controller.appendSuggestionToSummaryText('Llamar a Ana', 'todo');
    controller.appendSuggestionToSummaryText('Preparar', 'session');
    expect(controller.aiSummaryHtml.match(/<h3/g)).toHaveLength(1);
    expect(controller.aiSummaryHtml).toContain('Temas pendientes o nuevos a abordar');
    expect(controller.aiSummaryHtml).toContain('Sesión de trabajo');
    expect(controller.aiSummaryHtml).toContain('Tarea');
  });

  describe('a stash item sent to the new task dialog', () => {
    let dialog;
    let createNewTodo;

    beforeEach(() => {
      dialog = document.createElement('div');
      dialog.id = 'modal-new-todo';
      document.body.append(dialog);
      registerModalElement('modal-new-todo', dialog);
      global.openModal = (id) => document.getElementById(id)?.classList.add('active');
      global.StashService = { delete: vi.fn().mockResolvedValue(), list: async () => [] };
      vi.spyOn(controller, 'loadStep').mockResolvedValue();
      // As closeModal: the dialog keeps `active` during its closing animation.
      createNewTodo = vi.fn(async () => dialog.classList.add('closing'));
      window.createNewTodo = createNewTodo;
      controller.interceptorsHooked = false;
      controller.hookInterceptors();
      controller.routeStashToTodo('s1', 'Call Ann');
    });

    afterEach(() => {
      controller.unhookInterceptors();
      resetModalStore();
      dialog.remove();
      delete window.createNewTodo;
      delete global.StashService;
    });

    it('is deleted once the task is created, even if the dialog closes first', async () => {
      createNewTodo.mockImplementation(async () => {
        dialog.classList.remove('active');
        controller.forgetRoutedStash('modal-new-todo');
      });
      await window.createNewTodo();
      expect(global.StashService.delete).toHaveBeenCalledWith('s1');
    });

    it('opens the dialog with its Owner and Requested by pickers filled', () => {
      globalThis.populateCollaboratorPicker = vi.fn();
      controller.routeStashToTodo('s1', 'Call Ann');
      expect(globalThis.populateCollaboratorPicker.mock.calls.map(([id, selected]) => [id, selected])).toEqual([
        ['nt-owner-picker', 'me'], ['nt-asked-by-picker', ''],
      ]);
      delete globalThis.populateCollaboratorPicker;
    });

    it('is deleted while the dialog is still closing', async () => {
      await window.createNewTodo();
      expect(global.StashService.delete).toHaveBeenCalledWith('s1');
    });

    it('stays when the dialog stays open because nothing was created', async () => {
      createNewTodo.mockResolvedValue();
      await window.createNewTodo();
      expect(global.StashService.delete).not.toHaveBeenCalled();
    });

    it('stays when the dialog is cancelled and another task is created later', async () => {
      controller.forgetRoutedStash('modal-new-todo');
      await window.createNewTodo();
      expect(global.StashService.delete).not.toHaveBeenCalled();
    });

    it('stays when it was sent to the planner instead', async () => {
      controller.routeStashToBloc('s2', 'Focus');
      await window.createNewTodo();
      expect(global.StashService.delete).not.toHaveBeenCalled();
      expect(controller.activeRoutingStashId).toBeNull();
    });
  });

  it('marks the overlay open on resume and closed on pause', async () => {
    vi.spyOn(controller, 'loadStep').mockResolvedValue();
    await controller.resume();
    expect(overlaysRepository.get('dailyReview')).toBe(true);
    controller.pause();
    expect(overlaysRepository.get('dailyReview')).toBe(false);
  });

  it('inserts a note without a real title into the summary', async () => {
    controller.todayNotes = [{ id: 'n1', path: 'notes/n1.html', title: 'Untitled', summary: 'Short' }];
    vi.spyOn(controller, 'autosaveAISummaryNote').mockResolvedValue();
    await controller.insertNoteIntoSummary('notes/n1.html');
    expect(el('dr-ai-summary-content').innerHTML).toContain('<strong>Untitled</strong>: Short');
  });
});
