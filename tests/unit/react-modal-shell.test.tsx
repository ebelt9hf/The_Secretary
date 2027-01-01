import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, renderHook } from '@testing-library/react';
import { useOverlayLifecycle } from '../../src/hooks/useOverlayLifecycle';
import { act } from '@testing-library/react';
import { Modal, ModalBody, ModalFooter } from '../../src/components/ui/Modal';
import { registerModalElement, resetModalStore } from '../../src/store/modalStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `useOverlayLifecycle` opens/closes a static host overlay (display, `active`, `closing`),
 *      closes on backdrop click (not on inner clicks) and Escape only while open, and is inert when
 *      `isOpen` is undefined. `Modal`/`ModalBody`/`ModalFooter` render the shared shell structure.
 * 2. Regression Target:
 *    - Fails if the host classes/display are not toggled, if listeners leak after close/unmount,
 *      if inner clicks close the modal, or if legacy-driven modals get their overlay reset.
 * 3. Coverage Overlap:
 *    - Replaces three previously duplicated, untested effects; no other test covers the hook directly.
 * 4. Production Footprint:
 *    - No test-only code; uses real DOM host elements and vi.fn callbacks.
 */

function addHost(id: string): HTMLElement {
  const el = document.createElement('div');
  el.id = id;
  el.className = 'modal-overlay';
  document.body.appendChild(el);
  registerModalElement(id, el);
  return el;
}

describe('useOverlayLifecycle', () => {
  let host: HTMLElement;

  beforeEach(() => {
    resetModalStore();
    host = addHost('test-overlay');
  });

  afterEach(() => {
    cleanup();
    resetModalStore();
    host.remove();
    vi.restoreAllMocks();
  });

  it('sets display flex and the active class when opened, removing closing', () => {
    host.classList.add('closing');
    renderHook(() => useOverlayLifecycle('test-overlay', true, vi.fn()));
    expect(host.style.display).toBe('flex');
    expect(host.classList.contains('active')).toBe(true);
    expect(host.classList.contains('closing')).toBe(false);
  });

  it('removes active/closing and resets display when closed', () => {
    host.style.display = 'flex';
    host.classList.add('active', 'closing');
    renderHook(() => useOverlayLifecycle('test-overlay', false, vi.fn()));
    expect(host.style.display).toBe('');
    expect(host.classList.contains('active')).toBe(false);
    expect(host.classList.contains('closing')).toBe(false);
  });

  it('leaves the host untouched when isOpen is undefined (legacy-driven)', () => {
    host.style.display = 'flex';
    host.classList.add('active');
    const onClose = vi.fn();
    renderHook(() => useOverlayLifecycle('test-overlay', undefined, onClose));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(host.style.display).toBe('flex');
    expect(host.classList.contains('active')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onClose when the backdrop itself is clicked but not when a child is clicked', () => {
    const child = document.createElement('div');
    host.appendChild(child);
    const onClose = vi.fn();
    renderHook(() => useOverlayLifecycle('test-overlay', true, onClose));
    fireEvent.click(child);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(host);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape only while open', () => {
    const onClose = vi.fn();
    const { rerender } = renderHook(({ open }) => useOverlayLifecycle('test-overlay', open, onClose), {
      initialProps: { open: true },
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender({ open: false });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on unmount', () => {
    const onClose = vi.fn();
    const { unmount } = renderHook(() => useOverlayLifecycle('test-overlay', true, onClose));
    unmount();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(host);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does nothing when the host element does not exist', () => {
    const onClose = vi.fn();
    expect(() => renderHook(() => useOverlayLifecycle('missing-host', true, onClose))).not.toThrow();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Modal shell', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('portals a .modal-overlay and .modal panel directly into document.body', () => {
    render(
      <Modal slotId="shell-overlay" dataAttrs={{ 'data-react-modal': 'true' }}>
        <span id="inner">hello</span>
      </Modal>,
    );
    const host = document.getElementById('shell-overlay') as HTMLElement;
    expect(host).not.toBeNull();
    expect(host.closest('body > .dialog-host')).not.toBeNull();
    expect(host.classList.contains('modal-overlay')).toBe(true);
    const panel = host.querySelector('.modal') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.getAttribute('data-react-modal')).toBe('true');
    expect(panel.querySelector('#inner')?.textContent).toBe('hello');
  });

  it('applies size preset width and lets style override it', () => {
    render(
      <Modal slotId="shell-overlay" size="lg" style={{ maxHeight: '80vh' }} className="extra" ariaLabelledBy="t">
        x
      </Modal>,
    );
    const host = document.getElementById('shell-overlay') as HTMLElement;
    const panel = host.querySelector('.modal') as HTMLElement;
    expect(panel.style.maxWidth).toBe('650px');
    expect(panel.style.width).toBe('90%');
    expect(panel.style.maxHeight).toBe('80vh');
    expect(panel.className).toBe('modal extra');
    expect(panel.getAttribute('aria-labelledby')).toBe('t');
  });

  it('drives the host overlay and closes on Escape when isOpen is provided', () => {
    const onClose = vi.fn();
    render(
      <Modal slotId="shell-overlay" isOpen onClose={onClose}>
        x
      </Modal>,
    );
    const host = document.getElementById('shell-overlay') as HTMLElement;
    expect(host.classList.contains('active')).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not touch the host overlay when isOpen is omitted', () => {
    render(<Modal slotId="shell-overlay">x</Modal>);
    const host = document.getElementById('shell-overlay') as HTMLElement;
    expect(host.classList.contains('active')).toBe(false);
    expect(host.style.display).toBe('');
  });

  it('renders ModalBody and ModalFooter with the shared classes', () => {
    render(
      <Modal slotId="shell-overlay">
        <ModalBody className="b">body</ModalBody>
        <ModalFooter alignEnd>
          <button>ok</button>
        </ModalFooter>
        <ModalFooter>
          <button>plain</button>
        </ModalFooter>
      </Modal>,
    );
    const host = document.getElementById('shell-overlay') as HTMLElement;
    expect((host.querySelector('.sc-modal-body') as HTMLElement).className).toBe('sc-modal-body b');
    const footers = host.querySelectorAll('.modal-actions');
    expect((footers[0] as HTMLElement).className).toBe('modal-actions sc-modal-actions-end');
    expect((footers[1] as HTMLElement).className).toBe('modal-actions');
  });
});

describe('Modal accessibility and focus trap', () => {
  let opener: HTMLButtonElement;

  beforeEach(() => {
    vi.useFakeTimers();
    opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    opener.remove();
    document.body.innerHTML = '';
  });

  function renderOpen(open = true) {
    return render(
      <Modal slotId="a11y-overlay" isOpen={open} onClose={vi.fn()} ariaLabelledBy="ttl">
        <h2 id="ttl">T</h2>
        <button id="first">first</button>
        <button id="mid">mid</button>
        <button id="last">last</button>
      </Modal>,
    );
  }

  it('exposes role=dialog and aria-modal=true on the panel', () => {
    renderOpen(false);
    const host = document.getElementById('a11y-overlay') as HTMLElement;
    const panel = host.querySelector('.modal') as HTMLElement;
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-modal')).toBe('true');
  });

  it('moves focus to the first focusable element when opened', () => {
    renderOpen();
    act(() => {
      vi.runAllTimers();
    });
    expect(document.activeElement?.id).toBe('first');
  });

  it('does not steal focus when an element inside the panel is already focused', () => {
    renderOpen();
    const host = document.getElementById('a11y-overlay') as HTMLElement;
    (host.querySelector('#mid') as HTMLElement).focus();
    act(() => {
      vi.runAllTimers();
    });
    expect(document.activeElement?.id).toBe('mid');
  });

  it('wraps Tab from the last element to the first and Shift+Tab from the first to the last', () => {
    renderOpen();
    act(() => {
      vi.runAllTimers();
    });
    const host = document.getElementById('a11y-overlay') as HTMLElement;
    (host.querySelector('#last') as HTMLElement).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement?.id).toBe('first');
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement?.id).toBe('last');
  });

  it('pulls focus back into the panel when Tab is pressed from outside it', () => {
    renderOpen();
    act(() => {
      vi.runAllTimers();
    });
    opener.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement?.id).toBe('first');
  });

  it('restores focus to the previously focused element when closed', () => {
    const { rerender } = renderOpen();
    act(() => {
      vi.runAllTimers();
    });
    expect(document.activeElement?.id).toBe('first');
    rerender(
      <Modal slotId="a11y-overlay" isOpen={false} onClose={vi.fn()}>
        <button id="first">first</button>
      </Modal>,
    );
    expect(document.activeElement).toBe(opener);
  });
});
