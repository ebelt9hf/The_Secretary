// Tables in the text: rows, columns, the bar with their actions and tables that are pasted.
import { isElement } from '../../services/nodes';
import { editorDocument, editorWindow, listenInNoteDocuments, perNote } from '../../services/noteSessions';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import { hasContent } from './selectedText';
import { insertBlockHtml } from './textBlocks';
import { saveUndoState } from './undo';

declare const editMode: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function showConfirmDialog(message: string, opts?: { isDanger?: boolean }): Promise<boolean>;

export const CELL_STYLE = 'border: 1px solid var(--card-border); padding: 8px;';
const TABLE_STYLE = 'border-collapse: collapse; width: 100%; border: 1px solid var(--card-border); margin: 10px 0;';

/** About the width of the bar with the actions, so that it stays in the window. */
const BAR_WIDTH = 880;

type Cell = HTMLTableCellElement;

/** The cell at each row and column. A merged cell is at all places that it covers. */
function gridOf(table: HTMLTableElement): Cell[][] {
  const rows = Array.from(table.rows);
  const grid: Cell[][] = rows.map(() => []);
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of Array.from(row.cells)) {
      while (grid[r][c]) c++;
      for (let down = 0; down < Math.max(1, cell.rowSpan) && r + down < rows.length; down++) {
        for (let right = 0; right < Math.max(1, cell.colSpan); right++) grid[r + down][c + right] = cell;
      }
      c += Math.max(1, cell.colSpan);
    }
  });
  return grid;
}

function newCell(tag = 'td'): Cell {
  const cell = document.createElement(tag) as Cell;
  cell.style.cssText = CELL_STYLE;
  cell.innerHTML = '<br>';
  return cell;
}

function setSpan(cell: Cell, name: 'rowspan' | 'colspan', value: number): void {
  if (value > 1) cell.setAttribute(name, String(value));
  else cell.removeAttribute(name);
}

export function putCaretInCell(cell: Cell | null | undefined): void {
  const selection = editorWindow().getSelection();
  if (!cell || !selection) return;
  let node: Node = cell;
  while (node.firstChild && node.firstChild.nodeName !== 'BR' && !(node.firstChild as Element).matches?.('img, input, [contenteditable="false"]')) node = node.firstChild;
  selection.collapse(node, 0);
}

function editorOf(node: Node): HTMLElement | null {
  let editor = node.parentElement?.closest<HTMLElement>('[contenteditable="true"]') || null;
  // A task in a cell is editable by itself
  for (let outer = editor; outer; outer = outer.parentElement?.closest<HTMLElement>('[contenteditable="true"]') || null) editor = outer;
  return editor;
}

function change(table: HTMLTableElement, action: () => void): void {
  const editorEl = editorOf(table);
  saveUndoState(editorEl);
  action();
  editorEl?.dispatchEvent(new Event('input', { bubbles: true }));
}

function insertRowAt(table: HTMLTableElement, index: number): HTMLTableRowElement {
  const grid = gridOf(table);
  const width = Math.max(1, ...grid.map(row => row.length));
  const rows = Array.from(table.rows);
  const row = document.createElement('tr');
  const isAboveHeader = index === 0 && rows[0]?.parentElement?.tagName === 'THEAD';
  const extended = new Set<Cell>();
  for (let c = 0; c < width; c++) {
    const above = grid[index - 1]?.[c];
    const below = grid[index]?.[c];
    if (above && above === below) {
      if (!extended.has(above)) setSpan(above, 'rowspan', above.rowSpan + 1);
      extended.add(above);
    } else {
      row.appendChild(newCell(isAboveHeader || (below || above)?.tagName === 'TH' && (c === 0 && (grid[index - 1] || grid[index])[1]?.tagName === 'TD') ? 'th' : 'td'));
    }
  }
  const next = rows[index];
  const previous = rows[index - 1];
  if (previous?.parentElement?.tagName === 'THEAD' && next?.parentElement?.tagName !== 'THEAD') {
    // Below the header: the first row of the body
    let body = table.tBodies[0];
    if (!body) {
      body = document.createElement('tbody');
      table.appendChild(body);
    }
    body.prepend(row);
  } else if (next && next.parentElement === previous?.parentElement || (next && !previous)) {
    next.before(row);
  } else {
    previous.after(row);
  }
  return row;
}

function insertColumnAt(table: HTMLTableElement, index: number): void {
  const grid = gridOf(table);
  const extended = new Set<Cell>();
  Array.from(table.rows).forEach((row, r) => {
    const left = grid[r][index - 1];
    const right = grid[r][index];
    if (left && left === right) {
      if (!extended.has(left)) setSpan(left, 'colspan', left.colSpan + 1);
      extended.add(left);
      return;
    }
    const sample = right || left;
    const isHeader = sample?.tagName === 'TH' && (row.parentElement?.tagName === 'THEAD' || index === 0);
    const cell = newCell(isHeader ? 'th' : 'td');
    // The next cell that starts in this row, because the one at this place may come from a row above
    const next = Array.from(row.cells).find(candidate => grid[r].indexOf(candidate) >= index);
    if (next) next.before(cell);
    else row.appendChild(cell);
  });
}

export function tableAddRow(cell: Cell, position: 'above' | 'below'): void {
  const table = cell.closest('table');
  const row = cell.closest('tr');
  if (!table || !row) return;
  change(table, () => {
    const index = Array.from(table.rows).indexOf(row) + (position === 'below' ? Math.max(1, cell.rowSpan) : 0);
    putCaretInCell(insertRowAt(table, Math.min(index, table.rows.length)).cells[0]);
  });
}

export function tableAddColumn(cell: Cell, position: 'left' | 'right'): void {
  const table = cell.closest('table');
  const row = cell.closest('tr');
  if (!table || !row) return;
  change(table, () => {
    const r = Array.from(table.rows).indexOf(row);
    const index = gridOf(table)[r].indexOf(cell) + (position === 'right' ? Math.max(1, cell.colSpan) : 0);
    insertColumnAt(table, index);
    putCaretInCell(gridOf(table)[r][index]);
  });
}

function removeTable(table: HTMLTableElement): void {
  const editorEl = editorOf(table);
  hideTableToolbar();
  let next = table.nextElementSibling as HTMLElement | null;
  if (!next?.matches('p, h1, h2, h3, h4, blockquote') || !table.nextSibling) {
    next = document.createElement('p');
    next.innerHTML = '<br>';
    table.after(next);
  }
  table.remove();
  editorEl?.focus();
  editorWindow().getSelection()?.collapse(next, 0);
}

export function tableDeleteRow(cell: Cell): void {
  const table = cell.closest('table');
  const row = cell.closest('tr');
  if (!table || !row) return;
  change(table, () => {
    const grid = gridOf(table);
    const rows = Array.from(table.rows);
    const r = rows.indexOf(row);
    const c = Math.max(0, grid[r].indexOf(cell));
    if (rows.length === 1) {
      removeTable(table);
      return;
    }
    // A cell that also covers other rows only gets smaller, and moves down if it starts in this row
    [...new Set(grid[r])].filter(item => item?.rowSpan > 1).forEach(item => {
      if (item.parentElement === row && rows[r + 1]) {
        const from = grid[r].indexOf(item);
        const next = Array.from(rows[r + 1].cells).find(candidate => grid[r + 1].indexOf(candidate) > from);
        if (next) next.before(item);
        else rows[r + 1].appendChild(item);
      }
      setSpan(item, 'rowspan', item.rowSpan - 1);
    });
    const section = row.parentElement;
    row.remove();
    if (section && section !== table && !section.children.length) section.remove();
    hideTableToolbar();
    const rest = gridOf(table);
    putCaretInCell(rest[Math.min(r, rest.length - 1)]?.[c] || rest[0]?.[0]);
  });
}

export function tableDeleteColumn(cell: Cell): void {
  const table = cell.closest('table');
  const row = cell.closest('tr');
  if (!table || !row) return;
  change(table, () => {
    const grid = gridOf(table);
    const r = Array.from(table.rows).indexOf(row);
    const c = grid[r].indexOf(cell);
    if (Math.max(...grid.map(cells => cells.length)) <= 1) {
      removeTable(table);
      return;
    }
    for (const item of new Set(grid.map(cells => cells[c]))) {
      if (!item) continue;
      if (item.colSpan > 1) setSpan(item, 'colspan', item.colSpan - 1);
      else item.remove();
    }
    hideTableToolbar();
    const rest = gridOf(table);
    putCaretInCell(rest[r]?.[Math.max(0, c - 1)] || rest[0]?.[0]);
  });
}

export function tableDeleteTable(table: HTMLTableElement): void {
  change(table, () => removeTable(table));
}

/** Tab: the next or previous cell, and a new row after the last one. */
export function moveToNextCell(cell: Cell, isBack: boolean): void {
  const table = cell.closest('table');
  if (!table) return;
  const cells = Array.from(table.rows).flatMap(row => Array.from(row.cells));
  const next = cells[cells.indexOf(cell) + (isBack ? -1 : 1)];
  if (next) putCaretInCell(next);
  else if (!isBack) tableAddRow(cell, 'below');
}

/** The cell that the caret is in. */
export function cellAtCaret(editorEl: HTMLElement): Cell | null {
  const node = editorWindow().getSelection()?.anchorNode;
  const cell = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null | undefined))?.closest<Cell>('td, th') || null;
  return cell && editorEl.contains(cell) ? cell : null;
}

/** Keys at the edges of a table. Returns true if the key is done. */
export function handleTableEdgeKey(e: KeyboardEvent, editorEl: HTMLElement): boolean {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  const cell = cellAtCaret(editorEl);

  if (cell && /^Arrow(Up|Down)$/.test(e.key)) {
    const table = cell.closest('table');
    const isDown = e.key === 'ArrowDown';
    const row = table && table.rows[isDown ? table.rows.length - 1 : 0];
    if (!table || table.parentElement !== editorEl || !row?.contains(cell)) return false;
    // Without a line above or below, the text typed there would be in no paragraph
    const outside = isDown ? table.nextElementSibling : table.previousElementSibling;
    const rest = editorDocument().createRange();
    rest.selectNodeContents(cell);
    if (isDown) rest.setStart(range.endContainer, range.endOffset);
    else rest.setEnd(range.startContainer, range.startOffset);
    if (outside || (rest.toString() && rest.cloneContents().querySelector('br, p, li, div'))) return false;
    e.preventDefault();
    saveUndoState(editorEl);
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    if (isDown) table.after(p);
    else table.before(p);
    selection.collapse(p, 0);
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  if (!cell && e.key === 'Backspace') {
    // At the start of the line below a table: goes into the last cell, but does not move the text there
    let block: Node | null = range.startContainer;
    while (block && block.parentNode !== editorEl) block = block.parentNode;
    const table = (block as Element | null)?.previousElementSibling as HTMLTableElement | null | undefined;
    if (!isElement(block) || table?.nodeName !== 'TABLE' || block.nodeName === 'TABLE') return false;
    const before = editorDocument().createRange();
    before.selectNodeContents(block);
    before.setEnd(range.startContainer, range.startOffset);
    if (hasContent(before.cloneContents()) || before.toString().replace(/\u200B/g, '')) return false;
    if (/^(UL|OL|H[1-6]|BLOCKQUOTE|PRE)$/.test(block.tagName)) return false;
    e.preventDefault();
    if (!hasContent(block)) {
      saveUndoState(editorEl);
      block.remove();
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const last = table.rows[table.rows.length - 1]?.cells;
    const target = last?.[last.length - 1];
    if (target) {
      const end = editorDocument().createRange();
      end.selectNodeContents(target);
      end.collapse(!hasContent(target));
      selection.removeAllRanges();
      selection.addRange(end);
    }
    return true;
  }
  return false;
}

// ── The bar with the actions ──

const shown = perNote(() => ({ cell: null as Cell | null }));

export function hideTableToolbar(): void {
  shown.get().cell = null;
  noteEditorOverlaysStoreBridge?.hideTableToolbar?.();
}

export function showTableContextToolbar(cell: Cell, table: HTMLTableElement): void {
  const rect = table.getBoundingClientRect();
  const editorEl = editorOf(table);
  const pane = editorEl?.closest('.edit-editor-pane')?.getBoundingClientRect();
  // In a narrow window the bar has several lines
  const height = editorDocument().getElementById('editor-table-toolbar')?.offsetHeight || 38;
  const cellRect = cell.getBoundingClientRect();
  let top = Math.max(8, Math.round(pane?.top || 0) + 4, Math.round(rect.top - height - 4));
  // It never covers the cell that is being edited
  if (top + height > cellRect.top && top < cellRect.bottom) top = Math.round(cellRect.bottom + 4);
  if (pane?.height && (rect.bottom < pane.top || rect.top > pane.bottom)) {
    hideTableToolbar();
    return;
  }
  shown.get().cell = cell;
  noteEditorOverlaysStoreBridge?.showTableToolbar?.({
    top,
    left: Math.max(8, Math.min(Math.round(rect.left), editorWindow().innerWidth - BAR_WIDTH)),
    onAddRowAbove: () => tableAddRow(cell, 'above'),
    onAddRowBelow: () => tableAddRow(cell, 'below'),
    onDeleteRow: () => tableDeleteRow(cell),
    onAddColLeft: () => tableAddColumn(cell, 'left'),
    onAddColRight: () => tableAddColumn(cell, 'right'),
    onDeleteCol: () => tableDeleteColumn(cell),
    onDeleteTable: async () => {
      if (await showConfirmDialog(t('editor.confirmDeleteTable'), { isDanger: true })) tableDeleteTable(table);
    },
  });
}

/** Shows the bar for the cell that was clicked or that the caret moved to with the keyboard. */
export function handleTableContext(e: Event): void {
  if (!editMode) return;
  const target = e.target as Element | null;
  if (!target || target.closest('.table-context-toolbar')) return;
  const editorEl = target.closest<HTMLElement>('#edit-textarea') || editorOf(target);
  const cell = e.type === 'keyup' && editorEl ? cellAtCaret(editorEl) : target.closest<Cell>('td, th');
  const table = cell?.closest('table');
  if (!cell || !table) hideTableToolbar();
  else if (e.type !== 'keyup' || cell !== shown.get().cell) showTableContextToolbar(cell, table);
}

listenInNoteDocuments('scroll', () => {
  const { cell } = shown.get();
  const table = cell?.isConnected ? cell.closest('table') : null;
  if (cell && table) showTableContextToolbar(cell, table);
}, { capture: true, passive: true });

// ── Pasted tables ──

/** The rows of text that was copied from a table, or null if the text is none. */
export function rowsFromText(text: string): string[][] | null {
  const source = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!source.includes('\t')) return null;
  const rows: string[][] = [[]];
  let field = '';
  let isQuoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (isQuoted) {
      if (char === '"' && source[i + 1] === '"') field += source[++i];
      else if (char === '"') isQuoted = false;
      else field += char;
    } else if (char === '"' && !field && /"("")*(\t|\n|$)/.test(source.slice(i + 1))) {
      isQuoted = true;
    } else if (char === '\t' || char === '\n') {
      rows[rows.length - 1].push(field);
      field = '';
      if (char === '\n') rows.push([]);
    } else {
      field += char;
    }
  }
  rows[rows.length - 1].push(field);
  const width = rows[0].length;
  // Indented text or code has tabs too, but not the same number in each line
  return width > 1 && rows.every(row => row.length === width) && rows.some(row => row[0].trim()) ? rows : null;
}

export function tableFromRows(rows: string[][]): HTMLTableElement {
  const table = document.createElement('table');
  const body = table.appendChild(document.createElement('tbody'));
  for (const fields of rows) {
    const row = body.appendChild(document.createElement('tr'));
    for (const field of fields) {
      const cell = row.appendChild(document.createElement('td'));
      field.split('\n').forEach((line, i) => cell.append(...(i ? [document.createElement('br')] : []), line));
    }
  }
  return table;
}

/** The table, if the pasted HTML has nothing else. */
export function onlyTableIn(html: string): HTMLTableElement | null {
  const template = document.createElement('template');
  template.innerHTML = html;
  const nodes = Array.from(template.content.childNodes).filter(node => (node.textContent || '').trim() || (node as Element).tagName === 'TABLE' || (node as Element).querySelector?.('img'));
  return nodes.length === 1 && (nodes[0] as Element).tagName === 'TABLE' ? (nodes[0] as HTMLTableElement) : null;
}

/** Inserts a pasted table. In a cell, it fills this cell and those beside and below it, as in a spreadsheet. */
export function pasteTable(editorEl: HTMLElement, pasted: HTMLTableElement): void {
  const source = gridOf(pasted);
  const width = Math.max(0, ...source.map(row => row.length));
  if (!width) return;
  const selection = editorWindow().getSelection();
  saveUndoState(editorEl);

  if (source.length === 1 && width === 1) {
    editorDocument().execCommand('insertHTML', false, source[0][0].innerHTML);
  } else {
    const cell = cellAtCaret(editorEl);
    const table = cell?.closest('table');
    if (cell && table) {
      const top = Array.from(table.rows).indexOf(cell.parentElement as HTMLTableRowElement);
      const left = gridOf(table)[top].indexOf(cell);
      while (table.rows.length < top + source.length) insertRowAt(table, table.rows.length);
      while (Math.max(...gridOf(table).map(row => row.length)) < left + width) insertColumnAt(table, Math.max(...gridOf(table).map(row => row.length)));
      const target = gridOf(table);
      const seen = new Set<Cell>();
      source.forEach((row, r) => {
        for (let c = 0; c < width; c++) {
          const to = target[top + r]?.[left + c];
          const from = row[c];
          if (!to) continue;
          to.innerHTML = from && !seen.has(from) && from.innerHTML.trim() ? from.innerHTML : '<br>';
          if (from) seen.add(from);
        }
      });
      const last = target[top + source.length - 1]?.[left + width - 1];
      if (last) {
        const end = editorDocument().createRange();
        end.selectNodeContents(last);
        end.collapse(!hasContent(last));
        selection?.removeAllRanges();
        selection?.addRange(end);
      }
    } else {
      if (selection && !selection.isCollapsed) editorDocument().execCommand('delete', false);
      pasted.style.cssText = TABLE_STYLE;
      Array.from(pasted.rows).forEach(row => Array.from(row.cells).forEach(item => {
        const align = item.style.textAlign;
        item.style.cssText = CELL_STYLE;
        if (align) item.style.textAlign = align;
        if (!item.innerHTML.trim()) item.innerHTML = '<br>';
      }));
      insertBlockHtml(editorEl, pasted.outerHTML);
    }
  }
  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
}
