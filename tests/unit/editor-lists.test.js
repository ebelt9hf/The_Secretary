import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { handleRichTextInputShortcuts } from '../../src/modules/noteEditor/typingShortcuts';
import { pasteText } from '../../src/modules/noteEditor/pasteContent';
import { normalizeListStructure, removeTypedMarker } from '../../src/modules/noteEditor/lists';

let editor;

beforeEach(() => {
  editor = document.createElement('div');
  editor.contentEditable = 'true';
  document.body.appendChild(editor);
  globalThis.escH = (text) => text;
});
afterEach(() => editor.remove());

const textNode = (text) => {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.data === text) return walker.currentNode;
  throw new Error(`No text "${text}"`);
};

/** Selects from the start of one text to the end of another, or puts the caret at the end of a single one. */
function select(from, to) {
  const start = textNode(from);
  const end = textNode(to || from);
  getSelection().setBaseAndExtent(start, to ? 0 : start.length, end, end.length);
}

function press(key, options = {}) {
  handleRichTextInputShortcuts(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }), editor);
}
const tab = () => press('Tab');
const shiftTab = () => press('Tab', { shiftKey: true });

/** The items with the level they are shown at, e.g. "1 A, 2 A1". */
function outline() {
  return [...editor.querySelectorAll('li')]
    .map((li) => {
      const own = li.cloneNode(true);
      own.querySelectorAll('ul, ol').forEach((list) => list.remove());
      let level = 0;
      for (let el = li.parentElement; el !== editor; el = el.parentElement) if (/^(UL|OL)$/.test(el.tagName)) level++;
      return own.textContent.trim() && `${level} ${own.textContent.trim()}`;
    })
    .filter(Boolean)
    .join(', ');
}

const NESTED = '<ul><li>A<ul><li>A1</li><li>A2</li></ul></li><li>B</li></ul>';

describe('Tab in lists', () => {
  it('indents the first item, which has no item above it', () => {
    editor.innerHTML = '<ul><li>A</li><li>B</li></ul>';
    select('A');
    tab();
    expect(outline()).toBe('2 A, 1 B');
    shiftTab();
    expect(editor.innerHTML).toBe('<ul><li>A</li><li>B</li></ul>');
  });

  it('moves all selected items by one level and keeps their levels among each other', () => {
    editor.innerHTML = NESTED;
    select('A', 'B');
    tab();
    expect(outline()).toBe('2 A, 3 A1, 3 A2, 2 B');
    shiftTab();
    expect(editor.innerHTML).toBe(NESTED);
  });

  it('keeps the selection, so that Tab can be pressed again', () => {
    editor.innerHTML = '<ul><li>A</li><li>B</li><li>C</li></ul>';
    select('B', 'C');
    tab();
    expect(getSelection().toString().replace(/\s/g, '')).toBe('BC');
    tab();
    expect(outline()).toBe('1 A, 3 B, 3 C');
    shiftTab();
    shiftTab();
    expect(outline()).toBe('1 A, 1 B, 1 C');
  });

  it('does not move the item above when only its sub-items are selected', () => {
    editor.innerHTML = NESTED;
    select('A1', 'A2');
    tab();
    expect(outline()).toBe('1 A, 3 A1, 3 A2, 1 B');
  });

  it('does not move the next item after a triple click, which selects up to its start', () => {
    editor.innerHTML = '<ul><li>A</li><li>B</li><li>C</li></ul>';
    getSelection().setBaseAndExtent(textNode('B'), 0, editor.querySelectorAll('li')[2], 0);
    tab();
    expect(outline()).toBe('1 A, 2 B, 1 C');
  });

  it('keeps a list that cannot be moved further out when several items are selected', () => {
    editor.innerHTML = NESTED;
    select('A', 'B');
    shiftTab();
    expect(editor.innerHTML).toBe(NESTED);
  });

  it('keeps the first word of the other items', () => {
    editor.innerHTML = '<ul><li>Done. Next step</li></ul><p>x</p><ul><li>B</li><li>C</li></ul>';
    select('C');
    tab();
    expect(outline()).toBe('1 Done. Next step, 1 B, 2 C');
  });

  it('indents an item that ends with a mention', () => {
    editor.innerHTML = '<ul><li>A</li><li>B <span class="pill-mention">@Bob</span></li></ul>';
    select('@Bob');
    tab();
    expect(outline()).toBe('1 A, 2 B @Bob');
  });
});

describe('Tab outside lists', () => {
  it('keeps the selected paragraphs', () => {
    editor.innerHTML = '<p>Intro</p><p>End</p>';
    select('Intro', 'End');
    tab();
    expect(editor.textContent.replace(/\u00a0/g, '_')).toBe('____Intro____End');
    shiftTab();
    expect(editor.innerHTML).toBe('<p>Intro</p><p>End</p>');
  });

  it('starts a list after a dash', () => {
    editor.innerHTML = '<p>-</p>';
    select('-');
    tab();
    expect(editor.innerHTML).toBe('<ul><li><br></li></ul>');
  });
});

describe('Signs that start a list', () => {
  it.each(['Hello.', 'etc)', '2026.'])('keeps "%s" at the start of a line', (text) => {
    editor.innerHTML = `<p>${text}</p>`;
    select(text);
    press(' ');
    expect(editor.innerHTML).toBe(`<p>${text}</p>`);
  });

  it('keeps the text before the sign', () => {
    editor.innerHTML = '<p><b>Point</b>-</p>';
    select('-');
    press(' ');
    expect(editor.innerHTML).toBe('<p><b>Point</b>-</p>');
  });

  it('changes only the line of the caret, and keeps its formats', () => {
    editor.innerHTML = '<p>one<br>-<b>two</b><br>three</p>';
    select('-');
    press(' ');
    expect(editor.querySelector('ul').outerHTML).toBe('<ul><li><b>two</b></li></ul>');
    expect(editor.innerHTML).toBe('<p>one</p><ul><li><b>two</b></li></ul><p>three</p>');
  });

  it('stays in the table cell', () => {
    editor.innerHTML = '<table><tbody><tr><td>-</td><td>z</td></tr></tbody></table>';
    select('-');
    press(' ');
    expect(editor.innerHTML).toBe('<table><tbody><tr><td><ul><li><br></li></ul></td><td>z</td></tr></tbody></table>');
  });
});

describe('List structure', () => {
  it('does not move text that stands between two lists', () => {
    editor.innerHTML = '<ul><li>A</li></ul>text<ul><li>B</li></ul>';
    normalizeListStructure(editor);
    expect(editor.innerHTML).toBe('<ul><li>A</li></ul>text<ul><li>B</li></ul>');
  });

  it('puts a list that stands directly in a list below the item above it', () => {
    editor.innerHTML = '<ul><li>A</li><ul><li>A1</li></ul><li>B</li></ul>';
    normalizeListStructure(editor);
    expect(editor.innerHTML).toBe('<ul><li>A<ul><li>A1</li></ul></li><li>B</li></ul>');
  });

  it('removes a pasted bullet, but not the first word', () => {
    editor.innerHTML = '<ul><li>• one</li><li>Done. two</li></ul>';
    editor.querySelectorAll('li').forEach(removeTypedMarker);
    expect(outline()).toBe('1 one, 1 Done. two');
  });

  it('keeps the first word of pasted lines', () => {
    editor.innerHTML = '<ul><li>x</li></ul>';
    select('x');
    pasteText(editor, '\n- one\n- Done. two');
    expect(outline()).toBe('1 x, 1 one, 1 Done. two');
  });

  it('removes the checkbox when Backspace takes the last level away', () => {
    editor.innerHTML = '<ul><li style="list-style-type: none;"><input type="checkbox">A</li></ul>';
    getSelection().collapse(textNode('A'), 0);
    press('Backspace');
    expect(editor.innerHTML).toBe('<p>A</p>');
  });
});

describe('Enter in items with pictures', () => {
  const IMG = '<img src="x.png">';

  it('adds the new item directly below, and the sub-items stay below it', () => {
    editor.innerHTML = `<ul><li>A${IMG} <ul><li>A1</li></ul></li><li>B</li></ul>`;
    select(' ');
    press('Enter');
    expect(editor.innerHTML).toBe(`<ul><li>A${IMG} </li><li><br><ul><li>A1</li></ul></li><li>B</li></ul>`);
  });

  it('leaves an item to the browser when only a sub-item has a picture', () => {
    editor.innerHTML = `<ul><li>A<ul><li>A1${IMG}</li></ul></li></ul>`;
    const html = editor.innerHTML;
    select('A');
    press('Enter');
    expect(editor.innerHTML).toBe(html);
  });

  it('takes the text behind the caret along', () => {
    editor.innerHTML = `<ul><li>A${IMG}text</li></ul>`;
    getSelection().collapse(textNode('text'), 0);
    press('Enter');
    expect(outline()).toBe('1 A, 1 text');
    expect(editor.querySelectorAll('li')[0].querySelector('img')).not.toBeNull();
  });
});
