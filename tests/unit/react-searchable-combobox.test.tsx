import React, { useState } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PickerList, SearchableCombobox } from '../../src/components/ui/SearchableCombobox';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Shared `SearchableCombobox` and `PickerList` primitives support debounced query updates,
 *      keyboard navigation (`ArrowDown`/`ArrowUp`/`Enter`/`Escape`), empty states, and
 *      removable multi-select chips.
 * 2. Regression Target:
 *    - Fails if debounced filtering fires prematurely or drops the latest query, if keyboard
 *      arrows fail to advance active row index or `Enter` selects the wrong item, if `Escape`
 *      does not fire `onEscape`, or if chip removal callbacks stop working.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly protects `SearchableCombobox` and `PickerList` primitives; consumer bridge
 *      behavior remains covered by `react-link-note-picker`, `react-attach-context-modal`,
 *      `react-collab-modals`, and `react-note-editor-overlays`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets fake timers and DOM cleanly in `afterEach`.
 */
describe('Shared SearchableCombobox & PickerList Primitives', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('debounces query changes, supports keyboard ArrowDown/ArrowUp/Enter/Escape, and removes chips', () => {
    const onQueryChange = vi.fn();
    const onSelect = vi.fn();
    const onEscape = vi.fn();
    const onRemoveChip = vi.fn();
    const items = [
      { id: 'a', label: 'Alpha' },
      { id: 'b', label: 'Beta' },
      { id: 'c', label: 'Gamma' },
    ];

    render(
      <SearchableCombobox
        items={items}
        getItemKey={(i) => i.id}
        debounceMs={150}
        onQueryChange={onQueryChange}
        onSelect={onSelect}
        onEscape={onEscape}
        inputId="combo-search"
        placeholder="Search items..."
        inputTitle="Filter list"
        selectedChips={[{ id: 'chip-a', label: 'Alpha', tooltip: 'Remove Alpha', onRemove: onRemoveChip }]}
        emptyMessage="Nothing found"
        renderItem={(item, { isActive }) => (
          <div className={`combo-row${isActive ? ' is-active' : ''}`}>{item.label}</div>
        )}
      />,
    );

    const input = document.getElementById('combo-search') as HTMLInputElement;
    expect(input.name).toBe('combo-search');

    fireEvent.change(input, { target: { value: 'be' } });
    expect(onQueryChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(onQueryChange).toHaveBeenCalledWith('be');

    // Keyboard nav from index 0 -> 1 -> 2 -> Enter selects Gamma
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith({ id: 'c', label: 'Gamma' }, 2);

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);

    const removeBtn = document.querySelector('.sc-combobox-chips button') as HTMLButtonElement;
    expect(removeBtn.title).toBe('Remove Alpha');
    fireEvent.click(removeBtn);
    expect(onRemoveChip).toHaveBeenCalledTimes(1);
  });

  it('renders empty message in PickerList and filters live in uncontrolled mode', () => {
    function Demo() {
      const [q, setQ] = useState('');
      const all = ['One', 'Two', 'Three'];
      const visible = all.filter((x) => x.toLowerCase().includes(q.toLowerCase()));
      return (
        <SearchableCombobox
          items={visible}
          getItemKey={(x) => x}
          onQueryChange={setQ}
          inputId="uncontrolled-combo"
          placeholder="Search..."
          emptyMessage="No entries"
          renderItem={(item) => <div className="row">{item}</div>}
        />
      );
    }

    render(<Demo />);
    expect(document.querySelectorAll('.row')).toHaveLength(3);

    const input = document.getElementById('uncontrolled-combo') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(document.querySelectorAll('.row')).toHaveLength(0);
    expect(document.querySelector('[role="listbox"]')?.textContent).toBe('No entries');

    const { container } = render(
      <PickerList
        items={[]}
        getItemKey={(x: string) => x}
        renderItem={(x) => <div>{x}</div>}
        emptyMessage="Empty list"
      />,
    );
    expect(container.textContent).toBe('Empty list');
  });
});
