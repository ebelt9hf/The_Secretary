import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ignoreCurrentTap, installLongPress, installTapToOpen } from '../../src/services/touch';

let uninstall = () => {};
const touch = (type, element, count = 1) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.touches = Array.from({ length: count }, () => ({ clientX: 5, clientY: 6 }));
  element.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  document.body.innerHTML = '<div id="card"></div><input id="field"><div class="workstream-note-card"><p>x</p><button>y</button></div>';
});
afterEach(() => {
  uninstall();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('long press', () => {
  const onMenu = vi.fn((event) => event.preventDefault());
  beforeEach(() => {
    onMenu.mockClear();
    uninstall = installLongPress();
    document.body.addEventListener('contextmenu', onMenu);
  });
  afterEach(() => document.body.removeEventListener('contextmenu', onMenu));

  it('opens the menu at the finger, and does not click as well', () => {
    const card = document.getElementById('card');
    touch('touchstart', card);
    vi.advanceTimersByTime(600);
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onMenu.mock.calls[0][0].clientX).toBe(5);
    expect(touch('touchend', card, 0).defaultPrevented).toBe(true);
  });

  it('a tap beside an open menu only closes it', () => {
    const card = document.getElementById('card');
    document.body.insertAdjacentHTML('beforeend', '<div data-context-menu><i>Copy</i></div>');
    const onClick = vi.fn();
    document.addEventListener('click', onClick, { once: true });
    touch('touchstart', card);
    expect(touch('touchend', card, 0).defaultPrevented).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
    const entry = document.querySelector('[data-context-menu] i');
    touch('touchstart', entry);
    expect(touch('touchend', entry, 0).defaultPrevented).toBe(false);
  });

  it('is not a tap, a scroll, a pinch or a press in a field', () => {
    const card = document.getElementById('card');
    touch('touchstart', card);
    expect(touch('touchend', card, 0).defaultPrevented).toBe(false);
    touch('touchstart', card);
    touch('touchmove', card);
    vi.advanceTimersByTime(600);
    touch('touchstart', card, 2);
    vi.advanceTimersByTime(600);
    touch('touchstart', document.getElementById('field'));
    vi.advanceTimersByTime(600);
    expect(onMenu).not.toHaveBeenCalled();
  });
});

it('one tap opens a card that needs a double-click with a mouse, but not from its buttons', () => {
  const onOpen = vi.fn();
  document.querySelector('.workstream-note-card').addEventListener('dblclick', onOpen);
  uninstall = installTapToOpen();
  document.querySelector('button').click();
  expect(onOpen).not.toHaveBeenCalled();
  document.querySelector('p').click();
  expect(onOpen).toHaveBeenCalledTimes(1);

  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  document.querySelector('p').click();
  expect(onOpen).toHaveBeenCalledTimes(1);
});

it('something that has just opened does not get the tap that opened it', () => {
  const card = document.getElementById('card');
  ignoreCurrentTap(card);
  expect(card.style.pointerEvents).toBe('none');
  vi.advanceTimersByTime(500);
  expect(card.style.pointerEvents).toBe('');
});
