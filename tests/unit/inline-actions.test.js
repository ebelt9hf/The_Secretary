import { afterEach, describe, expect, it, vi } from 'vitest';
import { EVENT, SELF, STOP, onAction } from '../../src/services/inlineActions';

const show = (html) => {
  document.body.innerHTML = html;
  return document.body.firstElementChild;
};

describe('Actions in HTML that the app builds as text', () => {
  afterEach(() => vi.restoreAllMocks());

  it('calls the named function with the arguments, the event and the element', () => {
    window.openTodoOverlay = vi.fn();
    const id = `it's "quoted" <b>&amp;`;
    const button = show(`<button${onAction('click', ['openTodoOverlay', id, EVENT, SELF])}>x</button>`);
    button.click();
    expect(window.openTodoOverlay).toHaveBeenCalledTimes(1);
    expect(window.openTodoOverlay).toHaveBeenCalledWith(id, expect.any(Event), button);
  });

  it('keeps the usual order: an inner button can stop the card around it', () => {
    window.openTodoOverlay = vi.fn();
    window.quickScheduleTodo = vi.fn();
    const card = show(
      `<div${onAction('click', ['openTodoOverlay', 'a'])}><button${onAction('click', STOP, ['quickScheduleTodo', 'a'])}>x</button></div>`,
    );
    card.querySelector('button').click();
    card.querySelector('button').click();
    expect(window.quickScheduleTodo).toHaveBeenCalledTimes(2);
    expect(window.openTodoOverlay).not.toHaveBeenCalled();
    card.click();
    expect(window.openTodoOverlay).toHaveBeenCalledTimes(1);
  });

  it('does not call a function that is not on the list', () => {
    window.notOnTheList = vi.fn();
    show('<button data-on-click="[[&quot;notOnTheList&quot;]]">x</button>').click();
    expect(window.notOnTheList).not.toHaveBeenCalled();
  });
});
