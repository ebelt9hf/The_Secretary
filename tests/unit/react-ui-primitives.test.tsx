import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import {
  composeRefs,
  initActiveClass,
  initClassOnce,
  initCollapsedClass,
  initCollapsedMetaButton,
  initContentEditableFalse,
  initContentEditableTrue,
  initDisabled,
  initFlexColDisplay,
  initHiddenDisplay,
  initReadOnly,
  initSelectedCard,
  initTextOnce,
  initZeroWidth,
} from '../../src/components/ui/imperativeRefs';
import { CloseIcon, EyeIcon, LockIcon } from '../../src/components/ui/Icons';
import {
  ModalAlertBanner,
  ModalCloseButton,
  ModalHeader,
  PasswordField,
} from '../../src/components/ui/ModalPrimitives';
import { FormatToolbar } from '../../src/components/ui/FormatToolbar';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Shared one-time callback refs (`imperativeRefs.ts`) apply initial DOM state exactly once and
 *      preserve subsequent imperative DOM mutations across React re-renders.
 *    - `ModalHeader`, `ModalCloseButton`, `PasswordField`, and `ModalAlertBanner` render accessible
 *      structure (leading `id`/`name`, localized tooltips, password visibility toggle delegation).
 *    - `FormatToolbar` renders all 19 formatting actions, invokes `onFormat` with the expected command
 *      token, and prevents mousedown focus loss on buttons.
 * 2. Regression Target:
 *    - Fails if callback refs overwrite mutated runtime DOM state on re-render, if `PasswordField`
 *      drops `name`/`id` or `togglePassVisibility`, or if `FormatToolbar` changes command tokens.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests shared UI primitive contracts directly; complementary to modal integration tests.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; spies on `window.togglePassVisibility` and restores in `afterEach`.
 */
describe('Shared React UI Primitives (imperativeRefs, Icons, ModalPrimitives, FormatToolbar)', () => {
  const originalT = window.t;

  beforeEach(() => {
    document.body.innerHTML = '';
    window.t = (_k: string, vars?: string | Record<string, string | number>) =>
      typeof vars === 'string' ? vars : _k;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.togglePassVisibility;
    window.t = originalT;
  });

  it('applies imperativeRefs once and preserves subsequent imperative DOM mutations across re-renders', () => {
    const textRef = initTextOnce('Initial');
    const activeRef = initActiveClass('tab-btn');
    const classRef = initClassOnce('custom-pill');

    function Probe({ tick }: { tick: number }) {
      return (
        <div data-tick={tick}>
          <div id="p-hidden" ref={initHiddenDisplay} />
          <div id="p-flexcol" ref={initFlexColDisplay} />
          <input id="p-ro" name="p-ro" ref={initReadOnly} />
          <button id="p-dis" type="button" ref={initDisabled}>Disabled</button>
          <div id="p-cetrue" ref={initContentEditableTrue} />
          <div id="p-cefalse" ref={composeRefs(initHiddenDisplay, initContentEditableFalse)} />
          <div id="p-width" ref={initZeroWidth} />
          <div id="p-sel" ref={initSelectedCard} />
          <div id="p-meta" ref={initCollapsedClass} />
          <button id="p-metabtn" type="button" ref={initCollapsedMetaButton}>Meta</button>
          <span id="p-text" ref={textRef} />
          <button id="p-active" type="button" ref={activeRef}>Tab</button>
          <span id="p-class" ref={classRef} />
        </div>
      );
    }

    const { rerender } = render(<Probe tick={1} />);

    const hidden = document.getElementById('p-hidden')!;
    const flexcol = document.getElementById('p-flexcol')!;
    const ro = document.getElementById('p-ro') as HTMLInputElement;
    const dis = document.getElementById('p-dis') as HTMLButtonElement;
    const cetrue = document.getElementById('p-cetrue')!;
    const cefalse = document.getElementById('p-cefalse')!;
    const widthEl = document.getElementById('p-width')!;
    const sel = document.getElementById('p-sel')!;
    const meta = document.getElementById('p-meta')!;
    const metaBtn = document.getElementById('p-metabtn')!;
    const textEl = document.getElementById('p-text')!;
    const activeEl = document.getElementById('p-active')!;
    const classEl = document.getElementById('p-class')!;

    expect(hidden.style.display).toBe('none');
    expect(flexcol.style.display).toBe('flex');
    expect(flexcol.style.flexDirection).toBe('column');
    expect(ro.readOnly).toBe(true);
    expect(dis.disabled).toBe(true);
    expect(cetrue.contentEditable).toBe('true');
    expect(cefalse.style.display).toBe('none');
    expect(cefalse.contentEditable).toBe('false');
    expect(widthEl.style.width).toBe('0%');
    expect(sel.classList.contains('selected')).toBe(true);
    expect(meta.classList.contains('collapsed')).toBe(true);
    expect(metaBtn.getAttribute('aria-expanded')).toBe('false');
    expect(textEl.textContent).toBe('Initial');
    expect(activeEl.className).toBe('tab-btn active');
    expect(classEl.className).toBe('custom-pill');

    // Simulate imperative legacy mutations
    hidden.style.display = 'block';
    ro.readOnly = false;
    dis.disabled = false;
    cetrue.contentEditable = 'false';
    widthEl.style.width = '75%';
    textEl.textContent = 'Mutated';
    activeEl.className = 'tab-btn';

    rerender(<Probe tick={2} />);

    expect(hidden.style.display).toBe('block');
    expect(ro.readOnly).toBe(false);
    expect(dis.disabled).toBe(false);
    expect(cetrue.contentEditable).toBe('false');
    expect(widthEl.style.width).toBe('75%');
    expect(textEl.textContent).toBe('Mutated');
    expect(activeEl.className).toBe('tab-btn');
  });

  it('renders Icons and ModalPrimitives and wires PasswordField toggle + ModalCloseButton', () => {
    const onClose = vi.fn();
    const toggleSpy = vi.fn();
    window.togglePassVisibility = toggleSpy;

    const { container } = render(
      <div>
        <ModalHeader
          icon={<LockIcon size={16} />}
          iconVariant="danger"
          title="Vault Security"
          titleId="hdr-title"
          subtitle="Encrypted vault"
          onClose={onClose}
          closeId="hdr-close"
        />
        <ModalAlertBanner variant="warn" icon={<EyeIcon size={14} />}>
          Keep key safe
        </ModalAlertBanner>
        <PasswordField
          id="pw-field"
          name="pw-field"
          toggleButtonId="pw-toggle"
          toggleTitle="Show passphrase"
          placeholder="Passphrase"
        />
        <ModalCloseButton onClick={onClose} />
        <CloseIcon size={12} />
      </div>,
    );

    expect(document.getElementById('hdr-title')?.textContent).toBe('Vault Security');
    expect(container.querySelector('.sc-modal-icon-badge--danger')).not.toBeNull();
    expect(container.querySelector('.sc-modal-banner--warn')?.textContent).toContain('Keep key safe');

    const input = document.getElementById('pw-field') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.name).toBe('pw-field');

    fireEvent.click(document.getElementById('pw-toggle')!);
    expect(toggleSpy).toHaveBeenCalledWith('pw-field', document.getElementById('pw-toggle'));

    fireEvent.click(document.getElementById('hdr-close')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports plainIcon, iconStyle, and titleStyle on ModalHeader', () => {
    const { container } = render(
      <div>
        <ModalHeader
          icon={<LockIcon size={16} />}
          plainIcon
          title="Plain Header"
          titleStyle={{ color: 'rgb(239, 68, 68)' }}
        />
        <ModalHeader
          icon={<LockIcon size={16} />}
          iconStyle={{ width: '34px', height: '34px' }}
          title="Styled Badge"
        />
      </div>,
    );

    const titles = container.querySelectorAll<HTMLElement>('.sc-modal-title-row');
    expect(titles[0].style.color).toBe('rgb(239, 68, 68)');
    expect(titles[0].querySelector('.sc-modal-icon-badge')).toBeNull();
    expect(titles[0].querySelector('svg')).not.toBeNull();

    const badge = titles[1].querySelector<HTMLElement>('.sc-modal-icon-badge')!;
    expect(badge).not.toBeNull();
    expect(badge.style.width).toBe('34px');
    expect(badge.style.height).toBe('34px');
  });

  it('renders all 19 FormatToolbar controls, delegates commands, and prevents mousedown blur', () => {
    const onFormat = vi.fn();
    const { container } = render(<FormatToolbar id="test-toolbar" editorId="test-editor" onFormat={onFormat} />);

    const buttons = container.querySelectorAll('#test-toolbar button.fmt-btn');
    expect(buttons.length).toBe(19);

    fireEvent.click(container.querySelector('#test-toolbar .fmt-h1')!);
    fireEvent.click(container.querySelector('#test-toolbar .fmt-bold')!);
    fireEvent.click(container.querySelector('#test-toolbar .fmt-clear')!);
    fireEvent.click(container.querySelector('#test-toolbar .fmt-math')!);

    expect(onFormat).toHaveBeenNthCalledWith(1, 'h1set');
    expect(onFormat).toHaveBeenNthCalledWith(2, 'bold');
    expect(onFormat).toHaveBeenNthCalledWith(3, 'clear');
    expect(onFormat).toHaveBeenNthCalledWith(4, 'math');

    const boldBtn = container.querySelector('#test-toolbar .fmt-bold')!;
    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    boldBtn.dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(true);
  });

  it('shows the active formats of its own editor in the FormatToolbar', () => {
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/app-overlay.js']);
    const { container } = render(
      <>
        <FormatToolbar id="test-toolbar" editorId="test-editor" onFormat={() => {}} />
        <div id="test-editor" dangerouslySetInnerHTML={{ __html: '<p><strong>bold</strong> plain</p>' }} />
        <p id="other"><b>elsewhere</b></p>
      </>,
    );
    const select = (node: Node) => act(() => {
      window.getSelection()!.selectAllChildren(node);
      document.dispatchEvent(new Event('selectionchange'));
    });
    const active = () => [...container.querySelectorAll('#test-toolbar .on')].map((button) => button.className);
    select(container.querySelector('strong')!);
    expect(active()).toEqual(['fmt-btn fmt-bold on']);
    select(container.querySelector('#other b')!);
    expect(active()).toEqual([]);
  });
});
