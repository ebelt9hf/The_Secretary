import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { OverlayBackdrop, OverlayCloseButton, OverlayIconButton, OverlayPanel } from '../../src/components/ui/OverlayPrimitives';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `OverlayPanel` renders `.overlay-panel`, merges className/data attributes,
 *      and stops click propagation to the host backdrop. `OverlayCloseButton` and
 *      `OverlayIconButton` render the shared button classes, tooltips and click handlers.
 * 2. Regression Target:
 *    - Fails if clicks bubble out of the panel, variant classes or data attributes change,
 *      or the close/icon buttons lose their tooltip or handler.
 * 3. Coverage Overlap:
 *    - Concrete overlays are covered by react-todo-edit-overlay / E2E; this isolates the shared primitives.
 * 4. Production Footprint:
 *    - No test-only code.
 */
describe('OverlayPrimitives', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders .overlay-panel with merged class and data attributes', () => {
    const { container } = render(
      <OverlayPanel className="extra" dataAttrs={{ 'data-x': '1' }}>
        <span id="in">in</span>
      </OverlayPanel>,
    );
    const panel = container.querySelector('.overlay-panel') as HTMLElement;
    expect(panel.className).toBe('overlay-panel extra');
    expect(panel.getAttribute('data-x')).toBe('1');
    expect(panel.querySelector('#in')).not.toBeNull();
  });

  it('renders inline without a slotId and does not let clicks bubble to ancestors', () => {
    const onParentClick = vi.fn();
    const { container } = render(
      <div onClick={onParentClick}>
        <OverlayPanel>
          <button id="b">b</button>
        </OverlayPanel>
      </div>,
    );
    expect((container.querySelector('.overlay-panel') as HTMLElement).className).toBe('overlay-panel');
    fireEvent.click(container.querySelector('#b') as HTMLElement);
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('OverlayCloseButton exposes tooltip and i18n title and calls onClick', () => {
    const onClick = vi.fn();
    const { container } = render(<OverlayCloseButton onClick={onClick} title="Close it" i18nTitle="k.close" />);
    const btn = container.querySelector('button.overlay-close-btn') as HTMLButtonElement;
    expect(btn.title).toBe('Close it');
    expect(btn.getAttribute('data-i18n-title')).toBe('k.close');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('OverlayIconButton applies variant classes, id, title and click handler', () => {
    const onClick = vi.fn();
    const { container } = render(
      <>
        <OverlayIconButton id="a" title="A" onClick={onClick}>
          x
        </OverlayIconButton>
        <OverlayIconButton id="d" title="D" variant="danger" onClick={onClick}>
          x
        </OverlayIconButton>
        <OverlayIconButton id="c" title="C" variant="close" onClick={onClick}>
          x
        </OverlayIconButton>
      </>,
    );
    expect((container.querySelector('#a') as HTMLElement).className).toBe('topbar-icon-btn overlay-icon-btn');
    expect((container.querySelector('#d') as HTMLElement).className).toBe(
      'topbar-icon-btn overlay-icon-btn overlay-icon-btn--danger',
    );
    expect((container.querySelector('#c') as HTMLElement).className).toBe(
      'topbar-icon-btn overlay-icon-btn overlay-icon-btn--close',
    );
    expect((container.querySelector('#d') as HTMLButtonElement).title).toBe('D');
    fireEvent.click(container.querySelector('#d') as HTMLElement);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('OverlayBackdrop portals to document.body, preserves imperative classes across re-renders, and blocks drag-out clicks', () => {
    const onBackdropClick = vi.fn();
    const { rerender } = render(
      <OverlayBackdrop
        id="test-backdrop"
        initialClassName="base-backdrop"
        initialStyle={{ display: 'none', zIndex: '1001' }}
        ariaLabelledBy="test-title"
        onBackdropClick={onBackdropClick}
      >
        <OverlayPanel>
          <span id="test-title">Title</span>
        </OverlayPanel>
      </OverlayBackdrop>,
    );

    const backdrop = document.getElementById('test-backdrop') as HTMLDivElement;
    expect(backdrop.parentElement).toBe(document.body);
    expect(backdrop.className).toBe('base-backdrop');
    expect(backdrop.style.display).toBe('none');
    expect(backdrop.style.zIndex).toBe('1001');
    expect(backdrop.getAttribute('role')).toBe('dialog');
    expect(backdrop.getAttribute('aria-modal')).toBe('true');
    expect(backdrop.getAttribute('aria-labelledby')).toBe('test-title');

    backdrop.classList.add('active');
    backdrop.style.display = 'flex';
    rerender(
      <OverlayBackdrop
        id="test-backdrop"
        initialClassName="base-backdrop"
        initialStyle={{ display: 'none', zIndex: '1001' }}
        ariaLabelledBy="test-title"
        onBackdropClick={onBackdropClick}
      >
        <OverlayPanel>
          <span id="test-title">Updated</span>
        </OverlayPanel>
      </OverlayBackdrop>,
    );
    expect(backdrop.classList.contains('active')).toBe(true);
    expect(backdrop.style.display).toBe('flex');

    fireEvent.mouseDown(backdrop.querySelector('.overlay-panel')!);
    fireEvent.click(backdrop);
    expect(onBackdropClick).not.toHaveBeenCalled();

    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onBackdropClick).toHaveBeenCalledTimes(1);
  });
});
