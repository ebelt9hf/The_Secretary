import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { SystemDialogHost } from '../../src/components/SystemDialogHost';
import { resetDialogStore } from '../../src/store/dialogStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `SystemDialogHost` registers `window.__secretaryDialogBridge` on mount and cleans it up on
 *      unmount, renders active confirm/prompt/alert dialogs with `role="dialog"` and `aria-modal`,
 *      handles OK/Cancel/Save, Escape/Enter, backdrop click, `isDanger`, custom labels/tooltips,
 *      `zIndex`, and processes back-to-back dialog requests in a FIFO queue.
 * 2. Regression Target:
 *    - Fails if bridge registration/cleanup breaks, promises resolve with wrong values (`true`/`false`/
 *      `string`/`null`/`void`), keyboard shortcuts fail or double-settle a queued dialog, `isDanger`
 *      loses `btn-danger`, or back-to-back dialogs drop the second request.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated unit suite for `SystemDialogHost` and `dialogStore`; legacy `app-*.test.js`
 *      files mock `showConfirmDialog`/`showPromptDialog` rather than exercising the React dialog host.
 * 4. Production Code Footprint:
 *    - Uses production `resetDialogStore()` in `beforeEach`/`afterEach`; zero test-only branches
 *      in `SystemDialogHost` or `dialogStore`.
 */

describe('SystemDialogHost & dialogStore', () => {
  beforeEach(() => {
    resetDialogStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetDialogStore();
    vi.restoreAllMocks();
    delete window.t;
  });

  it('registers __secretaryDialogBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<SystemDialogHost />);
    expect(window.__secretaryDialogBridge).toBeDefined();
    expect(typeof window.__secretaryDialogBridge?.showConfirm).toBe('function');
    expect(typeof window.__secretaryDialogBridge?.showPrompt).toBe('function');
    expect(typeof window.__secretaryDialogBridge?.showAlert).toBe('function');
    expect(typeof window.__secretaryDialogBridge?.showUnsavedChanges).toBe('function');

    unmount();
    expect(window.__secretaryDialogBridge).toBeUndefined();
  });

  it('offers choices, resolves with the chosen value, and with null when cancelled', async () => {
    const { container, getByText, queryByText } = render(<SystemDialogHost />);
    const choices = [
      { value: 'keep', label: 'Keep', description: 'Stays here' },
      { value: 'delete', label: 'Delete', isDanger: true },
    ];
    const open = () => {
      let result!: Promise<string | null>;
      act(() => {
        result = window.__secretaryDialogBridge!.showChoice('What now?', choices, { title: 'Deleted', cancelLabel: 'Later' });
      });
      return result;
    };
    let result = open();
    expect(getByText('Deleted')).toBeTruthy();
    expect(getByText('Stays here')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain('Keep');
    expect(queryByText('OK')).toBeNull();
    fireEvent.click(getByText('Delete'));
    expect(await result).toBe('delete');

    result = open();
    fireEvent.click(getByText('Later'));
    expect(await result).toBeNull();

    result = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(await result).toBeNull();
    expect(container.querySelector('.dialog-box')).toBeNull();
  });

  it('resolves confirm dialog true/false via buttons, Escape, Enter, backdrop, and applies isDanger + custom labels', async () => {
    const { container } = render(<SystemDialogHost />);
    const bridge = window.__secretaryDialogBridge!;

    // 1. OK button + isDanger + custom labels/tooltips
    let p!: Promise<boolean>;
    act(() => {
      p = bridge.showConfirm('Delete item?', {
        isDanger: true,
        confirmLabel: 'Remove',
        confirmTooltip: 'Remove permanently',
        cancelLabel: 'Keep',
        cancelTooltip: 'Keep item',
      });
    });

    const overlay = container.querySelector('.dialog-overlay[data-react-dialog="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(container.querySelector('.dialog-box')?.getAttribute('role')).toBe('dialog');
    expect(container.querySelector('.dialog-box')?.getAttribute('aria-modal')).toBe('true');
    expect(container.querySelector('.dialog-message')?.textContent).toBe('Delete item?');

    const cancelBtn = container.querySelector('.dialog-actions button:first-child') as HTMLButtonElement;
    const confirmBtn = container.querySelector('.dialog-actions button:last-child') as HTMLButtonElement;
    expect(cancelBtn.textContent).toBe('Keep');
    expect(cancelBtn.title).toBe('Keep item');
    expect(confirmBtn.textContent).toBe('Remove');
    expect(confirmBtn.title).toBe('Remove permanently');
    expect(confirmBtn.className).toBe('btn btn-danger');
    expect(document.activeElement).toBe(confirmBtn);

    await act(async () => {
      fireEvent.click(confirmBtn);
    });
    expect(await p).toBe(true);
    expect(container.querySelector('.dialog-overlay')).toBeNull();

    // 2. Cancel button -> false
    act(() => {
      p = bridge.showConfirm('Proceed?');
    });
    const okBtn = container.querySelector('.dialog-actions .btn-save') as HTMLButtonElement;
    expect(okBtn).not.toBeNull();
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-actions button:first-child')!);
    });
    expect(await p).toBe(false);

    // 3. Escape -> false
    act(() => {
      p = bridge.showConfirm('Escape test');
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(await p).toBe(false);

    // 4. Enter -> true
    act(() => {
      p = bridge.showConfirm('Enter test');
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Enter' });
    });
    expect(await p).toBe(true);

    // 5. Backdrop click -> false
    act(() => {
      p = bridge.showConfirm('Backdrop test');
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-overlay')!);
    });
    expect(await p).toBe(false);
  });

  it('handles prompt dialog default value, edited Save/Enter, and Cancel/Escape/backdrop -> null', async () => {
    const { container } = render(<SystemDialogHost />);
    const bridge = window.__secretaryDialogBridge!;

    // 1. Default value + edit + Save click
    let p!: Promise<string | null>;
    act(() => {
      p = bridge.showPrompt('Enter URL', 'https://old.example');
    });
    const input = container.querySelector('input.dialog-input') as HTMLInputElement;
    expect(input.value).toBe('https://old.example');
    expect(document.activeElement).toBe(input);

    await act(async () => {
      fireEvent.change(input, { target: { value: 'https://new.example' } });
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-actions .btn-save')!);
    });
    expect(await p).toBe('https://new.example');

    // 2. Enter returns edited value
    act(() => {
      p = bridge.showPrompt('Rename', 'Draft');
    });
    const input2 = container.querySelector('input.dialog-input') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input2, { target: { value: 'Final' } });
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Enter' });
    });
    expect(await p).toBe('Final');

    // 3. Cancel -> null
    act(() => {
      p = bridge.showPrompt('Cancelled', 'abc');
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-actions button:first-child')!);
    });
    expect(await p).toBeNull();

    // 4. Escape -> null
    act(() => {
      p = bridge.showPrompt('Escaped', 'abc');
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(await p).toBeNull();

    // 5. Backdrop -> null
    act(() => {
      p = bridge.showPrompt('Backdrop', 'abc');
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-overlay')!);
    });
    expect(await p).toBeNull();
  });

  it('handles alert dialog with zIndex and settles on OK, Escape, Enter, and backdrop', async () => {
    const { container } = render(<SystemDialogHost />);
    const bridge = window.__secretaryDialogBridge!;

    let p!: Promise<void>;
    act(() => {
      p = bridge.showAlert('Saved!', { zIndex: 12000, okLabel: 'Got it' });
    });
    const overlay = container.querySelector('.dialog-overlay') as HTMLElement;
    expect(overlay.style.zIndex).toBe('12000');
    expect(container.querySelectorAll('.dialog-actions button').length).toBe(1);
    const okBtn = container.querySelector('.dialog-actions button') as HTMLButtonElement;
    expect(okBtn.textContent).toBe('Got it');
    expect(document.activeElement).toBe(okBtn);

    await act(async () => {
      fireEvent.click(okBtn);
    });
    await expect(p).resolves.toBeUndefined();

    act(() => {
      p = bridge.showAlert('Esc alert');
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await expect(p).resolves.toBeUndefined();

    act(() => {
      p = bridge.showAlert('Enter alert');
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Enter' });
    });
    await expect(p).resolves.toBeUndefined();

    act(() => {
      p = bridge.showAlert('Backdrop alert');
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-overlay')!);
    });
    await expect(p).resolves.toBeUndefined();
  });

  it('queues concurrent dialogs in FIFO order without dropping subsequent requests', async () => {
    const { container } = render(<SystemDialogHost />);
    const bridge = window.__secretaryDialogBridge!;

    let p1!: Promise<boolean>;
    let p2!: Promise<string | null>;
    act(() => {
      p1 = bridge.showConfirm('First dialog');
      p2 = bridge.showPrompt('Second dialog', 'seed');
    });

    expect(container.querySelector('.dialog-message')?.textContent).toBe('First dialog');

    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-actions .btn-save')!);
    });
    expect(await p1).toBe(true);

    // Second dialog automatically appears next
    expect(container.querySelector('.dialog-message')?.textContent).toBe('Second dialog');
    expect((container.querySelector('input.dialog-input') as HTMLInputElement).value).toBe('seed');

    await act(async () => {
      fireEvent.keyDown(document, { key: 'Enter' });
    });
    expect(await p2).toBe('seed');
    expect(container.querySelector('.dialog-overlay')).toBeNull();
  });

  it('handles unsavedChanges dialog via Keep/Discard/Save buttons, Escape, Enter, backdrop, and custom labels', async () => {
    const { container } = render(<SystemDialogHost />);
    const bridge = window.__secretaryDialogBridge!;

    // 1. Custom labels & Discard button
    let p!: Promise<'cancel' | 'discard' | 'save'>;
    act(() => {
      p = bridge.showUnsavedChanges({
        message: 'Unsaved note edits',
        cancelLabel: 'Keep editing',
        discardLabel: 'Throw away',
        saveLabel: 'Save changes',
      });
    });

    expect(container.querySelector('.dialog-message')?.textContent).toBe('Unsaved note edits');
    const buttons = container.querySelectorAll('.dialog-actions button');
    expect(buttons.length).toBe(3);
    expect(buttons[0].textContent).toBe('Keep editing');
    expect(buttons[1].textContent).toBe('Throw away');
    expect((buttons[1] as HTMLElement).className).toBe('btn btn-danger');
    expect(buttons[2].textContent).toBe('Save changes');
    expect(document.activeElement).toBe(buttons[2]);

    await act(async () => {
      fireEvent.click(buttons[1]);
    });
    expect(await p).toBe('discard');

    // 2. Keep button -> cancel
    act(() => {
      p = bridge.showUnsavedChanges();
    });
    expect(container.querySelector('.dialog-message')?.textContent).toBe(
      'You have unsaved changes. Close this dialog?',
    );
    await act(async () => {
      fireEvent.click(container.querySelectorAll('.dialog-actions button')[0]);
    });
    expect(await p).toBe('cancel');

    // 3. Save button -> save
    act(() => {
      p = bridge.showUnsavedChanges();
    });
    await act(async () => {
      fireEvent.click(container.querySelectorAll('.dialog-actions button')[2]);
    });
    expect(await p).toBe('save');

    // 4. Escape -> cancel
    act(() => {
      p = bridge.showUnsavedChanges();
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(await p).toBe('cancel');

    // 5. Enter -> save
    act(() => {
      p = bridge.showUnsavedChanges();
    });
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Enter' });
    });
    expect(await p).toBe('save');

    // 6. Backdrop -> cancel
    act(() => {
      p = bridge.showUnsavedChanges();
    });
    await act(async () => {
      fireEvent.click(container.querySelector('.dialog-overlay')!);
    });
    expect(await p).toBe('cancel');
  });
});
