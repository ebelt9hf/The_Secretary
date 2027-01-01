// The field that selects one person.
import { getContainerElement } from '../../store/noteEditorHostStore';
import { getDelegationCollaborators, normalizeCollaboratorSelection } from './collaborators';

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;

export function readCollaboratorPicker(containerId: string): string {
  const el = getContainerElement(containerId);
  const pill = el ? (el.getElementsByClassName('tag-pill')[0] as HTMLElement | undefined) : undefined;
  if (!pill) return '';
  const directId = String(pill.dataset.colleagueId || '').trim();
  if (directId) return directId;
  const fallback = String(pill.dataset.tag || '').trim();
  if (!fallback) return '';
  if (typeof resolveColleagueId === 'function') {
    return resolveColleagueId(fallback, { allowCreate: false, allowMe: true }) || '';
  }
  return fallback;
}

export function getCollaboratorPickerValue(containerId: string): string {
  return readCollaboratorPicker(containerId);
}

if (typeof window !== 'undefined') {
  window.readCollaboratorPicker = readCollaboratorPicker;
  window.getCollaboratorPickerValue = getCollaboratorPickerValue;
  window.populateCollaboratorPicker = populateCollaboratorPicker;
}

export interface CollabPickerDropdownItem {
  type: 'unassigned' | 'colleague' | 'create';
  label: string;
  data?: { id: string; label: string };
  element?: HTMLElement;
}

export function populateCollaboratorPicker(
  containerId: string,
  selectedOwner = '',
  options: {
    allowEmpty?: boolean;
    includeMe?: boolean;
    createOnType?: boolean;
    placeholder?: string;
    title?: string;
    onChange?: (nextOwnerId: string) => void;
  } = {}
): void {
  const el = getContainerElement(containerId);
  if (!el) return;
  const allowEmpty = options.allowEmpty === true;
  const includeMe = options.includeMe !== false;
  const createOnType = options.createOnType !== false;
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const getCurrentCollaborators = () => getDelegationCollaborators({ includeMe });
  const selected = normalizeCollaboratorSelection(selectedOwner, { includeMe, allowCreate: false })
    || (!allowEmpty ? normalizeCollaboratorSelection('me', { includeMe, allowCreate: false }) : null);

  el.innerHTML = '';
  let dropdown: HTMLElement | null = null;
  let activeIndex = -1;
  let dropdownItems: CollabPickerDropdownItem[] = [];

  const notify = () => {
    const value = readCollaboratorPicker(containerId);
    if (onChange) onChange(value || '');
  };

  function setSelection(value: string, setOptions: { allowCreate?: boolean } = {}): void {
    if (!el) return;
    const normalized = normalizeCollaboratorSelection(value, {
      includeMe,
      allowCreate: setOptions.allowCreate === true && createOnType,
    });
    [...el.querySelectorAll('.tag-pill')].forEach(pill => pill.remove());
    if (normalized && (includeMe || normalized.id !== 'me')) {
      const pill = document.createElement('span');
      pill.className = 'tag-pill tag topic-tag';
      pill.dataset.tag = normalized.label;
      pill.dataset.colleagueId = normalized.id;
      const rm = document.createElement('button');
      rm.className = 'rm';
      rm.textContent = '×';
      rm.title = t('common.removeTag', { tag: normalized.label });
      rm.addEventListener('click', (e: MouseEvent) => {
        e.stopPropagation();
        pill.remove();
        notify();
      });
      pill.appendChild(document.createTextNode(normalized.label + ' '));
      pill.appendChild(rm);
      el.insertBefore(pill, inputWrap);
    }
    input.value = '';
    updateGhostText('');
    notify();
  }

  function closeDropdown(): void {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
    activeIndex = -1;
    dropdownItems = [];
  }

  const getSortedMatches = (filterRaw = '') => {
    const filter = String(filterRaw || '').trim().toLowerCase();
    const collaborators = getCurrentCollaborators();
    if (!filter) return collaborators;
    const filtered = collaborators.filter(item => item.label.toLowerCase().includes(filter));
    return filtered.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(filter);
      const bStarts = b.label.toLowerCase().startsWith(filter);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  };

  const getTabCandidate = (query: string) => {
    const clean = String(query || '').trim().toLowerCase();
    if (!clean) return null;
    const sorted = getSortedMatches(clean);
    return sorted[0] || null;
  };

  const updateGhostText = (filterVal = '', overrideLabel: string | null = null): void => {
    const typed = String(filterVal || '');
    const clean = typed.trim().toLowerCase();
    const targetLabel = overrideLabel || (clean ? getTabCandidate(clean)?.label : null);

    if (!clean || !targetLabel) {
      ghostPrefix.textContent = '';
      ghostSuffix.textContent = '';
      ghostBadge.style.display = 'none';
      return;
    }

    if (targetLabel.toLowerCase().startsWith(clean)) {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = targetLabel.slice(clean.length);
      ghostBadge.style.display = 'inline-flex';
    } else {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = ` (${targetLabel})`;
      ghostBadge.style.display = 'inline-flex';
    }
  };

  const updateActiveHighlight = (): void => {
    dropdownItems.forEach((it, idx) => {
      if (!it.element) return;
      const isAct = idx === activeIndex;
      it.element.classList.toggle('tab-candidate', isAct);
      it.element.classList.toggle('active', isAct);
      const hint = it.element.querySelector<HTMLElement>('.tag-tab-hint');
      if (hint) hint.style.display = isAct ? 'inline-flex' : 'none';
      else if (isAct && it.type === 'colleague') {
        const tabHint = document.createElement('kbd');
        tabHint.className = 'tag-tab-hint';
        tabHint.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
        it.element.appendChild(tabHint);
      }
    });

    if (activeIndex >= 0 && dropdownItems[activeIndex]) {
      const activeIt = dropdownItems[activeIndex];
      activeIt.element?.scrollIntoView({ block: 'nearest' });
      updateGhostText(input.value, activeIt.label);
    } else {
      updateGhostText(input.value);
    }
  };

  function renderDropdown(filterRaw = ''): void {
    if (!el) return;
    const filter = String(filterRaw || '').trim().toLowerCase();
    const currentId = readCollaboratorPicker(containerId);
    const collaborators = getCurrentCollaborators();
    const optionsList = getSortedMatches(filter);
    dropdownItems = [];

    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
    }
    if (!dropdown.isConnected || dropdown.ownerDocument !== el.ownerDocument) el.ownerDocument.body.appendChild(dropdown);
    dropdown.innerHTML = '';

    const sec = document.createElement('div');
    sec.className = 'tag-suggest-section';
    sec.textContent = t('team.collaboratorsLabel') || 'Collaborators';
    dropdown.appendChild(sec);

    if (allowEmpty && !filter) {
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      const meBtn = document.createElement('button');
      meBtn.type = 'button';
      meBtn.className = 'tag-suggest-chip' + (!currentId ? ' assigned' : '');
      meBtn.textContent = t('team.unassignedLabel') || 'Unassigned';
      meBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        setSelection('');
        closeDropdown();
      });
      dropdownItems.push({
        type: 'unassigned',
        label: t('team.unassignedLabel') || 'Unassigned',
        element: meBtn
      });
      row.appendChild(meBtn);
      dropdown.appendChild(row);
    }

    if (optionsList.length) {
      const chips = document.createElement('div');
      chips.className = 'tag-suggest-chips';
      optionsList.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tag-suggest-chip' + (currentId === item.id ? ' assigned' : '');
        btn.textContent = item.label;
        btn.addEventListener('mousedown', (e: MouseEvent) => {
          e.preventDefault();
          setSelection(item.id);
          closeDropdown();
        });
        dropdownItems.push({
          type: 'colleague',
          data: item,
          label: item.label,
          element: btn
        });
        chips.appendChild(btn);
      });
      dropdown.appendChild(chips);
    }

    if (createOnType && filter && !collaborators.some(item => item.label.toLowerCase() === filter)) {
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'tag-suggest-chip suggestion';
      createBtn.textContent = `+ ${filterRaw.trim()}`;
      createBtn.title = t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Create ${filterRaw.trim()}`;
      createBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        setSelection(filterRaw.trim(), { allowCreate: true });
        closeDropdown();
      });
      dropdownItems.push({
        type: 'create',
        label: filterRaw.trim(),
        element: createBtn
      });
      const createRow = document.createElement('div');
      createRow.className = 'tag-suggest-chips';
      createRow.style.marginTop = '4px';
      createRow.appendChild(createBtn);
      dropdown.appendChild(createRow);
    }

    if (!dropdownItems.length) {
      const empty = document.createElement('div');
      empty.className = 'tag-suggest-empty';
      empty.textContent = t('team.noKnownCollaborators') || 'No known collaborators.';
      dropdown.appendChild(empty);
      activeIndex = -1;
    } else {
      const bestIdx = dropdownItems.findIndex(it => it.type === 'colleague');
      activeIndex = bestIdx >= 0 ? bestIdx : 0;
      updateActiveHighlight();
    }

    const rect = el.getBoundingClientRect();
    const dropdownHeight = dropdown.offsetHeight || 180;
    const spaceBelow = (el.ownerDocument.defaultView || window).innerHeight - rect.bottom;
    if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
      dropdown.style.top = (rect.top - dropdownHeight - 4) + 'px';
    } else {
      dropdown.style.top = (rect.bottom + 4) + 'px';
    }
    dropdown.style.left = rect.left + 'px';
    dropdown.style.minWidth = Math.max(260, rect.width) + 'px';
  }

  const inputWrap = document.createElement('span');
  inputWrap.className = 'tag-input-wrap';

  const ghostSpan = document.createElement('span');
  ghostSpan.className = 'tag-ghost-text';
  ghostSpan.setAttribute('aria-hidden', 'true');

  const ghostPrefix = document.createElement('span');
  ghostPrefix.className = 'tag-ghost-prefix';

  const ghostSuffix = document.createElement('span');
  ghostSuffix.className = 'tag-ghost-suffix';

  const ghostBadge = document.createElement('kbd');
  ghostBadge.className = 'tag-ghost-tab-badge';
  ghostBadge.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
  ghostBadge.style.display = 'none';

  ghostSpan.appendChild(ghostPrefix);
  ghostSpan.appendChild(ghostSuffix);
  ghostSpan.appendChild(ghostBadge);

  const input = document.createElement('input');
  input.className = 'tag-add';
  input.placeholder = options.placeholder || (t('todo.todoOwnerPlaceholder') || 'Select collaborator...');
  input.title = options.title || (t('todo.clickToTypeOwner') || 'Select collaborator');

  inputWrap.appendChild(ghostSpan);
  inputWrap.appendChild(input);

  input.addEventListener('focus', () => renderDropdown(''));
  input.addEventListener('click', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('input', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeDropdown();
      updateGhostText('');
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (!dropdown || !dropdownItems.length) renderDropdown(input.value);
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (!dropdown || !dropdownItems.length) renderDropdown(input.value);
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? dropdownItems.length - 1 : (activeIndex - 1 + dropdownItems.length) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'Tab') {
      const typed = input.value.trim();
      let chosen: CollabPickerDropdownItem | null = null;
      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        e.preventDefault();
        e.stopPropagation();
        if (chosen.type === 'colleague' && chosen.data) setSelection(chosen.data.id);
        else if (chosen.type === 'unassigned') setSelection('');
        else if (chosen.type === 'create') setSelection(chosen.label, { allowCreate: true });
        closeDropdown();
        return;
      }
      closeDropdown();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const typed = input.value.trim();
      let chosen: CollabPickerDropdownItem | null = null;
      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        if (chosen.type === 'colleague' && chosen.data) setSelection(chosen.data.id);
        else if (chosen.type === 'unassigned') setSelection('');
        else if (chosen.type === 'create') setSelection(chosen.label, { allowCreate: true });
      } else if (!typed && allowEmpty) {
        setSelection('');
      }
      closeDropdown();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      const typed = input.value.trim();
      if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) setSelection(cand.id);
        else if (createOnType) setSelection(typed, { allowCreate: true });
      }
      closeDropdown();
    }, 130);
  });

  el.appendChild(inputWrap);
  if (selected) setSelection(selected.id);
}
