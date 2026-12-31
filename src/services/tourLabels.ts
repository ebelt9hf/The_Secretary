/**
 * The names of buttons and tabs as they stand on the screen, for the texts of the tour and its guide note.
 * The texts hold placeholders, so they always name a button the way the app does, in every language.
 */
const LABEL_KEYS = {
  title: 'tutorial.introBlockTitle',
  insert: 'editor.insertMenu',
  task: 'editor.insertTodoTitle',
  decision: 'editor.insertDecisionTitle',
  connect: 'planner.connectCalendar',
  newTask: 'todo.newShort',
  newNote: 'board.newNoteShort',
  planner: 'topbar.planner',
  notes: 'topbar.notes',
  todos: 'topbar.todos',
  workstreams: 'topbar.workstreams',
  team: 'topbar.team',
  retro: 'topbar.retro',
  dailyReview: 'topbar.dailyReview',
  prefs: 'topbar.prefsTitle',
  assistant: 'prefs.tabAi',
} as const;

export type TourLabels = Record<keyof typeof LABEL_KEYS | 'shortcut', string>;

export function getTourLabels(translate: (key: string) => string): TourLabels {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const labels = Object.entries(LABEL_KEYS).map(([name, key]) => [name, translate(key)]);
  return { ...Object.fromEntries(labels), shortcut: isMac ? '⌘K' : 'Ctrl+K' } as TourLabels;
}
