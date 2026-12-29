import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { completeUrl } from '../../src/modules/noteEditor/links';
import { pasteHtml, pasteText } from '../../src/modules/noteEditor/pasteContent';
import { renewCopiedTasks, sanitizePastedHTML } from '../../src/modules/noteEditor/pastedHtml';
import { chatText, mailHtml } from '../../src/modules/noteEditor/shareText';
import {
  moveToNextCell, onlyTableIn, pasteTable, rowsFromText, tableAddColumn, tableAddRow, tableDeleteColumn, tableDeleteRow,
} from '../../src/modules/noteEditor/tables';

let editor;

beforeEach(() => {
  editor = document.createElement('div');
  editor.contentEditable = 'true';
  document.body.appendChild(editor);
  document.execCommand = vi.fn(() => false);
  globalThis.escH = (text) => text;
  globalThis.t = (key) => key;
  globalThis.generateTodoId = () => 'todo-new';
});
afterEach(() => editor.remove());

/** Sets the text, with the caret at the [. */
function set(html) {
  editor.innerHTML = html;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const at = walker.currentNode.data.indexOf('[');
    if (at < 0) continue;
    const node = walker.currentNode;
    node.data = node.data.replace('[', '');
    getSelection().collapse(node, at);
    return;
  }
}
const html = () => editor.innerHTML.replace(/\u200B/g, '').replace(/ style="[^"]*"/g, '');
/** The cells as text: rows with /, cells with |, and the size of merged cells. */
const cells = () => Array.from(editor.querySelector('table').rows).map((row) => Array.from(row.cells).map((cell) =>
  cell.textContent.replace(/\u200B/g, '').trim() + (cell.colSpan > 1 ? `c${cell.colSpan}` : '') + (cell.rowSpan > 1 ? `r${cell.rowSpan}` : '')).join('|')).join('/');
const cell = (text) => Array.from(editor.querySelectorAll('td, th')).find((el) => el.textContent === text);

const plain = '<table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table>';
const merged = '<table><tbody><tr><td colspan="2">a</td><td>b</td></tr><tr><td rowspan="2">c</td><td>d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr></tbody></table>';

describe('rows and columns', () => {
  it('are added on both sides', () => {
    set(plain); tableAddRow(cell('a'), 'above'); expect(cells()).toBe('|/a|b/c|d');
    set(plain); tableAddRow(cell('a'), 'below'); expect(cells()).toBe('a|b/|/c|d');
    set(plain); tableAddColumn(cell('b'), 'left'); expect(cells()).toBe('a||b/c||d');
    set(plain); tableAddColumn(cell('b'), 'right'); expect(cells()).toBe('a|b|/c|d|');
  });

  it('are deleted', () => {
    set(plain); tableDeleteRow(cell('a')); expect(cells()).toBe('c|d');
    set(plain); tableDeleteColumn(cell('b')); expect(cells()).toBe('a/c');
  });

  it('keep the grid when cells are merged', () => {
    const width = () => {
      const counts = Array.from(editor.querySelector('table').rows).map(() => 0);
      Array.from(editor.querySelector('table').rows).forEach((row, y) => Array.from(row.cells).forEach((el) => {
        for (let i = 0; i < el.rowSpan; i++) counts[y + i] += el.colSpan;
      }));
      return counts.join();
    };
    set(merged); tableAddColumn(cell('d'), 'left'); expect(width()).toBe('4,4,4');
    set(merged); tableAddRow(cell('d'), 'below'); expect(width()).toBe('3,3,3,3');
    set(merged); tableDeleteColumn(cell('c')); expect(width()).toBe('2,2,2');
    set(merged); tableDeleteRow(cell('d')); expect(width()).toBe('3,3');
    expect(cells()).toContain('c');
  });

  it('Tab in the last cell adds a row', () => {
    set(plain);
    moveToNextCell(cell('d'), false);
    expect(cells()).toBe('a|b/c|d/|');
  });
});

describe('paste from Excel', () => {
  const excel = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><style><!--table {mso-displayed-decimal-separator:"\\,";}
    .xl65 {font-weight:700; text-align:center;} --></style></head><body><table border=0><!--StartFragment--><col width=87>
    <tr height=20><td class=xl65>Name</td><td class=xl65>Sum</td></tr><tr><td>A</td><td align=right>1,5</td></tr><!--EndFragment--></table></body></html>`;

  it('makes a table with its formats and without the style text', () => {
    set('<p>x[</p>');
    pasteTable(editor, onlyTableIn(sanitizePastedHTML(excel)));
    expect(cells()).toBe('Name|Sum/A|1,5');
    expect(editor.querySelector('td, th').innerHTML).toMatch(/<(b|strong)>Name/);
    expect(editor.innerHTML).toMatch(/text-align: ?right/);
    expect(editor.textContent).not.toContain('mso');
  });

  it('fills the cells of a table and makes room where it is missing', () => {
    set('<table><tbody><tr><td>a</td><td>b[</td></tr></tbody></table>');
    pasteTable(editor, onlyTableIn(sanitizePastedHTML(excel)));
    expect(editor.querySelectorAll('table').length).toBe(1);
    expect(cells()).toBe('a|Name|Sum/|A|1,5');
  });

  it('reads rows from plain text, also with line breaks in a cell', () => {
    expect(rowsFromText('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
    expect(rowsFromText('"a\nb"\tc\n1\t2')).toEqual([['a\nb', 'c'], ['1', '2']]);
    expect(rowsFromText('only text')).toBeNull();
  });
});

describe('paste into text', () => {
  it('goes to the caret and joins the lines around it', () => {
    set('<p>one[ two</p>');
    pasteHtml(editor, '<p>A</p><p>B</p>');
    expect(html()).toBe('<p>oneA</p><p>B two</p>');
  });

  it('items become items of the list', () => {
    set('<ul><li>a[</li><li>z</li></ul>');
    pasteText(editor, '- b\n- c');
    expect(editor.querySelectorAll('ul').length).toBe(1);
    expect(editor.textContent.replace(/\s/g, '')).toContain('z');
  });

  it('a task copied in the same note gets an id of its own', () => {
    const task = '<span class="note-todo" data-todo-id="todo-1"><span class="note-todo-text">x</span></span>';
    set(`<p>${task}</p>`);
    expect(renewCopiedTasks(task, editor)).toContain('data-todo-id="todo-new"');
  });
});

it('completes addresses without a protocol', () => {
  expect(completeUrl('example.com')).toBe('https://example.com');
  expect(completeUrl('http://a.org')).toBe('http://a.org');
  expect(completeUrl('mailto:a@b.org')).toBe('mailto:a@b.org');
});

describe('sharing a note', () => {
  const note = '<h2>Head</h2><ul><li>a<ul><li>b</li></ul></li><li><input type="checkbox" checked>c</li></ul><ol><li>x</li></ol>'
    + '<table><tbody><tr><th>Name</th><th>N</th></tr><tr><td>Al</td><td><b>1</b></td></tr></tbody></table><p><a href="https://a.org">link</a> <b>bold </b>end</p>';

  it('keeps cells, levels and checkboxes apart in chats', () => {
    expect(chatText(note)).toBe('*Head*\n\n• a\n    • b\n☑ c\n\n1. x\n\n```\nName | N\nAl   | 1\n```\n\nlink (https://a.org) *bold* end');
  });

  it('gives tables lines in mails', () => {
    expect(mailHtml(note)).toContain('border: 1px solid');
    expect(mailHtml(note)).not.toContain('<input');
  });
});
