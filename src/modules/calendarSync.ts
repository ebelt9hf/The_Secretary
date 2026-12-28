/**
 * Secretary Calendar Synchronization Engine (WebCal / iCal & Local OS Calendar Helper)
 * Replaces legacy `js/app-calendar-sync.js`.
 *
 * Supports:
 * 1. Subscribed WebCal / iCal URL Feeds (Google Calendar, Outlook.com/M365, Apple iCloud).
 *    - Automatic protocol scheme normalization (webcal:// -> https://)
 *    - Download by the desktop app; websites may not read other sites' calendars
 *    - RFC 5545 line unfolding, VEVENT parsing, repeating events, all-day event detection & type inference
 *    - Deduplication against planner-proposals.json and active planner events
 * 2. Local OS Calendar Sync Helper (Corporate Outlook & macOS Calendar)
 *    - Status reporting for planner-proposals.json
 *    - 1-click execution commands & scheduled sync instructions
 */

import { getExternalAgentFilePicker, setCalendarExternalStatusStore } from '../store/prefsStore';
import { daysBetween, occurrenceDates, shiftDate } from '../services/icsRecurrence';
import { WINDOWS_TIMEZONES } from './utils';
import type { CalendarExternalStatus } from '../types/secretary';

interface CalendarFeed {
  id: string;
  name: string;
  url: string;
  color?: string;
  enabled: boolean;
  lastSynced?: number | null;
  eventCount?: number;
  lastError?: string | null;
}

interface CalendarSyncConfig {
  enabled: boolean;
  feeds: CalendarFeed[];
  pollIntervalMinutes: number;
  mode: string;
  watchedFolderPath?: string;
}

interface CalendarSyncSettingsShape {
  calendarSync?: Partial<CalendarSyncConfig>;
  ui?: {
    calendarSync?: Partial<CalendarSyncConfig>;
  };
  folder?: {
    path?: string;
    last?: string | null;
  };
}

interface ParsedCalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: number;
  type: string;
  description: string;
  source: string;
  status: string;
  allDay: boolean;
  endDate?: string;
  timezone?: string;
  [key: string]: unknown;
}

interface ICSDateResult {
  date: string;
  time: string;
  allDay: boolean;
  endDate?: string;
  isUtc: boolean;
  timezone?: string;
  timestamp?: number;
}

interface ExternalFileHandle {
  getFile: () => Promise<File>;
  createWritable?: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
}

interface ExternalDirectoryHandle {
  name: string;
  path?: string;
  getFileHandle: (name: string, opts?: { create?: boolean }) => Promise<ExternalFileHandle>;
}

interface WatchedFolderInfo {
  type: 'custom' | 'notes' | 'none';
  name: string;
  handle: ExternalDirectoryHandle | null;
  isDefault: boolean;
  mode: 'firebase' | 'local';
}

interface ExtendedAppBridge {
  calendarSync?: {
    isSupported?: () => boolean;
    runLocalSyncScript?: (workspacePath?: string) => Promise<{ success?: boolean; error?: string }>;
    getSyncScriptPath?: () => Promise<string | null>;
  };
  fs?: {
    getWorkspacePath?: () => Promise<{ path?: string } | null>;
  };
}

declare let settings: CalendarSyncSettingsShape | undefined;
declare let rootHandle: ExternalDirectoryHandle | null | undefined;
declare const plannerEvents: Array<{ proposalId?: string; [key: string]: unknown }> | undefined;
declare const process: { platform?: string } | undefined;

declare const StorageAPI: {
  readPlannerProposals?: () => Promise<{ _notice?: string; version?: number; proposals?: Array<{ id?: string; [key: string]: unknown }> } | Array<{ id?: string; [key: string]: unknown }>>;
  writePlannerProposals?: (payload: unknown) => Promise<void>;
  getStorageEngine?: () => string;
};

declare const SyncWorkerEngine: {
  parseCalendarResults?: (text: string, fileType: string, opts?: Record<string, unknown>) => Promise<unknown>;
} | undefined;

declare function saveSettings(): Promise<void>;
declare function convertEventToLocalTime(
  date: string,
  startTime: string,
  endTime: string | null,
  timezone: string,
): { date?: string; startTime?: string; timestamp?: number } | null;
declare function t(key: string, vars?: Record<string, string | number>): string;
declare function inferPlannerEventType(title: string, description: string): string;
declare function loadPlannerProposals(): Promise<void>;
declare function renderPlanner(): void;
declare function toast(msg: string, isError?: boolean): void;
declare function checkPlannerRefresh(): Promise<void>;
declare function updateExternalAgentPromptDisplay(): void;

const calWinRec = (): Record<string, unknown> => window as unknown as Record<string, unknown>;

export function installCalendarSyncModule(): void {
(function (global: Record<string, unknown>) {
  'use strict';

  const MIN_POLL_INTERVAL_MINS = 5;
  const DEFAULT_POLL_INTERVAL_MINS = 15;
  // As the local calendar helper: a whole calendar can hold years of events
  const FEED_DAYS_BACK = 1;
  const FEED_DAYS_AHEAD = 14;

  const feedLoader = (): ((url: string) => Promise<string | null>) | undefined =>
    (global.electronAPI as { downloadCalendar?: (url: string) => Promise<string | null> } | undefined)?.downloadCalendar;

  const CalendarSyncService = {
    _pollTimer: null as ReturnType<typeof setInterval> | null,
    _initialSyncTimer: null as ReturnType<typeof setTimeout> | null,
    _lastSyncTs: 0,
    _isSyncing: false,

    /**
     * Normalize URL schemes (webcal:// and webcals:// to https://)
     * and validate format.
     */
    normalizeCalendarUrl(url: string): string {
      if (!url || typeof url !== 'string') return '';
      let cleaned = url.trim();
      if (/^webcal:\/\//i.test(cleaned)) {
        cleaned = 'https://' + cleaned.slice(9);
      } else if (/^webcals:\/\//i.test(cleaned)) {
        cleaned = 'https://' + cleaned.slice(10);
      }
      return cleaned;
    },

    /**
     * Validate calendar URL structure.
     * Enforces https:// protocol and blocks loopback/local addresses to protect against SSRF.
     */
    isValidCalendarUrl(url: string): boolean {
      const normalized = this.normalizeCalendarUrl(url);
      try {
        const parsed = new URL(normalized);
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '0.0.0.0' ||
          host === '::1' ||
          host.endsWith('.localhost') ||
          host.endsWith('.local')
        ) {
          return false;
        }
        return true;
      } catch (_e) {
        return false;
      }
    },

    /**
     * Retrieve calendar sync configuration from settings.
     */
    getConfig(): CalendarSyncConfig {
      const s: CalendarSyncSettingsShape = (typeof settings !== 'undefined' && settings) || {};
      const cs: Partial<CalendarSyncConfig> = s.calendarSync || (s.ui && s.ui.calendarSync) || {};
      return {
        enabled: cs.enabled !== false,
        feeds: Array.isArray(cs.feeds) ? cs.feeds : [],
        pollIntervalMinutes: Math.max(MIN_POLL_INTERVAL_MINS, Number(cs.pollIntervalMinutes) || DEFAULT_POLL_INTERVAL_MINS),
        mode: cs.mode || 'proposals', // 'proposals' (default safe review) or 'planner'
        ...(typeof cs.watchedFolderPath === 'string' ? { watchedFolderPath: cs.watchedFolderPath } : {}),
      };
    },

    /**
     * Persist calendar sync configuration to settings.
     */
    async saveConfig(config: CalendarSyncConfig): Promise<void> {
      if (typeof settings === 'undefined' || !settings) return;
      if (!settings.calendarSync) settings.calendarSync = {};
      settings.calendarSync.enabled = config.enabled !== false;
      settings.calendarSync.feeds = Array.isArray(config.feeds) ? config.feeds : [];
      settings.calendarSync.pollIntervalMinutes = Math.max(MIN_POLL_INTERVAL_MINS, Number(config.pollIntervalMinutes) || DEFAULT_POLL_INTERVAL_MINS);
      settings.calendarSync.mode = config.mode || 'proposals';
      if (typeof config.watchedFolderPath === 'string') {
        settings.calendarSync.watchedFolderPath = config.watchedFolderPath;
      } else {
        delete settings.calendarSync.watchedFolderPath;
      }

      if (typeof saveSettings === 'function') {
        await saveSettings();
      }
    },

    /** Calendar servers do not let websites read them, so only the desktop app can load a subscription. */
    canLoadFeeds(): boolean {
      return Boolean(feedLoader());
    },

    async fetchFeedContent(url: string): Promise<string> {
      const normalizedUrl = this.normalizeCalendarUrl(url);
      if (!this.isValidCalendarUrl(normalizedUrl)) {
        throw new Error(t('prefs.invalidCalendarUrl'));
      }
      const load = feedLoader();
      if (!load) throw new Error(t('planner.calendarLinksDesktopOnly'));
      const text = await load(normalizedUrl).catch(() => null);
      if (!text) throw new Error(t('planner.calendarFetchFailed'));
      return text;
    },

    /** The events of a subscription around today, with every date of a repeating event. */
    parseFeed(icsText: string, feedInfo: { id?: string; name?: string } = {}): ParsedCalendarEvent[] {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      return this.parseICS(icsText, feedInfo, { from: shiftDate(today, -FEED_DAYS_BACK), to: shiftDate(today, FEED_DAYS_AHEAD) });
    },

    /**
     * Parse raw ICS string into structured event objects. With a range, only its events are returned, and
     * repeating events with each of their dates.
     */
    parseICS(
      icsText: string,
      feedInfo: { id?: string; name?: string } = {},
      range: { from: string; to: string } | null = null,
    ): ParsedCalendarEvent[] {
      if (!icsText || typeof icsText !== 'string') return [];

      // RFC 5545 Line unfolding: CRLF/LF followed by space or tab
      const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
      const lines = unfolded.split(/\r?\n/);

      const events: ParsedCalendarEvent[] = [];
      const entries: Array<Record<string, string>> = [];
      let inEvent = false;
      let nestedDepth = 0; // inside an alarm, which has a description of its own
      let currentProps: Record<string, string> = {};

      const unescapeICS = (val: string): string => {
        if (!val) return '';
        return val
          .replace(/\\n/gi, '\n')
          .replace(/\\,/g, ',')
          .replace(/\\;/g, ';')
          .replace(/\\\\/g, '\\');
      };

      // The end of an all-day event is the day after its last one
      const dayBefore = (dateStr: string): string => {
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
      };

      const parseICSDate = (raw: string | undefined, tzid: string | null = null): ICSDateResult | null => {
        if (!raw) return null;
        const clean = raw.trim();
        // Check for all-day date: YYYYMMDD
        const dateMatch = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
        if (dateMatch) {
          return {
            date: `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`,
            time: '00:00',
            allDay: true,
            isUtc: false
          };
        }
        // Timestamp: YYYYMMDDTHHMMSS or YYYYMMDDTHHMMSSZ
        const dtMatch = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?/);
        if (dtMatch) {
          const isUtc = dtMatch[7] === 'Z';
          if (isUtc) {
            const year = parseInt(dtMatch[1], 10);
            const month = parseInt(dtMatch[2], 10) - 1;
            const day = parseInt(dtMatch[3], 10);
            const hours = parseInt(dtMatch[4], 10);
            const minutes = parseInt(dtMatch[5], 10);
            const seconds = parseInt(dtMatch[6] || '0', 10);
            // Convert UTC timestamp into local client date and time
            const utcDate = new Date(Date.UTC(year, month, day, hours, minutes, seconds));
            const localY = utcDate.getFullYear();
            const localM = String(utcDate.getMonth() + 1).padStart(2, '0');
            const localD = String(utcDate.getDate()).padStart(2, '0');
            const localH = String(utcDate.getHours()).padStart(2, '0');
            const localMin = String(utcDate.getMinutes()).padStart(2, '0');
            return {
              date: `${localY}-${localM}-${localD}`,
              time: `${localH}:${localMin}`,
              allDay: false,
              isUtc: true,
              timezone: 'UTC',
              timestamp: utcDate.getTime()
            };
          }

          const rawDate = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`;
          const rawTime = `${dtMatch[4]}:${dtMatch[5]}`;

          if (tzid) {
            type ConvFn = (d: string, st: string, et: string | null, tz: string) => { date?: string; startTime?: string; timestamp?: number } | null;
            const globalConv = (global && typeof global.convertEventToLocalTime === 'function')
              ? (global.convertEventToLocalTime as ConvFn)
              : null;
            const gtConv = (typeof globalThis !== 'undefined' && typeof (globalThis as Record<string, unknown>).convertEventToLocalTime === 'function')
              ? ((globalThis as Record<string, unknown>).convertEventToLocalTime as ConvFn)
              : null;
            const convFn: ConvFn | null = (typeof convertEventToLocalTime === 'function')
              ? convertEventToLocalTime
              : (globalConv || gtConv);
            const conv = convFn ? convFn(rawDate, rawTime, null, tzid) : null;
            if (conv && conv.date && conv.startTime) {
              return {
                date: conv.date,
                time: conv.startTime,
                allDay: false,
                isUtc: false,
                timezone: tzid,
                timestamp: conv.timestamp || new Date(`${conv.date}T${conv.startTime}:00`).getTime()
              };
            }
          }

          return {
            date: rawDate,
            time: rawTime,
            allDay: false,
            isUtc: false,
            timezone: tzid || undefined,
            timestamp: new Date(`${rawDate}T${rawTime}:00`).getTime()
          };
        }
        return null;
      };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        if (inEvent && /^BEGIN:/i.test(line)) {
          nestedDepth++;
          continue;
        }
        if (nestedDepth > 0) {
          if (/^END:/i.test(line)) nestedDepth--;
          continue;
        }

        if (line.toUpperCase() === 'BEGIN:VEVENT') {
          inEvent = true;
          currentProps = {};
          continue;
        }

        if (line.toUpperCase() === 'END:VEVENT') {
          if (inEvent) {
            inEvent = false;
            entries.push(currentProps);
          }
          continue;
        }

        if (inEvent) {
          const colonIdx = line.match(/^(?:"[^"]*"|[^":])*/)![0].length; // a quoted time zone name can contain one
          if (colonIdx > 0 && colonIdx < line.length) {
            const keyPart = line.substring(0, colonIdx);
            const valPart = line.substring(colonIdx + 1);
            const keyName = keyPart.split(';')[0].trim().toUpperCase();
            const isFurtherException = keyName === 'EXDATE' && currentProps[keyName];
            currentProps[keyName] = isFurtherException ? `${currentProps[keyName]},${valPart}` : unescapeICS(valPart);
            const tzidMatch = keyPart.match(/TZID=("[^"]*"|[^;:]+)/i);
            if (tzidMatch) {
              currentProps[keyName + '_TZID'] = tzidMatch[1].replace(/["']/g, '').trim();
            }
          }
        }
      }

      // The same moment, however it is written: exceptions often name it in another time zone
      const momentOf = (raw: string | undefined, tzid: string | undefined): string => {
        const parsed = parseICSDate(raw, tzid);
        if (!parsed) return '';
        return parsed.allDay || !parsed.timestamp ? parsed.date : new Date(parsed.timestamp).toISOString().slice(0, 16);
      };
      const toRaw = (date: string, raw: string): string => date.replace(/-/g, '') + raw.trim().slice(8);
      const toDate = (raw: string): string => raw.trim().replace(/^(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3');

      const datesInRange = ({ from, to }: { from: string; to: string }): Array<Record<string, string>> => {
        const exceptions = new Map<string, Set<string>>();
        const addException = (uid: string, moment: string): void => {
          if (!exceptions.has(uid)) exceptions.set(uid, new Set());
          exceptions.get(uid)!.add(moment);
        };
        for (const entry of entries) {
          const uid = entry['UID'] || '';
          if (entry['RECURRENCE-ID']) addException(uid, momentOf(entry['RECURRENCE-ID'], entry['RECURRENCE-ID_TZID']));
          for (const raw of (entry['EXDATE'] || '').split(',')) if (raw) addException(uid, momentOf(raw, entry['EXDATE_TZID']));
        }
        return entries.flatMap((entry): Array<Record<string, string>> => {
          if (entry['RECURRENCE-ID']) return [{ ...entry, OCCURRENCE: momentOf(entry['RECURRENCE-ID'], entry['RECURRENCE-ID_TZID']) }];
          const startRaw = entry['DTSTART'];
          if (!entry['RRULE'] || !startRaw) return [entry];
          const start = toDate(startRaw);
          const end = entry['DTEND'] ? toDate(entry['DTEND']) : start;
          const length = daysBetween(start, end);
          const tzid = entry['DTSTART_TZID'];
          const untilRaw = entry['RRULE'].match(/UNTIL=([^;]+)/i)?.[1];
          const until = momentOf(untilRaw, tzid);
          // One day more on each side: the date can differ in the calendar's time zone
          const dates = occurrenceDates(entry['RRULE'], start, shiftDate(from, -length - 1), shiftDate(to, 1)) || [start];
          return dates.flatMap((date): Array<Record<string, string>> => {
            const DTSTART = toRaw(date, startRaw);
            const moment = momentOf(DTSTART, tzid);
            const isOver = until && (until.length === 10 ? date : moment) > until;
            const skipped = exceptions.get(entry['UID'] || '');
            if (isOver || skipped?.has(moment) || skipped?.has(date)) return [];
            const occurrence: Record<string, string> = { ...entry, DTSTART, OCCURRENCE: moment };
            if (entry['DTEND']) occurrence['DTEND'] = toRaw(shiftDate(date, length), entry['DTEND']);
            return [occurrence];
          });
        });
      };

      // Proposal ids are cut after 128 characters, and those of Outlook are long and differ only at the end
      const feedEventId = (uid: string, occurrence = ''): string => {
        const clean = (text: string): string => text.replace(/[^a-zA-Z0-9_-]/g, '_');
        const suffix = occurrence ? `-${occurrence.replace(/[-:]/g, '')}` : '';
        const prefix = `webcal-${feedInfo.id || 'feed'}-`;
        const full = `${prefix}${clean(uid)}${suffix}`;
        return full.length <= 128 ? full : `${prefix}${clean(uid).slice(-40)}-${this._hashString(uid)}${suffix}`;
      };

      for (const props of range ? datesInRange(range) : entries) {
        const status = (props['STATUS'] || '').toUpperCase();
        if (status === 'CANCELLED') continue;

        const summary = props['SUMMARY'] || (typeof t === 'function' ? t('planner.importedEvent') : 'Calendar Event');
        const dtStartRaw = props['DTSTART'];
        const dtEndRaw = props['DTEND'];
        const dtStartTzid = props['DTSTART_TZID'] || props['TZID'];
        const dtEndTzid = props['DTEND_TZID'] || props['TZID'] || dtStartTzid;
        const description = props['DESCRIPTION'] || '';
        const location = props['LOCATION'] || '';
        const uid = props['UID'] || '';

        const startParsed = parseICSDate(dtStartRaw, dtStartTzid);
        if (startParsed) {
          let endParsed = parseICSDate(dtEndRaw, dtEndTzid);
          let startTime = startParsed.time;
          let endTime = '17:00';
          let duration = 60;

          if (startParsed.allDay) {
            startTime = '00:00';
            endTime = '23:59';
            duration = 1440;
          } else if (endParsed && endParsed.time) {
            endTime = endParsed.time;
            if (startParsed.timestamp && endParsed.timestamp && endParsed.timestamp > startParsed.timestamp) {
              duration = Math.round((endParsed.timestamp - startParsed.timestamp) / 60000);
            } else if (endParsed.date === startParsed.date && endParsed.time !== startTime) {
              const [sh, sm] = startTime.split(':').map(Number);
              const [eh, em] = endTime.split(':').map(Number);
              const diff = (eh * 60 + em) - (sh * 60 + sm);
              duration = diff > 0 ? diff : 60;
            } else {
              duration = 60;
            }
          } else {
            const [sh, sm] = startTime.split(':').map(Number);
            const parseLength = calWinRec().parsePlannerDuration as ((raw: unknown, fallback: number) => number | null) | undefined;
            duration = parseLength?.(props['DURATION'], 60) || 60;
            const endMins = (sh * 60 + sm) + duration;
            const eh = String(Math.floor(endMins / 60) % 24).padStart(2, '0');
            const em = String(endMins % 60).padStart(2, '0');
            endTime = `${eh}:${em}`;
          }

          // Infer event type using planner helper or keyword heuristic
          const inferType = (typeof inferPlannerEventType === 'function')
            ? inferPlannerEventType(summary, description)
            : this._inferEventType(summary, description);

          const stableHash = this._hashString(`${summary}-${startParsed.date}-${startTime}`);
          const proposalId = range && uid
            ? feedEventId(uid, props['OCCURRENCE'])
            : `webcal-${feedInfo.id || 'feed'}-${uid ? uid.replace(/[^a-zA-Z0-9_-]/g, '_') : stableHash}`;

          events.push({
            id: proposalId,
            title: summary.slice(0, 300),
            date: startParsed.date,
            startTime,
            endTime,
            duration,
            type: inferType,
            description: description.slice(0, 1000) || (location ? `Location: ${location}` : ''),
            source: feedInfo.name ? `WebCal: ${feedInfo.name}` : 'WebCal Calendar',
            status: 'pending',
            allDay: startParsed.allDay || false,
            ...(startParsed.allDay && endParsed ? { endDate: dayBefore(endParsed.date) } : {}),
            ...(startParsed.timezone ? { timezone: startParsed.timezone } : {})
          });
        }
      }

      if (!range) return events;
      return events.filter((event) => event.date <= range.to && (event.endDate || event.date) >= range.from);
    },

    /**
     * Fallback event type classifier.
     */
    _inferEventType(title: string, description = ''): string {
      const combined = `${title} ${description}`.toLowerCase();
      if (/\b(prep|briefing|preparation|vorbereitung)\b/.test(combined)) return 'prep';
      if (/\b(call|meeting|zoom|teams|meet|webex|conference|huddle|1:1|demo|interview)\b/.test(combined)) return 'call';
      if (/\b(sync|standup|daily|retrospective|check-in)\b/.test(combined)) return 'sync';
      if (/\b(todo|task|action item)\b/.test(combined)) return 'todo';
      if (/\b(personal|lunch|gym|doctor|dentist|break|family|coffee|arzt)\b/.test(combined)) return 'personal';
      if (/\b(ooo|out of office|leave|urlaub|conges|holiday)\b/.test(combined)) return 'ooo';
      return 'work';
    },

    _hashString(str: string): string {
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
      }
      return Math.abs(hash).toString(36);
    },

    /**
     * Test a calendar feed URL and return event count without persisting.
     */
    async testCalendarFeed(url: string): Promise<{ success: boolean; eventCount: number; events: ParsedCalendarEvent[] }> {
      const text = await this.fetchFeedContent(url);
      const parsed = this.parseFeed(text, { name: 'Test Feed' });
      return {
        success: true,
        eventCount: parsed.length,
        events: parsed.slice(0, 5)
      };
    },

    /**
     * Synchronize a specific feed by ID into planner-proposals.json.
     */
    async syncFeed(feedId: string): Promise<{ success: boolean; feedName: string; totalEvents: number; added: number; skipped: number }> {
      const config = this.getConfig();
      const feed = config.feeds.find(f => f.id === feedId);
      if (!feed) throw new Error('Feed not found');
      // The settings are shared with the desktop app, where the subscription may work well
      if (!this.canLoadFeeds()) throw new Error(t('planner.calendarLinksDesktopOnly'));

      try {
        const text = await this.fetchFeedContent(feed.url);
        const parsedEvents = this.parseFeed(text, feed);

        // Merge proposals into planner-proposals.json
        const mergeResult = await this._mergeIntoProposals(parsedEvents);

        feed.lastSynced = Date.now();
        feed.eventCount = parsedEvents.length;
        feed.lastError = null;
        await this.saveConfig(config);

        return {
          success: true,
          feedName: feed.name,
          totalEvents: parsedEvents.length,
          added: mergeResult.added,
          skipped: mergeResult.skipped
        };
      } catch (err: unknown) {
        feed.lastError = err instanceof Error ? err.message : 'Sync failed';
        await this.saveConfig(config);
        throw err;
      }
    },

    /**
     * Synchronize all enabled calendar feeds.
     */
    async syncAllFeeds(force = false): Promise<{ success: boolean; added: number; skipped: number; total: number; errors?: string[] } | null> {
      if (this._isSyncing && !force) return null;
      this._isSyncing = true;

      const config = this.getConfig();
      if (!config.enabled || !config.feeds.length) {
        this._isSyncing = false;
        return { success: true, added: 0, skipped: 0, total: 0 };
      }

      let totalAdded = 0;
      let totalSkipped = 0;
      let totalEvents = 0;
      const errors: string[] = [];

      try {
        for (const feed of config.feeds) {
          if (!feed.enabled) continue;
          try {
            const res = await this.syncFeed(feed.id);
            totalAdded += res.added;
            totalSkipped += res.skipped;
            totalEvents += res.totalEvents;
          } catch (feedErr: unknown) {
            const msg = feedErr instanceof Error ? feedErr.message : String(feedErr);
            errors.push(`${feed.name}: ${msg}`);
          }
        }
        this._lastSyncTs = Date.now();
      } finally {
        this._isSyncing = false;
      }

      return {
        success: errors.length === 0,
        added: totalAdded,
        skipped: totalSkipped,
        total: totalEvents,
        errors
      };
    },

    /**
     * Merge parsed events into planner-proposals.json preserving existing entries.
     */
    async _mergeIntoProposals(newEvents: Array<{ id?: string; [key: string]: unknown }>): Promise<{ added: number; skipped: number }> {
      if (!Array.isArray(newEvents) || !newEvents.length) {
        return { added: 0, skipped: 0 };
      }

      let existingProposals: Array<{ id?: string; [key: string]: unknown }> = [];
      let rawData: { _notice?: string; version?: number; proposals?: Array<{ id?: string; [key: string]: unknown }> } | Array<{ id?: string; [key: string]: unknown }> | null = null;

      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readPlannerProposals === 'function') {
        try {
          rawData = await StorageAPI.readPlannerProposals();
          if (rawData && !Array.isArray(rawData) && Array.isArray(rawData.proposals)) {
            existingProposals = rawData.proposals;
          } else if (Array.isArray(rawData)) {
            existingProposals = rawData;
          }
        } catch (e) {
          console.warn('Could not read planner proposals for sync merge:', e);
        }
      }

      const existingIds = new Set<string>(
        existingProposals.map(p => p && p.id).filter((id): id is string => Boolean(id))
      );

      // Also check accepted events in plannerEvents to avoid re-proposing accepted meetings
      if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
        plannerEvents.forEach(e => {
          if (e && e.proposalId) existingIds.add(e.proposalId);
        });
      }

      let added = 0;
      let skipped = 0;

      for (const ev of newEvents) {
        if (ev.id && existingIds.has(ev.id)) {
          skipped++;
          continue;
        }
        existingProposals.push(ev);
        if (ev.id) existingIds.add(ev.id);
        added++;
      }

      if (added > 0 && typeof StorageAPI !== 'undefined' && typeof StorageAPI.writePlannerProposals === 'function') {
        const noticeObj = rawData && !Array.isArray(rawData) ? rawData : null;
        const payload = {
          _notice: (noticeObj && noticeObj._notice) || "IMPORTANT FOR AGENTS: Do NOT delete or overwrite existing proposed events in this file. Only append new proposals. Secretary tracks processed/accepted proposals by their unique 'id'.",
          version: (noticeObj && noticeObj.version) || 1,
          proposals: existingProposals
        };
        await StorageAPI.writePlannerProposals(payload);

        // Reload proposals in Planner if available
        if (typeof loadPlannerProposals === 'function') {
          await loadPlannerProposals();
          if (typeof renderPlanner === 'function') {
            renderPlanner();
          }
        }
      }

      return { added, skipped };
    },

    /**
     * Add a new feed to configuration.
     */
    async addFeed({ name, url, color = '#4f46e5', syncImmediately = true }: { name?: string; url: string; color?: string; syncImmediately?: boolean }): Promise<CalendarFeed> {
      const normalized = this.normalizeCalendarUrl(url);
      if (!this.isValidCalendarUrl(normalized)) {
        throw new Error(t('prefs.invalidCalendarUrl'));
      }

      if (!this.canLoadFeeds()) throw new Error(t('planner.calendarLinksDesktopOnly'));

      const config = this.getConfig();
      const newFeed: CalendarFeed = {
        id: 'feed-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        name: (name || 'Work Calendar').trim(),
        url: normalized,
        color: color || '#4f46e5',
        enabled: true,
        lastSynced: null,
        eventCount: 0,
        lastError: null
      };

      config.feeds.push(newFeed);
      await this.saveConfig(config);

      // Trigger initial sync if requested
      if (syncImmediately) {
        try {
          await this.syncFeed(newFeed.id);
        } catch (err) {
          console.warn('Initial feed sync encountered warning:', err); // the reason is in its lastError
        }
        if (!this._pollTimer) this.startAutoSync(); // it does not start without a subscription
      }

      return newFeed;
    },

    /**
     * Remove a feed by ID.
     */
    async removeFeed(feedId: string): Promise<void> {
      const config = this.getConfig();
      config.feeds = config.feeds.filter(f => f.id !== feedId);
      await this.saveConfig(config);
    },

    /**
     * Toggle feed enabled status.
     */
    async toggleFeed(feedId: string, enabled: boolean): Promise<void> {
      const config = this.getConfig();
      const feed = config.feeds.find(f => f.id === feedId);
      if (feed) {
        feed.enabled = enabled;
        await this.saveConfig(config);
      }
    },

    /**
     * Starts background auto-sync timer.
     */
    startAutoSync(): void {
      this.stopAutoSync();
      const config = this.getConfig();
      if (!config.enabled || !config.feeds.length || !this.canLoadFeeds()) return;

      const intervalMs = config.pollIntervalMinutes * 60 * 1000;
      this._pollTimer = setInterval(() => {
        this.syncAllFeeds();
      }, intervalMs);

      // Perform initial sync after short delay
      this._initialSyncTimer = setTimeout(() => {
        this.syncAllFeeds();
      }, 3000);
    },

    /**
     * Stops background auto-sync timers.
     */
    stopAutoSync(): void {
      if (this._initialSyncTimer) {
        clearTimeout(this._initialSyncTimer);
        this._initialSyncTimer = null;
      }
      if (this._pollTimer) {
        clearInterval(this._pollTimer);
        this._pollTimer = null;
      }
    },

    _externalFolderHandle: null as ExternalDirectoryHandle | null,
    _externalFolderTimer: null as ReturnType<typeof setInterval> | null,
    _externalLoadedInfo: null as { type: 'folder' | 'file'; name: string; count: number } | null,
    _platformOverride: null as 'win' | 'mac' | null,
    _customFolderPath: null as string | null,
    _detectedScriptPath: null as string | null,
    _detectedWorkspacePath: null as string | null,

    /**
     * Sets the automatically detected workspace folder path (e.g. from Electron AppBridge).
     */
    setDetectedWorkspacePath(newPath: string): void {
      if (typeof newPath === 'string' && newPath.trim()) {
        this._detectedWorkspacePath = newPath.trim();
        if (typeof this.updateExternalStatusUI === 'function') {
          this.updateExternalStatusUI();
        }
      }
    },

    /**
     * Sets the detected sync script path on disk (e.g. from Electron AppBridge).
     */
    setDetectedScriptPath(scriptPath: string): void {
      if (typeof scriptPath === 'string' && scriptPath.trim()) {
        this._detectedScriptPath = scriptPath.trim();
        if (typeof this.updateExternalStatusUI === 'function') {
          this.updateExternalStatusUI();
        }
      }
    },

    /**
     * Resolves the absolute path to the watched folder.
     * Checks custom user input, saved configuration, external folder handles, Electron bridge, and workspace settings.
     */
    getWatchedFolderPath(workspacePath = ''): string {
      if (workspacePath && typeof workspacePath === 'string' && workspacePath.trim()) {
        return workspacePath.trim();
      }
      if (this._customFolderPath && typeof this._customFolderPath === 'string' && this._customFolderPath.trim()) {
        return this._customFolderPath.trim();
      }
      const config = this.getConfig();
      if (config && config.watchedFolderPath && typeof config.watchedFolderPath === 'string' && config.watchedFolderPath.trim()) {
        return config.watchedFolderPath.trim();
      }
      if (this._externalFolderHandle && this._externalFolderHandle.path) {
        return this._externalFolderHandle.path;
      }
      if (this._detectedWorkspacePath && typeof this._detectedWorkspacePath === 'string' && this._detectedWorkspacePath.trim()) {
        return this._detectedWorkspacePath.trim();
      }
      if (typeof rootHandle !== 'undefined' && rootHandle && rootHandle.path) {
        return rootHandle.path;
      }
      if (typeof window !== 'undefined') {
        const win = calWinRec();
        if (typeof win.folderPath === 'string' && win.folderPath) return win.folderPath;
        if (typeof win.currentWorkspacePath === 'string' && win.currentWorkspacePath) return win.currentWorkspacePath;
      }
      if (typeof settings !== 'undefined') {
        if (settings?.folder?.path) return settings.folder.path;
        const last = settings?.folder?.last;
        if (last && (last.includes('/') || last.includes('\\') || /^[a-zA-Z]:/.test(last))) {
          return last;
        }
      }
      const info = this.getWatchedFolderInfo();
      if (info && info.name && info.name !== 'Local Notes Folder' && (info.name.includes('/') || info.name.includes('\\') || /^[a-zA-Z]:/.test(info.name))) {
        return info.name;
      }
      return '';
    },

    /**
     * Sets a custom absolute folder path for the watched folder (persisted in config).
     */
    async setWatchedFolderPath(newPath: string): Promise<void> {
      this._customFolderPath = (typeof newPath === 'string') ? newPath.trim() : '';
      const config = this.getConfig();
      config.watchedFolderPath = this._customFolderPath;
      await this.saveConfig(config);
      this.updateExternalStatusUI();
    },

    /**
     * Live handler for user typing or pasting into the watched folder path input.
     */
    handleCustomFolderPathInput(val: string): void {
      this._customFolderPath = (typeof val === 'string') ? val.trim() : '';
      const config = this.getConfig();
      config.watchedFolderPath = this._customFolderPath;
      this.saveConfig(config).catch(() => {});
      this.updateExternalStatusUI();
    },

    /**
     * Helper to format an absolute script path for Windows or macOS / Linux.
     * Returns empty string if no valid folder path is provided, preventing dummy placeholder paths.
     */
    _formatScriptPath(folderPath: string, scriptFileName: string, platform: 'win' | 'mac'): string {
      const isWin = platform === 'win';
      const path = (typeof folderPath === 'string') ? folderPath.trim() : '';

      if (!path) {
        return '';
      }

      if (path.toLowerCase().endsWith(scriptFileName.toLowerCase())) {
        return isWin ? path.replace(/\//g, '\\') : path.replace(/\\/g, '/');
      }
      if (isWin) {
        const winPath = path.replace(/\//g, '\\').replace(/\\+$/, '');
        return `${winPath}\\${scriptFileName}`;
      }
      const macPath = path.replace(/\\/g, '/').replace(/\/+$/, '');
      return `${macPath}/${scriptFileName}`;
    },

    /**
     * Determines current watched folder information based on active storage engine and folder handles.
     * In local filesystem mode: default is local notes folder (rootHandle / settings.folder.last).
     * In Firebase mode: requires explicit folder selection via linkExternalAgentFolder().
     */
    getWatchedFolderInfo(): WatchedFolderInfo {
      const isFirebase = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase');
      if (this._externalFolderHandle) {
        return {
          type: 'custom',
          name: this._externalFolderHandle.name || 'Custom Folder',
          handle: this._externalFolderHandle,
          isDefault: false,
          mode: isFirebase ? 'firebase' : 'local'
        };
      }
      if (!isFirebase) {
        const winFolderPath = typeof window !== 'undefined' ? (calWinRec().folderPath as string | undefined) : undefined;
        const name = (typeof rootHandle !== 'undefined' && rootHandle && rootHandle.name)
          || (typeof settings !== 'undefined' && settings?.folder?.last)
          || winFolderPath
          || 'Local Notes Folder';
        return {
          type: 'notes',
          name,
          handle: (typeof rootHandle !== 'undefined' && rootHandle) ? rootHandle : null,
          isDefault: true,
          mode: 'local'
        };
      }
      return {
        type: 'none',
        name: '',
        handle: null,
        isDefault: false,
        mode: 'firebase'
      };
    },

    /**
     * Reverts custom watched folder back to default notes workspace (in local mode).
     */
    resetWatchedFolderToDefault(): void {
      this.disconnectExternalAgentFolder();
      this._customFolderPath = null;
      const config = this.getConfig();
      if (config.watchedFolderPath) {
        delete config.watchedFolderPath;
        this.saveConfig(config).catch(() => {});
      }
      if (typeof toast === 'function') {
        const msg = (typeof t === 'function' ? t('prefs.resetWatchedFolderTooltip') : 'Reset to default notes folder');
        toast(msg);
      }
      this.updateExternalStatusUI();
    },

    /**
     * Sets platform override ('win' or 'mac') for command display.
     */
    setPlatformOverride(platform: string | null): void {
      this._platformOverride = (platform === 'win' || platform === 'mac') ? platform : null;
      this.updateExternalStatusUI();
    },

    /**
     * Detects if the current host environment is Windows.
     */
    isWindows(): boolean {
      if (typeof process !== 'undefined' && process?.platform) {
        return process.platform === 'win32';
      }
      if (typeof navigator !== 'undefined') {
        const ua = navigator.userAgent || '';
        const plat = navigator.platform || '';
        return /win/i.test(ua) || /win/i.test(plat);
      }
      return false;
    },

    /**
     * Generates terminal command to execute zero-dependency local sync script (macOS or Windows).
     * If inWatchedFolder is true, returns command with absolute path to the script in the watched folder.
     * Returns empty string if no watched folder path is resolved, preventing fake placeholder paths.
     */
    getLocalSyncCommand(workspacePath = '', targetPlatform: 'win' | 'mac' | null = null, inWatchedFolder = false): string {
      const activePlatform = targetPlatform || this._platformOverride;
      const isWin = activePlatform === 'win' || (activePlatform !== 'mac' && this.isWindows());
      const scriptFileName = isWin ? 'sync_local_calendar.ps1' : 'sync_local_calendar.sh';

      if (inWatchedFolder) {
        const resolvedPath = this.getWatchedFolderPath(workspacePath);
        if (!resolvedPath) {
          // If no folder path is observed, hide command (do not show fake C:\path\to\... paths)
          return '';
        }

        // If we detected the authentic script path on disk (e.g. via Electron bridge)
        if (this._detectedScriptPath && typeof this._detectedScriptPath === 'string') {
          const normScript = isWin ? this._detectedScriptPath.replace(/\//g, '\\') : this._detectedScriptPath.replace(/\\/g, '/');
          const normWs = isWin ? resolvedPath.replace(/\//g, '\\') : resolvedPath.replace(/\\/g, '/');
          const scriptFolder = isWin ? normScript.substring(0, normScript.lastIndexOf('\\')) : normScript.substring(0, normScript.lastIndexOf('/'));

          if (scriptFolder.toLowerCase() === normWs.toLowerCase()) {
            return isWin
              ? `powershell.exe -ExecutionPolicy Bypass -File "${normScript}"`
              : `bash "${normScript}"`;
          }
          const wsArg = isWin ? ` -Workspace "${normWs}"` : ` "${normWs}"`;
          return isWin
            ? `powershell.exe -ExecutionPolicy Bypass -File "${normScript}"${wsArg}`
            : `bash "${normScript}"${wsArg}`;
        }

        const scriptPath = this._formatScriptPath(resolvedPath, scriptFileName, isWin ? 'win' : 'mac');
        if (!scriptPath) return '';
        if (isWin) {
          return `powershell.exe -ExecutionPolicy Bypass -File "${scriptPath}"`;
        }
        return `bash "${scriptPath}"`;
      }
      if (isWin) {
        const wsArg = workspacePath ? ` -Workspace "${workspacePath}"` : '';
        return `powershell.exe -ExecutionPolicy Bypass -File .\\development\\sync_local_calendar.ps1${wsArg}`;
      }
      const wsArg = workspacePath ? ` "${workspacePath}"` : '';
      return `./development/sync_local_calendar.sh${wsArg}`;
    },

    /**
     * Returns full content of the zero-dependency macOS sync shell script.
     */
    getSyncScriptContent() {
      return `#!/usr/bin/env bash
# ==============================================================================
# Secretary Local Calendar Sync Helper (Zero-Dependency macOS Script)
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
if [ -f "\$SCRIPT_DIR/../app.html" ]; then
  WORKSPACE_DIR="\$(cd "\$SCRIPT_DIR/.." && pwd)"
else
  # Default to script directory when placed inside the watched notes folder
  WORKSPACE_DIR="\$SCRIPT_DIR"
fi

if [ -n "$1" ] && [ -d "$1" ]; then
  WORKSPACE_DIR="\$(cd "\$1" && pwd)"
fi

PROPOSALS_FILE="\$WORKSPACE_DIR/planner-proposals.json"

echo "🗓️ Secretary Calendar Sync Helper"
echo "📂 Workspace: \$WORKSPACE_DIR"
echo "📄 Target:    \$PROPOSALS_FILE"

if command -v python3 >/dev/null 2>&1 && [ -f "\$SCRIPT_DIR/sync_local_calendar.py" ]; then
  echo "🚀 Running via python3 sync helper..."
  exec python3 "\$SCRIPT_DIR/sync_local_calendar.py" --workspace "\$WORKSPACE_DIR" "\$@"
fi

echo "⚡ Running via native macOS AppleScript/JXA (zero dependencies required)..."

/usr/bin/osascript -l JavaScript - "\$WORKSPACE_DIR" << 'EOF'
function run(argv) {
  var wsDir = (argv && argv[0]) ? argv[0] : '.';
  var targetPath = wsDir + '/planner-proposals.json';

  ObjC.import('Foundation');

  // The proposals of other agents must not get lost, so a file that cannot be read is never replaced.
  function readProposals() {
    if (!$.NSFileManager.defaultManager.fileExistsAtPath(targetPath)) {
      return {
        "_notice": "IMPORTANT FOR AGENTS: Do NOT delete or overwrite existing proposed events in this file. Only append new proposals. Secretary tracks processed/accepted proposals by their unique 'id'.",
        "version": 1,
        "proposals": []
      };
    }
    var data = null;
    try {
      var text = $.NSString.stringWithContentsOfFileEncodingError(targetPath, $.NSUTF8StringEncoding, null);
      data = JSON.parse(ObjC.unwrap(text).replace(/^\\uFEFF/, ''));
    } catch (e) {}
    if (data && !Array.isArray(data) && data.proposals === undefined) data.proposals = [];
    if (!data || !Array.isArray(data.proposals)) {
      throw new Error('planner-proposals.json exists but could not be read, so nothing was changed. Wait a moment and try again, or repair the file.');
    }
    return data;
  }

  function writeProposals(data) {
    // "Atomically" writes a temporary file and then renames it
    if (!$(JSON.stringify(data, null, 2)).writeToFileAtomicallyEncodingError(targetPath, true, $.NSUTF8StringEncoding, null)) {
      throw new Error('planner-proposals.json could not be written, so nothing was changed.');
    }
  }

  function listIds(proposals) {
    var ids = {};
    proposals.forEach(function (p) { if (p && p.id) ids[p.id] = true; });
    return ids;
  }

  var existingIds = listIds(readProposals().proposals);

  var now = new Date();
  var lookahead = new Date();
  lookahead.setDate(now.getDate() + 14);

  var newEvents = [];

  function inferType(title, desc) {
    var c = (title + ' ' + (desc || '')).toLowerCase();
    if (/\\b(prep|briefing|preparation|vorbereitung)\\b/.test(c)) return 'prep';
    if (/\\b(call|meeting|zoom|teams|meet|webex|conference|huddle|1:1|1-on-1|interview|demo|client)\\b/.test(c)) return 'call';
    if (/\\b(sync|standup|daily|retrospective|check-in)\\b/.test(c)) return 'sync';
    if (/\\b(todo|task|action item)\\b/.test(c)) return 'todo';
    if (/\\b(personal|lunch|gym|doctor|dentist|break|vacation|holiday|arzt)\\b/.test(c)) return 'personal';
    if (/\\b(ooo|out of office|leave|urlaub|conges)\\b/.test(c)) return 'ooo';
    return 'work';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  try {
    var calApp = Application('Calendar');
    if (calApp) {
      var cals = calApp.calendars();
      for (var c = 0; c < cals.length; c++) {
        try {
          var evs = cals[c].events.which({
            _and: [
              { startDate: { _greaterThanEquals: now } },
              { startDate: { _lessThanEquals: lookahead } }
            ]
          })();
          for (var e = 0; e < evs.length; e++) {
            var ev = evs[e];
            var uid = ev.uid();
            var propId = 'apple-cal-' + (uid ? uid.replace(/[^a-zA-Z0-9_-]/g, '_') : Math.random().toString(36).slice(2));
            if (existingIds[propId]) continue;

            var sDate = ev.startDate();
            var eDate = ev.endDate();
            var allDay = ev.alldayEvent();
            var title = ev.summary() || 'Calendar Event';
            var desc = ev.description() || '';

            var y = sDate.getFullYear();
            var m = pad(sDate.getMonth() + 1);
            var d = pad(sDate.getDate());
            var dateStr = y + '-' + m + '-' + d;

            var startTime = allDay ? '00:00' : (pad(sDate.getHours()) + ':' + pad(sDate.getMinutes()));
            var endTime = allDay ? '23:59' : (pad(eDate.getHours()) + ':' + pad(eDate.getMinutes()));
            var duration = allDay ? 1440 : Math.max(15, Math.round((eDate.getTime() - sDate.getTime()) / 60000));

            newEvents.push({
              id: propId,
              title: title.slice(0, 300),
              date: dateStr,
              startTime: startTime,
              endTime: endTime,
              duration: duration,
              type: inferType(title, desc),
              description: desc.slice(0, 1000),
              source: 'Apple Calendar (Local)',
              status: 'pending'
            });
            existingIds[propId] = true;
          }
        } catch(calErr) {}
      }
    }
  } catch(e) {}

  try {
    var outlookApp = Application('Microsoft Outlook');
    if (outlookApp) {
      var oEvents = outlookApp.calendarEvents.which({
        _and: [
          { startTime: { _greaterThanEquals: now } },
          { startTime: { _lessThanEquals: lookahead } }
        ]
      })();
      for (var o = 0; o < oEvents.length; o++) {
        var oEv = oEvents[o];
        var oUid = oEv.id();
        var oPropId = 'outlook-desktop-' + oUid;
        if (existingIds[oPropId]) continue;

        var oStart = oEv.startTime();
        var oEnd = oEv.endTime();
        var oAllDay = oEv.isAllDayEvent();
        var oTitle = oEv.subject() || 'Outlook Meeting';
        var oContent = oEv.plainTextContent() || '';

        var oy = oStart.getFullYear();
        var om = pad(oStart.getMonth() + 1);
        var od = pad(oStart.getDate());
        var oDateStr = oy + '-' + om + '-' + od;

        var oStartTime = oAllDay ? '00:00' : (pad(oStart.getHours()) + ':' + pad(oStart.getMinutes()));
        var oEndTime = oAllDay ? '23:59' : (pad(oEnd.getHours()) + ':' + pad(oEnd.getMinutes()));
        var oDuration = oAllDay ? 1440 : Math.max(15, Math.round((oEnd.getTime() - oStart.getTime()) / 60000));

        newEvents.push({
          id: oPropId,
          title: oTitle.slice(0, 300),
          date: oDateStr,
          startTime: oStartTime,
          endTime: oEndTime,
          duration: oDuration,
          type: inferType(oTitle, oContent),
          description: oContent.slice(0, 1000),
          source: 'Outlook Desktop (Local)',
          status: 'pending'
        });
        existingIds[oPropId] = true;
      }
    }
  } catch(e) {}

  // Read again, because other agents can have added proposals in the meantime
  var current = readProposals();
  var currentIds = listIds(current.proposals);
  newEvents = newEvents.filter(function (p) { return !currentIds[p.id]; });

  if (newEvents.length > 0) {
    current.proposals = current.proposals.concat(newEvents);
    writeProposals(current);
    console.log('✓ Successfully synchronized ' + newEvents.length + ' new calendar events into planner-proposals.json');
  } else {
    console.log('✓ Calendar is up to date. No new proposals found.');
  }
}
EOF

echo "✨ Sync complete!"
`;
    },

    /**
     * Returns full content of the zero-dependency Windows PowerShell sync script.
     */
    getWindowsSyncScriptContent() {
      return `<#
.SYNOPSIS
Secretary Local Calendar Sync Helper for Windows (Zero-Dependency PowerShell Script)

.DESCRIPTION
Extracts upcoming calendar events from local Microsoft Outlook on Windows
into Secretary's planner-proposals.json.
#>

param(
    [string]$Workspace = "",
    [int]$Days = 14,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrWhiteSpace($Workspace)) {
    $Candidate = Split-Path -Parent $ScriptDir
    if (Test-Path -LiteralPath (Join-Path $Candidate "app.html")) {
        $WorkspaceDir = $Candidate
    } elseif (Test-Path -LiteralPath (Join-Path $ScriptDir "app.html")) {
        $WorkspaceDir = $ScriptDir
    } else {
        # Default to script directory when placed inside the watched notes folder
        $WorkspaceDir = $ScriptDir
    }
} else {
    $WorkspaceDir = (Resolve-Path -LiteralPath $Workspace).Path
}

$ProposalsFile = Join-Path $WorkspaceDir "planner-proposals.json"
$PlannerFile   = Join-Path $WorkspaceDir "planner.json"

Write-Host "🗓️ Secretary Calendar Sync Helper (Windows PowerShell)" -ForegroundColor Cyan
Write-Host "📂 Workspace: $WorkspaceDir"
Write-Host "📄 Target:    $ProposalsFile"

function Get-SecretaryEventType([string]$Title, [string]$Desc) {
    $c = "$Title $Desc".ToLower()
    if ($c -match '\\b(prep|briefing|preparation|vorbereitung)\\b') { return "prep" }
    if ($c -match '\\b(call|meeting|zoom|teams|meet|webex|conference|huddle|1:1|1-on-1|interview|demo|client)\\b') { return "call" }
    if ($c -match '\\b(sync|standup|daily|retrospective|check-in)\\b') { return "sync" }
    if ($c -match '\\b(todo|task|action item)\\b') { return "todo" }
    if ($c -match '\\b(personal|lunch|gym|doctor|dentist|break|vacation|holiday|arzt)\\b') { return "personal" }
    if ($c -match '\\b(ooo|out of office|leave|urlaub|conges)\\b') { return "ooo" }
    return "work"
}

function Get-SystemTimezoneString {
    try {
        $offset = [System.TimeZoneInfo]::Local.GetUtcOffset([DateTime]::Now)
        $sign = if ($offset.Ticks -ge 0) { "+" } else { "-" }
        $offsetStr = "{0}{1:D2}:{2:D2}" -f $sign, [Math]::Abs($offset.Hours), [Math]::Abs($offset.Minutes)
        $ianaProp = [System.TimeZoneInfo]::Local.GetType().GetProperty("IanaId")
        if ($ianaProp) {
            $ianaVal = $ianaProp.GetValue([System.TimeZoneInfo]::Local, $null)
            if (-not [string]::IsNullOrWhiteSpace($ianaVal)) { return $ianaVal }
        }
        return $offsetStr
    } catch {
        return "UTC"
    }
}

$TimezoneStr = Get-SystemTimezoneString

function Stop-Sync([string]$Message) {
    Write-Host $Message -ForegroundColor Red
    exit 1
}

# The proposals of other agents must not get lost, so a file that cannot be read is never replaced.
function Read-Proposals {
    if (-not (Test-Path -LiteralPath $ProposalsFile)) {
        return [PSCustomObject]@{
            _notice = "IMPORTANT FOR AGENTS: Do NOT delete or overwrite existing proposed events in this file. Only append new proposals. Secretary tracks processed/accepted proposals by their unique 'id' to prevent duplicate entries and calendar overlaps. External agents should provide the event's source timezone (e.g. 'timezone': 'America/New_York', 'UTC', '+02:00'). Secretary automatically converts proposals across timezones and midnight boundaries into the user's local timezone."
            version = 1
            proposals = @()
        }
    }
    $data = $null
    try {
        # Fail on invalid bytes instead of replacing them, and keep dates as they are written (PowerShell 7.5)
        $strictUtf8 = New-Object System.Text.UTF8Encoding($false, $true)
        $options = @{}
        if ((Get-Command ConvertFrom-Json).Parameters.ContainsKey("DateKind")) { $options["DateKind"] = "String" }
        $data = ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($ProposalsFile, $strictUtf8)) @options
    } catch {
        Write-Warning $_.Exception.Message
    }
    $isObject = $data -is [System.Management.Automation.PSCustomObject]
    if ($isObject -and $null -eq $data.PSObject.Properties["proposals"]) {
        Add-Member -InputObject $data -NotePropertyName "proposals" -NotePropertyValue @()
    }
    if (-not $isObject -or $data.proposals -isnot [array]) {
        Stop-Sync "planner-proposals.json exists but could not be read, so nothing was changed. Wait a moment and try again, or repair the file."
    }
    return $data
}

# Writes a temporary file and then renames it, so that nobody reads a half-written file.
function Write-Proposals($Data) {
    $tempFile = "$ProposalsFile.$PID.tmp"
    try {
        $json = ConvertTo-Json -InputObject $Data -Depth 100
        [System.IO.File]::WriteAllText($tempFile, $json, (New-Object System.Text.UTF8Encoding($false)))
        if (Test-Path -LiteralPath $ProposalsFile) {
            [System.IO.File]::Replace($tempFile, $ProposalsFile, [NullString]::Value)
        } else {
            [System.IO.File]::Move($tempFile, $ProposalsFile)
        }
    } catch {
        Remove-Item -LiteralPath $tempFile -ErrorAction SilentlyContinue
        Stop-Sync "planner-proposals.json could not be written, so nothing was changed: $($_.Exception.Message)"
    }
}

$ExistingIds = @{}
foreach ($p in (Read-Proposals).proposals) {
    if ($p.id) { $ExistingIds[$p.id] = $true }
}

if (Test-Path -LiteralPath $PlannerFile) {
    try {
        $rawPlanner = Get-Content -LiteralPath $PlannerFile -Raw -Encoding UTF8
        if (-not [string]::IsNullOrWhiteSpace($rawPlanner)) {
            $plannerJson = ConvertFrom-Json $rawPlanner
            if ($plannerJson -and $plannerJson.events) {
                foreach ($ev in $plannerJson.events) {
                    if ($ev.proposalId) { $ExistingIds[$ev.proposalId] = $true }
                }
            }
        }
    } catch {}
}

$NewEvents = [System.Collections.Generic.List[PSCustomObject]]::new()
$now = Get-Date
$startBoundary = $now.AddDays(-1)
$endBoundary   = $now.AddDays($Days)

Write-Host "🔍 Querying Microsoft Outlook from $($startBoundary.ToString('yyyy-MM-dd')) to $($endBoundary.ToString('yyyy-MM-dd'))..."

$outlook = $null
$calendar = $null

try {
    $outlook = New-Object -ComObject Outlook.Application -ErrorAction Stop
    $namespace = $outlook.GetNamespace("MAPI")
    $calendar = $namespace.GetDefaultFolder(9)
    $items = $calendar.Items
    $items.IncludeRecurrences = $true
    $items.Sort("[Start]")

    foreach ($item in $items) {
        try {
            if ($null -eq $item) { continue }
            $startVal = $item.Start
            if ($null -eq $startVal) { continue }
            $sDate = [datetime]$startVal
            if ($sDate -lt $startBoundary) { continue }
            if ($sDate -gt $endBoundary) { break }

            $title = if (-not [string]::IsNullOrWhiteSpace($item.Subject)) { [string]$item.Subject } else { "Outlook Meeting" }
            if ($title.Length -gt 300) { $title = $title.Substring(0, 300) }

            $isAllDay = [bool]$item.AllDayEvent
            $eDateVal = $item.End
            $eDate = if ($eDateVal) { [datetime]$eDateVal } else { $sDate.AddMinutes(60) }

            $dateStr   = $sDate.ToString("yyyy-MM-dd")
            $startTime = if ($isAllDay) { "00:00" } else { $sDate.ToString("HH:mm") }
            $endTime   = if ($isAllDay) { "23:59" } else { $eDate.ToString("HH:mm") }
            $duration  = if ($isAllDay) { 1440 } else { [Math]::Max(15, [int][Math]::Round(($eDate - $sDate).TotalMinutes)) }

            $desc = if (-not [string]::IsNullOrWhiteSpace($item.Body)) { [string]$item.Body } else { "" }
            $location = if (-not [string]::IsNullOrWhiteSpace($item.Location)) { [string]$item.Location } else { "" }
            if (-not [string]::IsNullOrWhiteSpace($location) -and -not $desc.Contains($location)) {
                $desc = "Location: $location\`n$desc".Trim()
            }
            if ($desc.Length -gt 1000) { $desc = $desc.Substring(0, 1000) }

            $entryId = if (-not [string]::IsNullOrWhiteSpace($item.EntryID)) { [string]$item.EntryID } else { "" }
            if ($entryId) {
                $cleanId = ($entryId -replace '[^a-zA-Z0-9_-]', '')
                if ($cleanId.Length -gt 32) { $cleanId = $cleanId.Substring(0, 32) }
                $propId = "local-outlook-win-$cleanId"
            } else {
                $hash = [System.BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes("$title$dateStr$startTime"))).Replace("-","").Substring(0,16).ToLower()
                $propId = "local-outlook-win-$hash"
            }

            if ($ExistingIds.ContainsKey($propId)) { continue }

            $proposal = [PSCustomObject]@{
                id          = $propId
                title       = $title
                date        = $dateStr
                startTime   = $startTime
                endTime     = $endTime
                duration    = $duration
                timezone    = $TimezoneStr
                type        = (Get-SecretaryEventType $title $desc)
                description = $desc
                source      = "Local: Microsoft Outlook (Windows)"
                status      = "pending"
            }

            $NewEvents.Add($proposal)
            $ExistingIds[$propId] = $true
        } catch {
            continue
        }
    }
} catch {
    Write-Host "ℹ️ Could not query local Microsoft Outlook COM object: $($_.Exception.Message)"
} finally {
    if ($null -ne $calendar) { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($calendar) | Out-Null }
    if ($null -ne $outlook)  { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($outlook) | Out-Null }
    [System.GC]::Collect()
}

Write-Host "  • Microsoft Outlook (Windows): $($NewEvents.Count) new event(s) found."

if ($DryRun) {
    Write-Host "[Dry Run] Found $($NewEvents.Count) new proposals to add."
    exit 0
}

# Read again, because other agents can have added proposals in the meantime
$CurrentData = Read-Proposals
$CurrentIds = @($CurrentData.proposals | ForEach-Object { $_.id })
$AddedEvents = @($NewEvents | Where-Object { $CurrentIds -notcontains $_.id })

if ($AddedEvents.Count -gt 0) {
    $CurrentData.proposals = [object[]](@($CurrentData.proposals) + $AddedEvents)
    Write-Proposals $CurrentData
    Write-Host "✓ Successfully synchronized $($AddedEvents.Count) new calendar events into planner-proposals.json"
} else {
    Write-Host "✓ Calendar is up to date. No new proposals found."
}
Write-Host "✨ Sync complete!"
`;
    },

    /**
     * Places the sync script (sync_local_calendar.ps1 and sync_local_calendar.sh) directly into the watched folder.
     * Falls back to browser download if the folder handle is not writable.
     */
    async placeSyncScriptInWatchedFolder(targetPlatform: 'win' | 'mac' | null = null): Promise<boolean> {
      const activePlatform = targetPlatform || this._platformOverride;
      const isWin = activePlatform === 'win' || (activePlatform !== 'mac' && this.isWindows());
      const info = this.getWatchedFolderInfo();

      if (info.handle && typeof info.handle.getFileHandle === 'function') {
        try {
          const ps1Content = this.getWindowsSyncScriptContent();
          const ps1Handle = await info.handle.getFileHandle('sync_local_calendar.ps1', { create: true });
          if (ps1Handle && typeof ps1Handle.createWritable === 'function') {
            const writable = await ps1Handle.createWritable();
            await writable.write(ps1Content);
            await writable.close();
          }

          try {
            const shContent = this.getSyncScriptContent();
            const shHandle = await info.handle.getFileHandle('sync_local_calendar.sh', { create: true });
            if (shHandle && typeof shHandle.createWritable === 'function') {
              const writable = await shHandle.createWritable();
              await writable.write(shContent);
              await writable.close();
            }
          } catch (_shErr) {}

          if (typeof toast === 'function') {
            const msg = (typeof t === 'function')
              ? t('prefs.scriptPlacedSuccess', { folder: info.name })
              : `Local calendar sync scripts saved into watched folder ${info.name}!`;
            toast(msg);
          }
          this.updateExternalStatusUI();
          return true;
        } catch (err) {
          console.warn('Could not write sync script directly to folder handle, falling back to download:', err);
        }
      }

      await this.downloadSyncScript(isWin ? 'win' : 'mac');
      return false;
    },

    /**
     * Downloads sync script (.sh on macOS or .ps1 on Windows) to user's computer via browser.
     */
    async downloadSyncScript(targetPlatform: 'win' | 'mac' | null = null): Promise<void> {
      const isWin = targetPlatform === 'win' || (targetPlatform !== 'mac' && this.isWindows());
      const fileName = isWin ? 'sync_local_calendar.ps1' : 'sync_local_calendar.sh';
      const mimeType = isWin ? 'text/plain;charset=utf-8' : 'text/x-sh;charset=utf-8';
      let content = isWin ? this.getWindowsSyncScriptContent() : this.getSyncScriptContent();
      try {
        if (typeof fetch === 'function') {
          const resp = await fetch(`development/${fileName}`);
          if (resp && resp.ok) {
            content = await resp.text();
          }
        }
      } catch (_e) {}

      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (typeof toast === 'function') {
        toast((typeof t === 'function' ? t('prefs.downloadSyncScriptTooltip') : 'Sync script downloaded'));
      }
    },

    /**
     * Lets user select an input file (.json or .ics) from their computer.
     */
    async selectExternalAgentFile(): Promise<void> {
      type ShowOpenFilePickerFn = (opts?: unknown) => Promise<ExternalFileHandle[]>;
      const showOpenPicker = typeof window !== 'undefined' ? (calWinRec().showOpenFilePicker as ShowOpenFilePickerFn | undefined) : undefined;
      if (typeof showOpenPicker === 'function') {
        try {
          const [fileHandle] = await showOpenPicker({
            types: [{
              description: 'Calendar & Agent Proposals',
              accept: {
                'application/json': ['.json'],
                'text/calendar': ['.ics']
              }
            }]
          });
          if (fileHandle) {
            const file = await fileHandle.getFile();
            await this.handleExternalFile(file);
          }
          return;
        } catch (err: unknown) {
          if ((err as { name?: string } | null)?.name === 'AbortError') return;
        }
      }
      const picker = getExternalAgentFilePicker();
      if (picker) {
        picker.value = '';
        picker.click();
      }
    },

    /**
     * Executes the local calendar sync shell script asynchronously in a separate process/thread.
     */
    async runLocalSyncScript(workspacePath = ''): Promise<{ success?: boolean; error?: string } | null> {
      const bridge = typeof window !== 'undefined' ? (calWinRec().AppBridge as ExtendedAppBridge | undefined) : undefined;
      if (bridge?.calendarSync?.isSupported?.() && typeof bridge.calendarSync.runLocalSyncScript === 'function') {
        try {
          if (typeof toast === 'function') {
            const msg = (typeof t === 'function')
              ? (t('prefs.runningSyncScript') || 'Running local calendar sync in background...')
              : 'Running local calendar sync in background...';
            toast(msg);
          }
          const result = await bridge.calendarSync.runLocalSyncScript(workspacePath);
          if (result && result.success) {
            if (typeof toast === 'function') {
              const msg = (typeof t === 'function')
                ? (t('prefs.syncScriptCompleted') || 'Calendar sync completed')
                : 'Calendar sync completed';
              toast(msg);
            }
            if (typeof checkPlannerRefresh === 'function') {
              await checkPlannerRefresh();
            }
          } else {
            console.warn('Local calendar sync script exited with error or warning:', result);
            if (typeof toast === 'function') {
              toast((result && result.error) || t('planner.calendarSyncFailed'), true);
            }
          }
          return result;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error('Failed to run local sync script in separate process:', err);
          if (typeof toast === 'function') toast(msg || t('planner.calendarSyncFailed'), true);
          return { success: false, error: msg };
        }
      }
      return null;
    },

    /**
     * Parses and normalizes proposals or calendar results in a background Web Worker thread.
     */
    async parseResultsInWorker(text: string, fileName = 'calendar-result', existingEvents: unknown[] = []): Promise<Array<{ id?: string; [key: string]: unknown }>> {
      if (!text || typeof text !== 'string') return [];
      const isIcs = fileName.endsWith('.ics') || text.includes('BEGIN:VCALENDAR');
      const fileType = isIcs ? 'ics' : 'json';

      // 1. Try background Web Worker pipeline first (separate thread)
      const syncPipeline = typeof window !== 'undefined'
        ? (calWinRec().SyncPipeline as { parseCalendarResults?: (t: string, ft: string, opts?: Record<string, unknown>) => Promise<unknown> } | undefined)
        : undefined;
      if (syncPipeline && typeof syncPipeline.parseCalendarResults === 'function') {
        try {
          const workerRes = await syncPipeline.parseCalendarResults(text, fileType, { name: fileName, existingEvents, timezoneNames: WINDOWS_TIMEZONES });
          if (Array.isArray(workerRes)) {
            return workerRes as Array<{ id?: string; [key: string]: unknown }>;
          }
        } catch (workerErr) {
          console.warn('[CalendarSyncService] Worker thread parsing failed, falling back to async parser:', workerErr);
        }
      }

      // 2. Direct SyncWorkerEngine fallback (if in Node/worker scope without Worker constructor)
      if (typeof SyncWorkerEngine !== 'undefined' && SyncWorkerEngine && typeof SyncWorkerEngine.parseCalendarResults === 'function') {
        try {
          const engineRes = await SyncWorkerEngine.parseCalendarResults(text, fileType, { name: fileName, existingEvents, timezoneNames: WINDOWS_TIMEZONES });
          if (Array.isArray(engineRes)) {
            return engineRes as Array<{ id?: string; [key: string]: unknown }>;
          }
        } catch (_engineErr) {}
      }

      // 3. Fallback to async in-thread parser
      if (isIcs) {
        return this.parseICS(text, { name: fileName });
      }
      const parsed = JSON.parse(text) as unknown;
      const normalizeFn = typeof window !== 'undefined'
        ? (calWinRec().normalizePlannerProposals as ((p: unknown, ev: unknown[]) => Array<{ id?: string; [key: string]: unknown }>) | undefined)
        : undefined;
      if (typeof normalizeFn === 'function') {
        return normalizeFn(parsed, existingEvents);
      }
      if (Array.isArray(parsed)) return parsed as Array<{ id?: string; [key: string]: unknown }>;
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { proposals?: unknown[] }).proposals)) {
        return (parsed as { proposals: Array<{ id?: string; [key: string]: unknown }> }).proposals;
      }
      return [];
    },

    /**
     * Handles file input change from input element fallback.
     */
    async handleFileInputChange(e: { target?: { files?: FileList | null } } | null): Promise<void> {
      const file = e?.target?.files?.[0];
      if (file) {
        await this.handleExternalFile(file);
      }
    },

    /**
     * Reads and parses external agent proposals or calendar file in background thread.
     */
    async handleExternalFile(file: File | null | undefined): Promise<void> {
      if (!file) return;
      try {
        const text = await file.text();
        const fileName = file.name || 'input-file';
        const existingEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
        const items = await this.parseResultsInWorker(text, fileName, existingEvents);

        if (items && items.length > 0) {
          const res = await this._mergeIntoProposals(items);
          this._externalLoadedInfo = { type: 'file', name: fileName, count: items.length };
          this.updateExternalStatusUI();
          if (typeof toast === 'function') {
            const msg = (typeof t === 'function')
              ? t('prefs.externalFileImported', { count: res?.added || items.length, name: fileName })
              : `Imported ${res?.added || items.length} proposals from ${fileName}`;
            toast(msg);
          }
        } else {
          if (typeof toast === 'function') toast(t('planner.noProposalsInFile'), true);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : '';
        console.error('Failed reading external agent file:', err);
        if (typeof toast === 'function') {
          const msg = (typeof t === 'function')
            ? t('prefs.externalFileError', { error: errMsg || 'Parse error' })
            : `Could not read proposals file: ${errMsg || ''}`;
          toast(msg, true);
        }
      }
    },

    /**
     * Links local folder (via showDirectoryPicker) where script runs and writes planner-proposals.json.
     */
    async linkExternalAgentFolder(): Promise<void> {
      type ShowDirPickerFn = (opts?: unknown) => Promise<ExternalDirectoryHandle | null>;
      const showDirPicker = typeof window !== 'undefined' ? (calWinRec().showDirectoryPicker as ShowDirPickerFn | undefined) : undefined;
      if (typeof showDirPicker !== 'function') {
        if (typeof toast === 'function') {
          toast(t('planner.folderPickerUnsupported'), true);
        }
        return;
      }

      try {
        const dirHandle = await showDirPicker({
          id: 'secretary-external-agent-folder',
          mode: 'read'
        });
        if (!dirHandle) return;

        this._externalFolderHandle = dirHandle;
        await this._syncFromExternalFolderHandle();

        if (this._externalFolderTimer) clearInterval(this._externalFolderTimer);
        this._externalFolderTimer = setInterval(() => {
          this._syncFromExternalFolderHandle().catch(() => {});
        }, 15000);

        this.updateExternalStatusUI();
        if (typeof toast === 'function') {
          const msg = (typeof t === 'function')
            ? t('prefs.externalFolderConnected', { name: dirHandle.name })
            : `Connected folder: ${dirHandle.name}`;
          toast(msg);
        }
      } catch (err: unknown) {
        if ((err as { name?: string } | null)?.name === 'AbortError') return;
        console.error('Failed linking external agent folder:', err);
        const msg = err instanceof Error ? err.message : 'Could not link folder';
        if (typeof toast === 'function') toast(msg, true);
      }
    },

    /**
     * Reads planner-proposals.json from linked external folder.
     */
    async _syncFromExternalFolderHandle() {
      if (!this._externalFolderHandle) return;
      try {
        const fileHandle = await this._externalFolderHandle.getFileHandle('planner-proposals.json');
        if (!fileHandle) return;
        const file = await fileHandle.getFile();
        const text = await file.text();
        if (!text) return;

        const existingEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
        const items = await this.parseResultsInWorker(text, 'planner-proposals.json', existingEvents);

        if (items && items.length > 0) {
          await this._mergeIntoProposals(items);
          this._externalLoadedInfo = { type: 'folder', name: this._externalFolderHandle.name, count: items.length };
          this.updateExternalStatusUI();
        }
      } catch (_e) {}
    },

    /**
     * Disconnects linked external folder.
     */
    disconnectExternalAgentFolder() {
      if (this._externalFolderTimer) {
        clearInterval(this._externalFolderTimer);
        this._externalFolderTimer = null;
      }
      this._externalFolderHandle = null;
      this._externalLoadedInfo = null;
      this._customFolderPath = null;
      this.updateExternalStatusUI();
    },

    /**
     * Clears external agent session on user logoff.
     */
    clearExternalAgentSession() {
      if (this._externalFolderTimer) {
        clearInterval(this._externalFolderTimer);
        this._externalFolderTimer = null;
      }
      this._externalFolderHandle = null;
      this._externalLoadedInfo = null;
      this._customFolderPath = null;

      const picker = getExternalAgentFilePicker();
      if (picker) picker.value = '';

      this.updateExternalStatusUI();
    },

    /**
     * What the preferences show about the watched folder, the linked results and the sync command.
     */
    getExternalStatus() {
      const info = this.getWatchedFolderInfo();
      const folderPath = (this.getWatchedFolderPath() || '').trim();
      const loaded = this._externalLoadedInfo;
      let linked: { type: 'folder' | 'file'; name: string; count: number } | null = null;
      if (this._externalFolderHandle) {
        linked = { type: 'folder', name: this._externalFolderHandle.name, count: loaded?.count || 0 };
      } else if (loaded) {
        linked = { type: loaded.type, name: loaded.name, count: loaded.count };
      }
      const bridge = typeof window !== 'undefined' ? (calWinRec().AppBridge as ExtendedAppBridge | undefined) : undefined;
      return {
        linked,
        folderType: info.type,
        folderName: info.name,
        isFolderResettable: info.type === 'custom' && info.mode === 'local',
        folderPath,
        isWindowsCommand: (this._platformOverride === 'win') || (this._platformOverride !== 'mac' && this.isWindows()),
        command: this.getLocalSyncCommand(folderPath, this._platformOverride, true),
        isRunSupported: Boolean(bridge?.calendarSync?.isSupported?.())
      };
    },

    /**
     * Shows the current status in the preferences and, while it is open, in the setup wizard.
     */
    updateExternalStatusUI(): void {
      if (typeof window === 'undefined') return;
      setCalendarExternalStatusStore(this.getExternalStatus());
      const wiz = calWinRec().SetupWizardController as { isOpen?: boolean; render?: () => void } | undefined;
      if (wiz?.isOpen) wiz.render?.();
      if (typeof updateExternalAgentPromptDisplay === 'function') {
        updateExternalAgentPromptDisplay();
      }
    },

    /**
     * Initialize service on application start.
     */
    async init(): Promise<void> {
      this.startAutoSync();
      const bridge = typeof window !== 'undefined' ? (calWinRec().AppBridge as ExtendedAppBridge | undefined) : undefined;
      if (bridge) {
        if (bridge.fs && typeof bridge.fs.getWorkspacePath === 'function') {
          try {
            const ws = await bridge.fs.getWorkspacePath();
            if (ws && ws.path) {
              this.setDetectedWorkspacePath(ws.path);
            }
          } catch (_wsErr) {}
        }
        if (bridge.calendarSync && typeof bridge.calendarSync.getSyncScriptPath === 'function') {
          try {
            const sp = await bridge.calendarSync.getSyncScriptPath();
            if (sp) {
              this.setDetectedScriptPath(sp);
            }
          } catch (_spErr) {}
        }
      }
    }
  };

  // Expose globally
  if (typeof window !== 'undefined') {
    calWinRec().CalendarSyncService = CalendarSyncService;
  }
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).CalendarSyncService = CalendarSyncService;
  }

})(typeof globalThis !== 'undefined' ? (globalThis as unknown as Record<string, unknown>) : (window as unknown as Record<string, unknown>));
}
