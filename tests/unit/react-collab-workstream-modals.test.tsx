import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `WorkstreamScratchpadModal` (hosted in `CollabOverlaysHost` via
 *      `__secretaryCollabOverlaysBridge.openScratchpadModal`/`closeScratchpadModal`) renders Visual
 *      and Code editors, attaches rich-text handlers once, syncs HTML across Visual <-> Code toggles,
 *      inserts 2-space indentation on Tab in `#scratchpad-modal-content`, enforces `id`/`name` and
 *      distinct localized tooltips, saves via `onSave(finalHtml)`, and dismisses on Cancel / Escape.
 *    - `CollabDynamicModal` (via `openDynamicModal`/`closeDynamicModal`) mounts synchronously via
 *      `flushSync`, populates `innerHtml`, returns the overlay element, invokes `onCleanup` once on
 *      Escape / backdrop click / matching `closeDynamicModal(id)`, and ignores mismatched IDs.
 * 2. Regression Target:
 *    - Fails if Visual <-> Code synchronization loses edits, if Tab stops inserting spaces in Code mode,
 *      if `openDynamicModal` returns `null` before DOM commit, or if `onCleanup` runs multiple times
 *      or fails on Escape.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering `WorkstreamScratchpadModal` and `CollabDynamicModal`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `collabOverlaysStore`, DOM, and mocks in `afterEach`.
 */
describe('Collab Workstream Modals (WorkstreamScratchpadModal & CollabDynamicModal)', () => {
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
  });

  it('opens WorkstreamScratchpadModal, syncs Visual <-> Code modes, handles Tab indentation, and saves cleanly', async () => {
    const onAttachRichText = vi.fn();
    const onSave = vi.fn(async () => {});
    const sanitizeHtml = vi.fn((raw: string) => raw);

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScratchpadModal({
        topicName: 'API V2',
        initialHtml: '<p>Initial note</p>',
        sanitizeHtml,
        onAttachRichText,
        onSave,
      });
    });

    const modal = document.getElementById('modal-edit-scratchpad');
    expect(modal).not.toBeNull();
    expect(onAttachRichText).toHaveBeenCalledTimes(1);

    const visualEditor = document.getElementById('scratchpad-modal-editor') as HTMLElement;
    expect(visualEditor.innerHTML).toBe('<p>Initial note</p>');
    visualEditor.innerHTML = '<p>Edited visually</p>';

    // Switch to Code mode
    const codeBtn = document.getElementById('btn-scratchpad-mode-code') as HTMLButtonElement;
    expect(codeBtn.getAttribute('title')).toBe('Switch between visual and HTML source editing modes');
    expect(codeBtn.getAttribute('title')).not.toBe(codeBtn.textContent);
    fireEvent.click(codeBtn);

    const textarea = document.getElementById('scratchpad-modal-content') as HTMLTextAreaElement;
    expect(textarea.name).toBe('scratchpad-modal-content');
    expect(textarea.value).toBe('<p>Edited visually</p>');

    // Tab inserts 2 spaces at caret position 0
    textarea.selectionStart = 0;
    textarea.selectionEnd = 0;
    fireEvent.keyDown(textarea, { key: 'Tab' });
    expect(textarea.value).toBe('  <p>Edited visually</p>');
    expect(textarea.selectionStart).toBe(2);

    // Edit code and switch back to Visual
    fireEvent.change(textarea, { target: { value: '<p>Updated code</p>' } });
    fireEvent.click(document.getElementById('btn-scratchpad-mode-visual') as HTMLButtonElement);
    expect(visualEditor.innerHTML).toBe('<p>Updated code</p>');

    const saveBtn = document.getElementById('btn-scratchpad-save') as HTMLButtonElement;
    expect(saveBtn.getAttribute('title')).toBe('Save changes to agent scratchpad memory');
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    expect(onSave).toHaveBeenCalledWith('<p>Updated code</p>');
    expect(document.getElementById('modal-edit-scratchpad')).toBeNull();

    // Open again and verify Escape closes without saving
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScratchpadModal({
        topicName: 'API V2',
        initialHtml: '',
        sanitizeHtml,
        onSave,
      });
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(document.getElementById('modal-edit-scratchpad')).toBeNull();
  });

  it('mounts CollabDynamicModal synchronously, runs onCleanup once, and respects matching modal ID', () => {
    const onCleanup = vi.fn();
    render(<CollabOverlaysHost />);

    let returnedOverlay: unknown = null;
    act(() => {
      returnedOverlay =
        window.__secretaryCollabOverlaysBridge?.openDynamicModal({
          id: 'modal-assign-tag',
          innerHtml: '<div class="modal-card"><span id="tag-test-marker">Ready</span></div>',
          onCleanup,
        }) ?? null;
    });

    const overlay = returnedOverlay as HTMLElement | null;
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute('data-react-collab-dynamic-modal')).toBe('true');
    expect(overlay?.querySelector('#tag-test-marker')?.textContent).toBe('Ready');

    // Mismatched closeDynamicModal id must not close it
    act(() => {
      window.__secretaryCollabOverlaysBridge?.closeDynamicModal('other-modal');
    });
    expect(document.getElementById('modal-assign-tag')).not.toBeNull();
    expect(onCleanup).not.toHaveBeenCalled();

    // Escape closes and triggers onCleanup exactly once
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('modal-assign-tag')).toBeNull();
    expect(onCleanup).toHaveBeenCalledTimes(1);

    // Backdrop click also dismisses & cleans up
    const onCleanup2 = vi.fn();
    let returnedOverlay2: unknown = null;
    act(() => {
      returnedOverlay2 =
        window.__secretaryCollabOverlaysBridge?.openDynamicModal({
          id: 'modal-create-workstream',
          innerHtml: '<div class="modal-card">Create</div>',
          onCleanup: onCleanup2,
        }) ?? null;
    });
    fireEvent.click(returnedOverlay2 as HTMLElement);
    expect(document.getElementById('modal-create-workstream')).toBeNull();
    expect(onCleanup2).toHaveBeenCalledTimes(1);
  });
});
