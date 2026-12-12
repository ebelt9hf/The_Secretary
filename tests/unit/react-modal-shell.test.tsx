import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, renderHook } from '@testing-library/react';
import { useOverlayLifecycle } from '../../src/hooks/useOverlayLifecycle';
import { Modal, ModalBody, ModalFooter } from '../../src/components/ui/Modal';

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
  return el;
}

describe('useOverlayLifecycle', () => {
  let host: HTMLElement;

  beforeEach(() => {
    host = addHost('test-overlay');
  });

  afterEach(() => {
    cleanup();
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
  let host: HTMLElement;

  beforeEach(() => {
    host = addHost('shell-overlay');
    host.innerHTML = '<p id="placeholder">static</p>';
  });

  afterEach(() => {
    cleanup();
    host.remove();
  });

  it('portals a .modal panel into the host, clearing static placeholder content', () => {
    render(
      <Modal slotId="shell-overlay" dataAttrs={{ 'data-react-modal': 'true' }}>
        <span id="inner">hello</span>
      </Modal>,
    );
    expect(host.querySelector('#placeholder')).toBeNull();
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
    expect(host.classList.contains('active')).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not touch the host overlay when isOpen is omitted', () => {
    render(<Modal slotId="shell-overlay">x</Modal>);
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
    expect((host.querySelector('.sc-modal-body') as HTMLElement).className).toBe('sc-modal-body b');
    const footers = host.querySelectorAll('.modal-actions');
    expect((footers[0] as HTMLElement).className).toBe('modal-actions sc-modal-actions-end');
    expect((footers[1] as HTMLElement).className).toBe('modal-actions');
  });
});
