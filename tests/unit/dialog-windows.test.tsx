import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogHost, DialogWindowButton } from '../../src/components/ui/DialogHost';
import { Modal } from '../../src/components/ui/Modal';
import { ModalHeader } from '../../src/components/ui/ModalPrimitives';
import { canOpenDialogWindows, closeDialogWindow, getActiveWindow, hasDialogWindow } from '../../src/services/dialogWindows';
import { useEscapeToClose } from '../../src/hooks/useEscapeToClose';

/** Real windows are tested in tests/e2e/dialog-windows.spec.js. */
function fakeWindow() {
  const doc = document.implementation.createHTMLDocument('');
  const win = Object.assign(new EventTarget(), {
    document: doc, closed: false, outerWidth: 800, outerHeight: 600, screen: { availWidth: 1400, availHeight: 900 },
    focus: vi.fn(), resizeTo: vi.fn(),
    close() { win.closed = true; },
  });
  return win;
}

function Dialog({ onClose }: { onClose: () => void }) {
  useEscapeToClose(onClose);
  return <div id="dialog"><div><h2>My dialog</h2><input id="field" /><DialogWindowButton /></div></div>;
}

describe('Dialogs in their own window', () => {
  let win: ReturnType<typeof fakeWindow>;
  beforeEach(() => {
    win = fakeWindow();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.spyOn(window, 'open').mockImplementation(() => win as unknown as Window);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });
  const button = () => document.querySelector<HTMLButtonElement>('.dialog-window-btn');

  it('moves the same fields to the window and removes the window with the dialog', () => {
    const view = render(<DialogHost id="a"><Dialog onClose={() => {}} /></DialogHost>);
    const field = document.getElementById('field') as HTMLInputElement;
    field.value = 'typed';
    fireEvent.click(button()!);

    expect(document.getElementById('field')).toBeNull();
    expect(win.document.getElementById('field')).toBe(field);
    expect(field.value).toBe('typed');
    expect(win.document.title).toBe('My dialog');
    expect(win.document.querySelector('.dialog-window-btn')).toBeNull();
    expect(getActiveWindow()).toBe(win);

    view.unmount();
    expect(win.closed).toBe(true);
    expect(hasDialogWindow('a')).toBe(false);
    expect(getActiveWindow()).toBe(window);
  });

  it('comes back and closes like with Escape when the window is closed', () => {
    const onClose = vi.fn();
    render(<DialogHost id="a"><Dialog onClose={onClose} /></DialogHost>);
    fireEvent.click(button()!);
    win.closed = true;
    act(() => { win.dispatchEvent(new Event('pagehide')); });
    expect(document.getElementById('field')).not.toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves Escape in the main window to the main window', () => {
    const onClose = vi.fn();
    render(<DialogHost id="a"><Dialog onClose={onClose} /></DialogHost>);
    fireEvent.click(button()!);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    act(() => { win.document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reports whether the dialog stayed open, so that another one does not replace it', async () => {
    render(<DialogHost id="a"><Dialog onClose={() => {}} /></DialogHost>);
    expect(await closeDialogWindow('a')).toBe(true); // it has no window
    fireEvent.click(button()!);
    expect(await closeDialogWindow('a')).toBe(false);
  });

  it('keeps the dialog in place if the browser blocks the window', () => {
    vi.mocked(window.open).mockReturnValue(null);
    render(<DialogHost id="a"><Dialog onClose={() => {}} /></DialogHost>);
    fireEvent.click(button()!);
    expect(document.getElementById('field')).not.toBeNull();
    expect(button()).not.toBeNull();
  });

  it('offers the button only where it is asked for and possible', () => {
    const modal = (kind?: 'header') => <Modal slotId="m" isOpen windowButton={kind}><ModalHeader title="T" /></Modal>;
    const view = render(modal());
    expect(button()).toBeNull();
    view.rerender(modal('header'));
    expect(button()).not.toBeNull();
    view.unmount();

    vi.stubGlobal('matchMedia', () => ({ matches: false })); // a phone or tablet
    expect(canOpenDialogWindows()).toBe(false);
    render(modal('header'));
    expect(button()).toBeNull();
    expect(document.getElementById('m')?.parentElement).toBe(document.body);
  });
});
