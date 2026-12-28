// The red line at the current time.
import { renderPlanner } from './render';
import { _plannerBridge, plWin } from './shared';

declare let activeTab: string;
declare function formatLocalDateValue(date: Date): string;

let _plannerCurrentTimeRefreshTimer: ReturnType<typeof setInterval> | null = null;

let _plannerCurrentTimeRefreshKickoff: ReturnType<typeof setTimeout> | null = null;

// Draw red visual line for the current hour/minute
export function drawCurrentTimeLine() {
  const todayStr = (typeof formatLocalDateValue === 'function')
    ? formatLocalDateValue(new Date())
    : new Date().toISOString().slice(0, 10);

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  _plannerBridge?.setCurrentTime?.({
    todayStr,
    minutes: currentMinutes,
    timeStr,
  });
}
plWin().drawCurrentTimeLine = drawCurrentTimeLine;

export function clearPlannerCurrentTimeLineRefresh() {
  if (_plannerCurrentTimeRefreshKickoff) {
    clearTimeout(_plannerCurrentTimeRefreshKickoff);
    _plannerCurrentTimeRefreshKickoff = null;
  }
  if (_plannerCurrentTimeRefreshTimer) {
    clearInterval(_plannerCurrentTimeRefreshTimer);
    _plannerCurrentTimeRefreshTimer = null;
  }
}
plWin().clearPlannerCurrentTimeLineRefresh = clearPlannerCurrentTimeLineRefresh;

export function schedulePlannerCurrentTimeLineRefresh() {
  clearPlannerCurrentTimeLineRefresh();

  let shownDay = formatLocalDateValue(new Date());
  const tick = () => {
    if (typeof activeTab === 'undefined' || activeTab === 'planner') {
      const day = formatLocalDateValue(new Date());
      if (day !== shownDay) {
        shownDay = day;
        renderPlanner(); // "today" moved to the next column
        return;
      }
      drawCurrentTimeLine();
    }
  };

  drawCurrentTimeLine();

  const now = new Date();
  const delayToNextMinute = Math.max(250, ((60 - now.getSeconds()) * 1000) - now.getMilliseconds());

  _plannerCurrentTimeRefreshKickoff = setTimeout(() => {
    tick();
    _plannerCurrentTimeRefreshTimer = setInterval(tick, 60 * 1000);
  }, delayToNextMinute);
}
plWin().schedulePlannerCurrentTimeLineRefresh = schedulePlannerCurrentTimeLineRefresh;
