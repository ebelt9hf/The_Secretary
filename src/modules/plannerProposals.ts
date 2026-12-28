import { addPlannerEvents, type EventDraft } from '../store/domain/plannerDataStore';
// Extracted companion module from js/app-planner.js (lines 1795-2346)
// Replaces legacy `js/app-planner-proposals.js`.
// ═══ External Agent Planner Proposals Engine ═══

export interface PlannerProposal {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: number;
  type: string;
  description: string;
  context?: string;
  source: string;
  collaborators: string[];
  status: string;
  timezone?: string;
  originalTimezone?: string;
  originalStartTime?: string;
  originalDate?: string;
  originalEndTime?: string;
  isDraft?: boolean;
  collaboratorIds?: unknown[];
  todoId?: string;
  prepForEventId?: string;
  noteId?: string;
  linkedNoteIds?: string[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  allDay?: boolean;
  endDate?: string;
}

interface PlannerEventLike {
  readonly id?: string;
  readonly proposalId?: string;
  readonly [key: string]: unknown;
}

declare let plannerProposals: PlannerProposal[];
declare let showPlannerProposals: boolean;
declare let _lastProposalsJSON: string;
declare const plannerEvents: PlannerEventLike[];

declare const StorageAPI: {
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals: () => Promise<{ _notice?: string; version?: number; proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writePlannerProposals: (payload: unknown) => Promise<void>;
};

declare function formatLocalDateValue(d: Date): string;
declare function convertEventToLocalTime(
  date: string,
  startTime: string,
  endTime: string,
  timezone: string,
  duration: number | null,
): { date: string; startTime: string; endTime?: string; duration?: number | null; converted: boolean } | null;
declare function timeToMinutes(timeStr: string, isEnd?: boolean): number;
declare function minutesToTime(mins: number): string;
declare function inferPlannerEventType(title: string, description: string): string;
declare function t(key: string): string;
declare function broadcastSync(payload: unknown): void;
declare function savePlanner(): Promise<void>;

const winRec = (): Record<string, unknown> => window as unknown as Record<string, unknown>;
const globalRec = (): Record<string, unknown> => globalThis as unknown as Record<string, unknown>;

/**
 * Parses flexible duration representations into total minutes.
 * Supports numbers (minutes, decimals as hours), unit strings ("45m", "1.5h", "1h 30m", "01:30"),
 * ISO 8601 strings ("PT1H30M", "P1D"), and full-day indicators ("1440", "1439", "1d", "all-day").
 * Resilient against malicious payloads (NaN, Infinity, prototype pollution, ReDoS strings, non-primitives).
 *
 * @param {number|string} raw
 * @param {number|null} [fallback=null]
 * @returns {number|null} Duration in minutes, or fallback.
 */
function parsePlannerDuration(raw: unknown, fallback: number | null = null): number | null {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean' || typeof raw === 'function' || typeof raw === 'symbol') {
    return fallback;
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || isNaN(raw) || raw <= 0) {
      return fallback;
    }
    if (!Number.isInteger(raw) && raw < 24) {
      return Math.min(1440, Math.round(raw * 60));
    }
    return Math.min(1440, Math.round(raw));
  }

  if (typeof raw !== 'string') {
    return fallback;
  }

  // Prevent ReDoS / catastrophic backtracking from oversized strings
  if (raw.length > 200) {
    return fallback;
  }

  const str = raw.trim().toLowerCase();
  if (!str) return fallback;

  // 1. All day / full day keywords & variances
  if (/^(all[- ]?day|full[- ]?day|ganzt[aä]gig|toute la journ[eé]e|day|1d|1 *day)$/i.test(str)) {
    return 1440;
  }

  // 2. ISO 8601 duration (e.g. P1D, PT1H30M, PT45M, PT2H)
  if (/^p/i.test(str)) {
    if (/^p1d$/i.test(str)) return 1440;
    const isoMatch = str.match(/^pt(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/i);
    if (isoMatch) {
      const h = parseFloat(isoMatch[1]) || 0;
      const m = parseFloat(isoMatch[2]) || 0;
      const s = parseFloat(isoMatch[3]) || 0;
      if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return fallback;
      const total = Math.round(h * 60 + m + s / 60);
      return (Number.isFinite(total) && total > 0) ? Math.min(1440, total) : fallback;
    }
  }

  // 3. Combined hour & minutes (e.g., "1h30", "1h 30m", "1h30min", "1 hour 30 mins", "1 hr and 30 min")
  const combinedMatch = str.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|stunde|stunden|heure|heures)\s*(?:and)?\s*(\d+)\s*(?:m|min|mins|minute|minutes|minuten|minutos)?$/i);
  if (combinedMatch) {
    const h = parseFloat(combinedMatch[1]) || 0;
    const m = parseFloat(combinedMatch[2]) || 0;
    if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
    const total = Math.round(h * 60 + m);
    return (Number.isFinite(total) && total > 0) ? Math.min(1440, total) : fallback;
  }

  // 4. Hours only with units (e.g. "2h", "1.5 hrs", "0.5 hours", "3 stunden")
  const hoursOnlyMatch = str.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|stunde|stunden|heure|heures)$/i);
  if (hoursOnlyMatch) {
    const h = parseFloat(hoursOnlyMatch[1]);
    if (Number.isFinite(h) && h > 0) return Math.min(1440, Math.round(h * 60));
  }

  // 5. Minutes only with units (e.g. "45m", "45min", "45 mins", "90 minutes")
  const minsOnlyMatch = str.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes|minuten|minutos)$/i);
  if (minsOnlyMatch) {
    const m = parseFloat(minsOnlyMatch[1]);
    if (Number.isFinite(m) && m > 0) return Math.min(1440, Math.round(m));
  }

  // 6. Clock format "HH:MM" or "H:MM" (e.g. "01:30" -> 90 mins, "00:45" -> 45 mins, "23:59" -> 1439 mins, "24:00" -> 1440 mins)
  const clockMatch = str.match(/^(\d{1,2}):(\d{2})$/);
  if (clockMatch) {
    const h = parseInt(clockMatch[1], 10);
    const m = parseInt(clockMatch[2], 10);
    if (!isNaN(h) && !isNaN(m) && h >= 0 && h <= 24 && m >= 0 && m < 60) {
      const total = h * 60 + m;
      return total > 0 ? Math.min(1440, total) : fallback;
    }
  }

  // 7. Pure numeric string (e.g. "45", "1440", "1439", "1.5")
  if (/^(\d+(?:\.\d+)?)$/.test(str)) {
    const num = parseFloat(str);
    if (Number.isFinite(num) && num > 0) {
      if (!Number.isInteger(num) && num < 24) {
        return Math.min(1440, Math.round(num * 60));
      }
      return Math.min(1440, Math.round(num));
    }
  }

  return fallback;
}

const MAX_PLANNER_PROPOSALS_CAP = 1000;

/**
 * Checks whether an unaccepted proposed event has elapsed into the past.
 * If a proposal is for an earlier date, or earlier time today, it is considered past.
 * All-day events today are considered active through today.
 * @param {Object} proposal
 * @param {Date} [now=new Date()]
 * @returns {boolean}
 */
function isPlannerProposalInPast(proposal: PlannerProposal | null | undefined, now: Date = new Date()): boolean {
  if (!proposal || !proposal.date) return false;
  if (proposal.isDraft || proposal.source === 'Draft') return false;
  const todayStr = (typeof formatLocalDateValue === 'function')
    ? formatLocalDateValue(now)
    : now.toISOString().slice(0, 10);
  if (proposal.date < todayStr) return true;
  if (proposal.date > todayStr) return false;
  // If proposal.date === todayStr:
  if (proposal.allDay) return false;
  const end = proposal.endTime || proposal.startTime;
  if (end && /^\d{1,2}:\d{2}$/.test(end)) {
    const [h, m] = end.split(':').map(Number);
    const nowH = now.getHours();
    const nowM = now.getMinutes();
    if (h < nowH || (h === nowH && m <= nowM)) {
      return true;
    }
  }
  return false;
}

/**
 * Normalizes raw proposal data from planner-proposals.json.
 * Deduplicates by unique proposal ID so external agents can safely append entries.
 * Checks against existing plannerEvents to ensure already accepted proposals do not overlap or duplicate.
 * Hardened against malicious payloads (prototype pollution, SQL/XSS strings, non-array inputs, corrupt dates, DoS entry floods).
 */
function normalizePlannerProposals(rawProposals: unknown, currentPlannerEvents: PlannerEventLike[] = []): PlannerProposal[] {
  let list: unknown[] = [];
  if (Array.isArray(rawProposals)) {
    list = rawProposals;
  } else if (rawProposals && typeof rawProposals === 'object') {
    const obj = rawProposals as { proposals?: unknown; events?: unknown };
    if (Array.isArray(obj.proposals)) {
      list = obj.proposals;
    } else if (Array.isArray(obj.events)) {
      list = obj.events;
    }
  }

  // DoS protection: cap list size to prevent memory exhaustion / long event loop blocks
  if (list.length > MAX_PLANNER_PROPOSALS_CAP) {
    list = list.slice(-MAX_PLANNER_PROPOSALS_CAP);
  }

  const existingAcceptedIds = new Set<string>();
  (Array.isArray(currentPlannerEvents) ? currentPlannerEvents : []).forEach(e => {
    if (e && e.proposalId) {
      existingAcceptedIds.add(String(e.proposalId).trim());
    }
  });

  const validTypes = new Set(['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']);
  const dedupMap = new Map<string, PlannerProposal>();

  list.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return;
    const item = rawItem as Record<string, unknown>;

    const rawId = (typeof item.id === 'string' || typeof item.id === 'number')
      ? String(item.id).trim()
      : ((typeof item.proposalId === 'string' || typeof item.proposalId === 'number') ? String(item.proposalId).trim() : '');
    const id = (rawId || ('prop-' + (typeof item.date === 'string' ? item.date : 'date') + '-' + idx)).slice(0, 128);

    if (dedupMap.size >= MAX_PLANNER_PROPOSALS_CAP && !dedupMap.has(id)) return;

    let title = (typeof item.title === 'string' || typeof item.title === 'number')
      ? String(item.title).trim()
      : (typeof item.name === 'string' ? item.name.trim() : '');
    if (!title) title = (typeof t === 'function' ? t('planner.blockLabel') : '') || 'Proposed Event';
    title = title.slice(0, 500);

    let rawDate = typeof item.date === 'string' ? item.date.trim() : '';
    let rawStartTime = typeof item.startTime === 'string' ? item.startTime.trim() : (typeof item.start === 'string' ? item.start.trim() : '');
    let rawEndTime = typeof item.endTime === 'string' ? item.endTime.trim() : (typeof item.end === 'string' ? item.end.trim() : '');
    let rawTimezone = typeof item.timezone === 'string' ? item.timezone.trim() : (typeof item.timeZone === 'string' ? item.timeZone.trim() : '');

    // Extract ISO strings with time/date/offset from startDateTime / startTime / endDateTime / endTime
    // An offset written on the time itself is exact, so it counts more than the timezone named beside it
    let exactOffset = '';
    const startIso = (typeof item.startDateTime === 'string' ? item.startDateTime.trim() : '') || (rawStartTime.includes('T') ? rawStartTime : '');
    if (startIso) {
      const isoMatch = startIso.match(/^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::\d{2})?(?:(\.\d+))?(Z|[+-]\d{2}:?\d{2})?/i);
      if (isoMatch) {
        if (!rawDate || isoMatch[4]) rawDate = isoMatch[1];
        rawStartTime = isoMatch[2];
        if (isoMatch[4]) exactOffset = isoMatch[4];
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
      exactOffset = offsetInStart[2];
    }
    const offsetInEnd = rawEndTime.match(/^(\d{1,2}:\d{2})(Z|[+-]\d{2}:?\d{2})$/i);
    if (offsetInEnd) {
      rawEndTime = offsetInEnd[1];
      if (!rawTimezone) rawTimezone = offsetInEnd[2];
    }

    if (!rawTimezone) rawTimezone = exactOffset;
    const sourceTimezone = exactOffset || rawTimezone;

    const rawDuration = item.duration ?? item.dur ?? item.length ?? item.durationMinutes ?? null;
    let parsedDuration = parsePlannerDuration(rawDuration, null);

    const isExplicitAllDay = (
      item.allDay === true ||
      item.isAllDay === true ||
      (typeof rawDuration === 'string' && /^(all[- ]?day|full[- ]?day|ganzt[aä]gig|toute la journ[eé]e|day|1d|1 *day)$/i.test(rawDuration.trim())) ||
      parsedDuration === 1440 ||
      parsedDuration === 1439
    );

    const origDate = rawDate;
    const origStartTime = rawStartTime;
    const origEndTime = rawEndTime;
    let wasConverted = false;

    // Already in local time: calendar feeds convert on reading, and the import worker notes the original time
    const isLocalAlready = /^webcal-/.test(id) || (typeof item.originalTimezone === 'string' && typeof item.originalStartTime === 'string');

    if (!isExplicitAllDay && !isLocalAlready && rawTimezone && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && /^\d{1,2}:\d{2}$/.test(rawStartTime)) {
      const conv = convertEventToLocalTime(rawDate, rawStartTime, rawEndTime, sourceTimezone, parsedDuration);
      if (conv) {
        rawDate = conv.date;
        rawStartTime = conv.startTime;
        if (conv.endTime) rawEndTime = conv.endTime;
        if (parsedDuration === null && conv.duration) parsedDuration = conv.duration; // may cross midnight here
        wasConverted = conv.converted;
      }
    }

    let date = rawDate;
    let isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
    if (isValidDate) {
      const [y, m, d] = date.split('-').map(Number);
      if (m < 1 || m > 12 || d < 1 || d > 31) isValidDate = false;
    }
    if (!isValidDate) {
      date = (typeof formatLocalDateValue === 'function')
        ? formatLocalDateValue(new Date())
        : new Date().toISOString().slice(0, 10);
    }

    let startTime = rawStartTime;
    let isValidStartTime = /^\d{1,2}:\d{2}$/.test(startTime);
    if (isValidStartTime) {
      const [sh, sm] = startTime.split(':').map(Number);
      if (sh < 0 || sh > 24 || sm < 0 || sm > 59) isValidStartTime = false;
    }
    if (!isValidStartTime) {
      startTime = isExplicitAllDay ? '00:00' : '10:00';
    }
    if (startTime.length === 4) startTime = '0' + startTime;

    let endTime = rawEndTime;
    let isValidEndTime = /^\d{1,2}:\d{2}$/.test(endTime);
    if (isValidEndTime) {
      const [eh, em] = endTime.split(':').map(Number);
      if (eh < 0 || eh > 24 || em < 0 || em > 59) isValidEndTime = false;
    }
    if (!isValidEndTime) {
      endTime = '';
    }

    const startMins = typeof timeToMinutes === 'function' ? timeToMinutes(startTime, false) : 600;
    let endMins = (endTime && typeof timeToMinutes === 'function') ? timeToMinutes(endTime, true) : NaN;

    let duration = parsedDuration;

    if (isNaN(endMins) || (endMins <= startMins && !(endMins === 1440 && startMins < 1440))) {
      if (isExplicitAllDay) {
        duration = (parsedDuration === 1439) ? 1439 : 1440;
        endTime = '23:59';
      } else {
        const effectiveDur = (duration !== null && duration > 0) ? Math.min(1440, duration) : 30;
        duration = effectiveDur;
        endMins = startMins + effectiveDur;
        if (endMins >= 1439) {
          endTime = '23:59';
        } else {
          endTime = (typeof minutesToTime === 'function') ? minutesToTime(endMins) : '10:30';
        }
      }
    } else {
      if (duration === null) {
        duration = Math.max(1, Math.min(1440, endMins - startMins));
      }
    }

    if (endTime.length === 4) endTime = '0' + endTime;

    let rawType = typeof item.type === 'string' ? item.type.trim().toLowerCase() : '';
    if (!validTypes.has(rawType)) {
      rawType = (typeof inferPlannerEventType === 'function')
        ? inferPlannerEventType(title, (typeof item.description === 'string' ? item.description : (typeof item.context === 'string' ? item.context : '')))
        : 'work';
    }

    let description = typeof item.description === 'string'
      ? item.description.trim().slice(0, 5000)
      : (typeof item.context === 'string' ? item.context.trim().slice(0, 5000) : '');
    if (wasConverted && sourceTimezone && !description.includes(sourceTimezone)) {
      const tzNotice = `[Timezone: ${sourceTimezone} (${origStartTime})]`;
      description = description ? `${description}\n${tzNotice}` : tzNotice;
    }

    const source = (typeof item.source === 'string' ? item.source.trim().slice(0, 100) : '') || (typeof t === 'function' ? t('planner.proposedByAgent') : 'Agent');
    const collaborators = Array.isArray(item.collaborators)
      ? item.collaborators.map(c => (typeof c === 'string' || typeof c === 'number' ? String(c).trim().slice(0, 100) : '')).filter(Boolean).slice(0, 50)
      : [];

    let status = typeof item.status === 'string' ? item.status.trim().toLowerCase() : 'pending';
    if (existingAcceptedIds.has(id)) {
      status = 'accepted';
    } else if (status !== 'accepted' && status !== 'dismissed') {
      status = 'pending';
    }

    const normalized: PlannerProposal = {
      id,
      title,
      date,
      startTime,
      endTime,
      duration: Math.max(1, Math.min(1440, duration || 30)),
      type: rawType,
      description,
      source,
      collaborators,
      status
    };

    if (rawTimezone) {
      normalized.timezone = rawTimezone;
    }
    if (wasConverted) {
      normalized.originalTimezone = sourceTimezone;
      normalized.originalStartTime = origStartTime;
      normalized.originalDate = origDate;
      if (origEndTime) normalized.originalEndTime = origEndTime;
    }

    if (isLocalAlready) {
      for (const key of ['originalTimezone', 'originalStartTime', 'originalDate', 'originalEndTime'] as const) {
        if (typeof item[key] === 'string') normalized[key] = item[key];
      }
    }

    if (item.isDraft || source === 'Draft') {
      normalized.isDraft = true;
    }
    if (Array.isArray(item.collaboratorIds)) normalized.collaboratorIds = item.collaboratorIds;
    if (typeof item.todoId === 'string') normalized.todoId = item.todoId;
    if (typeof item.prepForEventId === 'string') normalized.prepForEventId = item.prepForEventId;
    if (typeof item.noteId === 'string') normalized.noteId = item.noteId;
    if (Array.isArray(item.linkedNoteIds)) normalized.linkedNoteIds = item.linkedNoteIds as string[];
    if (Array.isArray(item.group_tags)) normalized.group_tags = item.group_tags as string[];
    if (Array.isArray(item.major_topic_tags)) normalized.major_topic_tags = item.major_topic_tags as string[];
    if (Array.isArray(item.topic_tags)) normalized.topic_tags = item.topic_tags as string[];

    if (isExplicitAllDay) {
      normalized.allDay = true;
      if (typeof item.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.endDate) && item.endDate > date) normalized.endDate = item.endDate;
    }

    // Keep the latest if duplicates exist in file
    dedupMap.set(id, normalized);
  });

  return Array.from(dedupMap.values());
}

async function loadPlannerProposals(): Promise<void> {
  try {
    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlannerProposals === 'function' && await StorageAPI.hasPlannerProposals()) {
      const raw = await StorageAPI.readPlannerProposals();
      plannerProposals = normalizePlannerProposals(raw, plannerEvents);
    } else {
      plannerProposals = [];
      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writePlannerProposals === 'function') {
        try {
          const defaultPayload = {
            _notice: "IMPORTANT FOR AGENTS: Do NOT delete or overwrite existing proposed events in this file. Only append new proposals. Secretary tracks processed/accepted proposals by their unique 'id' to prevent duplicate entries and calendar overlaps.",
            version: 1,
            proposals: []
          };
          await StorageAPI.writePlannerProposals(defaultPayload);
          _lastProposalsJSON = JSON.stringify(defaultPayload);
        } catch (initErr) {
          console.warn('Could not auto-create planner-proposals.json:', initErr);
        }
      }
    }
    if (typeof window !== 'undefined') {
      winRec().plannerProposals = plannerProposals;
    }
  } catch (err) {
    console.warn('Could not load planner-proposals.json:', err);
    plannerProposals = [];
  }
}

/** Saves the given proposals. The others stay as they are in the file, where agents may have added some. */
async function persistPlannerProposals(changes: PlannerProposal[] = plannerProposals): Promise<void> {
  try {
    if (typeof StorageAPI === 'undefined' || typeof StorageAPI.writePlannerProposals !== 'function') return;
    let existingRaw: { _notice?: string; version?: number } | null = null;
    if (typeof StorageAPI.hasPlannerProposals === 'function' && await StorageAPI.hasPlannerProposals()) {
      const raw = await StorageAPI.readPlannerProposals();
      if (raw && !Array.isArray(raw)) {
        existingRaw = raw;
      }
    }
    const notice = (existingRaw && existingRaw._notice) || "IMPORTANT FOR AGENTS: Do NOT delete or overwrite existing proposed events in this file. Only append new proposals. Secretary tracks processed/accepted proposals by their unique 'id' to prevent duplicate entries and calendar overlaps.";
    const version = (existingRaw && existingRaw.version) || 1;
    const payload = {
      _notice: notice,
      version,
      proposals: changes
    };
    await StorageAPI.writePlannerProposals(payload);
    broadcastSync({ type: 'PLANNER_PROPOSALS_UPDATED' });
  } catch (err) {
    console.warn('Failed to persist planner proposals:', err);
  }
}

function getPlannerProposals(): PlannerProposal[] {
  if (plannerProposals && plannerProposals.length > 0) return plannerProposals;
  const winProps = typeof window !== 'undefined' ? winRec().plannerProposals : undefined;
  if (Array.isArray(winProps) && winProps.length > 0) {
    return winProps as PlannerProposal[];
  }
  return plannerProposals || [];
}

function setPlannerProposals(list: PlannerProposal[]): void {
  plannerProposals = Array.isArray(list) ? list : [];
  if (typeof window !== 'undefined') {
    winRec().plannerProposals = plannerProposals;
  }
}

function _emitPlannerProposalEvent(eventName: string, payload: unknown): boolean {
  const bus =
    ((typeof window !== 'undefined' && winRec().__secretaryEventBus) ||
    (typeof globalThis !== 'undefined' && globalRec().__secretaryEventBus)) as { emit?: (name: string, data: unknown) => void } | undefined;
  if (bus && typeof bus.emit === 'function') {
    bus.emit(eventName, payload);
    return true;
  }
  return false;
}

function togglePlannerProposalsView(): void {
  showPlannerProposals = !showPlannerProposals;
  if (typeof window !== 'undefined') {
    winRec().showPlannerProposals = showPlannerProposals;
  }
  _emitPlannerProposalEvent('planner:changed', {
    reason: 'toggle-proposals',
    source: 'planner-proposals'
  });
}

function openPlanEventModalFromProposal(proposalId: string): void {
  const proposal = getPlannerProposals().find(p => p.id === proposalId);
  if (!proposal) return;
  _emitPlannerProposalEvent('planner:open-event-modal', {
    proposalId: proposal.id,
    prefill: {
      title: proposal.title,
      date: proposal.date,
      startTime: proposal.startTime,
      endTime: proposal.endTime,
      type: proposal.type,
      context: proposal.context || proposal.description,
      collaborators: proposal.collaborators,
      collaboratorIds: proposal.collaboratorIds || [],
      todoId: proposal.todoId || '',
      prepForEventId: proposal.prepForEventId || '',
      noteId: proposal.noteId || '',
      linkedNoteIds: proposal.linkedNoteIds || [],
      group_tags: proposal.group_tags || [],
      major_topic_tags: proposal.major_topic_tags || [],
      topic_tags: proposal.topic_tags || [],
      _proposalId: proposal.id,
      _proposalSource: proposal.source,
      _isDraft: Boolean(proposal.isDraft || proposal.source === 'Draft')
    }
  });
}

async function savePlannerProposals(): Promise<void> {
  return await persistPlannerProposals();
}

async function quickAcceptPlannerProposal(proposalId: string): Promise<void> {
  const proposal = getPlannerProposals().find(p => p.id === proposalId);
  if (!proposal) return;
  const newEvent: EventDraft<PlannerEventLike> = {
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    proposalId: proposal.id,
    title: proposal.title || t('planner.event'),
    date: proposal.date,
    startTime: proposal.startTime,
    endTime: proposal.endTime,
    type: proposal.type || 'work',
    context: proposal.description || '',
    collaborators: proposal.collaborators ? [...proposal.collaborators] : [],
    collaboratorIds: [],
    linkedNoteIds: [],
    linkedTodoIds: []
  };
  if (proposal.allDay) newEvent.allDay = true;
  if (proposal.endDate) newEvent.endDate = proposal.endDate;
  for (const key of ['todoId', 'noteId', 'prepForEventId'] as const) if (proposal[key]) newEvent[key] = proposal[key];
  for (const key of ['group_tags', 'major_topic_tags', 'topic_tags'] as const) if (proposal[key]?.length) newEvent[key] = [...proposal[key]!];
  if (proposal.timezone) newEvent.timezone = proposal.timezone;
  if (proposal.originalTimezone) newEvent.originalTimezone = proposal.originalTimezone;
  if (proposal.originalStartTime) newEvent.originalStartTime = proposal.originalStartTime;
  if (proposal.originalDate) newEvent.originalDate = proposal.originalDate;
  addPlannerEvents(newEvent);
  await savePlanner();
  await markPlannerProposalAccepted(proposal.id);
  _emitPlannerProposalEvent('planner:changed', {
    reason: 'proposal-accepted',
    eventId: newEvent.id,
    source: 'planner-proposals'
  });
  _emitPlannerProposalEvent('app:toast', {
    message: t('planner.proposalAccepted'),
    type: 'success'
  });
}

async function discardPlannerDraft(draft: PlannerProposal): Promise<void> {
  setPlannerProposals(getPlannerProposals().filter(p => p !== draft));
  await persistPlannerProposals([{ ...draft, status: 'dismissed' }]);
}

async function dismissPlannerProposal(proposalId: string): Promise<void> {
  const proposal = getPlannerProposals().find(p => p.id === proposalId);
  if (!proposal) return;
  const isDraft = proposal.isDraft || proposal.source === 'Draft';
  if (isDraft) {
    await discardPlannerDraft(proposal);
    _emitPlannerProposalEvent('app:toast', {
      message: t('planner.draftDiscarded') || 'Draft discarded',
      type: 'info'
    });
  } else {
    proposal.status = 'dismissed';
    await persistPlannerProposals([proposal]);
    _emitPlannerProposalEvent('app:toast', {
      message: t('planner.proposalDismissed') || 'Proposal dismissed',
      type: 'info'
    });
  }
  _emitPlannerProposalEvent('planner:changed', {
    reason: isDraft ? 'draft-discarded' : 'proposal-dismissed',
    source: 'planner-proposals'
  });
}

async function markPlannerProposalAccepted(proposalId: string): Promise<void> {
  const proposal = getPlannerProposals().find(p => p.id === proposalId);
  if (proposal) {
    proposal.status = 'accepted';
    await persistPlannerProposals([proposal]);
  }
}

if (typeof window !== 'undefined') {
  const w = winRec();
  w.getPlannerProposals = getPlannerProposals;
  w.setPlannerProposals = setPlannerProposals;
  w.parsePlannerDuration = parsePlannerDuration;
  w.normalizePlannerProposals = normalizePlannerProposals;
  w.loadPlannerProposals = loadPlannerProposals;
  w.persistPlannerProposals = persistPlannerProposals;
  w.togglePlannerProposalsView = togglePlannerProposalsView;
  w.openPlanEventModalFromProposal = openPlanEventModalFromProposal;
  w.quickAcceptPlannerProposal = quickAcceptPlannerProposal;
  w.discardPlannerDraft = discardPlannerDraft;
  w.dismissPlannerProposal = dismissPlannerProposal;
  w.markPlannerProposalAccepted = markPlannerProposalAccepted;
  w.isPlannerProposalInPast = isPlannerProposalInPast;
}

export function installPlannerProposalsModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
    plannerProposals: [],
    showPlannerProposals: false,
    _lastProposalsJSON: '',
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (k === 'showPlannerProposals' || typeof g[k] === 'undefined') g[k] = v;
    if (typeof globalThis !== 'undefined' && (k === 'showPlannerProposals' || typeof (globalThis as unknown as Record<string, unknown>)[k] === 'undefined')) {
      (globalThis as unknown as Record<string, unknown>)[k] = g[k];
    }
  }
  const exportsObj: Record<string, unknown> = {
    MAX_PLANNER_PROPOSALS_CAP,
    parsePlannerDuration,
    isPlannerProposalInPast,
    normalizePlannerProposals,
    loadPlannerProposals,
    persistPlannerProposals,
    getPlannerProposals,
    setPlannerProposals,
    _emitPlannerProposalEvent,
    togglePlannerProposalsView,
    openPlanEventModalFromProposal,
    savePlannerProposals,
    quickAcceptPlannerProposal,
    discardPlannerDraft,
    dismissPlannerProposal,
    markPlannerProposalAccepted,
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== 'undefined') {
      g[k] = v;
      if (typeof globalThis !== 'undefined') {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
