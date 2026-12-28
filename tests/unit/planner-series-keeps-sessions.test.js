import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, act } from '@testing-library/react';
import { mountPlannerDialogsForTest } from '../helpers/mount-planner-dialogs.tsx';
import { installPlannerProposalsModule } from '../../src/modules/plannerProposals';
import { installPlannerAutobalanceModule } from '../../src/modules/plannerAutobalance';
import { installPlannerModule } from '../../src/modules/planner';

/**
 * 4-Point Audit:
 * 1. Protected Behavior: editing or deleting part of a recurring series never loses, repeats or ends other sessions.
 * 2. Regression Target: a rename rebuilt all upcoming sessions (losing notes and prep blocks); after a change for
 *    the coming sessions the expired rule was used again; changing one session's type created a duplicate.
 * 3. Coverage Overlap & Redundancy: the other series tests pass hand-written save values; these use the real dialog.
 * 4. Production Code Footprint: none; real dialogs, modules and dates.
 */
describe('Planner series keeps its sessions', () => {
  let unmountDialogs;

  beforeEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 16, 12, 0)); // Wednesday
    unmountDialogs = mountPlannerDialogsForTest();

    window.t = (key, params) => {
      if (params && params.count !== undefined) {
        return key.replace('{count}', params.count);
      }
      return key;
    };
    window.escH = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    window.escA = s => String(s || '').replace(/"/g, '&quot;');
    window.jq = s => JSON.stringify(s);
    window.parseLocalDateValue = str => {
      if (!str) return new Date();
      const [y, m, d] = str.split('-').map(Number);
      return new Date(y, m - 1, d);
    };
    window.formatLocalDateValue = d => {
      if (!d) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    window.timeToMinutes = timeStr => {
      if (!timeStr) return 0;
      const [h, m] = timeStr.split(':').map(Number);
      return h * 60 + m;
    };
    window.minutesToTime = mins => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };
    window._calcDurationMins = (start, end) => {
      if (!start || !end) return 30;
      const [sh, sm] = start.split(':').map(Number);
      const [eh, em] = end.split(':').map(Number);
      return (eh * 60 + em) - (sh * 60 + sm);
    };
    window.btnLabel = (icon, key, fallback) => `${icon} ${fallback}`;
    window.pushPlannerUndoState = vi.fn();
    window.savePlanner = vi.fn().mockResolvedValue(true);
    window.renderPlanner = vi.fn();
    window.toast = vi.fn();
    window.manifest = [];
    window.saveManifest = vi.fn();
    window.plannerEvents = [];
    window.todosManifest = [];
    window.StorageAPI = { writeNoteContent: vi.fn().mockResolvedValue(true) };
    window.NoteTemplateManager = {
      getTemplates: () => [
        { id: 'standard', name: 'Standard Note', icon: '📝' },
        { id: 'meeting_1on1', name: '1-on-1 Meeting', icon: '👥' },
        { id: 'project_kickoff', name: 'Project Kickoff', icon: '🚀' }
      ],
      getTemplateHTML: id => {
        if (id === 'meeting_1on1') return '<h2>1-on-1 Check In</h2>';
        if (id === 'project_kickoff') return '<h2>Kickoff Objectives</h2>';
        return '';
      }
    };
    window.populateTagEditor = vi.fn();
    window.pruneUnusedAutoCreatedColleagues = vi.fn();
    global.pruneUnusedAutoCreatedColleagues = window.pruneUnusedAutoCreatedColleagues;
    global.workStartTime = '09:00';
    global.workEndTime = '18:30';
    global.selectedPlannerEventId = null;
    window.workStartTime = '09:00';
    window.workEndTime = '18:30';
    window.selectedPlannerEventId = null;
    window.getPlannerDaysToDisplay = () => [
      new Date(2026, 8, 14),
      new Date(2026, 8, 15),
      new Date(2026, 8, 16),
      new Date(2026, 8, 17),
      new Date(2026, 8, 18),
      new Date(2026, 8, 19),
      new Date(2026, 8, 20),
      new Date(2026, 8, 21)
    ];
    global.getPlannerDaysToDisplay = window.getPlannerDaysToDisplay;
    global.formatLocalDateValue = window.formatLocalDateValue;
    global.parseLocalDateValue = window.parseLocalDateValue;
    global.timeToMinutes = window.timeToMinutes;
    global.minutesToTime = window.minutesToTime;
    global._calcDurationMins = window._calcDurationMins;
    global.t = window.t;
    global.escH = window.escH;
    global.escA = window.escA;
    global.jq = window.jq;
    global.toast = window.toast;
    global.manifest = window.manifest;
    global.todosManifest = window.todosManifest;
    global.savePlanner = window.savePlanner;
    global.renderPlanner = window.renderPlanner;
    global.pushPlannerUndoState = window.pushPlannerUndoState;
    window.populateTagEditor = vi.fn();
    window.readTagEditor = vi.fn().mockReturnValue([]);
    window.readCollaboratorMultiPicker = vi.fn().mockReturnValue([]);
    window.populateCollaboratorMultiPicker = vi.fn();
    window.isUserTask = vi.fn(() => true);
    window.getCleanTaskTitle = vi.fn(t => t?.title || '');
    window.plannerEvents = [];
    global.plannerEvents = window.plannerEvents;
  });

  function loadPlannerModule() {
    installPlannerProposalsModule();
    installPlannerAutobalanceModule();
    installPlannerModule();
    return window;
  }

  afterEach(() => {
    unmountDialogs?.();
    vi.useRealTimers();
  });

  const session = (id, date, extra = {}) => ({
    id, date, recurrenceId: 'rec-1', type: 'call', title: 'Standup', startTime: '10:00', endTime: '10:30',
    group_tags: [], major_topic_tags: [], topic_tags: [], collaboratorIds: [], collaborators: [], ...extra
  });
  const weekly = (rule = {}) => ({ recurrenceRule: { interval: 1, unit: 'week', until: null, ...rule } });
  const byId = id => window.plannerEvents.find(e => e.id === id);
  const calls = date => window.plannerEvents.filter(e => e.date === date && e.type !== 'prep');

  async function saveSeries(changes, scope) {
    act(() => { window.openPlannerSeriesModal('rec-1'); });
    const modal = document.getElementById('planner-series-modal');
    if (scope) {
      const sel = modal.querySelector('#ps-global-scope');
      act(() => { fireEvent.change(sel, { target: { value: scope } }); });
    }
    for (const [id, value] of Object.entries(changes)) {
      act(() => { fireEvent.change(modal.querySelector('#' + id), { target: { value } }); });
    }
    await act(async () => {
      fireEvent.click(modal.querySelector('.planner-series-modal-footer .btn-save'));
      await new Promise(r => setTimeout(r, 0));
    });
  }

  function pastSeries() {
    return [
      session('m', '2026-08-31', weekly()),
      session('p', '2026-09-14'),
      session('u1', '2026-09-21', { noteId: 'note-1', context: 'Agenda' }),
      session('prep', '2026-09-21', { type: 'prep', prepForEventId: 'u1', startTime: '09:30', endTime: '10:00' }),
      session('u2', '2026-09-28')
    ];
  }

  it('renaming a series keeps the notes and prep blocks of upcoming sessions', async () => {
    loadPlannerModule();
    window.plannerEvents = pastSeries();
    await saveSeries({ 'ps-title': 'Daily sync' });
    expect(byId('u1')).toMatchObject({ title: 'Daily sync', noteId: 'note-1', context: 'Agenda' });
    expect(byId('prep')).toBeDefined();
  });

  it('changing the time keeps the notes and prep blocks of upcoming sessions', async () => {
    loadPlannerModule();
    window.plannerEvents = pastSeries();
    await saveSeries({ 'ps-start-time': '14:00' });
    expect(byId('u1')).toMatchObject({ startTime: '14:00', endTime: '14:30', noteId: 'note-1' });
    expect(byId('prep')).toMatchObject({ startTime: '13:30', endTime: '14:00' });
    expect(byId('p').startTime).toBe('10:00');
  });

  it('a second edit after changing the coming sessions does not delete them', async () => {
    loadPlannerModule();
    window.plannerEvents = pastSeries();
    await saveSeries({ 'ps-start-time': '14:00' });
    await saveSeries({ 'ps-title': 'Renamed' });
    expect(byId('u1')).toMatchObject({ title: 'Renamed', startTime: '14:00' });
    window.precreateRecurringEventsForWeek(['2026-10-05']);
    expect(calls('2026-10-05')).toHaveLength(1);
    expect(calls('2026-10-05')[0]).toMatchObject({ title: 'Renamed', startTime: '14:00' });
  });

  it('a series without a planned upcoming session goes on after changing the coming ones', async () => {
    loadPlannerModule();
    window.plannerEvents = [session('m', '2026-08-31', weekly()), session('p', '2026-09-14')];
    await saveSeries({ 'ps-start-time': '14:00' });
    window.precreateRecurringEventsForWeek(['2026-09-21', '2026-09-28']);
    expect(calls('2026-09-28')).toHaveLength(1);
    expect(calls('2026-09-28')[0].startTime).toBe('14:00');
  });

  it('a moved session does not shift the weekday, and deleted dates stay deleted', async () => {
    loadPlannerModule();
    window.plannerEvents = [
      session('m', '2026-08-31', { ...weekly(), recurrenceExceptions: ['2026-09-21', '2026-09-28'] }),
      session('u1', '2026-09-23') // moved from Monday 21 to Wednesday 23, Monday 28 was deleted
    ];
    await saveSeries({ 'ps-start-time': '14:00' });
    window.precreateRecurringEventsForWeek(['2026-09-21', '2026-09-28', '2026-09-30', '2026-10-05']);
    expect(['2026-09-21', '2026-09-23', '2026-09-28', '2026-09-30', '2026-10-05'].map(d => calls(d).length))
      .toEqual([0, 1, 0, 0, 1]);
  });

  it('a new pattern keeps the sessions that still fit it', async () => {
    loadPlannerModule();
    window.plannerEvents = pastSeries();
    act(() => { window.openPlannerSeriesModal('rec-1'); });
    const modal = document.getElementById('planner-series-modal');
    act(() => { fireEvent.click(modal.querySelector('#ps-recurrence-weekdays [data-day="4"]')); });
    await act(async () => {
      fireEvent.click(modal.querySelector('.planner-series-modal-footer .btn-save'));
      await new Promise(r => setTimeout(r, 0));
    });
    expect(byId('u1')?.noteId).toBe('note-1');
    expect(calls('2026-09-24')).toHaveLength(1);
  });

  it('changing the type of one session does not create a second one that day', () => {
    loadPlannerModule();
    window.plannerEvents = pastSeries();
    byId('u2').type = 'work';
    window.precreateRecurringEventsForWeek(['2026-09-28']);
    expect(calls('2026-09-28')).toHaveLength(1);
  });

  it('deleting a session after a split is remembered by the rule in force', () => {
    loadPlannerModule();
    window.plannerEvents = [
      session('m', '2026-08-31', weekly({ until: '2026-09-15' })),
      session('u1', '2026-09-21', weekly({ startDate: '2026-09-21' })),
      session('u2', '2026-09-28')
    ];
    window.deletePlannerEventWithDissolve('u2');
    window.precreateRecurringEventsForWeek(['2026-09-28']);
    expect(calls('2026-09-28')).toHaveLength(0);
    window.deletePlannerEventWithDissolve('u1');
    window.precreateRecurringEventsForWeek(['2026-09-21', '2026-09-28', '2026-10-05']);
    expect(calls('2026-09-21')).toHaveLength(0);
  });

  it('deleting only the first session keeps earlier deletions and the series', async () => {
    loadPlannerModule();
    window.showScopePromptDialog = vi.fn().mockResolvedValue('only');
    window.plannerEvents = [
      session('m', '2026-09-14', { ...weekly(), recurrenceExceptions: ['2026-09-21'] }),
      session('u2', '2026-09-28')
    ];
    let done;
    act(() => { done = window.deletePlannerEvent('m'); });
    await answerDeleteDialogs();
    await done;
    window.precreateRecurringEventsForWeek(['2026-09-14', '2026-09-21', '2026-10-05']);
    expect(['2026-09-14', '2026-09-21', '2026-10-05'].map(d => calls(d).length)).toEqual([0, 0, 1]);
  });

  async function answerDeleteDialogs() {
    const { resolvePlannerScopePromptStore, resolvePlannerDeleteConfirmStore } = await import('../../src/store/plannerDialogsStore');
    act(() => { resolvePlannerScopePromptStore('only'); });
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    act(() => { resolvePlannerDeleteConfirmStore({ confirmed: true, deleteBlocNote: false }); });
  }
});
