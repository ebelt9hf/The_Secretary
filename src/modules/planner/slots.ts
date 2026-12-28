// Finds free time, and calculates with times.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const workStartTime: string;
declare const workEndTime: string;
declare const defaultPlannerDuration: number;
declare const plannerWorkingDays: number[];
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;

export function findNextAvailablePlannerSlot(durationMins: number): { date: string; startTime: string; endTime: string } {
  const now = new Date();
  const startMins = timeToMinutes(workStartTime || '09:00');
  const endMins = timeToMinutes(workEndTime || '18:30');
  const workingDays = (plannerWorkingDays && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];

  // Try up to 14 days
  for (let i = 0; i < 14; i++) {
    const checkDate = new Date(now);
    checkDate.setDate(now.getDate() + i);

    // Check if it is a working day
    const dayOfWeek = checkDate.getDay();
    if (!workingDays.includes(dayOfWeek)) {
      continue;
    }

    const dateStr = formatLocalDateValue(checkDate);
    // Find all existing events on this date
    const dayEvents = plannerEvents.filter(e => e.date === dateStr);

    let searchStartMins = startMins;
    if (i === 0) {
      // It's today, so start searching from max(startMins, now aligned to next 15-minute boundary)
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const alignedNowMins = Math.ceil(nowMins / 15) * 15;
      searchStartMins = Math.max(startMins, alignedNowMins);
    }

    for (let currentMins = searchStartMins; currentMins + durationMins <= endMins; currentMins += 15) {
      const slotStart = currentMins;
      const slotEnd = currentMins + durationMins;

      const hasOverlap = dayEvents.some(ev => {
        const evStart = timeToMinutes(ev.startTime);
        const evEnd = timeToMinutes(ev.endTime);
        return (slotStart < evEnd && slotEnd > evStart);
      });

      if (!hasOverlap) {
        return {
          date: dateStr,
          startTime: minutesToTime(slotStart),
          endTime: minutesToTime(slotEnd)
        };
      }
    }
  }

  // Fallback
  return {
    date: formatLocalDateValue(now),
    startTime: '10:00',
    endTime: minutesToTime(timeToMinutes('10:00') + durationMins)
  };
}

// Find the best available slot for a prep block before a given call.
// Priority:
//   1. Right before the call (callStart - duration) if free and within working hours
//   2. Next available slot scanning backwards through same-day working hours
//   3. Previous calendar day in working hours (future slots only)
//   4. Fallback: after working hours on the call's day
export function _findSmartPrepSlot(callDate: string, callStartTime: string, prepDurationMins: number, events: PlannerEventItem[] = plannerEvents) {
  const workStartMin = timeToMinutes(workStartTime || '09:00');
  const workEndMin = timeToMinutes(workEndTime || '18:30');
  const callStartMin = timeToMinutes(callStartTime);

  const now = new Date();
  const nowDateStr = formatLocalDateValue(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  function eventsOnDate(dateStr: string) {
    return events.filter(e => e.date === dateStr);
  }

  function isSlotFree(dateStr: string, slotStart: number, slotEnd: number) {
    return !eventsOnDate(dateStr).some(ev => {
      const evStart = timeToMinutes(ev.startTime);
      const evEnd = timeToMinutes(ev.endTime);
      return slotStart < evEnd && slotEnd > evStart;
    });
  }

  function isInFuture(dateStr: string, slotStart: number) {
    if (dateStr > nowDateStr) return true;
    if (dateStr < nowDateStr) return false;
    return slotStart >= nowMins;
  }

  // Step 1: ideal slot — immediately before the call, within working hours
  const idealStart = callStartMin - prepDurationMins;
  if (idealStart >= workStartMin && isSlotFree(callDate, idealStart, callStartMin)) {
    return { date: callDate, startTime: minutesToTime(idealStart), endTime: callStartTime };
  }

  // Step 2: scan backwards through same-day working hours for any free slot before the call
  const upperBound = Math.min(callStartMin, workEndMin) - prepDurationMins;
  for (let s = upperBound; s >= workStartMin; s -= 15) {
    const e = s + prepDurationMins;
    if (e > callStartMin) continue; // must end before the call
    if (isSlotFree(callDate, s, e)) {
      return { date: callDate, startTime: minutesToTime(s), endTime: minutesToTime(e) };
    }
  }

  // Step 3: previous calendar day, working hours, future slots only
  const prevDate = parseLocalDateValue(callDate) || new Date(); // new Date('YYYY-MM-DD') is UTC: a day early in the Americas
  prevDate.setDate(prevDate.getDate() - 1);
  const prevDateStr = formatLocalDateValue(prevDate);
  for (let s = workStartMin; s + prepDurationMins <= workEndMin; s += 15) {
    const e = s + prepDurationMins;
    if (!isInFuture(prevDateStr, s)) continue;
    if (isSlotFree(prevDateStr, s, e)) {
      return { date: prevDateStr, startTime: minutesToTime(s), endTime: minutesToTime(e) };
    }
  }

  // Step 4: fallback — after working hours on the call's day
  return {
    date: callDate,
    startTime: minutesToTime(workEndMin),
    endTime: minutesToTime(workEndMin + prepDurationMins),
    afterHours: true
  };
}

// Duration helpers for the event modal
export function _calcDurationMins(start?: string | null, end?: string | null): number {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (isNaN(s) || isNaN(e) || e <= s) return typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  return e - s;
}

// Helper to convert minutes back to HH:MM format
export function minutesToTime(mins: number): string {
  const clamped = Math.max(0, Math.min(1439, mins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
