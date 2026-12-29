import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handleRichEditorKeydown, handleEditorKeydown } from '../../src/modules/noteEditor/keyboard';
import { markSelection } from '../../src/modules/noteEditor/noteMarkers';
import { formatRichTextInEditor } from '../../src/modules/noteEditor/richText';
import { handleRichTextInputShortcuts } from '../../src/modules/noteEditor/typingShortcuts';
import { attachUndo, resetUndo, saveUndoState, undoOrRedo } from '../../src/modules/noteEditor/undo';
import { registerMainEditorElement } from '../../src/store/noteEditorHostStore';

let editor;

beforeEach(() => {
  editor = document.createElement('div');
  editor.contentEditable = 'true';
  document.body.appendChild(editor);
  // The commands of the browser do not exist here, so the editor does the work itself
  document.execCommand = vi.fn(() => false);
  globalThis.escH = (text) => text;
  globalThis.t = (key) => key;
});
afterEach(() => editor.remove());

/** Sets the text. [ and ] mark the selection, a single [ the caret. */
function set(html) {
  editor.innerHTML = html;
  const find = (sign) => {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const at = walker.currentNode.data.indexOf(sign);
      if (at < 0) continue;
      const node = walker.currentNode;
      node.data = node.data.replace(sign, '');
      return [node, at];
    }
    return null;
  };
  const from = find('[');
  const to = find(']') || from;
  getSelection().setBaseAndExtent(from[0], from[1], to[0], to[1]);
}
const html = () => editor.innerHTML.replace(/\u200B/g, '').replace(/ style="[^"]*"/g, '');
const selected = () => getSelection().toString().replace(/\s+/g, ' ').trim();
async function format(start, ...commands) {
  set(start);
  for (const command of commands) await formatRichTextInEditor(editor, command);
  return html();
}

describe('formats of the selected text', () => {
  const TAGS = [['bold', 'b'], ['italic', 'i'], ['underline', 'u'], ['strike', 's'], ['mark', 'mark'], ['code', 'code']];

  it.each(TAGS)('%s: applies to exactly the selection and can be removed again', async (cmd, tag) => {
    expect(await format('<p>one [two] three</p>', cmd)).toBe(`<p>one <${tag}>two</${tag}> three</p>`);
    expect(selected()).toBe('two');
    expect(await format('<p>one [two] three</p>', cmd, cmd)).toBe('<p>one two three</p>');
  });

  it.each(TAGS)('%s: is only removed from the selected part', async (cmd, tag) => {
    expect(await format(`<p><${tag}>one [two] three</${tag}></p>`, cmd)).toBe(`<p><${tag}>one </${tag}>two<${tag}> three</${tag}></p>`);
  });

  it.each(TAGS)('%s: applies to all if only a part has it', async (cmd, tag) => {
    expect(await format(`<p>a [b <${tag}>c</${tag}> d] e</p>`, cmd)).toBe(`<p>a <${tag}>b c d</${tag}> e</p>`);
  });

  it.each(TAGS)('%s: keeps paragraphs and items apart', async (cmd, tag) => {
    expect(await format('<p>one [two</p><p>three] four</p>', cmd)).toBe(`<p>one <${tag}>two</${tag}></p><p><${tag}>three</${tag}> four</p>`);
    expect(await format('<ul><li>one [two</li><li>three] four</li></ul>', cmd)).toBe(`<ul><li>one <${tag}>two</${tag}></li><li><${tag}>three</${tag}> four</li></ul>`);
  });

  it('combines all formats and removes each one alone', async () => {
    const all = TAGS.map(([cmd]) => cmd);
    await format('<p>one [two] three</p>', ...all);
    for (const [, tag] of TAGS) expect(editor.querySelector(tag)?.textContent).toBe('two');
    await formatRichTextInEditor(editor, 'italic');
    expect(editor.querySelector('i')).toBeNull();
    expect(editor.querySelectorAll('b, u, s, mark, code').length).toBe(5);
    for (const cmd of all.filter((c) => c !== 'italic')) await formatRichTextInEditor(editor, cmd);
    expect(html()).toBe('<p>one two three</p>');
  });

  it('leaves mentions in the text as they are', async () => {
    const mention = '<span class="pill-mention" contenteditable="false">@Anna</span>';
    expect(await format(`<p>a [b ${mention} c] d</p>`, 'mark')).toBe(`<p>a <mark>b ${mention} c</mark> d</p>`);
  });

  it('clears the formats of the selection, but no list, link or picture', async () => {
    expect(await format('<p>a <b><i>one [two</i></b> <mark>three</mark> <code>four</code>] x</p>', 'clear')).toBe('<p>a <b><i>one </i></b>two three four x</p>');
    expect(await format('<ul><li>a</li><li>one <b>[two]</b> three</li></ul>', 'clear')).toBe('<ul><li>a</li><li>one two three</li></ul>');
    expect(await format('<p>[a <mark>x <a href="https://x.y">b</a><img src="a.png"></mark>] b</p>', 'clear')).toBe('<p>a x <a href="https://x.y">b</a><img src="a.png"> b</p>');
    expect(await format('<h2>one [two] three</h2>', 'clear')).toBe('<p>one two three</p>');
  });

  it('ends a highlight at the caret, so that the next text has none', async () => {
    set('<p><mark>one[</mark> two</p>');
    await formatRichTextInEditor(editor, 'mark');
    expect(getSelection().anchorNode.parentElement.tagName).toBe('P');
  });
});

describe('formats of whole lines', () => {
  it('changes each selected line', async () => {
    expect(await format('<p>[one <b>b</b></p><p>two]</p><p>y</p>', 'h2')).toBe('<h2>one <b>b</b></h2><h2>two</h2><p>y</p>');
    expect(await format('<p>[one</p><p>two]</p>', 'checklist')).toBe('<ul><li><input type="checkbox">one</li><li><input type="checkbox">two</li></ul>');
    expect(await format('<p>[one <b>b</b></p><p>two]</p>', 'codeblock')).toBe('<pre><code>one b\ntwo</code></pre>');
    expect(await format('<p>[one</p><p>two]</p>', 'codeblock', 'codeblock')).toBe('<p>one</p><p>two</p>');
  });

  it('takes an item out of the list, and the other items stay', async () => {
    for (const [cmd, line] of [['h1', '<h1>b</h1>'], ['blockquote', '<blockquote>b</blockquote>'], ['p', '<p>b</p>'], ['codeblock', '<pre><code>b</code></pre>']]) {
      expect(await format('<ul><li>a</li><li>b[</li><li>c</li></ul>', cmd)).toBe(`<ul><li>a</li></ul>${line}<ul><li>c</li></ul>`);
    }
  });

  it('changes between heading, list and checklist without nesting them', async () => {
    expect(await format('<p>a[</p>', 'h2', 'ul')).toBe('<ul><li>a</li></ul>');
    expect(await format('<p>a[</p>', 'ul', 'checklist')).toBe('<ul><li><input type="checkbox">a</li></ul>');
    expect(await format('<p>a[</p>', 'checklist', 'ul')).toBe('<ul><li>a</li></ul>');
    expect(await format('<p>a[</p>', 'checklist', 'checklist')).toBe('<p>a</p>');
  });

  it('keeps tasks and decisions in a line that changes', async () => {
    const task = '<span class="note-todo" contenteditable="false"><span class="note-todo-text" contenteditable="true">T</span></span>';
    expect(await format(`<p>a[ ${task} b</p>`, 'h2')).toBe(`<h2>a ${task} b</h2>`);
  });

  it('never deletes the selected text for a line or a table', async () => {
    expect(await format('<p>[one</p><p>two]</p><p>y</p>', 'hr')).toBe('<p>one</p><p>two</p><hr><p><br></p><p>y</p>');
    expect(await format('<p>one[two</p>', 'hr')).toBe('<p>one</p><hr><p><br></p><p>two</p>');
    await format('<p>a [b] c</p>', 'table');
    expect(editor.firstChild.textContent).toBe('a b c');
    expect(editor.children[1].tagName).toBe('TABLE');
  });
});

describe('keys', () => {
  const press = (key, target = editor) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'target', { value: target });
    return event;
  };

  it('Enter in a code block adds a line, and leaves the block after an empty one', () => {
    registerMainEditorElement(editor);
    set('<pre><code>a[</code></pre>');
    handleEditorKeydown(press('Enter'));
    expect(editor.innerHTML).toBe('<pre><code>a\n\n</code></pre>');
    expect(getSelection().anchorOffset).toBe(2);
    handleEditorKeydown(press('Enter'));
    expect(editor.innerHTML).toBe('<pre><code>a</code></pre><p><br></p>');
    registerMainEditorElement(null);
  });

  it('Enter in a task goes on in a new line or item, never within the same one', () => {
    const task = '<span class="note-todo" contenteditable="false"><span class="note-todo-text" contenteditable="true">T[</span></span>';
    const after = task.replace('[', '');
    for (const [start, end] of [
      [`<p>a ${task}b</p>`, `<p>a ${after}</p><p>b</p>`],
      [`<ul><li>${task}</li><li>z</li></ul>`, `<ul><li>${after}</li><li><br></li><li>z</li></ul>`],
      [`<ul><li><span class="pill-mention" contenteditable="false">@A</span> ${task}</li></ul>`, `<ul><li><span class="pill-mention" contenteditable="false">@A</span> ${after}</li><li><br></li></ul>`],
    ]) {
      set(start);
      const event = press('Enter', editor.querySelector('.note-todo-text'));
      handleRichTextInputShortcuts(event, editor);
      handleRichEditorKeydown(event);
      expect(editor.innerHTML).toBe(end);
    }
  });

  it('signs within a word or a calculation are no formats', () => {
    for (const text of ['snake_case_', '2*3*', '5 * 3 *', '```']) {
      set(`<p>${text}[</p>`);
      handleRichTextInputShortcuts(press(' '), editor);
      expect(html()).toBe(`<p>${text}</p>`);
    }
    set('<p>a *b*[</p>');
    handleRichTextInputShortcuts(press(' '), editor);
    expect(editor.querySelector('em').textContent).toBe('b');
  });
});

describe('tasks and decisions from the selected text', () => {
  const mark = (start) => {
    set(start);
    return markSelection(editor, 'New', () => {
      const marker = document.createElement('span');
      marker.className = 'note-todo';
      const textEl = document.createElement('span');
      textEl.className = 'note-todo-text';
      marker.append(textEl);
      return { marker, textEl };
    });
  };
  const marker = (text) => `<span class="note-todo"><span class="note-todo-text">${text}</span></span>`;

  it('keeps formats, links and pictures', async () => {
    await mark('<p>one [<b>two</b> <a href="https://x.y">li</a>] three</p>');
    expect(html()).toBe(`<p>one ${marker('<b>two</b> <a href="https://x.y">li</a>')} three</p>`);
    await mark('<p>one [two <img src="a.png">x] three</p>');
    expect(html()).toBe(`<p>one ${marker('two x')}<img src="a.png"> three</p>`);
  });

  it('makes one for each selected line and leaves spaces outside', async () => {
    await mark('<ul><li>one[ two</li><li>three ]four</li></ul>');
    expect(html()).toBe(`<ul><li>one ${marker('two')}</li><li>${marker('three')} four</li></ul>`);
  });

  it('puts a new one behind an existing one, not into it', async () => {
    await mark(`<p>a ${marker('T[')} b</p>`);
    expect(html()).toBe(`<p>a ${marker('T')}${marker('New')} b</p>`);
  });
});

describe('undo', () => {
  const change = (text) => {
    saveUndoState(editor);
    editor.innerHTML = text;
    editor.dispatchEvent(new Event('input'));
  };

  it('goes back and forward through all changes', () => {
    editor.innerHTML = '<p>1</p>';
    attachUndo(editor);
    change('<ul><li>1</li></ul>');
    change('<p>2</p>');
    undoOrRedo(editor, false);
    expect(editor.innerHTML).toBe('<ul><li>1</li></ul>');
    undoOrRedo(editor, false);
    undoOrRedo(editor, false);
    expect(editor.innerHTML).toBe('<p>1</p>');
    undoOrRedo(editor, true);
    undoOrRedo(editor, true);
    expect(editor.innerHTML).toBe('<p>2</p>');
    undoOrRedo(editor, false);
    change('<p>3</p>');
    undoOrRedo(editor, true);
    expect(editor.innerHTML).toBe('<p>3</p>');
  });

  it('never brings back the text of another note', () => {
    editor.innerHTML = '<p>first note</p>';
    attachUndo(editor);
    change('<p>first note, changed</p>');
    editor.innerHTML = '<p>second note</p>';
    resetUndo(editor);
    undoOrRedo(editor, false);
    expect(editor.innerHTML).toBe('<p>second note</p>');
  });
});
