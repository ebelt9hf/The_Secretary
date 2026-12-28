// The workstreams of the event in the dialog.
import type { EventDraft } from '../../store/domain/plannerDataStore';
import type { PlannerWorkstreamChipInfo } from '../../types/secretary';
import { syncPlannerEventTagsToLinkedNote } from './links';
import { plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem } from './types';

declare const WorkstreamMemoryEngine: {
  getMajorTopicMemory?: (topic: string, opts?: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function detectWorkstreamDetailsForNote(note: PlannerNoteItem | Record<string, unknown>, liveTags?: Record<string, unknown> | null): Array<{ name: string; isSelectionGroupMatch?: boolean; matchedRule?: Record<string, unknown> }>;
declare function populateTagEditor(id: string, tags: readonly string[], type: string, onChange?: () => void): void;
declare function readTagEditor(id: string): string[];
declare function formatTagGroupSummary(rule: Record<string, unknown>): string;
declare function getMostUsedSelectionGroup(topic: string, memory?: Record<string, unknown> | null): { group?: string; major?: string; topic?: string } | null;
declare function formatSelectionGroupForTooltip(rule: Record<string, unknown>): string;

// Remove workstream from planner event
// These three get the dialog's own copy of the event; the calendar changes when the dialog is saved.
export async function removeWorkstreamFromPlannerEvent(event: EventDraft<PlannerEventItem> | null | undefined, wsName: string, liveMajorsOverride: string[] | null = null): Promise<{ majorTags?: string[] }> {
  if (!event) return {};
  const cleanTarget = String(wsName || '').trim().toLowerCase();
  const currentList = Array.isArray(event.workstreams)
    ? [...event.workstreams]
    : (event.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : []);

  const updated = currentList.filter(w => w.toLowerCase() !== cleanTarget);
  event.workstreams = updated;
  event.workstream = updated.join(', ');

  const excluded = Array.isArray(event.excluded_workstreams) ? event.excluded_workstreams : [];
  if (!excluded.some(w => w.toLowerCase() === cleanTarget)) {
    event.excluded_workstreams = [...excluded, wsName];
  }

  const domMajors = Array.isArray(liveMajorsOverride)
    ? liveMajorsOverride
    : (typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : (event.major_topic_tags || []));
  const newMajors = domMajors.filter(m => m.toLowerCase() !== cleanTarget);
  event.major_topic_tags = newMajors;
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('pe-major-tags', newMajors, 'major');
  }

  if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
    syncPlannerEventTagsToLinkedNote(event);
  }

  return { majorTags: newMajors };
}
plWin().removeWorkstreamFromPlannerEvent = removeWorkstreamFromPlannerEvent;

// Assign planner event to workstream and fill tags from favored selection group
export async function assignPlannerEventToWorkstream(event: EventDraft<PlannerEventItem> | null | undefined, wsName: string): Promise<{ groupTags?: string[]; majorTags?: string[]; topicTags?: string[] }> {
  if (!event) return {};

  const patch: { groupTags?: string[]; majorTags?: string[]; topicTags?: string[] } = {};
  if (!wsName) {
    event.workstream = '';
    event.workstreams = [];
    event.excluded_workstreams = [];
  } else {
    const list = Array.isArray(event.workstreams)
      ? [...event.workstreams]
      : (event.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (!list.some(w => w.toLowerCase() === wsName.toLowerCase())) {
      list.push(wsName);
    }
    event.workstreams = list;
    event.workstream = list.join(', ');

    if (Array.isArray(event.excluded_workstreams)) {
      event.excluded_workstreams = event.excluded_workstreams.filter(w => w.toLowerCase() !== wsName.toLowerCase());
    }

    let memory: Record<string, unknown> | null = null;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
      try {
        memory = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName);
      } catch (e) {
        console.warn('Failed to load workstream memory for planner event assignment', e);
      }
    }

    const mappedTags = (memory as { mappedTags?: { tagGroups?: Array<{ group?: string; major?: string; topic?: string }> } } | null)?.mappedTags;
    const favGroup: { group?: string; major?: string; topic?: string } = (typeof getMostUsedSelectionGroup === 'function'
      ? getMostUsedSelectionGroup(wsName, memory)
      : mappedTags?.tagGroups?.[0]) || {};

    const tgGroup = (favGroup.group && favGroup.group !== '*') ? favGroup.group : '';
    let tgMajor = (favGroup.major && favGroup.major !== '*') ? favGroup.major : '';
    const tgTopic = (favGroup.topic && favGroup.topic !== '*') ? favGroup.topic : '';

    if (!tgMajor) {
      tgMajor = wsName;
    }

    if (tgGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-group-tags', [tgGroup], 'group');
      event.group_tags = [tgGroup];
      patch.groupTags = [tgGroup];
    }
    if (tgMajor && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-major-tags', [tgMajor], 'major');
      event.major_topic_tags = [tgMajor];
      patch.majorTags = [tgMajor];
    }
    if (tgTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-topic-tags', [tgTopic], 'topic');
      event.topic_tags = [tgTopic];
      patch.topicTags = [tgTopic];
    }

    if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
      syncPlannerEventTagsToLinkedNote(event);
    }
  }

  return patch;
}
plWin().assignPlannerEventToWorkstream = assignPlannerEventToWorkstream;

export function _detectPlannerEventWorkstreamChips(
  event: EventDraft<PlannerEventItem> | null | undefined,
  values?: { groupTags?: string[]; majorTags?: string[]; topicTags?: string[] } | null
): PlannerWorkstreamChipInfo[] {
  const liveGroups = Array.isArray(values?.groupTags) ? values.groupTags : (event?.group_tags || []);
  const liveMajors = Array.isArray(values?.majorTags) ? values.majorTags : (event?.major_topic_tags || []);
  const liveTopics = Array.isArray(values?.topicTags) ? values.topicTags : (event?.topic_tags || []);

  const tempItem = {
    ...event,
    group_tags: liveGroups,
    major_topic_tags: liveMajors,
    topic_tags: liveTopics,
    workstream: event?.workstream || '',
    workstreams: Array.isArray(event?.workstreams)
      ? event.workstreams
      : (event?.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : [])
  };

  const workstreamDetails = (typeof detectWorkstreamDetailsForNote === 'function')
    ? detectWorkstreamDetailsForNote(tempItem, { group_tags: liveGroups, major_topic_tags: liveMajors, topic_tags: liveTopics })
    : [];

  const activeWorkstreamNames = workstreamDetails.map(d => d.name);
  if (event) {
    event.workstreams = activeWorkstreamNames;
    event.workstream = activeWorkstreamNames.join(', ');
  }

  return workstreamDetails.map(wsDetail => {
    const ws = wsDetail.name;
    const isAuto = !!wsDetail.isSelectionGroupMatch;
    let tooltip = '';
    if (isAuto && wsDetail.matchedRule) {
      const ruleSummary = typeof formatSelectionGroupForTooltip === 'function'
        ? formatSelectionGroupForTooltip(wsDetail.matchedRule)
        : (typeof formatTagGroupSummary === 'function' ? formatTagGroupSummary(wsDetail.matchedRule) : '');
      const template = (typeof t === 'function' && t('editor.workstreamMatchedSelectionGroup'))
        || 'Matched by selection group: {group} (change tags to modify)';
      tooltip = template.replace('{group}', ruleSummary || ws);
    } else if (isAuto) {
      tooltip = (typeof t === 'function' && t('editor.workstreamDetectedTooltip'))
        || 'Workstream hit by tag selection';
    } else {
      tooltip = (typeof t === 'function' && t('editor.workstreamManualTooltip'))
        || 'Manually assigned workstream (click ✕ to remove)';
    }
    return {
      name: ws,
      isSelectionGroupMatch: isAuto,
      tooltip
    };
  });
}
