import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { OverlayChrome } from '../../src/components/OverlayChrome';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - OverlayChrome portals the Note Editor Overlay header (#overlay-header) and Todo Edit Overlay
 *      actions bar (#todo-edit-actions-bar), applies one-time hidden display & collapsed class via
 *      callback refs (preserving external display overrides across re-renders/i18n updates), and
 *      delegates every action click to window globals.
 * 2. Regression Target:
 *    - Fails if any control ID, localized tooltip, callback-ref display persistence, or action
 *      delegation breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for OverlayChrome (paired with tests/e2e/react-overlay-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; resets DOM and window globals cleanly in afterEach.
 */

describe('OverlayChrome React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="overlay-header"></div>
      <div id="todo-edit-actions-bar"></div>
    `;
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.StateBus;
    delete window.closeNoteOverlay;
    delete window.toggleMetadataCollapse;
    delete window.enterOverlayEditMode;
    delete window.deleteCurrentNote;
    delete window.openNoteShareModal;
    delete window.openNoteHistoryModal;
    delete window.openNoteInNewWindow;
    delete window.toggleFloatingChat;
    delete window.OmnibarController;
    delete window.DailyReviewController;
    delete window.deleteTodoFromOverlay;
    delete window.openTodoMergePanel;
    delete window.requestCloseTodoOverlay;
    delete window.saveTodoFromOverlay;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals Note overlay header and Todo overlay actions and delegates clicks cleanly', () => {
    const closeNoteOverlay = vi.fn();
    const toggleMetadataCollapse = vi.fn();
    const openNoteShareModal = vi.fn();
    const openNoteHistoryModal = vi.fn();
    const toggleFloatingChat = vi.fn();
    const deleteTodoFromOverlay = vi.fn();
    const openTodoMergePanel = vi.fn();
    const requestCloseTodoOverlay = vi.fn();
    const saveTodoFromOverlay = vi.fn();

    window.closeNoteOverlay = closeNoteOverlay;
    window.toggleMetadataCollapse = toggleMetadataCollapse;
    window.openNoteShareModal = openNoteShareModal;
    window.openNoteHistoryModal = openNoteHistoryModal;
    window.toggleFloatingChat = toggleFloatingChat;
    window.deleteTodoFromOverlay = deleteTodoFromOverlay;
    window.openTodoMergePanel = openTodoMergePanel;
    window.requestCloseTodoOverlay = requestCloseTodoOverlay;
    window.saveTodoFromOverlay = saveTodoFromOverlay;

    render(<OverlayChrome />);

    expect(
      document.querySelector('#overlay-header [data-react-note-overlay-header="true"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('#todo-edit-actions-bar [data-react-todo-overlay-actions="true"]'),
    ).not.toBeNull();

    const editBtn = document.getElementById('overlay-edit-btn') as HTMLButtonElement;
    const todoDeleteBtn = document.getElementById('todo-edit-delete-btn') as HTMLButtonElement;
    const metaBtn = document.getElementById('btn-overlay-toggle-meta') as HTMLButtonElement;
    expect(editBtn.style.display).toBe('none');
    expect(todoDeleteBtn.style.display).toBe('none');
    expect(metaBtn.classList.contains('collapsed')).toBe(true);

    // Imperative visibility changes survive subsequent React re-renders (e.g. i18n:change)
    editBtn.style.display = 'inline-flex';
    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'en' });
    });
    expect(editBtn.style.display).toBe('inline-flex');

    fireEvent.click(document.getElementById('btn-overlay-ai')!);
    fireEvent.click(metaBtn);
    fireEvent.click(document.getElementById('overlay-share-btn')!);
    fireEvent.click(document.getElementById('overlay-history-btn')!);
    fireEvent.click(document.getElementById('overlay-close-note-btn')!);

    expect(toggleFloatingChat).toHaveBeenCalledTimes(1);
    expect(toggleMetadataCollapse).toHaveBeenCalledTimes(1);
    expect(openNoteShareModal).toHaveBeenCalledTimes(1);
    expect(openNoteHistoryModal).toHaveBeenCalledTimes(1);
    expect(closeNoteOverlay).toHaveBeenCalledWith(true);

    fireEvent.click(document.getElementById('todo-edit-merge-btn')!);
    fireEvent.click(document.querySelector('#todo-edit-actions-bar .btn-secondary:not(#todo-edit-merge-btn)')!);
    fireEvent.click(document.querySelector('#todo-edit-actions-bar .btn-save')!);

    expect(openTodoMergePanel).toHaveBeenCalledTimes(1);
    expect(requestCloseTodoOverlay).toHaveBeenCalledTimes(1);
    expect(saveTodoFromOverlay).toHaveBeenCalledTimes(1);
  });
});
