import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { OverlayCloseButton, OverlayIconButton, OverlayPanel } from '../../src/components/ui/OverlayPrimitives';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `OverlayPanel` renders `.overlay-panel` (inline or portaled into a host by id), merges className/data
 *      attributes, and stops click propagation to the host backdrop. `OverlayCloseButton` and
 *      `OverlayIconButton` render the shared button classes, tooltips and click handlers.
 * 2. Regression Target:
 *    - Fails if clicks bubble out of the panel, the portal host is not cleared/used, variant classes change,
 *      or the close/icon buttons lose their tooltip or handler.
 * 3. Coverage Overlap:
 *    - Concrete overlays are covered by react-todo-edit-overlay / E2E; this isolates the shared primitives.
 * 4. Production Footprint:
 *    - No test-only code.
 */
describe('OverlayPrimitives', () => {
  let host: HTMLElement;

  beforeEach(() => {
    host = document.createElement('div');
    host.id = 'ov-host';
    host.innerHTML = '<i id="static"></i>';
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    host.remove();
  });

  it('portals into the host clearing static content, with merged class and data attributes', () => {
    render(
      <OverlayPanel slotId="ov-host" className="extra" dataAttrs={{ 'data-x': '1' }}>
        <span id="in">in</span>
      </OverlayPanel>,
    );
    expect(host.querySelector('#static')).toBeNull();
    const panel = host.querySelector('.overlay-panel') as HTMLElement;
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
});
