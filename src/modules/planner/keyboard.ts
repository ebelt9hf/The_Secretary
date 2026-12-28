// The keyboard shortcuts of the planner.
import { navigatePlannerWeek, setPlannerViewMode } from './days';
import { openPlanEventModal } from './eventModal';
import { togglePlannerHudOverlay } from './render';

declare let selectedPlannerEventId: string | null;
declare let activeTab: string;
declare function undoPlannerAction(): void;
declare function redoPlannerAction(): void;
declare function duplicatePlannerSelectedEvent(): void;
declare function nudgePlannerSelectedEventTime(deltaMins: number): void;
declare function shiftPlannerSelectedEventDay(daysOffset: number): void;
declare function deletePlannerEventWithDissolve(eventId: string): void;

document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (typeof activeTab === 'undefined' || activeTab !== 'planner') return;
  
  // Ignore if user is typing inside an input field
  const target = e.target as HTMLElement | null;
  const tag = (target?.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
  
  const isMeta = e.metaKey || e.ctrlKey;

  // Duplicate (Cmd+D)
  if (isMeta && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    duplicatePlannerSelectedEvent();
    return;
  }

  // Time Nudge (Cmd+Up / Cmd+Down)
  if (isMeta && e.key === 'ArrowUp') {
    e.preventDefault();
    nudgePlannerSelectedEventTime(-15);
    return;
  }
  if (isMeta && e.key === 'ArrowDown') {
    e.preventDefault();
    nudgePlannerSelectedEventTime(15);
    return;
  }

  // Day Shift (Cmd+Left / Cmd+Right)
  if (isMeta && e.key === 'ArrowLeft') {
    e.preventDefault();
    shiftPlannerSelectedEventDay(-1);
    return;
  }
  if (isMeta && e.key === 'ArrowRight') {
    e.preventDefault();
    shiftPlannerSelectedEventDay(1);
    return;
  }

  // Delete event (Delete / Backspace)
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selectedPlannerEventId) {
      e.preventDefault();
      deletePlannerEventWithDissolve(selectedPlannerEventId);
      return;
    }
  }

  // Toggle Keyboard HUD Bar (?)
  if (e.key === '?' || e.key.toLowerCase() === 'h') {
    e.preventDefault();
    togglePlannerHudOverlay();
    return;
  }

  // Undo / Redo
  if (isMeta && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) {
      redoPlannerAction();
    } else {
      undoPlannerAction();
    }
    return;
  }
  
  if (isMeta && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redoPlannerAction();
    return;
  }
  
  // Navigation & View switches
  if (e.key.toLowerCase() === 't') {
    e.preventDefault();
    navigatePlannerWeek(0);
  } else if (e.key.toLowerCase() === 'w') {
    e.preventDefault();
    setPlannerViewMode('week');
  } else if (e.key === '3') {
    e.preventDefault();
    setPlannerViewMode('3days');
  } else if (e.key === '5') {
    e.preventDefault();
    setPlannerViewMode('5days');
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault();
    openPlanEventModal();
  }
});
