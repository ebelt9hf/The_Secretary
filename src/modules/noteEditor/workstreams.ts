// The workstreams of the open note, and the tags they come from.
import { changeNote } from '../../store/domain/notesStore';
import { getContainerElement, getWorkstreamChipSelectorElement } from '../../store/noteEditorHostStore';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import type { NoteWorkstreamChipItem } from '../../types/secretary';
import { saveCurrentNote, scheduleAutoSave } from './autosave';
import { _updateMetaTitlePreview } from './fields';
import { overlayGlobal } from './shared';
import { populateTagEditor, readTagEditor } from './tagEditor';
import type {
  OverlayNoteRecord, OverlayPlannerEvent, OverlayTagSelectionGroup, OverlayTodoRecord, OverlayWorkstreamMemory,
} from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const todosManifest: OverlayTodoRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare const _topicMemoriesIndexCache: { topics?: OverlayWorkstreamMemory[]; [key: string]: any } | null | undefined;
declare const _topicMemoryByTopicName: Map<string, OverlayWorkstreamMemory> | Record<string, OverlayWorkstreamMemory> | undefined;
declare const WorkstreamMemoryEngine: {
  getMajorTopicMemory?: (wsName: string) => Promise<OverlayWorkstreamMemory | null>;
} | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function getNoteWorkstreams(note: OverlayNoteRecord | null | undefined): string[];
declare function getKnownWorkstreamsList(notes?: OverlayNoteRecord[]): string[];
declare function isWorkstreamTag(tag: string, type?: string): boolean;
declare function doesItemMatchWorkstream(item: Record<string, any>, wsName: string, memory?: OverlayWorkstreamMemory | null): boolean;
declare function getMajorTopicMemorySync(wsName: string): OverlayWorkstreamMemory | null | undefined;
declare function openCreateWorkstreamModal(initialData?: Record<string, unknown>): void;
declare function formatTagGroupSummary(group: OverlayTagSelectionGroup): string;
declare function matchTagsToSelectionGroup(tags: Record<string, any>, group: OverlayTagSelectionGroup): boolean;
declare function matchTagsToWorkstreamSelectionGroups(
  tags: Record<string, any>,
  groups: OverlayTagSelectionGroup[] | OverlayWorkstreamMemory | string
): { matched?: boolean; matchedGroup?: OverlayTagSelectionGroup; matchedGroupIndex?: number } | null;
declare function cleanTagList(list: unknown, opts?: Record<string, unknown>): string[];
declare function scheduleAutosave(): void;

/**
 * Formats a matched tag selection group rule for display in the note editor chip tooltip.
 * @param {Object} rule - { group, major, topic }
 * @returns {string} e.g. 'Group: "Engineering", Major: "Frontend", Topic: "UI"'
 */
export function formatSelectionGroupForTooltip(rule: OverlayTagSelectionGroup | null | undefined): string {
  if (!rule || typeof rule !== 'object') return '';
  const parts: string[] = [];
  const gLabel = (typeof t === 'function' && t('editor.groupLabel')) || 'Group';
  const mLabel = (typeof t === 'function' && t('editor.majorLabel')) || 'Major';
  const tLabel = (typeof t === 'function' && t('editor.topicLabel')) || 'Topic';

  if (rule.group && rule.group !== '*') parts.push(`${gLabel}: "${rule.group}"`);
  if (rule.major && rule.major !== '*') parts.push(`${mLabel}: "${rule.major}"`);
  if (rule.topic && rule.topic !== '*') parts.push(`${tLabel}: "${rule.topic}"`);

  if (parts.length === 0) {
    if (typeof formatTagGroupSummary === 'function') {
      const summary = formatTagGroupSummary(rule);
      if (summary) return summary;
    }
    return (typeof t === 'function' && t('workstream.allMatching')) || 'All matching';
  }
  return parts.join(', ');
}
window.formatSelectionGroupForTooltip = formatSelectionGroupForTooltip;

// Calculate most used selection group across workspace for a workstream
export function getMostUsedSelectionGroup(wsName: string, memory: OverlayWorkstreamMemory | null = null): OverlayTagSelectionGroup {
  if (!memory && typeof getMajorTopicMemorySync === 'function') {
    memory = getMajorTopicMemorySync(wsName) || null;
  }
  if (!memory && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
    memory = _topicMemoriesIndexCache.topics.find(top => (top.topicName || top.key || '').toLowerCase() === String(wsName || '').toLowerCase()) || null;
  }

  const mapped = memory?.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups.filter(Boolean) : [];

  if (tagGroups.length === 0) {
    const g = (Array.isArray(mapped.group_tags) && mapped.group_tags.length && mapped.group_tags[0] !== '*') ? mapped.group_tags[0] : '';
    const m = (Array.isArray(mapped.major_topic_tags) && mapped.major_topic_tags.length && mapped.major_topic_tags[0] !== '*') ? mapped.major_topic_tags[0] : wsName;
    const top = (Array.isArray(mapped.topic_tags) && mapped.topic_tags.length && mapped.topic_tags[0] !== '*') ? mapped.topic_tags[0] : '';
    return { group: g, major: m, topic: top };
  }

  if (tagGroups.length === 1) {
    return tagGroups[0];
  }

  const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const items: Array<Record<string, any>> = [...notes, ...events, ...todos];

  let bestGroup = tagGroups[0];
  let bestCount = -1;

  for (let i = 0; i < tagGroups.length; i++) {
    const tg = tagGroups[i];
    let count = 0;
    for (const item of items) {
      if (!item) continue;
      if (typeof matchTagsToSelectionGroup === 'function') {
        if (matchTagsToSelectionGroup(item, tg)) count++;
      } else {
        const itemGroups = ((item.group_tags as string[] | undefined) || []).map(x => String(x || '').trim().toLowerCase());
        const itemMajors = ((item.major_topic_tags as string[] | undefined) || (item.major_topic ? [String(item.major_topic)] : [])).map(x => String(x || '').trim().toLowerCase());
        const itemTopics = ((item.topic_tags as string[] | undefined) || []).map(x => String(x || '').trim().toLowerCase());
        const g = String(tg.group || '').trim().toLowerCase();
        const m = String(tg.major || '').trim().toLowerCase();
        const topTag = String(tg.topic || '').trim().toLowerCase();
        const matchG = !g || g === '*' || itemGroups.includes(g);
        const matchM = !m || m === '*' || itemMajors.includes(m);
        const matchT = !topTag || topTag === '*' || itemTopics.includes(topTag);
        if (matchG && matchM && matchT) count++;
      }
    }

    if (count > bestCount) {
      bestCount = count;
      bestGroup = tg;
    }
  }

  return bestGroup;
}
window.getMostUsedSelectionGroup = getMostUsedSelectionGroup;

interface OverlayWorkstreamDetail {
  name: string;
  isSelectionGroupMatch: boolean;
  matchedRule: OverlayTagSelectionGroup | null;
  matchedGroupIndex: number;
  isManual: boolean;
}

function _lookupTopicMemory(wsName: string): OverlayWorkstreamMemory | null {
  if (typeof _topicMemoryByTopicName !== 'undefined' && _topicMemoryByTopicName) {
    if (_topicMemoryByTopicName instanceof Map) {
      return _topicMemoryByTopicName.get(wsName) || null;
    }
    return (_topicMemoryByTopicName as Record<string, OverlayWorkstreamMemory>)[wsName] || null;
  }
  return null;
}

// Check if a tag was assigned from or matches a workstream
export function isTagFromWorkstream(tagName: string, type: string, containerId = ''): boolean {
  if (!tagName) return false;
  const clean = String(tagName).trim().toLowerCase();
  if (type === 'major' && typeof isWorkstreamTag === 'function' && isWorkstreamTag(tagName)) {
    return true;
  }
  let activeDetails: OverlayWorkstreamDetail[] = [];
  const isPlanner = containerId && (containerId.startsWith('pe-') || containerId.startsWith('inspector-'));
  if (isPlanner) {
    const liveGroups = (typeof readTagEditor === 'function' && getContainerElement('pe-group-tags')) ? readTagEditor('pe-group-tags') : [];
    const liveMajors = (typeof readTagEditor === 'function' && getContainerElement('pe-major-tags')) ? readTagEditor('pe-major-tags') : [];
    const liveTopics = (typeof readTagEditor === 'function' && getContainerElement('pe-topic-tags')) ? readTagEditor('pe-topic-tags') : [];

    const testGroups = type === 'group' && !liveGroups.includes(tagName) ? [...liveGroups, tagName] : liveGroups;
    const testMajors = type === 'major' && !liveMajors.includes(tagName) ? [...liveMajors, tagName] : liveMajors;
    const testTopics = type === 'topic' && !liveTopics.includes(tagName) ? [...liveTopics, tagName] : liveTopics;

    const peWsSelector = getContainerElement('pe-workstream-chip-selector');
    const activeChipNames = peWsSelector
      ? Array.from(peWsSelector.querySelectorAll('.active-workstream-chip, .workstream-chip:not(.workstream-chip-empty)'))
          .map(el => el.textContent?.trim().replace(/✕$/, '').trim() || '')
          .filter(Boolean)
      : [];

    for (const ws of activeChipNames) {
      const mem = (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(ws) : null) || _lookupTopicMemory(ws);
      const mapped = mem?.mappedTags || {};
      const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
      for (const tg of tagGroups) {
        if (!tg) continue;
        if (type === 'group' && tg.group && tg.group !== '*' && tg.group.toLowerCase() === clean) return true;
        if (type === 'major' && ((tg.major && tg.major !== '*' && tg.major.toLowerCase() === clean) || (!tg.major && ws.toLowerCase() === clean))) return true;
        if (type === 'topic' && tg.topic && tg.topic !== '*' && tg.topic.toLowerCase() === clean) return true;
      }
      if (type === 'major' && ws.toLowerCase() === clean) return true;
    }

    if (typeof detectWorkstreamDetailsForNote === 'function') {
      activeDetails = detectWorkstreamDetailsForNote({
        workstreams: activeChipNames,
        group_tags: testGroups,
        major_topic_tags: testMajors,
        topic_tags: testTopics
      }, { group_tags: testGroups, major_topic_tags: testMajors, topic_tags: testTopics });
    }
  } else if (typeof currentNote !== 'undefined' && currentNote) {
    if (typeof detectWorkstreamDetailsForNote === 'function') {
      activeDetails = detectWorkstreamDetailsForNote(currentNote);
    }
  }

  for (const det of activeDetails) {
    const rule = det.matchedRule;
    if (rule) {
      if (type === 'group' && rule.group && rule.group !== '*' && rule.group.toLowerCase() === clean) return true;
      if (type === 'major' && rule.major && rule.major !== '*' && rule.major.toLowerCase() === clean) return true;
      if (type === 'topic' && rule.topic && rule.topic !== '*' && rule.topic.toLowerCase() === clean) return true;
    }
    if (type === 'major' && det.name && det.name.toLowerCase() === clean) return true;
  }
  return false;
}
window.isTagFromWorkstream = isTagFromWorkstream;

// Detect all workstreams associated with this note with match details
export function detectWorkstreamDetailsForNote(
  note: OverlayNoteRecord | null | undefined = currentNote,
  liveTags: { group_tags?: string[]; major_topic_tags?: string[]; topic_tags?: string[]; extra_tags?: string[] } | null = null
): OverlayWorkstreamDetail[] {
  if (!note && !liveTags) return [];

  const explicit = (typeof getNoteWorkstreams === 'function')
    ? getNoteWorkstreams(note)
    : (note?.workstreams || (note?.workstream ? note.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));

  const domGroupTags = (typeof readTagEditor === 'function' && getContainerElement('editor-group'))
    ? readTagEditor('editor-group')
    : [];
  const groupTags = (liveTags && Array.isArray(liveTags.group_tags))
    ? liveTags.group_tags
    : (domGroupTags.length ? domGroupTags : (note?.group_tags || []));

  const domMajorTags = (typeof readTagEditor === 'function' && getContainerElement('editor-major'))
    ? readTagEditor('editor-major')
    : [];
  const majorTags = (liveTags && Array.isArray(liveTags.major_topic_tags))
    ? liveTags.major_topic_tags
    : (domMajorTags.length ? domMajorTags : (note?.major_topic_tags || []));

  const domTopicTags = (typeof readTagEditor === 'function' && getContainerElement('editor-topic'))
    ? readTagEditor('editor-topic')
    : [];
  const topicTags = (liveTags && Array.isArray(liveTags.topic_tags))
    ? liveTags.topic_tags
    : (domTopicTags.length ? domTopicTags : (note?.topic_tags || []));

  const domExtraTags = (typeof readTagEditor === 'function' && getContainerElement('editor-extra'))
    ? readTagEditor('editor-extra')
    : [];
  const extraTags = (liveTags && Array.isArray(liveTags.extra_tags))
    ? liveTags.extra_tags
    : (domExtraTags.length ? domExtraTags : (note?.extra_tags || []));

  const candidateItem = {
    path: note?.path || '',
    id: note?.id || '',
    title: note?.title || '',
    group_tags: groupTags,
    major_topic_tags: majorTags,
    topic_tags: topicTags,
    extra_tags: extraTags,
    workstream: note?.workstream || '',
    workstreams: explicit
  };

  const knownList = (typeof getKnownWorkstreamsList === 'function')
    ? getKnownWorkstreamsList(typeof manifest !== 'undefined' ? manifest : [])
    : [];

  const cleanTags: (arr: unknown, opts?: Record<string, unknown>) => string[] = (typeof cleanTagList === 'function')
    ? cleanTagList
    : ((typeof globalThis !== 'undefined' && typeof overlayGlobal().cleanTagList === 'function')
      ? (overlayGlobal().cleanTagList as typeof cleanTagList)
      : ((typeof window !== 'undefined' && typeof window.cleanTagList === 'function')
        ? window.cleanTagList
        : (arr: unknown) => (Array.isArray(arr) ? arr : (arr ? [arr] : [])).map(tag => String(tag || '').trim().toLowerCase()).filter(Boolean)));

  const lowerMajors = cleanTags(majorTags, { toLowerCase: true });
  const lowerGroups = cleanTags(groupTags, { toLowerCase: true });
  const lowerTopics = cleanTags(topicTags, { toLowerCase: true });

  const excludedList = cleanTags(note?.excluded_workstreams, { toLowerCase: true });

  const getMemory = (wsName: string): OverlayWorkstreamMemory | null => {
    let mem: OverlayWorkstreamMemory | null = null;
    if (typeof getMajorTopicMemorySync === 'function') {
      mem = getMajorTopicMemorySync(wsName) || null;
    }
    if (!mem) mem = _lookupTopicMemory(wsName);
    if (!mem && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
      mem = _topicMemoriesIndexCache.topics.find(top => (top.topicName || top.key || '').toLowerCase() === wsName.toLowerCase()) || null;
    }
    return mem;
  };

  const findMatchingSelectionRule = (wsName: string, memory: OverlayWorkstreamMemory | null): { rule: OverlayTagSelectionGroup; groupIndex: number } | null => {
    // 1. Check selection groups using unified matcher if available
    const globalMatcher = typeof overlayGlobal().matchTagsToWorkstreamSelectionGroups === 'function'
      ? (overlayGlobal().matchTagsToWorkstreamSelectionGroups as typeof matchTagsToWorkstreamSelectionGroups)
      : null;
    const winMatcher = typeof window !== 'undefined' && typeof window.matchTagsToWorkstreamSelectionGroups === 'function'
      ? window.matchTagsToWorkstreamSelectionGroups
      : null;
    const matcher = typeof matchTagsToWorkstreamSelectionGroups === 'function'
      ? matchTagsToWorkstreamSelectionGroups
      : (globalMatcher || winMatcher);
    if (matcher) {
      const matchRes = matcher(candidateItem, memory || wsName);
      if (matchRes && matchRes.matched && matchRes.matchedGroup) {
        return { rule: { ...matchRes.matchedGroup }, groupIndex: matchRes.matchedGroupIndex ?? -1 };
      }
    }

    const mapped = memory?.mappedTags || {};
    const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
    for (let i = 0; i < tagGroups.length; i++) {
      const tg = tagGroups[i] || {};
      const tgGroup = (tg.group || '').trim().toLowerCase();
      const tgMajor = (tg.major || '').trim().toLowerCase();
      const tgTopic = (tg.topic || '').trim().toLowerCase();

      const groupMatches = !tgGroup || tgGroup === '*' || lowerGroups.includes(tgGroup);
      const majorMatches = !tgMajor || tgMajor === '*' || lowerMajors.includes(tgMajor);
      const topicMatches = !tgTopic || tgTopic === '*' || lowerTopics.includes(tgTopic);

      if (groupMatches && majorMatches && topicMatches) {
        return {
          rule: { group: tg.group || '*', major: tg.major || '*', topic: tg.topic || '*' },
          groupIndex: i
        };
      }
    }

    const mappedMajors = cleanTags(mapped.major_topic_tags, { toLowerCase: true });
    const mappedGroups = cleanTags(mapped.group_tags, { toLowerCase: true });
    const mappedTopics = cleanTags(mapped.topic_tags, { toLowerCase: true });

    if (mappedMajors.length > 0 || mappedGroups.length > 0 || mappedTopics.length > 0) {
      const matchMajors = mappedMajors.includes('*') || mappedMajors.some(m => lowerMajors.includes(m));
      const matchGroups = mappedGroups.includes('*') || mappedGroups.some(g => lowerGroups.includes(g));
      const matchTopics = mappedTopics.includes('*') || mappedTopics.some(topTag => lowerTopics.includes(topTag));
      if (matchMajors || matchGroups || matchTopics) {
        return {
          rule: {
            group: matchGroups ? (mapped.group_tags?.[0] || '*') : '',
            major: matchMajors ? (mapped.major_topic_tags?.[0] || '*') : '',
            topic: matchTopics ? (mapped.topic_tags?.[0] || '*') : ''
          },
          groupIndex: 0
        };
      }
    }

    if (lowerMajors.includes(wsName.toLowerCase())) {
      return { rule: { major: wsName }, groupIndex: 0 };
    }

    // Check associatedNotes in memory
    const assocList = Array.isArray(memory?.associatedNotes) ? memory.associatedNotes : [];
    const isManuallyAssoc = assocList.some(an => {
      if (!an) return false;
      const p = typeof an === 'string' ? an : (an.path || an.id);
      const anTitle = typeof an === 'string' ? undefined : an.title;
      return Boolean(p && (p === candidateItem?.path || p === candidateItem?.id || (candidateItem?.title && (anTitle === candidateItem?.title || p === candidateItem?.title))));
    });
    if (isManuallyAssoc) {
      return { rule: { associatedNote: true }, groupIndex: -1 };
    }

    // Fallback match check via doesItemMatchWorkstream (check tags/associations only, not manual workstream assignment)
    const tagOnlyCandidate = { ...candidateItem, workstream: '', workstreams: [] };
    if (typeof doesItemMatchWorkstream === 'function' && doesItemMatchWorkstream(tagOnlyCandidate, wsName, memory)) {
      return { rule: { group: '*', major: '*', topic: '*' }, groupIndex: -1 };
    }
    if (typeof window !== 'undefined' && typeof window.doesItemMatchWorkstream === 'function' && window.doesItemMatchWorkstream(tagOnlyCandidate, wsName)) {
      return { rule: { group: '*', major: '*', topic: '*' }, groupIndex: -1 };
    }

    return null;
  };

  const results: OverlayWorkstreamDetail[] = [];
  const processed = new Set<string>();

  // 1. Process all known workstreams
  for (const ws of knownList) {
    const wsLower = ws.toLowerCase();
    if (excludedList.includes(wsLower)) continue;

    const mem = getMemory(ws);
    const matchResult = findMatchingSelectionRule(ws, mem);
    const isExplicit = explicit.some(w => w.toLowerCase() === wsLower);

    if (matchResult) {
      processed.add(wsLower);
      results.push({
        name: ws,
        isSelectionGroupMatch: true,
        matchedRule: matchResult.rule,
        matchedGroupIndex: matchResult.groupIndex !== undefined ? matchResult.groupIndex : -1,
        isManual: false
      });
    } else if (isExplicit) {
      const hasDefinedRules = Array.isArray(mem?.mappedTags?.tagGroups) && mem.mappedTags.tagGroups.length > 0;
      if (!hasDefinedRules) {
        processed.add(wsLower);
        results.push({
          name: ws,
          isSelectionGroupMatch: false,
          matchedRule: null,
          matchedGroupIndex: -1,
          isManual: true
        });
      }
    }
  }

  // 2. Process explicit workstreams not in knownList (e.g. custom assignments)
  for (const ws of explicit) {
    const wsLower = ws.toLowerCase();
    if (processed.has(wsLower) || excludedList.includes(wsLower)) continue;

    const mem = getMemory(ws);
    const matchResult = findMatchingSelectionRule(ws, mem);
    if (matchResult) {
      processed.add(wsLower);
      results.push({
        name: ws,
        isSelectionGroupMatch: true,
        matchedRule: matchResult.rule,
        matchedGroupIndex: matchResult.groupIndex !== undefined ? matchResult.groupIndex : -1,
        isManual: false
      });
    } else {
      const hasDefinedRules = Array.isArray(mem?.mappedTags?.tagGroups) && mem.mappedTags.tagGroups.length > 0;
      if (!hasDefinedRules) {
        processed.add(wsLower);
        results.push({
          name: ws,
          isSelectionGroupMatch: false,
          matchedRule: null,
          matchedGroupIndex: -1,
          isManual: true
        });
      }
    }
  }

  return results;
}

// Detect all workstreams associated with this note (names array)
export function detectWorkstreamsForNote(note: OverlayNoteRecord | null | undefined = currentNote, liveTags: { group_tags?: string[]; major_topic_tags?: string[]; topic_tags?: string[]; extra_tags?: string[] } | null = null): string[] {
  const details = detectWorkstreamDetailsForNote(note, liveTags);
  return details.map(d => d.name);
}

// Populate workstream chip selector in info pane
export function populateWorkstreamEditor(note: OverlayNoteRecord | null | undefined = currentNote): void {
  const container = getWorkstreamChipSelectorElement();
  if (!container) return;

  const workstreamDetails: Array<{ name: string; isSelectionGroupMatch: boolean; matchedRule?: OverlayTagSelectionGroup | null; isManual: boolean }> =
    (typeof detectWorkstreamDetailsForNote === 'function')
      ? detectWorkstreamDetailsForNote(note)
      : (typeof detectWorkstreamsForNote === 'function' ? detectWorkstreamsForNote(note).map(n => ({ name: n, isSelectionGroupMatch: false, isManual: true })) : []);

  const activeWorkstreamNames = workstreamDetails.map(d => d.name);
  if (note) {
    changeNote(note, { workstreams: activeWorkstreamNames, workstream: activeWorkstreamNames.join(', ') });
  }

  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.syncWorkstreamEditor === 'function') {
    const chips: NoteWorkstreamChipItem[] = workstreamDetails.map((wsDetail) => {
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
      return { name: ws, isAuto, tooltip };
    });

    const allWorkstreams = (typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : []);
    overlaysBridge.syncWorkstreamEditor({
      chips,
      allWorkstreams,
      onRemoveWorkstream: (ws: string) => removeWorkstreamFromNote(ws),
      onAssignWorkstream: (ws: string) => assignNoteToWorkstream(ws),
      onClearAll: () => assignNoteToWorkstream(''),
      onCreateWorkstream: () => {
        if (typeof openCreateWorkstreamModal === 'function') openCreateWorkstreamModal();
      },
      onAutoMatchedBlockedToast: () => {
        if (typeof toast === 'function') {
          toast(t('editor.workstreamAutoMatchedCannotRemoveToast') || 'This workstream is matched by note tags. Change the note tags to remove it.');
        }
      },
    });
  }
}
window.populateWorkstreamEditor = populateWorkstreamEditor;

// Remove workstream from note
export async function removeWorkstreamFromNote(wsName: string): Promise<void> {
  if (!currentNote) return;
  const cleanTarget = String(wsName || '').trim().toLowerCase();
  const currentList = (typeof getNoteWorkstreams === 'function')
    ? getNoteWorkstreams(currentNote)
    : (currentNote.workstreams || (currentNote.workstream ? currentNote.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));

  const updated = currentList.filter(w => w.toLowerCase() !== cleanTarget);
  changeNote(currentNote, { workstreams: updated, workstream: updated.join(', ') });

  const excluded = Array.isArray(currentNote.excluded_workstreams) ? currentNote.excluded_workstreams : [];
  if (!excluded.some(w => w.toLowerCase() === cleanTarget)) {
    changeNote(currentNote, { excluded_workstreams: [...excluded, wsName] });
  }

  // If major tags contained this workstream name, also remove from editor-major
  const domMajors = (typeof readTagEditor === 'function' && getContainerElement('editor-major'))
    ? readTagEditor('editor-major')
    : [];
  const majors = domMajors.length ? domMajors : (currentNote.major_topic_tags || []);
  const newMajors = majors.filter(m => m.toLowerCase() !== cleanTarget);
  if (Array.isArray(currentNote.major_topic_tags)) {
    changeNote(currentNote, { major_topic_tags: currentNote.major_topic_tags.filter(m => m.toLowerCase() !== cleanTarget) });
  }
  if (typeof populateTagEditor === 'function' && getContainerElement('editor-major')) {
    populateTagEditor('editor-major', newMajors, 'major');
  }

  populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();

  if (typeof scheduleAutoSave === 'function') {
    scheduleAutoSave();
  } else if (typeof scheduleAutosave === 'function') {
    scheduleAutosave();
  } else if (typeof saveCurrentNote === 'function') {
    saveCurrentNote();
  }
}
window.removeWorkstreamFromNote = removeWorkstreamFromNote;

// Assign note to workstream directly and fill tags from favored selection group
export async function assignNoteToWorkstream(wsName: string): Promise<void> {
  if (!currentNote) return;

  if (!wsName) {
    changeNote(currentNote, { workstream: '', workstreams: [], excluded_workstreams: [] });
  } else {
    const names = (typeof getNoteWorkstreams === 'function')
      ? getNoteWorkstreams(currentNote)
      : (currentNote.workstreams || (currentNote.workstream ? currentNote.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));
    const list = names.some(w => w.toLowerCase() === wsName.toLowerCase()) ? [...names] : [...names, wsName];
    changeNote(currentNote, { workstreams: list, workstream: list.join(', ') });

    if (Array.isArray(currentNote.excluded_workstreams)) {
      changeNote(currentNote, { excluded_workstreams: currentNote.excluded_workstreams.filter(w => w.toLowerCase() !== wsName.toLowerCase()) });
    }

    let memory: OverlayWorkstreamMemory | null = null;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
      try {
        memory = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName);
      } catch (e) {
        console.warn('Failed to load workstream memory for note assignment', e);
      }
    }

    const favGroup = (typeof getMostUsedSelectionGroup === 'function')
      ? getMostUsedSelectionGroup(wsName, memory)
      : (memory?.mappedTags?.tagGroups?.[0] || {});

    const tgGroup = (favGroup.group && favGroup.group !== '*') ? favGroup.group : '';
    let tgMajor = (favGroup.major && favGroup.major !== '*') ? favGroup.major : '';
    const tgTopic = (favGroup.topic && favGroup.topic !== '*') ? favGroup.topic : '';

    if (!tgMajor) {
      tgMajor = wsName;
    }

    if (tgGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-group', [tgGroup], 'group');
      changeNote(currentNote, { group_tags: [tgGroup] });
    }
    if (tgMajor && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-major', [tgMajor], 'major');
      changeNote(currentNote, { major_topic_tags: [tgMajor] });
    }
    if (tgTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-topic', [tgTopic], 'topic');
      changeNote(currentNote, { topic_tags: [tgTopic] });
    }
  }

  populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();

  if (typeof scheduleAutoSave === 'function') {
    scheduleAutoSave();
  } else if (typeof scheduleAutosave === 'function') {
    scheduleAutosave();
  } else if (typeof saveCurrentNote === 'function') {
    saveCurrentNote();
  }
}
window.assignNoteToWorkstream = assignNoteToWorkstream;
