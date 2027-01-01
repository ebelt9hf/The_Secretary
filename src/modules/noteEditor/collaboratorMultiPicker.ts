// The field that selects several people.
import { getContainerElement } from '../../store/noteEditorHostStore';
import type { CollabPickerDropdownItem } from './collaboratorPicker';
import { getKnownCollaboratorRecords, resolveCollaboratorPickerEntry } from './collaborators';
import { offerInKeyboard } from '../../services/touch';

declare function t(key: string, params?: Record<string, unknown> | string): string;

export function readCollaboratorMultiPicker(containerId: string): string[] {
  const el = getContainerElement(containerId);
  if (!el) return [];
  return ([...el.getElementsByClassName('tag-pill')] as HTMLElement[])
    .map(pill => String(pill.dataset.colleagueId || pill.dataset.tag || '').trim())
    .filter(Boolean);
}

export function populateCollaboratorMultiPicker(
  containerId: string,
  selectedValues: string[] = [],
  options: {
    includeMe?: boolean;
    allowEmpty?: boolean;
    createOnType?: boolean;
    onChange?: (values: string[]) => void;
    placeholder?: string;
    title?: string;
  } = {}
): void {
  const el = getContainerElement(containerId);
  if (!el) return;

  const includeMe = options.includeMe !== false;
  const allowEmpty = options.allowEmpty === true;
  const createOnType = options.createOnType !== false;
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const placeholder = options.placeholder || (t('planner.addNewNamePlaceholder') || 'Add new name...');
  const title = options.title || (t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion');
  const selectedKeys = new Set<string>();
  let dropdown: HTMLElement | null = null;
  let activeIndex = -1;
  let dropdownItems: CollabPickerDropdownItem[] = [];
  let _tabNavigating = false;

  el.innerHTML = '';

  const notify = (): void => {
    if (onChange) onChange(readCollaboratorMultiPicker(containerId));
  };

  const closeDropdown = (): void => {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
    activeIndex = -1;
    dropdownItems = [];
  };

  const getSortedMatches = (filterRaw = '') => {
    const filter = String(filterRaw || '').trim().toLowerCase();
    const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
    if (!filter) {
      return [...known].sort((a, b) => {
        const aSel = selectedKeys.has(a.id || a.label.toLowerCase());
        const bSel = selectedKeys.has(b.id || b.label.toLowerCase());
        if (aSel !== bSel) return aSel ? 1 : -1;
        return a.label.localeCompare(b.label);
      });
    }
    const filtered = known.filter(item => item.label.toLowerCase().includes(filter));
    return filtered.sort((a, b) => {
      const aKey = a.id || a.label.toLowerCase();
      const bKey = b.id || b.label.toLowerCase();
      const aSel = selectedKeys.has(aKey);
      const bSel = selectedKeys.has(bKey);
      if (aSel !== bSel) return aSel ? 1 : -1;
      const aLower = a.label.toLowerCase();
      const bLower = b.label.toLowerCase();
      const aStarts = aLower.startsWith(filter);
      const bStarts = bLower.startsWith(filter);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  };

  const getTabCandidate = (query: string) => {
    const clean = String(query || '').trim().toLowerCase();
    if (!clean) return null;
    const sorted = getSortedMatches(clean);
    const unselected = sorted.find(item => !selectedKeys.has(item.id || item.label.toLowerCase()));
    if (unselected) return unselected;
    return sorted[0] || null;
  };

  const removeSelectionByKey = (key: string): void => {
    selectedKeys.delete(key);
    el.querySelectorAll<HTMLElement>('.tag-pill').forEach(pill => {
      const pillKey = String(pill.dataset.colleagueId || pill.dataset.tag || '').trim();
      if (pillKey === key) pill.remove();
    });
  };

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
  input.placeholder = placeholder;
  input.title = title;

  inputWrap.appendChild(ghostSpan);
  inputWrap.appendChild(input);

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
      if (hint) {
        hint.style.display = isAct ? 'inline-flex' : 'none';
      } else if (isAct && it.type === 'colleague' && it.data && !selectedKeys.has(it.data.id || it.data.label.toLowerCase())) {
        const tabHint = document.createElement('kbd');
        tabHint.className = 'tag-tab-hint';
        tabHint.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
        tabHint.title = t('common.tabToAutofill', { name: it.label }) || `Press Tab to autofill ${it.label}`;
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

  const addSelection = (value: string, { silent = false, isExact = false }: { allowCreate?: boolean; silent?: boolean; isExact?: boolean } = {}): boolean => {
    if (!el) return false;
    const normalized = resolveCollaboratorPickerEntry(value, {
      includeMe,
      allowCreate: false, // In multi-picker UI, defer DB creation until the form is saved
      allowEphemeral: createOnType,
      isExact,
    });
    if (!normalized) return false;

    const key = normalized.id || normalized.label.toLowerCase();
    if (selectedKeys.has(key)) return false;
    selectedKeys.add(key);

    const pill = document.createElement('span');
    pill.className = 'tag-pill tag topic-tag';
    pill.dataset.tag = normalized.label;
    pill.dataset.colleagueId = normalized.id;

    const rm = document.createElement('button');
    rm.className = 'rm';
    rm.type = 'button';
    rm.textContent = '×';
    rm.title = t('common.removeTag', { tag: normalized.label });
    rm.addEventListener('click', (e: MouseEvent) => {
      e.stopPropagation();
      removeSelectionByKey(key);
      notify();
    });

    // Clicking the pill text pops it back into the input field to fix typos easily
    pill.addEventListener('click', (e: MouseEvent) => {
      if (e.target === rm) return;
      const text = normalized.label;
      removeSelectionByKey(key);
      input.value = text;
      input.focus();
      input.select();
      notify();
      updateGhostText(input.value);
      renderDropdown(input.value);
    });

    pill.appendChild(document.createTextNode(`${normalized.label} `));
    pill.appendChild(rm);
    el.insertBefore(pill, inputWrap);
    if (!silent) notify();
    return true;
  };

  const renderDropdown = (filterRaw = ''): void => {
    if (!el) return;
    const filter = String(filterRaw || '').trim().toLowerCase();
    const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
    const matches = getSortedMatches(filter);
    dropdownItems = [];

    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
    }
    if (!dropdown.isConnected || dropdown.ownerDocument !== el.ownerDocument) el.ownerDocument.body.appendChild(dropdown);
    dropdown.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'tag-suggest-section';
    header.textContent = t('team.collaboratorsLabel') || 'Collaborators';
    dropdown.appendChild(header);

    const chips = document.createElement('div');
    chips.className = 'tag-suggest-chips';
    matches.forEach(item => {
      const itemKey = item.id || item.label.toLowerCase();
      const isSelected = selectedKeys.has(itemKey);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tag-suggest-chip${isSelected ? ' assigned' : ''}`;
      btn.textContent = `${isSelected ? '✓ ' : ''}${item.label}`;
      btn.title = isSelected
        ? t('common.removeTag', { tag: item.label })
        : (t('common.clickToAddTag', { tag: item.label }) || `Add ${item.label}`);

      dropdownItems.push({
        type: 'colleague',
        data: item,
        label: item.label,
        element: btn
      });

      btn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        if (isSelected) {
          removeSelectionByKey(itemKey);
          notify();
        } else {
          addSelection(item.id || item.label);
        }
        input.value = '';
        updateGhostText('');
        renderDropdown('');
      });
      chips.appendChild(btn);
    });

    if (chips.childElementCount > 0) {
      dropdown.appendChild(chips);
    }

    if (createOnType && filter && !known.some(item => item.label.toLowerCase() === filter)) {
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'tag-suggest-chip suggestion';
      createBtn.textContent = `+ ${filterRaw.trim()}`;
      createBtn.title = t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Create ${filterRaw.trim()}`;
      createBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        addSelection(filterRaw.trim(), { allowCreate: false });
        input.value = '';
        updateGhostText('');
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
      empty.textContent = filter
        ? (t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Press Enter to add "${filterRaw.trim()}"`)
        : (t('team.noKnownCollaborators') || 'No known collaborators.');
      dropdown.appendChild(empty);
      activeIndex = -1;
    } else {
      const bestIdx = dropdownItems.findIndex(it => it.type === 'colleague' && it.data && !selectedKeys.has(it.data.id || it.data.label.toLowerCase()));
      if (bestIdx >= 0) {
        activeIndex = bestIdx;
        updateActiveHighlight();
      } else {
        const anyColleagueIdx = dropdownItems.findIndex(it => it.type === 'colleague');
        if (anyColleagueIdx >= 0 && filter) {
          activeIndex = anyColleagueIdx;
          updateActiveHighlight();
        } else {
          activeIndex = -1;
          updateActiveHighlight();
        }
      }
    }

    const rect = el.getBoundingClientRect();
    const dropdownHeight = dropdown.offsetHeight || 180;
    const spaceBelow = (el.ownerDocument.defaultView || window).innerHeight - rect.bottom;
    if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
      dropdown.style.top = `${rect.top - dropdownHeight - 4}px`;
    } else {
      dropdown.style.top = `${rect.bottom + 4}px`;
    }
    dropdown.style.left = `${rect.left}px`;
    dropdown.style.minWidth = `${Math.max(260, rect.width)}px`;
  };

  input.addEventListener('focus', () => renderDropdown(''));
  input.addEventListener('click', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('input', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  offerInKeyboard(
    input,
    () => getSortedMatches('').filter(item => !selectedKeys.has(item.id || item.label.toLowerCase())).map(item => item.label),
    (name) => {
      addSelection(name);
      input.value = '';
      updateGhostText('');
      renderDropdown('');
    },
  );
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeDropdown();
      updateGhostText('');
      activeIndex = -1;
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (!dropdown || !dropdownItems.length) {
        renderDropdown(input.value);
      }
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (!dropdown || !dropdownItems.length) {
        renderDropdown(input.value);
      }
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? dropdownItems.length - 1 : (activeIndex - 1 + dropdownItems.length) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'Backspace' && !input.value) {
      const pills = el.querySelectorAll<HTMLElement>('.tag-pill');
      const last = pills[pills.length - 1];
      if (last) {
        const text = String(last.dataset.tag || last.dataset.colleagueId || '').replace(/×$/, '').trim();
        removeSelectionByKey(String(last.dataset.colleagueId || last.dataset.tag || '').trim());
        input.value = text;
        input.focus();
        input.select();
        notify();
        updateGhostText(input.value);
        renderDropdown(input.value);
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
      }

      if (chosen && chosen.type === 'colleague' && chosen.data) {
        e.preventDefault();
        e.stopPropagation();
        const itemKey = chosen.data.id || chosen.data.label.toLowerCase();
        if (selectedKeys.has(itemKey)) {
          removeSelectionByKey(itemKey);
          notify();
        } else {
          addSelection(chosen.data.id || chosen.data.label);
        }
        input.value = '';
        updateGhostText('');
        closeDropdown();
        input.focus();
        return;
      } else if (chosen && chosen.type === 'create') {
        e.preventDefault();
        e.stopPropagation();
        addSelection(chosen.label, { allowCreate: false });
        input.value = '';
        updateGhostText('');
        closeDropdown();
        input.focus();
        return;
      }

      _tabNavigating = true;
      closeDropdown();
      updateGhostText('');
      return;
    }
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      e.stopPropagation();
      const typed = input.value.replace(/,$/, '').trim();
      let chosen: CollabPickerDropdownItem | null = null;

      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        if (chosen.type === 'colleague' && chosen.data) {
          const itemKey = chosen.data.id || chosen.data.label.toLowerCase();
          if (selectedKeys.has(itemKey)) {
            removeSelectionByKey(itemKey);
            notify();
          } else {
            addSelection(chosen.data.id || chosen.data.label);
          }
        } else if (chosen.type === 'create') {
          addSelection(chosen.label, { allowCreate: false });
        }
      } else if (!typed && allowEmpty) {
        notify();
      }

      input.value = '';
      updateGhostText('');
      closeDropdown();
      input.focus();
      return;
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      const typed = input.value.trim();
      if (typed && !_tabNavigating) {
        const cand = getTabCandidate(typed);
        if (cand) {
          addSelection(cand.id || cand.label, { allowCreate: false });
        } else {
          const resolved = resolveCollaboratorPickerEntry(typed, {
            includeMe,
            allowCreate: false,
            allowEphemeral: createOnType,
          });
          if (resolved) addSelection(resolved.id, { allowCreate: false });
        }
      }
      _tabNavigating = false;
      input.value = '';
      updateGhostText('');
      closeDropdown();
    }, 140);
  });

  el.appendChild(inputWrap);
  (Array.isArray(selectedValues) ? selectedValues : []).forEach(value => addSelection(value, { allowCreate: false, silent: true, isExact: true })); // "Tom" must not become "Tomas"
  notify();
  el.addEventListener('click', () => input.focus());
}
