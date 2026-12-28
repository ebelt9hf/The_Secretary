// Reminds of an event shortly before it starts.
import { plWin } from './shared';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;

export const PlannerReminderEngine: {
  notifiedEventIds: Set<string>;
  checkInterval: ReturnType<typeof setInterval> | null;
  start: () => void;
  checkUpcomingEvents: () => void;
} = {
  notifiedEventIds: new Set<string>(),
  checkInterval: null,

  start() {
    if (this.checkInterval) return;
    this.checkUpcomingEvents();
    this.checkInterval = setInterval(() => this.checkUpcomingEvents(), 60000);
  },

  checkUpcomingEvents() {
    if (typeof plannerEvents === 'undefined' || !Array.isArray(plannerEvents)) return;
    const now = new Date();
    const y = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${mo}-${d}`;
    const currentMins = now.getHours() * 60 + now.getMinutes();

    plannerEvents.forEach(evt => {
      if (!evt || evt.date !== todayStr || !evt.startTime || evt.allDay) return;
      if (this.notifiedEventIds.has(evt.id)) return;

      const [h, m] = evt.startTime.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return;
      const startMins = h * 60 + m;
      const diffMins = startMins - currentMins;

      if (diffMins > 0 && diffMins <= 10) {
        this.notifiedEventIds.add(evt.id);
        const appBridge = plWin().AppBridge;
        if (appBridge?.notifications?.show) {
          const bodyText = `${evt.title || 'Event'} starts at ${evt.startTime} (${diffMins}m)`;
          appBridge.notifications.show(typeof t === 'function' ? (t('planner.upcomingMeetingNotification') || 'Upcoming Event') : 'Upcoming Event', {
            body: bodyText
          });
        }
      }
    });
  }
};
plWin().PlannerReminderEngine = PlannerReminderEngine;
