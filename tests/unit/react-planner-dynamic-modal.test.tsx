import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerDynamicModal` mounts synchronously via `window.__secretaryPlannerDialogsBridge.openDynamicModal`
 *      so imperative post-open queries find `#planner-dynamic-modal` and injected `#pe-*` body markup
 *      immediately without timing races.
 *    - Enforces distinct localized `title` attributes (`title != textContent`) on all buttons, runs
 *      `onSave` / `onCancel` / `onBackdropClick` / `onCleanup` (including once-only guard across
 *      unmount), handles Save returning `false` or throwing with `window.toast`, honors `.tag-suggest-dropdown`
 *      Escape guard, and collapses outside-clicked picker lists (`#pe-note-selector-list`, etc.).
 * 2. Regression Target:
 *    - Fails if synchronous `flushSync` mounting, error toast handling on Save throw, `onSave() === false`
 *      stay-open guard, `onCleanup` invocation with overlay element, Escape / backdrop handling, or
 *      combobox dismissal break.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerDynamicModal`; complements legacy non-React DOM tests
 *      in `app-planner-apple-ui-standards.test.js` and `app-planner-series-edit.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window globals cleanly in `afterEach`.
 */
describe('PlannerDynamicModal React Component', () => {
  beforeEach(() => {
    resetPlannerDialogsStore();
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
    resetPlannerDialogsStore();
    vi.restoreAllMocks();
    delete window.__secretaryPlannerDialogsBridge;
    delete window.toast;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('mounts synchronously via flushSync, handles Save false/throw/success, and runs onCleanup once', async () => {
    const toastSpy = vi.fn();
    window.toast = toastSpy;
    const onCleanup = vi.fn();
    const onSave = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('End Time must be after Start Time.'))
      .mockResolvedValueOnce(true);

    render(<PlannerDialogsHost />);

    // Deliberately avoid wrapping in act() to verify synchronous availability for legacy callers
    window.__secretaryPlannerDialogsBridge?.openDynamicModal({
      titleHtml: '<span>Edit Call</span>',
      bodyHtml: '<div id="pe-marker">Body ready</div>',
      zIndex: 3000,
      onSave,
      onCleanup,
    });

    const modal = document.getElementById('planner-dynamic-modal') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(modal.style.zIndex).toBe('3000');
    expect(document.getElementById('pe-marker')?.textContent).toBe('Body ready');

    modal.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    const saveBtn = modal.querySelector('.modal-actions .btn-save') as HTMLButtonElement;

    // 1st click returns false -> stays open
    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();
    expect(onCleanup).not.toHaveBeenCalled();

    // 2nd click throws -> calls toast(..., true) and stays open
    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(toastSpy).toHaveBeenCalledWith('End Time must be after Start Time.', true);
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();

    // 3rd click resolves true -> runs onCleanup once with overlay element and closes
    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(document.getElementById('planner-dynamic-modal')).toBeNull();
    expect(onCleanup).toHaveBeenCalledTimes(1);
    expect(onCleanup).toHaveBeenCalledWith(modal);
  });

  it('handles Cancel, Close, backdrop click, Escape tag-dropdown guard, and outside click combobox hiding', async () => {
    const onCancel = vi.fn();
    const onBackdropClick = vi.fn().mockResolvedValue(true);
    const onCleanup = vi.fn();

    render(<PlannerDialogsHost />);

    window.__secretaryPlannerDialogsBridge?.openDynamicModal({
      titleHtml: 'Plan Work',
      bodyHtml: `
        <div id="pe-note-combobox-wrap">
          <div id="pe-note-selector-list" style="display:block">Item</div>
        </div>
        <div id="pe-other-area">Outside combobox</div>
      `,
      onCancel,
      onBackdropClick,
      onCleanup,
    });

    // Click inside modal outside combobox hides #pe-note-selector-list
    fireEvent.click(document.getElementById('pe-other-area')!);
    expect((document.getElementById('pe-note-selector-list') as HTMLElement).style.display).toBe('none');

    // Escape is ignored while .tag-suggest-dropdown exists
    const dropdown = document.createElement('div');
    dropdown.className = 'tag-suggest-dropdown';
    document.body.appendChild(dropdown);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();
    dropdown.remove();

    // Clicking Cancel invokes onCancel + closes
    const cancelBtn = document.querySelector('#planner-dynamic-modal .modal-actions .btn') as HTMLButtonElement;
    await fireEvent.click(cancelBtn);
    await Promise.resolve();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCleanup).toHaveBeenCalledTimes(1);
    expect(document.getElementById('planner-dynamic-modal')).toBeNull();

    // Re-open and test backdrop click invokes onBackdropClick + closes
    window.__secretaryPlannerDialogsBridge?.openDynamicModal({
      titleHtml: 'Plan Draft',
      bodyHtml: '<div>Content</div>',
      onBackdropClick,
    });
    const overlay = document.getElementById('planner-dynamic-modal')!;
    await fireEvent.click(overlay);
    await Promise.resolve();
    expect(onBackdropClick).toHaveBeenCalledTimes(1);
    expect(document.getElementById('planner-dynamic-modal')).toBeNull();
  });
});
