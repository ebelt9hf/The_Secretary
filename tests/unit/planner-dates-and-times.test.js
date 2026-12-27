import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { PlannerContextMenu } from '../../src/components/PlannerContextMenu';
import { mountPlannerDialogsForTest } from '../helpers/mount-planner-dialogs.tsx';
import { installPlannerProposalsModule } from '../../src/modules/plannerProposals';
import { installPlannerAutobalanceModule } from '../../src/modules/plannerAutobalance';
import { installPlannerModule } from '../../src/modules/planner';
import { getContainerElement } from '../../src/store/noteEditorHostStore';
import { installCalendarSyncModule } from '../../src/modules/calendarSync';
import * as utils from '../../src/modules/utils';

/**
 * 4-Point Audit:
 * 1. Protected Behavior: planner dates and times stay right across timezones, clock changes, moves, copies and calendar files.
 * 2. Regression Target: all but the clock change tests and the prep tests outside America failed before the fixes.
 * 3. Coverage Overlap & Redundancy: the existing timezone tests cover one offset at a time and only the local timezone.
 * 4. Production Code Footprint: none; the timezone of the process is switched for the test.
 */
describe('Planner dates and times', () => {
  const realTimezone = process.env.TZ;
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
    if (realTimezone === undefined) delete process.env.TZ; else process.env.TZ = realTimezone;
  });

  const load = (timezone) => {
    if (timezone) process.env.TZ = timezone;
    window.parseLocalDateValue = global.parseLocalDateValue = utils.parseLocalDateValue;
    window.formatLocalDateValue = global.formatLocalDateValue = utils.formatLocalDateValue;
    loadPlannerModule();
  };
  const byId = id => window.plannerEvents.find(e => e.id === id);
  const event = (id, date, extra = {}) => ({ id, date, type: 'call', title: id, startTime: '10:00', endTime: '10:30', ...extra });
  const ics = (...lines) => window.parseICSContent(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Review', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'))[0];

  it.each(['America/New_York', 'Europe/Berlin', 'Pacific/Auckland'])('plans prep the day before in %s', (timezone) => {
    load(timezone);
    expect(window._findSmartPrepSlot('2026-10-08', '09:00', 30).date).toBe('2026-10-07');
  });

  it.each([
    ['Europe/Berlin', '2026-10-19', '2026-10-26', '2026-10-25'],
    ['America/New_York', '2026-10-26', '2026-11-02', '2026-11-01']
  ])('a weekly series keeps its day and time over the clock change in %s', (timezone, first, second, sunday) => {
    load(timezone);
    window.plannerEvents = [event('m', first, { recurrenceId: 'r', recurrenceRule: { interval: 1, unit: 'week', until: null } })];
    window.precreateRecurringEventsForWeek([sunday, second], { skipSave: true });
    expect(window.plannerEvents.map(e => [e.date, e.startTime])).toEqual([[first, '10:00'], [second, '10:00']]);
    const daily = event('d', first, { recurrenceRule: { interval: 2, unit: 'day', until: null } });
    expect(window.shouldEventOccurOnDate(daily, second)).toBe(false);
  });

  it('an exact offset counts more than the timezone named beside it', () => {
    load('Europe/Berlin');
    const [p] = window.normalizePlannerProposals([{ id: 'a', title: 'Call', date: '2026-09-16', timezone: 'America/New_York',
      startDateTime: '2026-09-16T14:00:00Z', endDateTime: '2026-09-16T15:00:00Z' }]);
    expect(p).toMatchObject({ date: '2026-09-16', startTime: '16:00', endTime: '17:00', timezone: 'America/New_York' });
    const [late] = window.normalizePlannerProposals([{ id: 'b', title: 'Call', date: '2026-09-16', timezone: 'America/New_York',
      startDateTime: '2026-09-17T01:00:00Z', endDateTime: '2026-09-17T01:30:00Z' }]);
    expect(late).toMatchObject({ date: '2026-09-17', startTime: '03:00', endTime: '03:30' });
  });

  it('an invite that crosses midnight here is not cut to half an hour', () => {
    load('Europe/Berlin');
    const [p] = window.normalizePlannerProposals([{ id: 'a', title: 'Call', date: '2026-09-16', startTime: '16:30', endTime: '18:30', timezone: 'America/New_York' }]);
    expect(p).toMatchObject({ date: '2026-09-16', startTime: '22:30', endTime: '23:59' });
  });

  it('quick accept keeps the links and the full day', async () => {
    load();
    window.setPlannerProposals([{ id: 'p', title: 'Leave', date: '2026-09-18', startTime: '00:00', endTime: '23:59', type: 'ooo', allDay: true, status: 'pending', collaborators: [] },
      { id: 'q', title: 'Report', date: '2026-09-18', startTime: '09:00', endTime: '10:00', type: 'todo', todoId: 't1', major_topic_tags: ['X'], status: 'pending', collaborators: [] }]);
    await window.quickAcceptPlannerProposal('p').catch(() => {});
    await window.quickAcceptPlannerProposal('q').catch(() => {});
    expect(window.plannerEvents[0].allDay).toBe(true);
    expect(window.plannerEvents[1]).toMatchObject({ todoId: 't1', major_topic_tags: ['X'] });
  });

  it('reads calendar files: alarms, Outlook timezones, lengths, several days, midnight', () => {
    load('Europe/Berlin');
    expect(ics('DTSTART:20260916T100000', 'DTEND:20260916T110000', 'DESCRIPTION:Agenda', 'BEGIN:VALARM', 'DESCRIPTION:Reminder', 'END:VALARM').description).toBe('Agenda');
    expect(ics('DTSTART;TZID=Eastern Standard Time:20260916T100000', 'DTEND;TZID=Eastern Standard Time:20260916T110000')).toMatchObject({ startTime: '16:00', endTime: '17:00' });
    expect(ics('DTSTART:20260916T100000', 'DURATION:PT1H30M').endTime).toBe('11:30');
    expect(ics('DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260919')).toMatchObject({ date: '2026-09-16', endDate: '2026-09-18', allDay: true });
    expect(ics('DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260917').endDate).toBeUndefined();
    expect(ics('DTSTART:20260916T220000', 'DTEND:20260917T010000')).toMatchObject({ date: '2026-09-16', startTime: '22:00', endTime: '23:59' });
  });

  it('nudging an event at midnight moves it by the step', () => {
    load();
    window.plannerEvents = [event('a', '2026-09-16', { startTime: '00:00', endTime: '00:30' })];
    window.selectedPlannerEventId = global.selectedPlannerEventId = 'a';
    window.nudgePlannerSelectedEventTime(15);
    expect(byId('a')).toMatchObject({ startTime: '00:15', endTime: '00:45' });
  });

  it('moving a meeting keeps the prep of the day before on the day before', () => {
    load();
    window.plannerEvents = [event('a', '2026-09-17'), event('prep', '2026-09-16', { type: 'prep', prepForEventId: 'a' })];
    window.selectedPlannerEventId = global.selectedPlannerEventId = 'a';
    window.shiftPlannerSelectedEventDay(1);
    expect(byId('a').date).toBe('2026-09-18');
    expect(byId('prep').date).toBe('2026-09-17');
  });

  it('a duplicate or a pasted copy does not repeat the series', async () => {
    load();
    window.plannerEvents = [event('m', '2026-09-14', { recurrenceId: 'r', recurrenceRule: { interval: 1, unit: 'week', until: null } })];
    window.duplicatePlannerEventById('m');
    expect(window.plannerEvents[1].recurrenceRule).toBeUndefined();
    window.plannerEvents = [byId('m')];
    act(() => { window.showPlannerEventContextMenu(new MouseEvent('contextmenu'), 'm'); });
    const menu = render(createElement(PlannerContextMenu));
    fireEvent.click([...document.querySelectorAll('.planner-ctx-btn')].find(b => b.textContent.includes('⌘C')));
    menu.unmount();
    await window._pastePlannerEvent('2026-09-16', '14:00');
    const copy = window.plannerEvents.find(e => e.date === '2026-09-16');
    expect(copy.startTime).toBe('14:00');
    expect(copy.recurrenceRule).toBeUndefined();
    expect(copy.recurrenceId || '').toBe('');
  });

  it('quick delete of a call removes its prep, and moving a prep does not bring back a deleted call', () => {
    load();
    window.plannerEvents = [
      event('m', '2026-09-14', { recurrenceId: 'r', recurrenceRule: { interval: 1, unit: 'week', until: null }, recurrenceExceptions: ['2026-09-21'] }),
      event('prep', '2026-09-20', { type: 'prep', prepForEventId: 'm', recurrenceId: 'r' })
    ];
    window.selectedPlannerEventId = global.selectedPlannerEventId = 'prep';
    window.shiftPlannerSelectedEventDay(1);
    expect(byId('m').recurrenceExceptions).toEqual(['2026-09-21']);
    window.deletePlannerEventWithDissolve('m');
    expect(window.plannerEvents).toEqual([]);
  });

  it('editing a moved first session keeps the rhythm of a series every two weeks', async () => {
    load();
    window.plannerEvents = [event('m', '2026-09-23', { recurrenceId: 'r', recurrenceExceptions: ['2026-09-14'],
      recurrenceRule: { interval: 2, unit: 'week', until: null, startDate: '2026-09-14', weekdays: [1] } })];
    act(() => { window.openPlanEventModal(byId('m')); });
    await act(async () => {
      document.querySelector('#planner-dynamic-modal .btn-save:not(#pe-recurrence-btn)').click();
      await new Promise(r => setTimeout(r, 50));
    });
    const master = byId('m');
    expect(master.recurrenceRule).toMatchObject({ interval: 2, startDate: '2026-09-14' });
    expect(['2026-09-28', '2026-10-05', '2026-10-12'].map(d => window.shouldEventOccurOnDate(master, d))).toEqual([true, false, true]);
  });

  const calendar = (...lines) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:u1', 'SUMMARY:Review\\, part 1', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

  it('a subscribed calendar is converted to local time once', () => {
    load('Europe/Berlin');
    installCalendarSyncModule();
    const parsed = window.CalendarSyncService.parseICS(calendar('DTSTART:20260916T140000Z', 'DTEND:20260916T150000Z', 'DESCRIPTION:Agenda', 'BEGIN:VALARM', 'DESCRIPTION:Reminder', 'END:VALARM'), { id: 'f' });
    expect(parsed[0]).toMatchObject({ startTime: '16:00', endTime: '17:00', description: 'Agenda' });
    expect(window.normalizePlannerProposals(parsed)[0]).toMatchObject({ date: '2026-09-16', startTime: '16:00', endTime: '17:00' });
    const leave = window.CalendarSyncService.parseICS(calendar('DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260919'), { id: 'f' });
    expect(window.normalizePlannerProposals(leave)[0]).toMatchObject({ date: '2026-09-16', endDate: '2026-09-18', allDay: true });
  });

  it('the import worker reads local, named and UTC times', async () => {
    load('Europe/Berlin');
    const { SyncWorkerEngine } = await import('../../js/app-sync-worker.js').then(m => (m.SyncWorkerEngine ? m : window));
    const read = async (...lines) => (await SyncWorkerEngine.parseCalendarResults(calendar(...lines), 'ics', { timezoneNames: utils.WINDOWS_TIMEZONES }))[0];
    expect(await read('DTSTART:20260916T100000', 'DTEND:20260916T110000')).toMatchObject({ title: 'Review, part 1', startTime: '10:00', endTime: '11:00' });
    expect(await read('DTSTART:20260916T100000Z', 'DTEND:20260916T110000Z')).toMatchObject({ startTime: '12:00', endTime: '13:00' });
    expect(await read('DTSTART;TZID=America/New_York:20260916T100000', 'DTEND;TZID=America/New_York:20260916T110000')).toMatchObject({ startTime: '16:00' });
    expect(await read('DTSTART;TZID="Eastern Standard Time":20260916T100000', 'DTEND;TZID="Eastern Standard Time":20260916T110000')).toMatchObject({ startTime: '16:00' });
    expect(await read('DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260917')).toMatchObject({ allDay: true, startTime: '00:00', endTime: '23:59' });
  });

  it('a script result with a timezone is converted once on its way through the worker and the planner', async () => {
    load('Europe/Berlin');
    const { SyncWorkerEngine } = await import('../../js/app-sync-worker.js').then(m => (m.SyncWorkerEngine ? m : window));
    const items = SyncWorkerEngine.normalizeProposals([{ id: 'x', title: 'Call', date: '2026-09-16', startTime: '10:00', endTime: '11:00', timezone: 'America/New_York' }]);
    expect(window.normalizePlannerProposals(items)[0]).toMatchObject({ startTime: '16:00', endTime: '17:00' });
  });

  it('a new weekly event repeats on the day it was moved to in the dialog', async () => {
    load();
    act(() => { window.openPlanEventModal({ title: 'Weekly', type: 'work', date: '2026-09-16', startTime: '10:00', endTime: '11:00' }, false); });
    fireEvent.change(document.getElementById('pe-date'), { target: { value: '2026-09-18' } });
    fireEvent.click(document.getElementById('pe-recurrence-btn'));
    fireEvent.click(document.getElementById('pe-recurrence-enabled'));
    fireEvent.click(document.querySelector('#pe-recurrence-overlay .btn-save'));
    document.querySelector('#planner-dynamic-modal .modal-actions .btn-save').click();
    await vi.waitFor(() => expect(window.plannerEvents.length).toBeGreaterThan(0), { timeout: 1500 });
    const master = window.plannerEvents.find(e => e.date === '2026-09-18');
    expect(['2026-09-23', '2026-09-25'].map(d => window.shouldEventOccurOnDate(master, d))).toEqual([false, true]);
  });

  it('auto-balance keeps the link to the task, and a task too long for the day does not stop the others', async () => {
    load();
    global.todosManifest = window.todosManifest = [{ id: 't1', title: 'Call the bank', priority: 'High' }];
    const slots = window.PlannerScheduler.simulateSchedule({
      candidateTodos: [{ id: 'long', title: 'Long', durationMins: 900 }, { id: 't1', title: 'Call the bank', durationMins: 30 }],
      targetDays: ['2026-09-17'], workStart: '09:00', workEnd: '18:00', eventsList: []
    });
    expect(slots.map(s => [s.todo.id, s.startTime])).toEqual([['t1', '09:00']]);
    await window.PlannerScheduler.applyAssignments(slots);
    await window.savePlanner();
    expect(window.plannerEvents[0]).toMatchObject({ type: 'todo', todoId: 't1', startTime: '09:00' });
  });

  it('auto-balance leaves days of absence free, and a nudge keeps a block over midnight whole', () => {
    load();
    const leave = [event('off', '2026-09-17', { type: 'ooo', allDay: true, endDate: '2026-09-18', startTime: '00:00', endTime: '23:59' })];
    expect(['2026-09-17', '2026-09-18', '2026-09-21'].map(d => window.PlannerScheduler.findAvailableGaps(d, '09:00', '18:00', leave).length)).toEqual([0, 0, 1]);
    window.plannerEvents = [event('a', '2026-09-16', { startTime: '22:00', endTime: '01:00' })];
    window.selectedPlannerEventId = global.selectedPlannerEventId = 'a';
    window.nudgePlannerSelectedEventTime(15);
    expect(byId('a')).toMatchObject({ startTime: '22:15', endTime: '01:15' });
  });

  it('grabbing the edge of a card without moving it keeps its time', () => {
    load();
    window.plannerEvents = [event('a', '2026-09-16')];
    document.body.insertAdjacentHTML('beforeend', '<div class="planner-day-col"><div class="planner-event-card"><span></span></div></div>');
    const card = document.querySelector('.planner-event-card');
    Object.assign(card, { _pendingStartTime: '07:00', _pendingEndTime: '08:00' }); // left over from an earlier drag
    window._startPlannerEventResize({ stopPropagation() {}, preventDefault() {}, currentTarget: card.firstChild, clientY: 0 }, 'a', 'bottom');
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(byId('a')).toMatchObject({ startTime: '10:00', endTime: '10:30' });
  });

  // Other planner tests register these fields themselves, which hid that the real dialogs did not:
  // the planner then read no tags and no people, and saving any event removed them.
  it('the real dialogs register the tag and people fields that the planner reads', () => {
    load();
    const fields = prefix => ['group-tags', 'major-tags', 'topic-tags', 'collaborators-list'].map(name => `${prefix}-${name}`);
    const check = ids => ids.forEach((id) => {
      expect(document.getElementById(id), id).not.toBeNull();
      expect(getContainerElement(id), id).toBe(document.getElementById(id));
    });
    window.plannerEvents = [event('m', '2026-09-14', { recurrenceId: 'r', recurrenceRule: { interval: 1, unit: 'week', until: null } })];
    act(() => { window.openPlanEventModal(byId('m')); });
    check([...fields('pe'), 'pe-title', 'pe-note-id', 'pe-linked-note-ids']);
    act(() => { window.openPlannerSeriesModal('r'); });
    check(fields('ps'));
  });
});
