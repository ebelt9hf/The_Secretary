'use strict';

/**
 * Secretary: Calendar Web Worker (js/app-sync-worker.js)
 *
 * Reads the results of calendar scripts and calendar files (JSON or ICS) off the main UI thread.
 * The vault lives in js/app-firebase-sync.js only.
 */

const SyncWorkerEngine = {
  _responseHandler: null,

  setResponseHandler(fn) {
    this._responseHandler = fn;
  },

  _postResponse(id, success, data = null, error = null, superseded = false, transferables = []) {
    const msg = { id, success, data, error, superseded };
    if (typeof this._responseHandler === 'function') {
      this._responseHandler(msg);
      return;
    }
    const postFn = (typeof self !== 'undefined' && typeof self.postMessage === 'function' ? self.postMessage : null)
      || (typeof globalThis !== 'undefined' && typeof globalThis.postMessage === 'function' ? globalThis.postMessage : null);
    if (postFn) {
      if (transferables && transferables.length > 0) {
        postFn(msg, transferables);
      } else {
        postFn(msg);
      }
    }
  },

  _generateSecureUid(prefix = 'ics-') {
    const cryptoObj = (typeof crypto !== 'undefined')
      ? crypto
      : (typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : null);

    if (cryptoObj) {
      if (typeof cryptoObj.randomUUID === 'function') {
        return prefix + cryptoObj.randomUUID();
      }
      if (typeof cryptoObj.getRandomValues === 'function') {
        const bytes = new Uint8Array(8);
        cryptoObj.getRandomValues(bytes);
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return prefix + hex;
      }
    }
    return prefix + Date.now().toString(36);
  },

  /**
   * Offload parsing of shell script results or external calendar files (JSON or ICS)
   * to this background Web Worker thread.
   */
  async parseCalendarResults(content, fileType = 'json', options = {}) {
    if (!content || typeof content !== 'string') return [];
    const text = content.trim();
    if (!text) return [];

    const isIcs = fileType === 'ics' || text.includes('BEGIN:VCALENDAR');
    if (isIcs) {
      return this._parseIcsInWorker(text, options);
    }

    try {
      const parsed = JSON.parse(text);
      return this.normalizeProposals(parsed, options?.existingEvents || []);
    } catch (e) {
      throw new Error(`Failed to parse calendar JSON in worker thread: ${e.message}`);
    }
  },

  _parseIcsInWorker(icsText, options = {}) {
    const events = [];
    const feedName = options?.name || options?.feedName || 'Local Calendar';
    const lines = icsText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

    const unfolded = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
        unfolded[unfolded.length - 1] += line.slice(1);
      } else {
        unfolded.push(line);
      }
    }

    let inVEvent = false;
    let nestedDepth = 0; // inside an alarm, which has a description of its own
    let cur = {};

    const zoneNames = options?.timezoneNames || {};
    const toLocalDate = (dateStr, timeStr, zone) => this.parseDateTimeInTimezone(dateStr, timeStr, zoneNames[zone] || zone);

    // "DTSTART;TZID=Europe/Paris:20260916T100000": UTC with a Z, else in the named timezone, else local time
    function parseIcsDate(raw) {
      if (!raw) return null;
      const colon = raw.lastIndexOf(':');
      const match = raw.slice(colon + 1).trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/i);
      if (!match) return null;
      const [, y, m, d, hh, mm, , utc] = match;
      if (hh === undefined) return new Date(+y, +m - 1, +d);
      const zone = utc ? 'UTC' : (raw.slice(0, colon).match(/TZID=("[^"]*"|[^;:]+)/i)?.[1] || '').replace(/"/g, '');
      return (zone && toLocalDate(`${y}-${m}-${d}`, `${hh}:${mm}`, zone)) || new Date(+y, +m - 1, +d, +hh, +mm);
    }

    function unescapeIcs(val) {
      return val.replace(/\\([,;\\nN])/g, (_, ch) => (ch.toLowerCase() === 'n' ? '\n' : ch));
    }

    function inferType(title, desc) {
      const c = (title + ' ' + (desc || '')).toLowerCase();
      if (/\b(prep|briefing|preparation|vorbereitung)\b/.test(c)) return 'prep';
      if (/\b(call|meeting|zoom|teams|meet|webex|conference|huddle|1:1|1-on-1|interview|demo|client)\b/.test(c)) return 'call';
      if (/\b(sync|standup|daily|retrospective|check-in)\b/.test(c)) return 'sync';
      if (/\b(todo|task|action item)\b/.test(c)) return 'todo';
      if (/\b(personal|lunch|gym|doctor|dentist|break|vacation|holiday|arzt)\b/.test(c)) return 'personal';
      if (/\b(ooo|out of office|leave|urlaub|conges)\b/.test(c)) return 'ooo';
      return 'work';
    }

    function pad(n) { return (n < 10 ? '0' : '') + n; }

    const selfEngine = this;
    function generateSecureUid(prefix = 'ics-') {
      if (typeof selfEngine?._generateSecureUid === 'function') {
        return selfEngine._generateSecureUid(prefix);
      }
      const cryptoObj = (typeof crypto !== 'undefined')
        ? crypto
        : (typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : null);

      if (cryptoObj) {
        if (typeof cryptoObj.randomUUID === 'function') {
          return prefix + cryptoObj.randomUUID();
        }
        if (typeof cryptoObj.getRandomValues === 'function') {
          const bytes = new Uint8Array(8);
          cryptoObj.getRandomValues(bytes);
          let hex = '';
          for (let i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, '0');
          }
          return prefix + hex;
        }
      }
      return prefix + Date.now().toString(36);
    }

    for (const line of unfolded) {
      const upper = line.trim().toUpperCase();
      if (inVEvent && upper.startsWith('BEGIN:')) {
        nestedDepth++;
        continue;
      }
      if (nestedDepth > 0) {
        if (upper.startsWith('END:')) nestedDepth--;
        continue;
      }
      if (upper === 'BEGIN:VEVENT') {
        inVEvent = true;
        cur = {};
        continue;
      }
      if (upper === 'END:VEVENT') {
        if (inVEvent && (cur.dtstart || cur.summary)) {
          const sDate = parseIcsDate(cur.dtstart);
          const eDate = parseIcsDate(cur.dtend) || (sDate ? new Date(sDate.getTime() + 3600000) : null);
          if (sDate) {
            const isAllDay = /:\d{8}$/.test(cur.dtstart.trim());
            const y = sDate.getFullYear();
            const m = pad(sDate.getMonth() + 1);
            const d = pad(sDate.getDate());
            const dateStr = `${y}-${m}-${d}`;

            const startTime = isAllDay ? '00:00' : `${pad(sDate.getHours())}:${pad(sDate.getMinutes())}`;
            const endTime = isAllDay ? '23:59' : `${pad(eDate.getHours())}:${pad(eDate.getMinutes())}`;
            const duration = isAllDay ? 1440 : Math.max(15, Math.round((eDate.getTime() - sDate.getTime()) / 60000));
            const uid = cur.uid || generateSecureUid('ics-');
            const id = 'feed-' + String(uid).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
            const title = cur.summary || 'Calendar Event';
            const desc = cur.description || '';

            events.push({
              id,
              title: title.slice(0, 300),
              date: dateStr,
              startTime,
              endTime,
              duration,
              ...(isAllDay ? { allDay: true } : {}),
              type: inferType(title, desc),
              description: desc.slice(0, 1000),
              source: feedName,
              status: 'pending'
            });
          }
        }
        inVEvent = false;
        cur = {};
        continue;
      }
      if (!inVEvent) continue;

      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const val = line.slice(colonIdx + 1).trim();

      if (keyPart.startsWith('SUMMARY')) cur.summary = unescapeIcs(val);
      else if (keyPart.startsWith('DESCRIPTION')) cur.description = unescapeIcs(val);
      else if (keyPart.startsWith('UID')) cur.uid = val;
      else if (keyPart.startsWith('DTSTART')) cur.dtstart = line;
      else if (keyPart.startsWith('DTEND')) cur.dtend = line;
    }

    return events;
  },

  parseDateTimeInTimezone(dateStr, timeStr, timeZone) {
    if (!timeZone || typeof timeZone !== 'string') return null;
    const cleanTz = timeZone.trim();
    if (!cleanTz || !dateStr || !timeStr) return null;

    if (/^(UTC|GMT|Z)$/i.test(cleanTz)) {
      const d = new Date(dateStr + 'T' + timeStr + (timeStr.length === 5 ? ':00' : '') + 'Z');
      return isNaN(d.getTime()) ? null : d;
    }

    const offsetMatch = cleanTz.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/) || cleanTz.match(/^UTC([+-]\d{1,2}(?::?\d{2})?)$/i);
    if (offsetMatch) {
      let sign, hours, mins;
      if (offsetMatch[1] && offsetMatch[2]) {
        sign = offsetMatch[1];
        hours = offsetMatch[2].padStart(2, '0');
        mins = (offsetMatch[3] || '00').padStart(2, '0');
      } else {
        const rest = offsetMatch[1] || offsetMatch[0];
        const m = rest.match(/([+-])(\d{1,2})(?::?(\d{2}))?/);
        if (m) {
          sign = m[1];
          hours = m[2].padStart(2, '0');
          mins = (m[3] || '00').padStart(2, '0');
        }
      }
      if (sign && hours) {
        const d = new Date(dateStr + 'T' + timeStr + (timeStr.length === 5 ? ':00' : '') + sign + hours + ':' + mins);
        return isNaN(d.getTime()) ? null : d;
      }
    }

    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const [h, min] = timeStr.split(':').map(Number);
      let guessMs = Date.UTC(y, m - 1, d, h, min, 0);
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: cleanTz,
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hour12: false
      });
      for (let i = 0; i < 3; i++) {
        const parts = dtf.formatToParts(new Date(guessMs));
        const p = {};
        parts.forEach(pt => { p[pt.type] = pt.value; });
        const tzH = p.hour === '24' ? 0 : Number(p.hour);
        const tzDateInMs = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), tzH, Number(p.minute), Number(p.second));
        const diff = Date.UTC(y, m - 1, d, h, min, 0) - tzDateInMs;
        if (diff === 0) break;
        guessMs += diff;
      }
      const finalDate = new Date(guessMs);
      return isNaN(finalDate.getTime()) ? null : finalDate;
    } catch (e) {
      return null;
    }
  },

  convertEventToLocalTime(dateStr, startTimeStr, endTimeStr, timezoneStr, durationMins = null) {
    if (!timezoneStr || !dateStr || !startTimeStr) {
      return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
    }

    const startDate = this.parseDateTimeInTimezone(dateStr, startTimeStr, timezoneStr);
    if (!startDate) {
      return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
    }

    const pad = n => String(n).padStart(2, '0');
    const localDate = `${startDate.getFullYear()}-${pad(startDate.getMonth() + 1)}-${pad(startDate.getDate())}`;
    const localStartTime = `${pad(startDate.getHours())}:${pad(startDate.getMinutes())}`;

    let localEndTime = endTimeStr;
    let dur = durationMins;

    if (endTimeStr) {
      let endSourceDate = dateStr;
      const [sh, sm] = startTimeStr.split(':').map(Number);
      const [eh, em] = endTimeStr.split(':').map(Number);
      if (eh < sh || (eh === sh && em < sm)) {
        const [sy, sM, sd] = dateStr.split('-').map(Number);
        const nextDay = new Date(Date.UTC(sy, sM - 1, sd + 1));
        endSourceDate = nextDay.toISOString().slice(0, 10);
      }
      const endDate = this.parseDateTimeInTimezone(endSourceDate, endTimeStr, timezoneStr);
      if (endDate) {
        localEndTime = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;
        dur = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60000));
      }
    } else if (dur) {
      const endDate = new Date(startDate.getTime() + dur * 60000);
      localEndTime = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;
    }

    return {
      date: localDate,
      startTime: localStartTime,
      endTime: localEndTime,
      duration: dur,
      converted: (localDate !== dateStr || localStartTime !== startTimeStr),
      timestamp: startDate.getTime()
    };
  },

  normalizeProposals(raw, existingEvents = []) {
    let items = [];
    if (Array.isArray(raw)) {
      items = raw;
    } else if (raw && Array.isArray(raw.proposals)) {
      items = raw.proposals;
    } else if (raw && typeof raw === 'object') {
      items = [raw];
    }
    if (!items.length) return [];

    const existingIds = new Set();
    if (Array.isArray(existingEvents)) {
      existingEvents.forEach(e => {
        if (e && e.proposalId) existingIds.add(e.proposalId);
      });
    }

    const dedupMap = new Map();
    const VALID_TYPES = new Set(['call', 'sync', 'prep', 'work', 'todo', 'personal', 'ooo', 'custom']);

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim();
      if (!id || existingIds.has(id)) continue;

      const rawType = String(item.type || 'work').toLowerCase().trim();
      const type = VALID_TYPES.has(rawType) ? rawType : 'work';
      const status = (item.status === 'accepted' || item.status === 'rejected') ? item.status : 'pending';

      let rawDate = String(item.date || '').trim();
      let rawStartTime = String(item.startTime || '').trim();
      let rawEndTime = String(item.endTime || '').trim();
      let rawTimezone = String(item.timezone || item.timeZone || '').trim();

      const startIso = (typeof item.startDateTime === 'string' ? item.startDateTime.trim() : '') || (rawStartTime.includes('T') ? rawStartTime : '');
      if (startIso) {
        const isoMatch = startIso.match(/^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::\d{2})?(?:(\.\d+))?(Z|[+-]\d{2}:?\d{2})?/i);
        if (isoMatch) {
          if (!rawDate || isoMatch[4]) rawDate = isoMatch[1];
          rawStartTime = isoMatch[2];
          if (isoMatch[4]) rawTimezone = isoMatch[4]; // exact, so it counts more than the timezone named beside it
        }
      }
      const endIso = (typeof item.endDateTime === 'string' ? item.endDateTime.trim() : '') || (rawEndTime.includes('T') ? rawEndTime : '');
      if (endIso) {
        const isoMatch = endIso.match(/^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::\d{2})?(?:(\.\d+))?(Z|[+-]\d{2}:?\d{2})?/i);
        if (isoMatch) {
          rawEndTime = isoMatch[2];
          if (isoMatch[4] && !rawTimezone) rawTimezone = isoMatch[4];
        }
      }

      const offsetInStart = rawStartTime.match(/^(\d{1,2}:\d{2})(Z|[+-]\d{2}:?\d{2})$/i);
      if (offsetInStart) {
        rawStartTime = offsetInStart[1];
        rawTimezone = offsetInStart[2];
      }
      const offsetInEnd = rawEndTime.match(/^(\d{1,2}:\d{2})(Z|[+-]\d{2}:?\d{2})$/i);
      if (offsetInEnd) {
        rawEndTime = offsetInEnd[1];
        if (!rawTimezone) rawTimezone = offsetInEnd[2];
      }

      let parsedDuration = typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 60);
      let origDate = rawDate;
      let origStartTime = rawStartTime;
      let wasConverted = false;

      if (rawTimezone && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && /^\d{1,2}:\d{2}$/.test(rawStartTime)) {
        const conv = this.convertEventToLocalTime(rawDate, rawStartTime, rawEndTime, rawTimezone, parsedDuration);
        if (conv) {
          rawDate = conv.date;
          rawStartTime = conv.startTime;
          if (conv.endTime) rawEndTime = conv.endTime;
          if (conv.duration) parsedDuration = conv.duration;
          wasConverted = conv.converted;
        }
      }

      dedupMap.set(id, {
        id,
        title: String(item.title || 'Untitled Proposal').slice(0, 300),
        date: rawDate,
        startTime: rawStartTime,
        endTime: rawEndTime,
        duration: parsedDuration,
        type,
        description: String(item.description || '').slice(0, 1000),
        source: String(item.source || 'Script').slice(0, 100),
        status,
        ...(rawTimezone ? { timezone: rawTimezone } : {}),
        ...(wasConverted ? { originalTimezone: rawTimezone, originalStartTime: origStartTime, originalDate: origDate } : {}),
        ...(item.collaborators ? { collaborators: item.collaborators } : {}),
        ...(item.tags ? { tags: item.tags } : {}),
        ...(item.workstream ? { workstream: item.workstream } : {})
      });
    }

    return Array.from(dedupMap.values());
  }
};

// ── Message Routing & Dispatcher ──
async function handleWorkerMessage(e) {
  const { id, action, payload } = e.data || {};
  if (!action) return;

  try {
    let result = null;
    let transferables = [];

    switch (action) {
      case 'PARSE_CALENDAR_RESULTS':
        result = await SyncWorkerEngine.parseCalendarResults(payload?.content, payload?.fileType, payload?.options);
        break;
      case 'NORMALIZE_PROPOSALS':
        result = SyncWorkerEngine.normalizeProposals(payload?.proposals, payload?.existingEvents);
        break;
      default:
        throw new Error(`Unknown SyncWorker action: ${action}`);
    }

    SyncWorkerEngine._postResponse(id, true, result, null, result?.superseded || false, transferables);
  } catch (err) {
    SyncWorkerEngine._postResponse(id, false, null, { message: err.message, stack: err.stack });
  }
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('message', handleWorkerMessage);
}

// Export for Node/CommonJS/Unit Test environments
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SyncWorkerEngine, handleWorkerMessage };
}
if (typeof window !== 'undefined') {
  window.SyncWorkerEngine = SyncWorkerEngine;
  window.handleWorkerMessage = handleWorkerMessage;
}
if (typeof globalThis !== 'undefined') {
  globalThis.SyncWorkerEngine = SyncWorkerEngine;
  globalThis.handleWorkerMessage = handleWorkerMessage;
}
