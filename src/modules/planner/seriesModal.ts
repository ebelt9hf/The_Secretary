// The dialog that changes a whole series.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { changePlannerEvent, setPlannerEvents } from '../../store/domain/plannerDataStore';
import type { PlannerSeriesSaveValues } from '../../types/secretary';
import { getPlannerDaysToDisplay } from './days';
import { closePlannerDynamicModal, openPlanEventModal } from './eventModal';
import { openNoteForEvent } from './eventNotes';
import { syncPlannerEventTagsToLinkedNote } from './links';
import {
  _PLANNER_WEEKDAY_DEFS, canonicalPlannerRule, findNextPlannerOccurrence, findPlannerSeriesRuleEvent,
  formatPlannerRecurrenceRuleSummary, precreateRecurringEventsForWeek, shouldEventOccurOnDate,
} from './recurrence';
import { renderPlanner } from './render';
import { _plannerDialogsBridge, plWin } from './shared';
import { _calcDurationMins, minutesToTime } from './slots';
import type { PlannerEventItem, PlannerRecurrenceRule } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const NoteTemplateManager: {
  getTemplates?: (lang?: string) => Array<{ id: string; name: string; icon?: string }>;
  getTemplateHTML?: (id: string, lang?: string, opts?: Record<string, unknown>) => string;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function populateTagEditor(id: string, tags: readonly string[], type: string, onChange?: () => void): void;
declare function readTagEditor(id: string): string[];
declare function populateCollaboratorMultiPicker(containerId: string, ids?: unknown[], opts?: { onChange?: (ids: string[]) => void; [key: string]: unknown }): void;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function normalizePlannerCollaboratorIds(idsOrNames: readonly unknown[], optsOrNames?: Record<string, unknown> | string[]): string[];
declare function getPlannerCollaboratorLabelsByIds(ids: unknown[], names?: string[]): string[];
declare function pruneUnusedAutoCreatedColleagues(): boolean;
declare function savePlanner(): Promise<void>;

// Close the dedicated series modal
export function closePlannerSeriesModal() {
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.closeSeriesModal) {
    _plannerDialogsBridge.closeSeriesModal();
  }
  plWin()._plannerSeriesBaseline = null;
}
plWin().closePlannerSeriesModal = closePlannerSeriesModal;

// Open Dedicated Series Edit Modal
export function openPlannerSeriesModal(recurrenceId: string, _initialEventId: string | null = null): void {
  if (!recurrenceId) return;
  closePlannerSeriesModal();
  closePlannerDynamicModal();

  // Find all series events (excluding auto prep blocks)
  const seriesEvents = (typeof plannerEvents !== 'undefined' ? plannerEvents : [])
    .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep');

  if (!seriesEvents.length) {
    toast(t('planner.eventNotFound') || 'Series events not found', true);
    return;
  }

  // Chronological order
  seriesEvents.sort((a, b) => {
    const aTime = `${a.date || ''}T${a.startTime || '00:00'}`;
    const bTime = `${b.date || ''}T${b.startTime || '00:00'}`;
    return aTime.localeCompare(bTime);
  });

  // Identify master event (has recurrenceRule or is first event)
  const masterEvent = findPlannerSeriesRuleEvent(recurrenceId, '', seriesEvents) || seriesEvents[0];
  const recRule: PlannerRecurrenceRule = masterEvent.recurrenceRule || { interval: 1, unit: 'week', until: null };
  const baseInterval = recRule.interval || 1;
  const baseUnit = recRule.unit || 'week';
  const baseUntil = recRule.until || '';
  const baseStartTime = masterEvent.startTime || '09:00';
  const baseEndTime = masterEvent.endTime || '10:00';
  const baseDuration = _calcDurationMins(baseStartTime, baseEndTime);
  const baseTemplateId = masterEvent.noteTemplateId || 'standard';
  const baseType = masterEvent.type || 'work';
  const baseTitle = masterEvent.title || '';

  const baseGroupTags = Array.isArray(masterEvent.group_tags) ? [...masterEvent.group_tags] : [];
  const baseMajorTags = Array.isArray(masterEvent.major_topic_tags) ? [...masterEvent.major_topic_tags] : [];
  const baseTopicTags = Array.isArray(masterEvent.topic_tags) ? [...masterEvent.topic_tags] : [];
  const baseTagsCanonical = [...new Set([...baseGroupTags, ...baseMajorTags, ...baseTopicTags])].map(t => String(t).trim().toLowerCase()).sort();

  const baseCollabIds = (Array.isArray(masterEvent.collaboratorIds) ? masterEvent.collaboratorIds : []).map(c => String(c).trim().toLowerCase()).sort();
  const baseCollabs = (Array.isArray(masterEvent.collaborators) ? masterEvent.collaborators : []).map(c => String(c).trim().toLowerCase()).sort();

  const todayStr = formatLocalDateValue(new Date());

  // Detect drift for each session
  const analyzedSessions = seriesEvents.map(ev => {
    const isPast = (ev.date || '') < todayStr;
    const evDuration = _calcDurationMins(ev.startTime, ev.endTime);

    // Schedule drift: check start time and occurrence date against recurrence rule
    let isScheduleDrifted = false;
    if (ev.startTime !== baseStartTime) {
      isScheduleDrifted = true;
    } else if (ev.date && masterEvent && masterEvent.recurrenceRule) {
      if (!shouldEventOccurOnDate(masterEvent, ev.date)) {
        isScheduleDrifted = true;
      }
    }
    if (ev.isRescheduled || (ev.originalDate && ev.originalDate !== ev.date)) {
      isScheduleDrifted = true;
    }

    // Duration drift
    const isDurationDrifted = (evDuration !== baseDuration);

    // Tags drift
    const evGroupTags = Array.isArray(ev.group_tags) ? ev.group_tags : [];
    const evMajorTags = Array.isArray(ev.major_topic_tags) ? ev.major_topic_tags : [];
    const evTopicTags = Array.isArray(ev.topic_tags) ? ev.topic_tags : [];
    const evAllTags = [...new Set([...evGroupTags, ...evMajorTags, ...evTopicTags, ...(ev.tags || [])])].filter(Boolean);
    const evTagsCanonical = evAllTags.map(t => String(t).trim().toLowerCase()).sort();

    const isTagsDrifted = (evTagsCanonical.length !== baseTagsCanonical.length) ||
      evTagsCanonical.some((t, i) => t !== baseTagsCanonical[i]);

    // Collabs drift
    const evCollabIds = (Array.isArray(ev.collaboratorIds) ? ev.collaboratorIds : []).map(c => String(c).trim().toLowerCase()).sort();
    const evCollabs = (Array.isArray(ev.collaborators) ? ev.collaborators : []).map(c => String(c).trim().toLowerCase()).sort();
    const isCollabDrifted = (baseCollabIds.length > 0 || evCollabIds.length > 0)
      ? (evCollabIds.length !== baseCollabIds.length || evCollabIds.some((c, i) => c !== baseCollabIds[i]))
      : (evCollabs.length !== baseCollabs.length || evCollabs.some((c, i) => c !== baseCollabs[i]));

    return {
      event: ev,
      isPast,
      duration: evDuration,
      isScheduleDrifted,
      isDurationDrifted,
      isTagsDrifted,
      isCollabDrifted,
      tags: evAllTags
    };
  });

  const availableTemplates = (typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplates === 'function')
    ? NoteTemplateManager.getTemplates()
    : [
        { id: 'standard', name: 'Standard Note', icon: '📝' },
        { id: 'meeting_1on1', name: '1-on-1 Meeting', icon: '👥' },
        { id: 'project_kickoff', name: 'Project Kickoff', icon: '🚀' },
        { id: 'decision_rfc', name: 'Decision / RFC', icon: '⚖️' },
        { id: 'postmortem', name: 'Incident Postmortem', icon: '🛠️' },
        { id: 'daily_standup', name: 'Daily Standup', icon: '☀️' }
      ];

  const standardDurOpts = [15, 30, 45, 60, 90, 120, 180];
  const isCustomDur = !standardDurOpts.includes(baseDuration);

  // Recurrence rule summary text
  const masterEventDate = parseLocalDateValue(recRule.startDate || masterEvent.date);
  const ruleSummaryText = formatPlannerRecurrenceRuleSummary(recRule, masterEvent.date);

  // Store baseline snapshot for field modification detection
  plWin()._plannerSeriesBaseline = {
    title: baseTitle,
    type: baseType,
    startTime: baseStartTime,
    endTime: baseEndTime,
    duration: baseDuration,
    templateId: baseTemplateId,
    groupTags: [...baseGroupTags],
    majorTags: [...baseMajorTags],
    topicTags: [...baseTopicTags],
    collabIds: [...baseCollabIds]
  };

  // Find index of first upcoming session for scroll target
  const firstUpcomingIndex = analyzedSessions.findIndex(s => !s.isPast);
  const rawCollabIds = Array.isArray(masterEvent.collaboratorIds) ? masterEvent.collaboratorIds.map(id => String(id || '').trim()).filter(Boolean) : [];

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openSeriesModal === 'function') {
    const selectedWeekdays = (recRule.weekdays && recRule.weekdays.length)
      ? recRule.weekdays
      : [masterEventDate ? masterEventDate.getDay() : 1];
    dialogsBridge.openSeriesModal({
      recurrenceId,
      ruleSummaryText,
      baseTitle,
      baseType,
      baseStartTime,
      baseEndTime,
      baseDuration,
      isCustomDur,
      baseInterval,
      baseUnit,
      baseUntil,
      workdaysOnly: Boolean(recRule.workdaysOnly),
      weekdays: _PLANNER_WEEKDAY_DEFS.map(d => ({
        day: d.day,
        key: d.key,
        fallback: d.fallback,
        fullKey: d.fullKey,
        fallbackFull: d.fallbackFull,
        selected: selectedWeekdays.includes(d.day)
      })),
      monthlyType: recRule.monthlyType || 'day_of_month',
      monthlyDay: recRule.monthlyDay || (masterEventDate ? masterEventDate.getDate() : 1),
      monthlyNth: String(recRule.monthlyNth || '1'),
      monthlyWeekday: recRule.monthlyWeekday !== undefined ? parseInt(String(recRule.monthlyWeekday), 10) : (masterEventDate ? masterEventDate.getDay() : 2),
      baseTemplateId,
      availableTemplates,
      sessions: analyzedSessions.map(item => ({
        id: item.event.id,
        date: item.event.date || '',
        startTime: item.event.startTime || '',
        endTime: item.event.endTime || '',
        title: item.event.title || '',
        isPast: Boolean(item.isPast),
        hasNote: Boolean(item.event.noteId),
        duration: item.duration,
        isScheduleDrifted: Boolean(item.isScheduleDrifted),
        isDurationDrifted: Boolean(item.isDurationDrifted),
        isTagsDrifted: Boolean(item.isTagsDrifted),
        isCollabDrifted: Boolean(item.isCollabDrifted),
        tags: Array.isArray(item.tags) ? [...item.tags] : []
      })),
      firstUpcomingIndex,
      baseGroupTags: [...baseGroupTags],
      baseMajorTags: [...baseMajorTags],
      baseTopicTags: [...baseTopicTags],
      baseCollabIds: rawCollabIds,
      onMountTagWidgets: (callbacks) => {
        if (typeof populateTagEditor === 'function') {
          populateTagEditor('ps-group-tags', baseGroupTags, 'group', () => {
            callbacks?.onGroupTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-group-tags') : []);
          });
          populateTagEditor('ps-major-tags', baseMajorTags, 'major', () => {
            callbacks?.onMajorTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-major-tags') : []);
          });
          populateTagEditor('ps-topic-tags', baseTopicTags, 'topic', () => {
            callbacks?.onTopicTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-topic-tags') : []);
          });
        }
        if (typeof populateCollaboratorMultiPicker === 'function') {
          populateCollaboratorMultiPicker('ps-collaborators-list', rawCollabIds, {
            includeMe: false,
            allowEmpty: true,
            createOnType: true,
            placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
            title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion',
            onChange: (ids) => {
              callbacks?.onCollaboratorIdsChange?.(Array.isArray(ids) ? ids : []);
            }
          });
        }
        return undefined;
      },
      onComputeRuleSummary: (draft) => formatPlannerRecurrenceRuleSummary(draft, masterEvent.date),
      onSave: (values) => savePlannerSeriesFromModal(recurrenceId, values)
    });
  }
}
plWin().openPlannerSeriesModal = openPlannerSeriesModal;

plWin()._handlePlannerSeriesCardDblClick = function(eventId: string): void {
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openPlanEventModal === 'function') {
    openPlanEventModal(ev);
  }
};

plWin()._handlePlannerSeriesNoteClick = function(event: Event | null | undefined, eventId: string): void {
  if (event) event.stopPropagation();
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openNoteForEvent === 'function') {
    openNoteForEvent(ev);
  }
};

export async function savePlannerSeriesFromModal(recurrenceId: string, values: Partial<PlannerSeriesSaveValues> | null = null): Promise<void> {
  if (!recurrenceId) return;

  const seriesEvents = (typeof plannerEvents !== 'undefined' ? plannerEvents : [])
    .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep');

  if (!seriesEvents.length) {
    closePlannerSeriesModal();
    return;
  }

  seriesEvents.sort((a, b) => {
    const aTime = `${a.date || ''}T${a.startTime || '00:00'}`;
    const bTime = `${b.date || ''}T${b.startTime || '00:00'}`;
    return aTime.localeCompare(bTime);
  });

  const masterEvent = findPlannerSeriesRuleEvent(recurrenceId, '', seriesEvents) || seriesEvents[0];
  const originalDuration = _calcDurationMins(masterEvent.startTime, masterEvent.endTime);
  const originalStartTime = masterEvent.startTime || '09:00';
  const originalEndTime = masterEvent.endTime || '10:00';
  const originalGroupTags = [...(masterEvent.group_tags || [])];
  const originalMajorTags = [...(masterEvent.major_topic_tags || [])];
  const originalTopicTags = [...(masterEvent.topic_tags || [])];
  const originalCollaboratorIds = [...(masterEvent.collaboratorIds || [])];

  const v: Partial<PlannerSeriesSaveValues> = values || {};
  const newTitle = (v.title !== undefined ? String(v.title).trim() : '') || masterEvent.title || 'Event';
  const newType = v.type || masterEvent.type || 'work';
  const newStartTime = v.startTime || masterEvent.startTime || '09:00';
  const newEndTime = v.endTime || masterEvent.endTime || '10:00';

  const noEndDate = Boolean(v.noEndDate);
  const newUntilDate = noEndDate ? null : (v.untilDate || null);
  const newTemplateId = v.noteTemplateId || masterEvent.noteTemplateId || 'standard';

  const newGroupTags = Array.isArray(v.groupTags) ? [...v.groupTags] : [];
  const newMajorTags = Array.isArray(v.majorTags) ? [...v.majorTags] : [];
  const newTopicTags = Array.isArray(v.topicTags) ? [...v.topicTags] : [];
  const newTags = [...new Set([...newGroupTags, ...newMajorTags, ...newTopicTags])];

  const rawCollabIds = Array.isArray(v.collaboratorIds) ? v.collaboratorIds : [];
  const normalizedCollabIds = (typeof normalizePlannerCollaboratorIds === 'function')
    ? normalizePlannerCollaboratorIds(rawCollabIds, { allowCreate: true })
    : Array.from(new Set(rawCollabIds.map(id => String(id || '').trim()).filter(Boolean)));
  const newCollabs = (typeof getPlannerCollaboratorLabelsByIds === 'function')
    ? getPlannerCollaboratorLabelsByIds(normalizedCollabIds)
    : normalizedCollabIds.map(id => (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(id, id) : id));

  // Determine dirty state relative to baseline / masterEvent
  const isTitleDirty = (newTitle !== masterEvent.title) || (newType !== (masterEvent.type || 'work'));
  const isScheduleDirty = (newStartTime !== originalStartTime) || (newEndTime !== originalEndTime);

  const baseGroupCanon = originalGroupTags.map(t => String(t).trim().toLowerCase()).sort();
  const curGroupCanon = newGroupTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseMajorCanon = originalMajorTags.map(t => String(t).trim().toLowerCase()).sort();
  const curMajorCanon = newMajorTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseTopicCanon = originalTopicTags.map(t => String(t).trim().toLowerCase()).sort();
  const curTopicCanon = newTopicTags.map(t => String(t).trim().toLowerCase()).sort();

  const isTagsDirty = (baseGroupCanon.length !== curGroupCanon.length || baseGroupCanon.some((t, i) => t !== curGroupCanon[i])) ||
    (baseMajorCanon.length !== curMajorCanon.length || baseMajorCanon.some((t, i) => t !== curMajorCanon[i])) ||
    (baseTopicCanon.length !== curTopicCanon.length || baseTopicCanon.some((t, i) => t !== curTopicCanon[i]));

  const baseCollabCanon = originalCollaboratorIds.map(c => String(c).trim().toLowerCase()).sort();
  const curCollabCanon = normalizedCollabIds.map(c => String(c).trim().toLowerCase()).sort();
  const isCollabDirty = (baseCollabCanon.length !== curCollabCanon.length) || baseCollabCanon.some((c, i) => c !== curCollabCanon[i]);

  const isTemplateDirty = (newTemplateId !== (masterEvent.noteTemplateId || 'standard'));

  // Read scopes
  const scopeTitle = v.scopeTitle || v.scopeSchedule || 'all_history';
  const scopeSchedule = v.scopeSchedule || 'all_history';
  const scopeTags = v.scopeTags || 'all_history';
  const scopeCollab = v.scopeCollab || 'all_history';
  const scopeTemplate = v.scopeTemplate || 'all_history';

  // Selected sessions in explorer
  const checkedEventIds = new Set(Array.isArray(v.selectedEventIds) ? v.selectedEventIds : []);

  const todayStr = formatLocalDateValue(new Date());

  // Helper to determine if a session should be updated for a given dimension
  function shouldUpdateSession(ev: PlannerEventItem, scope: string, isDimensionDrifted: boolean): boolean {
    if (scope === 'selection') {
      return checkedEventIds.has(ev.id);
    }
    if (scope === 'coming') {
      return (ev.date || '') >= todayStr;
    }
    if (scope === 'unmodified') {
      return !isDimensionDrifted;
    }
    // 'all_history':
    return true;
  }

  // Read recurrence inputs from modal values if present
  let ruleChanged = false;
  let updatedRule: PlannerRecurrenceRule | null = masterEvent.recurrenceRule ? { ...masterEvent.recurrenceRule, until: newUntilDate } : null;
  if (v.interval !== undefined && v.unit !== undefined) {
    const newInterval = parseInt(String(v.interval || '1'), 10) || 1;
    const newUnit = v.unit || 'week';
    const newWorkdaysOnly = (newUnit === 'day') && Boolean(v.workdaysOnly);

    let newWeekdays: number[] = [];
    if (newUnit === 'week' && Array.isArray(v.weekdays)) {
      newWeekdays = v.weekdays.map(n => parseInt(String(n), 10)).filter(n => !isNaN(n));
      newWeekdays.sort((a, b) => a - b);
    }

    let newMonthlyType = 'day_of_month';
    let newMonthlyDay = 1;
    let newMonthlyNth = 1;
    let newMonthlyWeekday = 2;
    if (newUnit === 'month') {
      newMonthlyType = v.monthlyType || 'day_of_month';
      newMonthlyDay = parseInt(String(v.monthlyDay || '1'), 10) || 1;
      newMonthlyNth = parseInt(String(newMonthlyType === 'nth_workday' ? (v.monthlyWorkdayNth ?? 1) : (v.monthlyWeekdayNth ?? 1)), 10);
      newMonthlyWeekday = parseInt(String(v.monthlyWeekday ?? 2), 10);
    }

    updatedRule = {
      interval: newInterval,
      unit: newUnit,
      until: newUntilDate
    };
    if (newUnit === 'day' && newWorkdaysOnly) {
      updatedRule.workdaysOnly = true;
    }
    if (newUnit === 'week' && newWeekdays.length) {
      const mDate = parseLocalDateValue(masterEvent.recurrenceRule?.startDate || masterEvent.date);
      const defaultDay = mDate ? mDate.getDay() : 1;
      if (newWeekdays.length > 1 || (newWeekdays.length === 1 && newWeekdays[0] !== defaultDay)) {
        updatedRule.weekdays = newWeekdays;
      }
    }
    if (newUnit === 'month') {
      if (newMonthlyType !== 'day_of_month') {
        updatedRule.monthlyType = newMonthlyType;
      }
      if (newMonthlyType === 'day_of_month') {
        const mDate = parseLocalDateValue(masterEvent.recurrenceRule?.startDate || masterEvent.date);
        const defaultDom = mDate ? mDate.getDate() : 1;
        if (newMonthlyDay !== defaultDom) {
          updatedRule.monthlyDay = newMonthlyDay;
        }
      } else if (newMonthlyType === 'nth_workday') {
        updatedRule.monthlyNth = newMonthlyNth;
      } else if (newMonthlyType === 'nth_weekday') {
        updatedRule.monthlyNth = newMonthlyNth;
        updatedRule.monthlyWeekday = newMonthlyWeekday;
      }
    }
    if (masterEvent.recurrenceRule?.startDate) updatedRule.startDate = masterEvent.recurrenceRule.startDate;
    // Compare with the defaults filled in: the dialog always sends the weekday or day, the stored rule often omits it
    ruleChanged = Boolean(masterEvent.recurrenceRule) &&
      canonicalPlannerRule(masterEvent.recurrenceRule!, masterEvent.date) !== canonicalPlannerRule(updatedRule, masterEvent.date);
  }
  const isMasterPast = (masterEvent.date || '') < todayStr;
  let activeMasterForRecurrence = masterEvent;

  const changesOnlyComing = (isScheduleDirty && scopeSchedule === 'coming') || (isTitleDirty && scopeTitle === 'coming') ||
    (isTagsDirty && scopeTags === 'coming') || (isCollabDirty && scopeCollab === 'coming') || (isTemplateDirty && scopeTemplate === 'coming');
  const nextOccurrence = isMasterPast && changesOnlyComing && masterEvent.recurrenceRule ? findNextPlannerOccurrence(masterEvent, todayStr) : null;

  if (nextOccurrence && masterEvent.recurrenceRule) {
    // The past sessions keep the old rule until yesterday; an upcoming one carries the rule from here on
    let firstUpcoming = seriesEvents.find(e => (e.date || '') >= todayStr);
    if (!firstUpcoming) {
      precreateRecurringEventsForWeek([nextOccurrence], { skipSave: true });
      firstUpcoming = plannerEvents.find(e => e.recurrenceId === recurrenceId && e.type !== 'prep' && e.date === nextOccurrence);
      if (firstUpcoming) {
        seriesEvents.push(firstUpcoming);
        checkedEventIds.add(firstUpcoming.id);
      }
    }
    if (firstUpcoming) {
      const oldRule = masterEvent.recurrenceRule;
      const oldStart = parseLocalDateValue(oldRule.startDate || masterEvent.date);
      const rule: PlannerRecurrenceRule = { ...(updatedRule || oldRule), until: newUntilDate, startDate: nextOccurrence };
      if (oldStart && rule.unit === 'week' && !rule.weekdays?.length) rule.weekdays = [oldStart.getDay()];
      if (oldStart && rule.unit === 'month' && !rule.monthlyType && rule.monthlyDay === undefined) rule.monthlyDay = oldStart.getDate();
      const yesterday = parseLocalDateValue(todayStr);
      if (yesterday) {
        yesterday.setDate(yesterday.getDate() - 1);
        changePlannerEvent(masterEvent, { recurrenceRule: { ...oldRule, until: formatLocalDateValue(yesterday) } });
      }
      changePlannerEvent(firstUpcoming, {
        recurrenceRule: rule,
        recurrenceExceptions: [...(masterEvent.recurrenceExceptions || [])],
      });
      activeMasterForRecurrence = firstUpcoming;
    }
  } else if (masterEvent.recurrenceRule && updatedRule) {
    changePlannerEvent(masterEvent, { recurrenceRule: updatedRule });
  }

  // Keep track of modified events and notes to synchronize
  let updatedCount = 0;
  const notesToSync = new Set<PlannerEventItem>();
  const upcomingEventIds = new Set(
    seriesEvents.filter(e => (e.date || '') >= todayStr).map(e => e.id)
  );

  seriesEvents.forEach(ev => {
    let touched = false;

    // 1. Basic properties (title & type) apply only if title/type was changed
    if (isTitleDirty && shouldUpdateSession(ev, scopeTitle, false)) {
      changePlannerEvent(ev, { title: newTitle, type: newType });
      touched = true;
    }

    // 2. Schedule & Duration apply only if schedule was changed
    const isDurationDrifted = (_calcDurationMins(ev.startTime, ev.endTime) !== originalDuration);
    const isScheduleDrifted = Boolean((ev.startTime !== originalStartTime) || ev.isRescheduled || (ev.originalDate && ev.originalDate !== ev.date));
    if (isScheduleDirty && shouldUpdateSession(ev, scopeSchedule, isScheduleDrifted || isDurationDrifted)) {
      changePlannerEvent(ev, { startTime: newStartTime, endTime: newEndTime });
      touched = true;
    }

    // 3. Tags apply only if tags were changed
    const baseGroupCanonical = originalGroupTags.map(t => String(t).trim().toLowerCase()).sort();
    const evGroupCanonical = (ev.group_tags || []).map(t => String(t).trim().toLowerCase()).sort();
    const isTagsDrifted = (baseGroupCanonical.length !== evGroupCanonical.length) ||
      baseGroupCanonical.some((t, i) => t !== evGroupCanonical[i]);

    if (isTagsDirty && shouldUpdateSession(ev, scopeTags, isTagsDrifted)) {
      changePlannerEvent(ev, {
        group_tags: [...newGroupTags],
        major_topic_tags: [...newMajorTags],
        topic_tags: [...newTopicTags],
        tags: [...newTags],
      });
      touched = true;
      if (ev.noteId) notesToSync.add(ev);
    }

    // 4. Participants apply only if participants were changed
    const baseCollabCanonical = originalCollaboratorIds.map(c => String(c).trim().toLowerCase()).sort();
    const evCollabCanonical = (ev.collaboratorIds || []).map(c => String(c).trim().toLowerCase()).sort();
    const isCollabDrifted = (baseCollabCanonical.length !== evCollabCanonical.length) ||
      baseCollabCanonical.some((c, i) => c !== evCollabCanonical[i]);

    if (isCollabDirty && shouldUpdateSession(ev, scopeCollab, isCollabDrifted)) {
      changePlannerEvent(ev, { collaboratorIds: [...normalizedCollabIds], collaborators: [...newCollabs] });
      touched = true;
    }

    // 5. Note Template applies only if template was changed
    if (isTemplateDirty && shouldUpdateSession(ev, scopeTemplate, false)) {
      changePlannerEvent(ev, { noteTemplateId: newTemplateId });
      touched = true;
    }

    if (touched) updatedCount++;
  });

  // Synchronize linked prep session times for affected calls/syncs
  if (isScheduleDirty) {
    const callStartMins = timeToMinutes(newStartTime);
    const newPrepStart = minutesToTime(Math.max(0, callStartMins - 30));
    const newPrepEnd = newStartTime;
    (plannerEvents || []).forEach(pe => {
      if (pe && pe.type === 'prep' && pe.prepForEventId) {
        if (scopeSchedule === 'coming') {
          if (upcomingEventIds.has(pe.prepForEventId)) {
            changePlannerEvent(pe, { startTime: newPrepStart, endTime: newPrepEnd });
          }
        } else if (scopeSchedule === 'all_history') {
          if (seriesEvents.some(e => e.id === pe.prepForEventId)) {
            changePlannerEvent(pe, { startTime: newPrepStart, endTime: newPrepEnd });
          }
        }
      }
    });
  }

  // Prune future occurrences if until date was set and events exist beyond it
  if (newUntilDate) {
    setPlannerEvents(plannerEvents.filter(e => {
      if (e.recurrenceId !== recurrenceId) return true;
      return (e.date || '') <= newUntilDate;
    }));
  }

  // If recurrence rule or schedule changed and schedule scope applies to upcoming/all, prune upcoming non-master occurrences and reschedule
  if ((ruleChanged || isScheduleDirty) && (scopeSchedule === 'all_history' || scopeSchedule === 'coming')) {
    const anchorId = activeMasterForRecurrence.id;
    const removedOccIds = new Set<string>();
    // Times were already changed in place, so only sessions that no longer fit a new pattern go. The others keep their notes.
    setPlannerEvents(plannerEvents.filter(e => {
      if (!ruleChanged || e.recurrenceId !== recurrenceId || e.type === 'prep') return true;
      if (e.id === anchorId) return true;
      if ((e.date || '') < todayStr) return true; // preserve past sessions
      if (shouldEventOccurOnDate(activeMasterForRecurrence, e.date || '')) return true;
      removedOccIds.add(e.id);
      return false;
    }));
    if (removedOccIds.size > 0) {
      setPlannerEvents(plannerEvents.filter(e => !(e.type === 'prep' && e.prepForEventId && removedOccIds.has(e.prepForEventId))));
    }

    if (typeof precreateRecurringEventsForWeek === 'function') {
      const winGetDays = typeof window !== 'undefined' ? plWin().getPlannerDaysToDisplay : undefined;
      const getDaysFn = typeof getPlannerDaysToDisplay === 'function'
        ? getPlannerDaysToDisplay
        : (typeof winGetDays === 'function' ? winGetDays : null);
      const winFormatFn = typeof window !== 'undefined' ? plWin().formatLocalDateValue : undefined;
      const formatFn = typeof formatLocalDateValue === 'function'
        ? formatLocalDateValue
        : (typeof winFormatFn === 'function' ? winFormatFn : ((d: Date) => d.toISOString().slice(0, 10)));
      const winParseFn = typeof window !== 'undefined' ? plWin().parseLocalDateValue : undefined;
      const parseFn = typeof parseLocalDateValue === 'function'
        ? parseLocalDateValue
        : (typeof winParseFn === 'function' ? winParseFn : ((s: string) => new Date(s)));

      const displayedDays = (getDaysFn ? getDaysFn() : []).map((d: Date) => formatFn(d));
      const horizonDays = new Set<string>(displayedDays);
      const baseDate = parseFn(activeMasterForRecurrence.date) || new Date();
      for (let i = 0; i <= 60; i++) {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() + i);
        horizonDays.add(formatFn(d));
      }
      precreateRecurringEventsForWeek(Array.from(horizonDays));
    }
  }

  // Synchronize note tags for all affected linked notes
  if (isTagsDirty) {
    notesToSync.forEach(ev => {
      syncPlannerEventTagsToLinkedNote(ev);
    });
  }

  closePlannerSeriesModal();
  await savePlanner();
  if (typeof pruneUnusedAutoCreatedColleagues === 'function') {
    pruneUnusedAutoCreatedColleagues();
  }
  renderPlanner();

  const toastMsg = (t('planner.seriesUpdatedToast') || 'Recurring series updated across {count} session(s)')
    .replace('{count}', String(updatedCount));
  toast(toastMsg);
}
plWin().savePlannerSeriesFromModal = savePlannerSeriesFromModal;

export function openPlannerRecurrenceOverlay(e?: Event): void {
  if (e) e.preventDefault();
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.openRecurrencePopover) {
    _plannerDialogsBridge.openRecurrencePopover();
  }
}
