// Moving an event with the finger: hold it, then drag it. Two boxes at the bottom cancel or delete.
import { isPhone } from '../../services/touch';
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { getPlannerEventCardElement } from '../../store/plannerStore';
import { deletePlannerEvent } from './deletion';
import { movePlannerEventTo } from './dragDrop';
import { showPlannerEventContextMenu } from './contextMenu';
import { renderPlanner, turnPlannerPage } from './render';
import { _plannerBridge } from './shared';
import { minutesToTime } from './slots';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let currentPlannerWeekStart: Date | null;
declare let plannerDisplayDateOverride: string[] | null | undefined;
declare function t(key: string): string;
declare function pushPlannerUndoState(desc: string): void;

const HOLD_MS = 400;
const SLOP_PX = 10; // a finger is never quite still
const PX_PER_MIN = 80 / 60;
const EDGE_PX = 44; // this close to the side, the page turns
const TURN_FIRST_MS = 350;
const TURN_NEXT_MS = 900;
const SCROLL_ZONE_PX = 56;

type Box = 'cancel' | 'delete';

interface Move {
  eventId: string;
  card: HTMLElement;
  ghost: HTMLElement;
  time: HTMLElement;
  boxes: HTMLElement;
  scroller: HTMLElement | null;
  weekStart: Date | null;
  duration: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  grabX: number;
  grabY: number;
  hasMoved: boolean;
  target: { dateStr: string; startMin: number } | null;
  box: Box | null;
  side: -1 | 0 | 1;
  turnAt: number;
  frame: number;
}

let move: Move | null = null;

const contains = (rect: DOMRect, x: number, y: number): boolean =>
  x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

function createBoxes(): HTMLElement {
  const boxes = document.createElement('div');
  boxes.className = 'planner-move-boxes';
  (['cancel', 'delete'] as const).forEach((name) => {
    const box = document.createElement('div');
    box.className = `planner-move-box is-${name}`;
    box.dataset.box = name;
    box.textContent = t(`common.${name}`);
    boxes.append(box);
  });
  return boxes;
}

function lift(card: HTMLElement, eventId: string, x: number, y: number): void {
  const event = plannerEvents.find((e) => e.id === eventId);
  if (!event) return;
  const rect = card.getBoundingClientRect();
  const start = timeToMinutes(event.startTime);
  const end = timeToMinutes(event.endTime);
  const ghost = card.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-event-id');
  ghost.classList.add('planner-move-ghost');
  // Outside of the planner the card would lose its colours
  const { backgroundColor, backgroundImage, borderColor, color } = getComputedStyle(card);
  Object.assign(ghost.style, {
    left: '0', top: '0', width: `${rect.width}px`, height: `${rect.height}px`, backgroundColor, backgroundImage, borderColor, color,
  });
  const time = document.createElement('div');
  time.className = 'planner-move-time';
  const boxes = createBoxes();
  document.body.append(boxes, ghost, time);
  document.body.classList.add('planner-moving');

  move = {
    eventId, card, ghost, time, boxes,
    scroller: card.closest<HTMLElement>('.planner-calendar-scroll'),
    weekStart: currentPlannerWeekStart ? new Date(currentPlannerWeekStart) : null,
    duration: end > start ? end - start : parseInt(String(event.duration || ''), 10) || 30,
    startX: x, startY: y, x, y,
    grabX: x - rect.left, grabY: y - rect.top,
    hasMoved: false, target: null, box: null, side: 0, turnAt: 0, frame: 0,
  };
  navigator.vibrate?.(15);
  update();
  move.frame = requestAnimationFrame(tick);
}

/** Shows where the event would land. */
function update(): void {
  if (!move) return;
  const { x, y, ghost, time, boxes, scroller } = move;
  const left = x - move.grabX;
  const top = y - move.grabY;
  ghost.style.transform = `translate(${left}px, ${top}px) scale(1.03)`;
  time.style.transform = `translate(${Math.max(8, Math.min(window.innerWidth - 120, left))}px, ${top - 34}px)`;
  // The page may have been drawn again, with a new card for the same event
  getPlannerEventCardElement(move.eventId)?.classList.add('is-being-moved');

  move.box = null;
  boxes.querySelectorAll<HTMLElement>('[data-box]').forEach((box) => {
    const isOver = contains(box.getBoundingClientRect(), x, y);
    box.classList.toggle('is-over', isOver);
    if (isOver && move) move.box = box.dataset.box as Box;
  });
  ghost.classList.toggle('is-over-box', Boolean(move.box));

  const columns = [...(scroller ?? document).querySelectorAll<HTMLElement>('.planner-day-col[data-date]')];
  const area = scroller?.getBoundingClientRect();
  const isInside = !area || (y >= area.top && y <= area.bottom);
  let column: HTMLElement | undefined;
  if (!move.box && isInside && columns.length) {
    // Beside the first or last day still means that day
    column = columns.find((c) => x < c.getBoundingClientRect().right) ?? columns[columns.length - 1];
  }
  if (!column) {
    move.target = null;
    time.textContent = '';
    _plannerBridge?.setDropPreview?.(null);
    return;
  }
  const rawMin = (y - move.grabY - column.getBoundingClientRect().top) / PX_PER_MIN;
  const startMin = Math.max(0, Math.min(1440 - move.duration, Math.round(rawMin / 15) * 15));
  const dateStr = column.dataset.date as string;
  if (move.target?.dateStr === dateStr && move.target.startMin === startMin) return;
  move.target = { dateStr, startMin };
  time.textContent = `${minutesToTime(startMin)} – ${minutesToTime(startMin + move.duration)}`;
  _plannerBridge?.setDropPreview?.({ dateStr, topPx: startMin * PX_PER_MIN, heightPx: Math.max(1, move.duration * PX_PER_MIN) });
}

/** While the finger rests at an edge, the page turns or scrolls. */
function tick(now: number): void {
  if (!move) return;
  const { x, y, startX, scroller } = move;
  const isFixed = Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0;
  let side: Move['side'] = 0;
  if (move.hasMoved && !move.box && !isFixed) {
    if (x < EDGE_PX && x < startX - SLOP_PX) side = -1;
    else if (x > window.innerWidth - EDGE_PX && x > startX + SLOP_PX) side = 1;
  }
  if (side !== move.side) {
    move.side = side;
    move.turnAt = now + TURN_FIRST_MS;
  } else if (side && now >= move.turnAt) {
    move.turnAt = now + TURN_NEXT_MS;
    turnPlannerPage(side);
    move.target = null; // the same place is another day now
  }

  if (scroller && move.hasMoved && !move.box) {
    const area = scroller.getBoundingClientRect();
    const bottom = Math.min(area.bottom, move.boxes.getBoundingClientRect().top);
    const header = scroller.querySelector('.planner-header-cell')?.getBoundingClientRect().height ?? 0;
    const top = area.top + header;
    if (y < top + SCROLL_ZONE_PX) scroller.scrollTop -= Math.min(12, (top + SCROLL_ZONE_PX - y) / 5);
    else if (y > bottom - SCROLL_ZONE_PX) scroller.scrollTop += Math.min(12, (y - bottom + SCROLL_ZONE_PX) / 5);
  }
  update();
  move.frame = requestAnimationFrame(tick);
}

function putDown(): Move | null {
  const last = move;
  if (!last) return null;
  move = null;
  cancelAnimationFrame(last.frame);
  last.ghost.remove();
  last.time.remove();
  last.boxes.remove();
  document.body.classList.remove('planner-moving');
  document.querySelectorAll('.is-being-moved').forEach((card) => card.classList.remove('is-being-moved'));
  _plannerBridge?.setDropPreview?.(null);
  return last;
}

/** Back to the days that were shown when the event was picked up. */
function returnToStart({ weekStart }: Move): void {
  if (!weekStart || currentPlannerWeekStart?.getTime() === weekStart.getTime()) return;
  currentPlannerWeekStart = weekStart;
  renderPlanner();
}

function drop(): void {
  const last = putDown();
  if (!last) return;
  if (!last.hasMoved) {
    // Only held, not moved: the menu, as for everything else. Later, or this same touch would close it.
    const menu = new MouseEvent('contextmenu', { clientX: last.x, clientY: last.y, cancelable: true });
    setTimeout(() => showPlannerEventContextMenu(menu, last.eventId), 0);
  } else if (last.box === 'delete') {
    returnToStart(last);
    pushPlannerUndoState(t('planner.deleteEvent'));
    void deletePlannerEvent(last.eventId);
  } else if (last.box === 'cancel' || !last.target) {
    returnToStart(last);
  } else {
    movePlannerEventTo(last.eventId, last.target.dateStr, last.target.startMin);
  }
}

/** Call it with the grid of the planner. */
export function installPlannerTouchMove(grid: HTMLElement): () => void {
  let release = (): void => {};

  const onStart = (event: TouchEvent): void => {
    release();
    const element = event.target as HTMLElement;
    const card = element.closest<HTMLElement>('.planner-event-card[data-movable]');
    const eventId = card?.dataset.eventId;
    if (!card || !eventId || !isPhone() || event.touches.length !== 1) return;
    const { clientX, clientY } = event.touches[0];
    const timer = setTimeout(() => lift(card, eventId, clientX, clientY), HOLD_MS);

    const onMove = (e: TouchEvent): void => {
      const { clientX: x, clientY: y } = e.touches[0];
      const isAway = Math.hypot(x - clientX, y - clientY) > SLOP_PX;
      if (!move) {
        if (isAway) release(); // the page scrolls
        return;
      }
      e.preventDefault();
      if (e.touches.length > 1) return;
      move.x = x;
      move.y = y;
      move.hasMoved ||= isAway;
      update();
    };
    const onEnd = (e: TouchEvent): void => {
      const isMoving = Boolean(move);
      release();
      if (!isMoving) return;
      if (e.cancelable) e.preventDefault(); // or the finger would click as well
      drop();
    };
    const onCancel = (): void => {
      release();
      const last = putDown();
      if (last) returnToStart(last);
    };
    // On the element itself: it still gets the touch after the page has turned and it is gone
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd, { passive: false });
    element.addEventListener('touchcancel', onCancel);
    release = () => {
      clearTimeout(timer);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onCancel);
      release = () => {};
    };
  };

  // Android opens the menu by itself while the finger is down
  const onMenu = (event: Event): void => {
    if (!event.isTrusted || !isPhone() || !(event.target as HTMLElement).closest('[data-movable]')) return;
    event.preventDefault();
    event.stopPropagation();
  };
  // Safari only lets a move be prevented if someone listened before the touch began
  const onAnyMove = (event: TouchEvent): void => { if (move && event.cancelable) event.preventDefault(); };

  grid.addEventListener('touchstart', onStart, { passive: true });
  grid.addEventListener('touchmove', onAnyMove, { passive: false });
  grid.addEventListener('contextmenu', onMenu, true);
  return () => {
    release();
    putDown();
    grid.removeEventListener('touchstart', onStart);
    grid.removeEventListener('touchmove', onAnyMove);
    grid.removeEventListener('contextmenu', onMenu, true);
  };
}
