import { escapeHtml } from './richText';

/**
 * Click handlers for HTML that the app builds as text.
 *
 * The page policy forbids handlers written into HTML (`onclick="…"`), because that is how foreign text
 * would run code. Instead, the HTML names one of the functions below and its arguments as data:
 *
 *   `<button${onAction('click', STOP, ['openTodoOverlay', todo.id])}>`
 *
 * Only functions on this list can be called, and htmlSanitizer removes the attributes from foreign HTML.
 */
const ACTIONS = [
  'AIChatController.acceptNoteSuggestion',
  'AIChatController.acceptSuggestion',
  'AIChatController.copyNoteMessageText',
  'AIChatController.dismissNoteSuggestion',
  'AIChatController.dismissSuggestion',
  'AIChatController.handleSuggestionDblClick',
  'AIChatController.pickNoteToAttachToNoteChat',
  'AIChatController.toggleAttachNoteToNoteChat',
  'DailyReviewController.toggleIntegratedAcceptTags',
  'LLMService.copyThinkingText',
  'RefactorModalController.toggleAcceptTags',
  'addQuickTaskToWorkstream',
  'clearFilter',
  'deletePlannerEventWithDissolve',
  'dismissPlannerProposal',
  'duplicatePlannerEventById',
  'focusNoteToggle',
  'focusToggleTreeNode',
  'handlePlannerEventDragStart',
  'handlePlannerTodoDragStart',
  'hideGanttHoverCard',
  'onLabelNavContextMenu',
  'onNoteCardAuxClick',
  'onNoteCardClick',
  'onNoteCardContextMenu',
  'openNewTodoDialog',
  'openNoteForEventById',
  'openNoteForPlannedEvent',
  'openNoteOverlay',
  'openPlanEventModalById',
  'openPlanEventModalFromProposal',
  'openPlanSyncModalForTodo',
  'openPlannerLinkedNote',
  'openPlannerSeriesModal',
  'openQuickUpdatePopover',
  'openTodoOverlay',
  'pushTodoTo1on1',
  'quickAcceptPlannerProposal',
  'quickScheduleTodo',
  'reviewTreeNode',
  'scheduleTodoAtDateFromGantt',
  'selectPlannerEvent',
  'setDelegatedReturnDateInline',
  'setFilter',
  'setGanttTaskScope',
  'setGanttTimeScale',
  'showGanttHoverCard',
  'showGanttMilestoneHoverCard',
  'showInlineCorrectionMenu',
  'showPlannerEventContextMenu',
  'showTodoCardContextMenu',
  'toggleDelegatedWorkstreamGroup',
  'toggleNotesNavFilters',
  'toggleTodoDoneFromGantt',
] as const;

export type ActionName = (typeof ACTIONS)[number];

/** Stands for the event object in an argument list. */
export const EVENT = { $: 'event' } as const;
/** Stands for the element that carries the action. */
export const SELF = { $: 'self' } as const;
/** Keep the event from reaching the elements around this one. */
export const STOP = 'stop' as const;

type Step = typeof STOP | readonly [ActionName, ...unknown[]];

const allowed = new Set<string>(ACTIONS);
const EVENT_TYPES = ['click', 'dblclick', 'auxclick', 'contextmenu', 'change', 'mousedown', 'mouseenter', 'mouseleave', 'dragstart'] as const;
type ActionEvent = (typeof EVENT_TYPES)[number];

/** The attribute, with a leading space, that runs the steps in order when the event happens. */
export function onAction(type: ActionEvent, ...steps: Step[]): string {
  return ` data-on-${type}="${escapeHtml(JSON.stringify(steps))}"`;
}

function run(element: Element, event: Event): void {
  let steps: Step[];
  try {
    steps = JSON.parse(element.getAttribute(`data-on-${event.type}`) || '[]') as Step[];
  } catch {
    return;
  }
  for (const step of steps) {
    if (step === STOP) {
      event.stopPropagation();
      continue;
    }
    const [name, ...args] = step;
    if (!allowed.has(name)) continue;
    const path = name.split('.');
    const method = path.pop() as string;
    const owner = path.reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], globalThis) as
      | Record<string, unknown>
      | undefined;
    const fn = owner?.[method];
    if (typeof fn !== 'function') {
      console.error(`Action ${name} is not available`);
      continue;
    }
    const values = args.map((arg) => {
      const marker = (arg as { $?: string } | null)?.$;
      return marker === 'event' ? event : marker === 'self' ? element : arg;
    });
    // As with handlers in HTML, a context menu that returns false replaces the browser's own.
    if (fn.apply(owner, values) === false && event.type === 'contextmenu') event.preventDefault();
  }
}

const bound = new WeakMap<Element, Set<string>>();

/**
 * Runs before the event reaches any element and gives the elements on its way a real listener. The
 * actions therefore run in the usual order, and `STOP` works the same way as in a normal listener.
 */
function bindActionsOnPath(event: Event): void {
  const attribute = `data-on-${event.type}`;
  for (const target of event.composedPath()) {
    // Not `instanceof`: an element of a dialog's own window has other classes
    if ((target as Node).nodeType !== 1 || !(target as Element).hasAttribute(attribute)) continue;
    bindAction(target as Element, event.type);
  }
}

function bindAction(target: Element, type: string): void {
  const types = bound.get(target) || new Set<string>();
  if (types.has(type)) return;
  types.add(type);
  bound.set(target, types);
  target.addEventListener(type, (e) => run(target, e));
}

/** Needed once for each window that shows such HTML. */
export function listenForInlineActions(win: Window): () => void {
  for (const type of EVENT_TYPES) win.addEventListener(type, bindActionsOnPath, true);
  return () => {
    for (const type of EVENT_TYPES) win.removeEventListener(type, bindActionsOnPath, true);
  };
}

if (typeof window !== 'undefined') listenForInlineActions(window);
