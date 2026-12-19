import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { LinkNotePicker } from '../../src/components/LinkNotePicker';
import { resetLinkNotePickerStore } from '../../src/store/linkNotePickerStore';
import type { RetroNoteEntry } from '../../src/types/secretary';
import '../helpers/load-app-state.js';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `LinkNotePicker` registers `window.__secretaryLinkNotePickerBridge` on mount and cleans it
 *      up on unmount, toggles on repeated clicks of the same anchor while marking `data-link-note-anchor`,
 *      excludes `activeNoteId` and `excludeNoteIds`, filters and sorts notes newest-first, delegates
 *      selection to `options.onSelect` or `window.insertLinkedNoteWikiLink`, and dismisses on Escape
 *      or outside click (ignoring clicks inside picker or anchor).
 * 2. Regression Target:
 *    - Fails if bridge mount/cleanup breaks, anchor toggling stops working, excluded notes appear,
 *      live filtering fails, selection skips `onSelect`/`insertLinkedNoteWikiLink`, or Escape/outside
 *      click fails to close and clean up `data-link-note-anchor`.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated unit suite for `LinkNotePicker` and `linkNotePickerStore` (`app-notes-link-hover-and-autocomplete.test.js`
 *      mocks `openLinkNotePicker`).
 * 4. Production Code Footprint:
 *    - Uses `resetLinkNotePickerStore()` in `beforeEach`/`afterEach`; zero test-only branches.
 */

const SAMPLE_NOTES: RetroNoteEntry[] = [
  { id: 'n1', path: 'notes/n1.html', title: 'Alpha Kickoff', date: '2026-08-01' },
  { id: 'n2', path: 'notes/n2.html', title: 'Beta Architecture', date: '2026-09-10' },
  { id: 'n3', path: 'notes/n3.html', title: 'Gamma Roadmap', date: '2026-09-05' },
];

function createAnchor(rect: Partial<DOMRect> = {}): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Link Note';
  btn.getBoundingClientRect = () =>
    ({
      top: 100,
      bottom: 130,
      left: 200,
      right: 280,
      width: 80,
      height: 30,
      x: 200,
      y: 100,
      toJSON: () => ({}),
      ...rect,
    }) as DOMRect;
  document.body.appendChild(btn);
  return btn;
}

describe('LinkNotePicker & linkNotePickerStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetLinkNotePickerStore();
    window.manifest = SAMPLE_NOTES;
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetLinkNotePickerStore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.manifest = [];
    window.SecretaryUI.selection.set('currentNote', null);
    delete window.insertLinkedNoteWikiLink;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('registers __secretaryLinkNotePickerBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<LinkNotePicker />);
    expect(window.__secretaryLinkNotePickerBridge).toBeDefined();
    expect(typeof window.__secretaryLinkNotePickerBridge?.open).toBe('function');
    expect(typeof window.__secretaryLinkNotePickerBridge?.close).toBe('function');

    unmount();
    expect(window.__secretaryLinkNotePickerBridge).toBeUndefined();
  });

  it('toggles open/closed on same anchor, excludes active/excluded IDs, sorts newest first, and filters live', () => {
    const { container } = render(<LinkNotePicker />);
    const anchor = createAnchor();
    window.SecretaryUI.selection.set('currentNote', { id: 'n1', path: 'notes/n1.html' });

    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor, {
        excludeNoteIds: [],
      });
    });

    expect(anchor.getAttribute('data-link-note-anchor')).toBe('1');
    const picker = container.querySelector('.todo-link-picker[data-react-link-note-picker="true"]') as HTMLElement;
    expect(picker).not.toBeNull();
    expect(picker.style.top).toBe('136px');
    expect(picker.style.left).toBe('100px');

    // n1 excluded as activeNoteId; remaining sorted newest first (n2 2026-09-10, n3 2026-09-05)
    let items = container.querySelectorAll('.todo-link-picker-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Beta Architecture (2026-09-10)');
    expect(items[1].textContent).toContain('Gamma Roadmap (2026-09-05)');

    // Live filter
    const filterInput = container.querySelector('#link-note-picker-filter') as HTMLInputElement;
    fireEvent.change(filterInput, { target: { value: 'gamma' } });
    items = container.querySelectorAll('.todo-link-picker-item');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('Gamma Roadmap');

    // Empty state
    fireEvent.change(filterInput, { target: { value: 'nonexistent' } });
    expect(container.querySelector('.todo-link-picker-empty')?.textContent).toBe('No matching note.');

    // Toggle closed on same anchor
    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor);
    });
    expect(container.querySelector('.todo-link-picker')).toBeNull();
    expect(anchor.getAttribute('data-link-note-anchor')).toBeNull();
  });

  it('follows added, edited and removed notes while open, and keeps what was typed', () => {
    const { container } = render(<LinkNotePicker />);
    const titles = () => Array.from(container.querySelectorAll('.todo-link-picker-item-text'), (el) => el.textContent);
    act(() => window.__secretaryLinkNotePickerBridge!.open(createAnchor()));
    const filterInput = container.querySelector('#link-note-picker-filter') as HTMLInputElement;
    fireEvent.change(filterInput, { target: { value: 'alpha' } });
    expect(titles()).toEqual(['Alpha Kickoff (2026-08-01)']);

    act(() => {
      window.manifest = [
        ...window.manifest!,
        { id: 'n4', path: 'notes/n4.html', title: 'Alpha Review', date: '2026-09-12' },
      ];
    });
    expect(titles()).toEqual(['Alpha Review (2026-09-12)', 'Alpha Kickoff (2026-08-01)']);

    act(() => {
      window.manifest![3].title = 'Alpha Retro';
      window.SecretaryState.notes.touch();
    });
    expect(titles()).toEqual(['Alpha Retro (2026-09-12)', 'Alpha Kickoff (2026-08-01)']);

    act(() => {
      window.manifest = window.manifest!.filter((note) => note.id !== 'n1');
    });
    expect(titles()).toEqual(['Alpha Retro (2026-09-12)']);
    expect(container.querySelector('#link-note-picker-filter')).toBe(filterInput);
    expect(filterInput.value).toBe('alpha');
  });

  it('invokes custom onSelect callback or falls back to insertLinkedNoteWikiLink, then closes', async () => {
    const { container } = render(<LinkNotePicker />);
    const anchor = createAnchor();
    const onSelect = vi.fn().mockResolvedValue(undefined);
    const insertFallback = vi.fn();
    window.insertLinkedNoteWikiLink = insertFallback;

    // 1. Custom onSelect
    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor, {
        excludeNoteIds: ['n3'],
        onSelect,
      });
    });

    const items = container.querySelectorAll('.todo-link-picker-item');
    expect(items.length).toBe(2); // n3 excluded
    await act(async () => {
      fireEvent.mouseDown(items[0]);
    });
    expect(onSelect).toHaveBeenCalledWith(SAMPLE_NOTES[1]); // n2
    expect(insertFallback).not.toHaveBeenCalled();
    expect(container.querySelector('.todo-link-picker')).toBeNull();

    // 2. Fallback to window.insertLinkedNoteWikiLink
    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor);
    });
    await act(async () => {
      fireEvent.mouseDown(container.querySelectorAll('.todo-link-picker-item')[0]);
    });
    expect(insertFallback).toHaveBeenCalledWith(SAMPLE_NOTES[1]);
    expect(container.querySelector('.todo-link-picker')).toBeNull();
  });

  it('dismisses on Escape and outside click while ignoring clicks inside picker or anchor', () => {
    const { container } = render(<LinkNotePicker />);
    const anchor = createAnchor();

    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor);
    });
    act(() => {
      vi.runAllTimers();
    });
    expect(container.querySelector('.todo-link-picker')).not.toBeNull();

    // Clicking anchor or inside picker does not dismiss via outside-click handler
    fireEvent.click(container.querySelector('#link-note-picker-filter')!);
    expect(container.querySelector('.todo-link-picker')).not.toBeNull();
    fireEvent.click(anchor);
    expect(container.querySelector('.todo-link-picker')).not.toBeNull();

    // Clicking outside closes
    fireEvent.click(document.body);
    expect(container.querySelector('.todo-link-picker')).toBeNull();

    // Re-open and close with Escape
    act(() => {
      window.__secretaryLinkNotePickerBridge!.open(anchor);
    });
    act(() => {
      vi.runAllTimers();
    });
    expect(container.querySelector('.todo-link-picker')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(container.querySelector('.todo-link-picker')).toBeNull();
    expect(anchor.getAttribute('data-link-note-anchor')).toBeNull();
  });
});
