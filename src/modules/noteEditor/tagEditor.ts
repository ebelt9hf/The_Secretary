// The fields for tags.
import { getContainerElement, getTitleInputElement } from '../../store/noteEditorHostStore';
import { updateTodoButtonsState } from './todoMarkers';
import type { OverlayNoteRecord, OverlayTodoRecord } from './types';
import { isTagFromWorkstream } from './workstreams';
import { offerInKeyboard } from '../../services/touch';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const todosManifest: OverlayTodoRecord[];
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function getTodoClassForTag(tag: unknown): string | null;
declare function isWorkstreamTag(tag: string, type?: string): boolean;
declare function knownTagsForType(type: string): string[];

export function flushTagEditorInputs(): void {
  ['editor-group','editor-major','editor-topic','editor-extra'].forEach(id => {
    const el = getContainerElement(id);
    if (!el) return;
    const input = el.querySelector<HTMLInputElement>('input.tag-add');
    if (input && input.value.trim()) {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
  });
}
export const TAG_CSS: Record<string, string>  = { group:'group-tag', major:'major-tag', topic:'topic-tag', extra:'extra-tag' };
export const TAG_BG: Record<string, string>   = { group:'#bfdbfe', major:'#fde68a', topic:'#bbf7d0', extra:'#e5e7eb' };
export const TAG_TEXT: Record<string, string> = { group:'#1d4ed8', major:'#9a3412', topic:'#166534', extra:'#111827' };

const _tagChangeListeners = new WeakMap<HTMLElement, EventListener>();
const _tagClickListeners = new WeakMap<HTMLElement, EventListener>();

export function populateTagEditor(
  containerId: string,
  tags: readonly string[] | null | undefined,
  type: string,
  onChange: EventListener | null = null
): void {
  const el  = getContainerElement(containerId);
  if (!el) return;
  const css = TAG_CSS[type] || 'extra-tag';
  el.innerHTML = '';

  // ── input element ──────────────────────────────────────────────────────────
  const input = document.createElement('input');
  input.className   = 'tag-add';
  input.placeholder = t('common.addTagPlaceholder');
  input.title = t('common.clickAndTypeToAddTag');

  if (onChange) {
    const prevChange = _tagChangeListeners.get(el);
    if (prevChange) {
      el.removeEventListener('tagchange', prevChange);
    }
    _tagChangeListeners.set(el, onChange);
    el.addEventListener('tagchange', onChange);
  }

  const prevClick = _tagClickListeners.get(el);
  if (prevClick) {
    el.removeEventListener('click', prevClick);
  }
  const clickListener: EventListener = () => input.focus();
  _tagClickListeners.set(el, clickListener);
  el.addEventListener('click', clickListener);

  (Array.isArray(tags) ? tags : []).forEach(tag => {
    let cls = css;
    const todoCls = getTodoClassForTag(tag);
    if (todoCls) cls += ' ' + todoCls;
    addTagPill(el, tag, type, cls, false);
  });

  const bg   = TAG_BG[type]   || TAG_BG.extra;
  const fg   = TAG_TEXT[type] || TAG_TEXT.extra;
  let dropdown: HTMLElement | null = null;

  // ── dropdown renderer ──────────────────────────────────────────────────────
  function renderDropdown(filter: string): void {
    if (!el) return;
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
    }
    if (!dropdown.isConnected || dropdown.ownerDocument !== el.ownerDocument) el.ownerDocument.body.appendChild(dropdown);
    dropdown.innerHTML  = '';

    const isPlanner = containerId.startsWith('pe-') || containerId.startsWith('inspector-');
    const groupContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-group-tags' : 'inspector-group-tags') : 'editor-group';
    const majorContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-major-tags' : 'inspector-major-tags') : 'editor-major';
    const topicContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-topic-tags' : 'inspector-topic-tags') : 'editor-topic';
    const extraContainerId = isPlanner ? null : 'editor-extra';

    const selectedGroups = groupContainerId && getContainerElement(groupContainerId) ? readTagEditor(groupContainerId) : [];
    const selectedMajors = majorContainerId && getContainerElement(majorContainerId) ? readTagEditor(majorContainerId) : [];
    const selectedTopics = topicContainerId && getContainerElement(topicContainerId) ? readTagEditor(topicContainerId) : [];
    const selectedExtras = extraContainerId && getContainerElement(extraContainerId) ? readTagEditor(extraContainerId) : [];

    const otherSelectedTags = [
      ...selectedGroups,
      ...selectedMajors,
      ...selectedTopics,
      ...selectedExtras
    ];

    const associatedTags = new Set<string>();
    if (isPlanner) {
      const todoId = (getContainerElement('pe-todo-id') as HTMLInputElement | null)?.value;
      if (todoId && typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        const todoObj = todosManifest.find(td => td && String(td.id) === String(todoId));
        if (todoObj) {
          if (todoObj.major_topic) associatedTags.add(String(todoObj.major_topic).trim().toLowerCase());
          if (Array.isArray(todoObj.major_topic_tags)) todoObj.major_topic_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          if (Array.isArray(todoObj.group_tags)) todoObj.group_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          if (Array.isArray(todoObj.topic_tags)) todoObj.topic_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
        }
      }
      const mainNoteId = (getContainerElement('pe-note-id') as HTMLInputElement | null)?.value;
      const linkedNoteIdsRaw = (getContainerElement('pe-linked-note-ids') as HTMLInputElement | null)?.value || '';
      const noteIds = [mainNoteId, ...linkedNoteIdsRaw.split(',')].map(v => String(v || '').trim()).filter(Boolean);
      if (noteIds.length && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        manifest.forEach(n => {
          if (n && noteIds.includes(String(n.id))) {
            (n.group_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.major_topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.extra_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          }
        });
      }
    } else if (typeof currentNote !== 'undefined' && currentNote) {
      (currentNote.group_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.major_topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.extra_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));

      if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        todosManifest.forEach(td => {
          if (td && (td.noteId === currentNote?.id || td.notePath === currentNote?.path)) {
            if (td.major_topic) associatedTags.add(String(td.major_topic).trim().toLowerCase());
            (td.major_topic_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
            (td.group_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
            (td.topic_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
          }
        });
      }
    }

    let activeTitle = '';
    if (isPlanner) {
      activeTitle = (getContainerElement('pe-title') as HTMLInputElement | null)?.value || '';
    } else {
      activeTitle = getTitleInputElement()?.value
        || (typeof currentNote !== 'undefined' && currentNote ? (currentNote.title || '') : '')
        || '';
    }

    const assigned = readTagEditor(containerId);
    const all = [...new Set([...knownTagsForType(type), ...(assigned || [])])];
    const scores: Record<string, number> = typeof window.computeTagScores === 'function'
      ? window.computeTagScores({
          type,
          candidates: all,
          title: activeTitle,
          selectedTags: otherSelectedTags,
          associatedTags,
          manifest: typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [],
          todosManifest: typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) ? todosManifest : []
        })
      : {};

    function localNoteHasTag(n: OverlayNoteRecord, tag: string): boolean {
      if (typeof window.noteHasTag === 'function') return window.noteHasTag(n, tag);
      const lower = String(tag).toLowerCase();
      const check = (arr: readonly string[] | undefined) => (arr || []).some(tg => String(tg).toLowerCase() === lower);
      return check(n.group_tags) || check(n.major_topic_tags) || check(n.topic_tags) || check(n.extra_tags);
    }

    function suggestionMatches(tag: string): boolean {
      if (!otherSelectedTags.length) return false;
      const lowerTag = String(tag).toLowerCase();
      return manifest.some(n => {
        const tagsOfThisType = type === 'group'
          ? (n.group_tags || [])
          : type === 'major'
            ? (n.major_topic_tags || [])
            : type === 'topic'
              ? (n.topic_tags || [])
              : (n.extra_tags || []);
        const hasTagOfType = tagsOfThisType.some(tg => String(tg).toLowerCase() === lowerTag);
        if (!hasTagOfType) return false;
        return otherSelectedTags.every(o => localNoteHasTag(n, o));
      });
    }

    const isWs = (tg: string): boolean => (typeof isWorkstreamTag === 'function' ? isWorkstreamTag(tg) : ((typeof window !== 'undefined' && typeof window.isWorkstreamTag === 'function') ? window.isWorkstreamTag(tg) : false));

    function sortScoredTags(arr: string[]): string[] {
      return [...arr].sort((a, b) => {
        const scoreA = scores[a] || 0;
        const scoreB = scores[b] || 0;
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
        if (type === 'major') {
          const wsA = isWs(a);
          const wsB = isWs(b);
          if (wsA && !wsB) return -1;
          if (!wsA && wsB) return 1;
        }
        return a.localeCompare(b);
      });
    }

    function sortTagsWithWorkstream(arr: string[]): string[] {
      if (type !== 'major') return arr;
      return [...arr].sort((a, b) => {
        const wsA = isWs(a);
        const wsB = isWs(b);
        if (wsA && !wsB) return -1;
        if (!wsA && wsB) return 1;
        return a.localeCompare(b);
      });
    }

    const fl       = (filter || '').toLowerCase();
    let yes        = all.filter(tg =>  assigned.includes(tg) && (!fl || tg.toLowerCase().includes(fl)));
    const unassigned = all.filter(tg => !assigned.includes(tg) && (!fl || tg.toLowerCase().includes(fl)));

    const inGroupSet = new Set(
      selectedGroups.length
        ? manifest
            .filter(n => (n.group_tags || []).some(g => selectedGroups.includes(g)))
            .flatMap(n => type === 'group' ? (n.group_tags||[]) : type === 'major' ? (n.major_topic_tags||[]) : type === 'topic' ? (n.topic_tags||[]) : (n.extra_tags||[]))
        : []
    );
    let inGroup = unassigned.filter(tg =>  inGroupSet.has(tg));
    let no      = unassigned.filter(tg => !inGroupSet.has(tg));

    yes = sortTagsWithWorkstream(yes);
    inGroup = sortScoredTags(inGroup);
    no = sortScoredTags(no);

    function makeChip(tag: string, isAssigned: boolean, extraClass?: string): HTMLElement {
      const tagScore = scores[tag] || 0;
      const isMatch = !isAssigned && (tagScore >= 20 || suggestionMatches(tag));
      const isAssociated = !isAssigned && (associatedTags.has(String(tag).trim().toLowerCase()) || tagScore >= 40);
      const isWorkstream = type === 'major' && isWs(tag);

      if (typeof window.makeTagChip === 'function') {
        return window.makeTagChip(tag, {
          isAssigned,
          extraClass,
          isMatch,
          isAssociated,
          isWorkstream,
          bg,
          fg,
          onRemove: (tName: string) => {
            if (!el) return;
            const pill = [...el.querySelectorAll<HTMLElement>('.tag-pill')].find(p => p.dataset.tag === tName);
            if (pill) {
              pill.remove();
              el.dispatchEvent(new CustomEvent('tagchange'));
            }
            input.value = '';
            updateTodoButtonsState();
            renderDropdown('');
          },
          onSelect: (tName: string) => {
            if (!el) return;
            if (!readTagEditor(containerId).includes(tName)) addTagPill(el, tName, type, css);
            input.value = '';
            updateTodoButtonsState();
            renderDropdown('');
          }
        });
      }

      const chip       = document.createElement('button');
      chip.type        = 'button';

      let cls = 'tag-suggest-chip ' + (isAssigned ? 'assigned' : (extraClass || 'suggestion'));
      if (isMatch) cls += ' matching-highlight';
      if (isAssociated) cls += ' associated-highlight';
      if (isWorkstream) cls += ' workstream-tag';

      chip.className   = cls;
      chip.textContent = (isAssigned ? '✓ ' : '') + tag;
      chip.style.background = bg;
      chip.style.color      = fg;
      chip.title = isAssigned ? t('common.clickToRemoveTag', { tag }) : t('common.clickToAddTag', { tag });
      const handleTrigger = (e: Event) => {
        e.preventDefault();
        if (!el) return;
        if (isAssigned) {
          const pill = [...el.querySelectorAll<HTMLElement>('.tag-pill')].find(p => p.dataset.tag === tag);
          if (pill) {
            pill.remove();
            el.dispatchEvent(new CustomEvent('tagchange'));
          }
        } else {
          if (!readTagEditor(containerId).includes(tag)) addTagPill(el, tag, type, css);
        }
        input.value = '';
        updateTodoButtonsState();
        renderDropdown('');
      };
      chip.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') handleTrigger(e); });
      chip.addEventListener('mousedown', handleTrigger);
      return chip;
    }

    function addSection(label: string, items: string[], isAssigned: boolean, extraClass?: string): void {
      if (!items.length || !dropdown) return;
      const sec = document.createElement('div');
      sec.className   = 'tag-suggest-section';
      sec.textContent = label;
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className   = 'tag-suggest-chips';
      items.forEach(tg => row.appendChild(makeChip(tg, isAssigned, extraClass)));
      dropdown.appendChild(row);
    }

    addSection(t('common.assigned'), yes, true);
    addSection(t('common.inThisGroup'), inGroup, false, 'in-group');
    addSection(t('common.other'), no, false);

    if (!yes.length && !inGroup.length && !no.length) {
      const em = document.createElement('div');
      em.className   = 'tag-suggest-empty';
      em.textContent = fl ? t('common.pressEnterToAdd', { value: filter }) : t('common.noExistingTagsYet');
      dropdown.appendChild(em);
    }

    if (typeof window.positionTagDropdown === 'function') {
      window.positionTagDropdown(dropdown, el);
    } else {
      const rect = el.getBoundingClientRect();
      const dropdownHeight = dropdown.offsetHeight || 180;
      const spaceBelow = (el.ownerDocument.defaultView || window).innerHeight - rect.bottom;
      
      if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
        dropdown.style.top = (rect.top - dropdownHeight - 4) + 'px';
      } else {
        dropdown.style.top = (rect.bottom + 4) + 'px';
      }
      dropdown.style.left = rect.left + 'px';
    }
  }

  function closeDropdown(): void {
    if (dropdown) { dropdown.remove(); dropdown = null; }
  }

  // ── input event listeners ───────────────────────────────────────────────
  input.addEventListener('focus',  () => renderDropdown(input.value.trim()));
  input.addEventListener('input',  () => renderDropdown(input.value.trim()));
  offerInKeyboard(input, () => {
    const assigned = readTagEditor(containerId);
    return knownTagsForType(type).filter(tag => !assigned.includes(tag));
  });
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      let val = input.value.replace(/,$/, '').trim();
      if (val) {
        const lowerVal = val.toLowerCase();
        const existing = knownTagsForType(type).find(tg => String(tg).toLowerCase() === lowerVal);
        if (existing) val = existing;
        if (!readTagEditor(containerId).includes(val)) {
          addTagPill(el, val, type, css);
          input.value = '';
          updateTodoButtonsState();
          if (dropdown) renderDropdown('');
        }
      }
    } else if (e.key === 'Backspace' && !input.value) {
      const pills = el.querySelectorAll<HTMLElement>('.tag-pill');
      if (pills.length) {
        const last = pills[pills.length - 1];
        const tagText = last.dataset.tag || (last.textContent || '').replace(/×$/, '').trim();
        last.remove();
        input.value = tagText;
        input.select();
        el.dispatchEvent(new CustomEvent('tagchange'));
        renderDropdown(input.value.trim());
      }
      updateTodoButtonsState();
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });
  input.addEventListener('blur', () => {
    setTimeout(() => {
      let val = input.value.trim();
      if (val) {
        const lowerVal = val.toLowerCase();
        const existing = knownTagsForType(type).find(tg => String(tg).toLowerCase() === lowerVal);
        if (existing) val = existing;
        if (!readTagEditor(containerId).includes(val)) {
          addTagPill(el, val, type, css);
          input.value = '';
          updateTodoButtonsState();
        }
      }
      closeDropdown();
    }, 200);
  });

  if (typeof el.appendChild === 'function') {
    el.appendChild(input);
  }
  updateTodoButtonsState();
}

export function addTagPill(container: HTMLElement, text: string, type: string, css: string, triggerEvent = true): void {
  const pill = document.createElement('span');
  let finalCss = css || '';
  if (type === 'major' && typeof isWorkstreamTag === 'function' && isWorkstreamTag(text)) {
    if (!finalCss.includes('workstream-tag')) finalCss += ' workstream-tag';
  }
  if (typeof isTagFromWorkstream === 'function' && isTagFromWorkstream(text, type, container?.id)) {
    if (!finalCss.includes('tag-from-workstream')) finalCss += ' tag-from-workstream';
  }
  pill.className = `tag-pill tag ${finalCss}`.trim();
  pill.dataset.tag = text;
  const rm = document.createElement('button');
  rm.className = 'rm';
  rm.textContent = '×';
  rm.title = typeof t === 'function' ? t('common.clickToRemoveTag', { tag: text }) : 'Click to remove tag';
  const handleRemove = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
    pill.remove();
    container.dispatchEvent(new CustomEvent('tagchange'));
  };
  rm.addEventListener('click', handleRemove);
  rm.addEventListener('pointerdown', handleRemove);

  // Clicking the pill text pops it back into the input field to fix typos easily
  pill.title = typeof t === 'function' ? (t('common.clickToEditTag', { tag: text }) || 'Click to edit tag') : 'Click to edit tag';
  pill.addEventListener('click', (e: MouseEvent) => {
    if (e.target === rm) return;
    const input = container.querySelector<HTMLInputElement>('.tag-add');
    if (input) {
      pill.remove();
      input.value = text;
      input.focus();
      input.select();
      container.dispatchEvent(new CustomEvent('tagchange'));
    }
  });

  pill.appendChild(document.createTextNode(text + ' '));
  pill.appendChild(rm);
  const input = container.querySelector('.tag-add');
  container.insertBefore(pill, input || null);
  if (triggerEvent) {
    container.dispatchEvent(new CustomEvent('tagchange'));
  }
}

export function readTagEditor(containerId: string): string[] {
  const el = getContainerElement(containerId);
  if (!el) return [];
  const pills = [...el.getElementsByClassName('tag-pill')] as HTMLElement[];
  const raw = pills.map(p => p.dataset.tag || (p.textContent || '').replace(/×$/, '').trim());
  return [...new Set(raw.filter(Boolean))];
}
