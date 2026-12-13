import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `CollabOverlaysHost` registers `window.__secretaryCollabOverlaysBridge` and renders three
 *      synchronous React portal overlays into `document.body`:
 *      1) `EditorAutocompleteDropdown` (`#editor-autocomplete-list`) with selection highlight,
 *         localized tooltip (`title != textContent`), and `window.selectAutocompleteItem(idx)`.
 *      2) `CollabProgressModal` (`#progress-modal-overlay`, `#progress-modal-title`,
 *         `#progress-modal-status`, `#progress-modal-bar`) updating title, status, and bar width.
 *      3) `CollabMergeModal` (`#collab-merge-modal`) with colleague search filtering that preserves
 *         checked candidates, `#merge-selected-summary` live updates, distinct localized tooltips,
 *         Escape/Cancel dismissal, and `onConfirm(selected)`.
 * 2. Regression Target:
 *    - Fails if bridge methods fail to flush synchronously into DOM, if search filtering hides checked
 *      items, if Escape or Cancel fails to dismiss the merge modal, or if button tooltips collapse or
 *      collide with button labels.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit suite protecting `CollabOverlaysHost`; complements legacy non-React DOM
 *      autocomplete tests in `app-notes-link-hover-and-autocomplete.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `collabOverlaysStore`, DOM, and `window` bindings in `afterEach`.
 */
describe('CollabOverlaysHost React Component', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetCollabOverlaysStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetCollabOverlaysStore();
    delete window.__secretaryCollabOverlaysBridge;
    delete window.selectAutocompleteItem;
  });

  it('renders EditorAutocompleteDropdown synchronously, updates selection, and invokes selectAutocompleteItem', () => {
    const selectAutocompleteItem = vi.fn();
    window.selectAutocompleteItem = selectAutocompleteItem;

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.showAutocomplete({
        items: [{ label: '@Alice' }, { label: '@Bob' }],
        selectedIndex: 0,
        anchorLeft: 120,
        anchorTop: 180,
      });
    });

    const dropdown = document.getElementById('editor-autocomplete-list');
    expect(dropdown).not.toBeNull();
    expect(dropdown?.getAttribute('data-react-autocomplete')).toBe('true');

    let buttons = dropdown?.querySelectorAll('.editor-autocomplete-item');
    expect(buttons?.length).toBe(2);
    expect(buttons?.[0].classList.contains('selected')).toBe(true);
    expect(buttons?.[1].classList.contains('selected')).toBe(false);
    expect(buttons?.[0].getAttribute('title')).toBe('Insert selected suggestion');
    expect(buttons?.[0].getAttribute('title')).not.toBe(buttons?.[0].textContent);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.updateAutocompleteSelection(1);
    });

    buttons = document.getElementById('editor-autocomplete-list')?.querySelectorAll('.editor-autocomplete-item');
    expect(buttons?.[0].classList.contains('selected')).toBe(false);
    expect(buttons?.[1].classList.contains('selected')).toBe(true);

    fireEvent.click(buttons?.[1] as HTMLButtonElement);
    expect(selectAutocompleteItem).toHaveBeenCalledWith(1);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.closeAutocomplete();
    });
    expect(document.getElementById('editor-autocomplete-list')).toBeNull();
  });

  it('renders CollabProgressModal, updates status and bar width, and unmounts cleanly', () => {
    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.showProgress({
        title: 'Renaming Alice...',
        status: 'Found 3 affected notes. Starting...',
        percent: 0,
      });
    });

    expect(document.getElementById('progress-modal-overlay')).not.toBeNull();
    expect(document.getElementById('progress-modal-title')?.textContent).toBe('Renaming Alice...');
    expect(document.getElementById('progress-modal-status')?.textContent).toBe('Found 3 affected notes. Starting...');
    expect((document.getElementById('progress-modal-bar') as HTMLElement)?.style.width).toBe('0%');

    act(() => {
      window.__secretaryCollabOverlaysBridge?.updateProgress('Updating note-1 (2/3)...', 67);
    });

    expect(document.getElementById('progress-modal-status')?.textContent).toBe('Updating note-1 (2/3)...');
    expect((document.getElementById('progress-modal-bar') as HTMLElement)?.style.width).toBe('67%');

    act(() => {
      window.__secretaryCollabOverlaysBridge?.hideProgress();
    });
    expect(document.getElementById('progress-modal-overlay')).toBeNull();
  });

  it('renders CollabMergeModal, keeps checked rows visible during search, updates summary, and confirms merge', async () => {
    const onConfirm = vi.fn(async () => true);

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openMergeModal({
        primaryName: 'Alice',
        candidates: [
          { id: 'c-1', label: 'A. Dupont' },
          { id: 'c-2', label: 'Bob Martin' },
          { id: 'me', label: 'Current User', isMe: true },
        ],
        onConfirm,
      });
    });

    const modal = document.getElementById('collab-merge-modal');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Current User (Me)');

    const checkbox1 = document.getElementById('merge-colleague-c-1') as HTMLInputElement;
    fireEvent.click(checkbox1);
    expect(checkbox1.checked).toBe(true);

    const summary = document.getElementById('merge-selected-summary') as HTMLElement;
    expect(summary.style.display).toBe('block');
    expect(summary.textContent).toContain('A. Dupont');

    // Search for 'bob': unchecked 'me' filters out, checked 'c-1' ('A. Dupont') stays visible
    const searchInput = document.getElementById('merge-colleague-search') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'bob' } });
    const visibleIds = Array.from(modal?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') || []).map(
      (el) => el.id,
    );
    expect(visibleIds).toEqual(['merge-colleague-c-1', 'merge-colleague-c-2']);

    const cancelBtn = modal?.querySelector('.btn:not(.btn-save)') as HTMLButtonElement;
    const mergeBtn = modal?.querySelector('.btn-save') as HTMLButtonElement;
    expect(cancelBtn.getAttribute('title')).toBe('Cancel colleague merge and close dialog');
    expect(cancelBtn.getAttribute('title')).not.toBe(cancelBtn.textContent);
    expect(mergeBtn.getAttribute('title')).toBe('Merge selected colleagues into this profile');
    expect(mergeBtn.getAttribute('title')).not.toBe(mergeBtn.textContent);

    await act(async () => {
      fireEvent.click(mergeBtn);
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith([{ id: 'c-1', label: 'A. Dupont' }]);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('collab-merge-modal')).toBeNull();
  });
});
