import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadCalendar } from '../../electron/remote-calendar.js';
import { installCalendarSyncModule } from '../../src/modules/calendarSync';
import { occurrenceDates } from '../../src/services/icsRecurrence';
import '../../src/modules/utils';

const calendar = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');

describe('The desktop app downloads calendars', () => {
  const answer = (body, status = 200) => vi.fn(async () => new Response(body, { status }));
  const ics = calendar(['UID:a', 'SUMMARY:A', 'DTSTART:20261228T090000Z']);

  it('without sign-in data', async () => {
    const fetchFn = answer(`\uFEFF${ics}`);
    expect(await downloadCalendar('https://calendar.example/secret/basic.ics', fetchFn)).toBe(ics);
    expect(fetchFn.mock.calls[0][1].credentials).toBe('omit');
  });

  it('but gives the window nothing else from the network, and sends no address unprotected', async () => {
    for (const body of ['<html>Sign in BEGIN:VCALENDAR</html>', '{"secret":1}', '']) {
      expect(await downloadCalendar('https://a.example/x', answer(body))).toBeNull();
    }
    expect(await downloadCalendar('https://a.example/x', answer(ics, 403))).toBeNull();
    expect(await downloadCalendar('https://a.example/x', vi.fn().mockRejectedValue(new Error('offline')))).toBeNull();
    const fetchFn = answer(ics);
    for (const url of ['http://a.example/x', 'file:///etc/passwd', '', null]) expect(await downloadCalendar(url, fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('only for the app’s own pages', () => {
    expect(fs.readFileSync('electron/main.js', 'utf8'))
      .toMatch(/handle\('download-calendar', async \(event, url\) => \{\s+if \(!isAuthorizedSender\(event\.sender\)\) throw/);
    expect(fs.readFileSync('electron/preload.cjs', 'utf8')).toContain("invoke('download-calendar', url)");
  });
});

describe('Dates of a repeating event', () => {
  const dates = (rule, start, from = start, to = '2027-12-31') => occurrenceDates(rule, start, from, to);

  it.each([
    ['FREQ=DAILY;COUNT=3', '2026-12-30', ['2026-12-30', '2026-12-31', '2027-01-01']],
    ['FREQ=DAILY;INTERVAL=2;BYDAY=MO,WE;COUNT=3', '2026-12-28', ['2026-12-28', '2026-12-30', '2027-01-11']],
    ['FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=4', '2026-12-28', ['2026-12-28', '2026-12-30', '2027-01-01', '2027-01-04']],
    // The example in RFC 5545 for a week that starts on another day
    ['FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO', '1997-08-05', ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24']],
    ['FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU', '1997-08-05', ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31']],
    ['FREQ=MONTHLY;COUNT=3', '2027-01-31', ['2027-01-31', '2027-03-31', '2027-05-31']],
    ['FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3', '2027-01-31', ['2027-01-31', '2027-02-28', '2027-03-31']],
    ['FREQ=MONTHLY;BYDAY=2TU;COUNT=2', '2027-01-12', ['2027-01-12', '2027-02-09']],
    ['FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2;COUNT=2', '2027-01-12', ['2027-01-12', '2027-02-09']],
    ['FREQ=MONTHLY;BYDAY=-1FR;COUNT=2', '2027-01-29', ['2027-01-29', '2027-02-26']],
    ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2', '2027-01-29', ['2027-01-29', '2027-02-26']],
    ['FREQ=YEARLY;COUNT=2', '2024-02-29', ['2024-02-29']],
    ['FREQ=YEARLY;BYMONTH=11;BYDAY=4TH;COUNT=2', '2026-11-26', ['2026-11-26', '2027-11-25']],
  ])('%s', (rule, start, expected) => {
    expect(dates(rule, start)).toEqual(expected);
  });

  it('are counted from the start of the series, also if that was long ago', () => {
    expect(dates('FREQ=DAILY;COUNT=10', '2026-12-20', '2026-12-28')).toEqual(['2026-12-28', '2026-12-29']);
    expect(dates('FREQ=WEEKLY;INTERVAL=2', '2020-01-06', '2026-12-28', '2027-01-15')).toEqual(['2026-12-28', '2027-01-11']);
  });

  it('are unknown for a rule that is not supported', () => {
    for (const rule of ['FREQ=HOURLY', 'FREQ=YEARLY;BYWEEKNO=3', 'FREQ=DAILY;INTERVAL=0', 'nonsense', 'FREQ=WEEKLY;BYDAY=XX']) {
      expect(dates(rule, '2026-12-28')).toBeNull();
    }
  });
});

describe('Calendar subscriptions', () => {
  let sync, content, written;
  const URL = 'webcal://calendar.example/secret/basic.ics';
  const berlin = (value) => `;TZID=Europe/Berlin:${value}`;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 12), toFake: ['Date', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] });
    window.t = globalThis.t = (key) => key;
    window.settings = globalThis.settings = { calendarSync: { enabled: true, feeds: [] } };
    window.saveSettings = globalThis.saveSettings = vi.fn(async () => {});
    globalThis.plannerEvents = [];
    written = [];
    globalThis.StorageAPI = {
      readPlannerProposals: async () => ({ proposals: written }),
      writePlannerProposals: async ({ proposals }) => { written = proposals; },
    };
    window.electronAPI = { downloadCalendar: vi.fn(async () => content) };
    globalThis.fetch = vi.fn(async () => { throw new Error('no other service'); });
    installCalendarSyncModule();
    sync = window.CalendarSyncService;
  });
  afterEach(() => {
    sync.stopAutoSync();
    vi.useRealTimers();
    for (const name of ['electronAPI', 'settings', 'saveSettings']) delete window[name];
    for (const name of ['StorageAPI', 'plannerEvents']) delete globalThis[name];
  });
  const instant = (text) => new Date(text).getTime();
  const starts = (events) => events.map((event) => new Date(`${event.date}T${event.startTime}`).getTime()).sort();

  it('load through the desktop app only, and bring the events into the proposals', async () => {
    content = calendar(['UID:a', 'SUMMARY:Review', 'DTSTART:20261229T090000Z', 'DTEND:20261229T100000Z']);
    const feed = await sync.addFeed({ name: 'Work', url: URL });
    expect(window.electronAPI.downloadCalendar).toHaveBeenCalledWith('https://calendar.example/secret/basic.ics');
    expect(fetch).not.toHaveBeenCalled();
    expect(feed).toMatchObject({ lastError: null, eventCount: 1 });
    expect(written).toEqual([expect.objectContaining({ title: 'Review', status: 'pending', source: 'WebCal: Work' })]);
    await sync.syncFeed(feed.id);
    expect(written).toHaveLength(1);
  });

  it('are loaded again regularly, from the first one on', async () => {
    content = calendar();
    sync.startAutoSync();
    await sync.addFeed({ name: 'Work', url: URL });
    window.electronAPI.downloadCalendar.mockClear();
    await vi.advanceTimersByTimeAsync(15 * 60000 + 100);
    expect(window.electronAPI.downloadCalendar.mock.calls.length).toBeGreaterThanOrEqual(2); // shortly after, then every 15 minutes
  });

  it('keep the reason if a calendar cannot be loaded', async () => {
    content = null;
    expect((await sync.addFeed({ name: 'Work', url: URL })).lastError).toBe('planner.calendarFetchFailed');
    expect(written).toEqual([]);
  });

  it('explain in the browser version that they need the desktop app, and change nothing', async () => {
    delete window.electronAPI;
    await expect(sync.addFeed({ name: 'Work', url: URL })).rejects.toThrow('planner.calendarLinksDesktopOnly');
    await expect(sync.testCalendarFeed(URL)).rejects.toThrow('planner.calendarLinksDesktopOnly');
    expect(settings.calendarSync.feeds).toEqual([]);
    settings.calendarSync.feeds = [{ id: 'f', name: 'From the desktop', url: URL, enabled: true, lastError: null }];
    await expect(sync.syncFeed('f')).rejects.toThrow('planner.calendarLinksDesktopOnly');
    sync.startAutoSync();
    expect(sync._pollTimer).toBeNull();
    expect(settings.calendarSync.feeds[0].lastError).toBeNull();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('bring the next two weeks, not the whole history', () => {
    const on = (day) => [`UID:${day}`, `SUMMARY:${day}`, `DTSTART;VALUE=DATE:${day}`];
    const events = sync.parseFeed(calendar(
      on('20190101'), on('20261226'), on('20261227'), on('20270111'), on('20270112'),
      ['UID:trip', 'SUMMARY:trip', 'DTSTART;VALUE=DATE:20261220', 'DTEND;VALUE=DATE:20261230'],
    ));
    expect(events.map((event) => event.title)).toEqual(['20261227', '20270111', 'trip']);
  });

  it('bring each date of a series, without deleted ones and with moved ones at their new time', () => {
    const events = sync.parseFeed(calendar(
      ['UID:s', 'SUMMARY:Standup', `DTSTART${berlin('20200106T090000')}`, `DTEND${berlin('20200106T091500')}`, 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE',
        `EXDATE${berlin('20261230T090000')}`, 'EXDATE:20270111T080000Z'],
      ['UID:s', 'SUMMARY:Standup moved', 'RECURRENCE-ID:20270104T080000Z', `DTSTART${berlin('20270105T110000')}`, `DTEND${berlin('20270105T113000')}`],
      ['UID:s', 'SUMMARY:Standup', 'STATUS:CANCELLED', `RECURRENCE-ID${berlin('20270106T090000')}`, `DTSTART${berlin('20270106T090000')}`],
    ), { id: 'f' });
    expect(starts(events)).toEqual([instant('2026-12-28T08:00:00Z'), instant('2027-01-05T10:00:00Z')]);
    expect(events.map((event) => event.duration)).toEqual([15, 30]);
    expect(new Set(events.map((event) => event.id)).size).toBe(2);
  });

  it('end a series at its last date, in whatever way that is written', () => {
    const count = (until) => sync.parseFeed(calendar(['UID:s', 'SUMMARY:S', `DTSTART${berlin('20261228T090000')}`, `RRULE:FREQ=DAILY;UNTIL=${until}`])).length;
    expect(count('20261230T080000Z')).toBe(3);
    expect(count('20261230T075900Z')).toBe(2);
    expect(count('20261230')).toBe(3);
  });

  it('tell long ids of a series apart, which Outlook uses', () => {
    const uid = `040000008200E00074C5B7101A82E008${'0'.repeat(70)}`;
    const series = (end) => [`UID:${uid}${end}`, `SUMMARY:${end}`, 'DTSTART:20261228T090000Z', 'RRULE:FREQ=DAILY;COUNT=5'];
    const ids = sync.parseFeed(calendar(series('A1'), series('B2')), { id: 'feed-1766950000000-abcd' }).map((event) => event.id);
    expect(new Set(ids.map((id) => id.slice(0, 128))).size).toBe(10);
    expect(ids.every((id) => id.length <= 128)).toBe(true);
  });

  it('understand quoted time zone names that contain a colon', () => {
    const [event] = sync.parseFeed(calendar(['UID:q', 'SUMMARY:Q', 'DTSTART;TZID="(UTC+01:00) Somewhere":20261229T090000']));
    expect(event).toMatchObject({ title: 'Q', date: '2026-12-29' });
  });

  it('leave an imported calendar file as it is', () => {
    const text = calendar(['UID:s', 'SUMMARY:S', 'DTSTART;VALUE=DATE:20190101', 'RRULE:FREQ=DAILY']);
    expect(sync.parseICS(text, { id: 'f' }).map(({ id, date }) => [id, date])).toEqual([['webcal-f-s', '2019-01-01']]);
  });
});

it('No outside service gets to see calendar addresses', () => {
  const files = fs.readdirSync('src', { recursive: true }).filter((name) => /\.tsx?$/.test(name));
  for (const name of files) expect(fs.readFileSync(`src/${name}`, 'utf8')).not.toMatch(/allorigins|corsproxy/i);
});
