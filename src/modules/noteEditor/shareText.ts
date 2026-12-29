// A note as text for chats and as HTML for mails.

declare function t(key: string, params?: Record<string, unknown> | string): string;

const isBlock = (el: Element): boolean => /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE|PRE|HR|FIGURE|FIGCAPTION|SECTION)$/.test(el.tagName);

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, 'text/html').body;
}

/** Puts the signs of a format around the text, but not around the spaces at its ends. */
function wrap(text: string, sign: string): string {
  const [, before, inner, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) || ['', '', text, ''];
  return inner ? `${before}${sign}${inner}${sign}${after}` : text;
}

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent || '').replace(/\u200B/g, '').replace(/[ \t\r\n\u00A0]+/g, ' ');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  if (el.matches('.note-math, .note-math-block')) return el.dataset.latex || el.textContent || '';
  if (el.matches('.pill-decision')) return `📜 *${t('editor.insertDecisionTitle')}:*`;
  if (el.matches('.note-todo-badge:not(.owner-tag), script, style')) return el.matches('.note-todo-badge') ? '✅' : '';
  if (el.tagName === 'BR') return '\n';
  if (el.tagName === 'INPUT') return (el as HTMLInputElement).type === 'checkbox' ? ((el as HTMLInputElement).checked ? '☑ ' : '☐ ') : '';
  const text = Array.from(el.childNodes).map(inline).join('');
  if (/^(STRONG|B)$/.test(el.tagName)) return wrap(text, '*');
  if (/^(EM|I)$/.test(el.tagName)) return wrap(text, '_');
  if (/^(S|STRIKE|DEL)$/.test(el.tagName)) return wrap(text, '~');
  if (el.tagName === 'CODE') return wrap(text, '`');
  const href = el.tagName === 'A' ? el.getAttribute('href') || '' : '';
  return /^(https?:|mailto:)/i.test(href) && href !== text.trim() && href.replace(/\/$/, '') !== text.trim() ? `${text} (${href})` : text;
}

/** Columns of the same width, because chats show no tables. */
function tableText(table: HTMLTableElement): string {
  const rows = Array.from(table.rows).map(row => Array.from(row.cells).map(cell => (blocks(cell, '').join(' ') || '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim()));
  const widths: number[] = [];
  rows.forEach(row => row.forEach((text, i) => { widths[i] = Math.max(widths[i] || 0, text.length); }));
  return ['```', ...rows.map(row => row.map((text, i) => text.padEnd(widths[i])).join(' | ').trimEnd()), '```'].join('\n');
}

function listText(list: Element, indent: string): string {
  let number = Number(list.getAttribute('start')) || 1;
  return Array.from(list.children).map(li => {
    if (/^(UL|OL)$/.test(li.tagName)) return listText(li, `${indent}    `);
    const hasCheckbox = !!li.querySelector(':scope > input[type="checkbox"]');
    const sign = list.tagName === 'OL' ? `${number++}. ` : hasCheckbox ? '' : '• ';
    const [first = '', ...rest] = blocks(li, `${indent}    `);
    return [`${indent}${sign}${first.trim()}`, ...rest].join('\n');
  }).join('\n');
}

function blocks(container: Element, indent: string): string[] {
  const result: string[] = [];
  let line = '';
  const endLine = (): void => {
    if (line.trim()) result.push(line.replace(/ *\n */g, '\n').trim());
    line = '';
  };
  for (const node of Array.from(container.childNodes)) {
    const el = node as HTMLElement;
    if (node.nodeType !== Node.ELEMENT_NODE || !isBlock(el)) {
      line += inline(node);
      continue;
    }
    endLine();
    if (el.matches('.note-math-block')) result.push(inline(el));
    else if (/^H[12]$/.test(el.tagName)) result.push(wrap(blocks(el, indent).join(' ').replace(/\*/g, ''), '*'));
    else if (/^H[3-6]$/.test(el.tagName)) result.push(wrap(blocks(el, indent).join(' ').replace(/_/g, ''), '_'));
    else if (/^(UL|OL)$/.test(el.tagName)) result.push(listText(el, indent));
    else if (el.tagName === 'TABLE') result.push(tableText(el as HTMLTableElement));
    else if (el.tagName === 'PRE') result.push(`\`\`\`\n${(el.textContent || '').replace(/\n+$/, '')}\n\`\`\``);
    else if (el.tagName === 'BLOCKQUOTE') result.push(blocks(el, indent).join('\n').split('\n').map(text => `> ${text}`).join('\n'));
    else if (el.tagName === 'HR') result.push('———');
    else result.push(...blocks(el, indent));
  }
  endLine();
  return result;
}

/** The note for Slack and Teams. */
export function chatText(html: string): string {
  return blocks(parse(html), '').join('\n\n');
}

/** The note for a mail, which knows neither the colours of the app nor checkboxes. */
export function mailHtml(html: string): string {
  const body = parse(html);
  body.querySelectorAll('input[type="checkbox"]').forEach(box => box.replaceWith((box as HTMLInputElement).checked ? '☑ ' : '☐ '));
  body.querySelectorAll<HTMLElement>('table').forEach(table => { table.style.cssText = 'border-collapse: collapse; margin: 10px 0;'; });
  body.querySelectorAll<HTMLElement>('td, th').forEach(cell => {
    const align = cell.style.textAlign;
    cell.style.cssText = `border: 1px solid #cbd5e1; padding: 6px 10px;${align ? ` text-align: ${align};` : ''}`;
  });
  body.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
  return body.innerHTML;
}
