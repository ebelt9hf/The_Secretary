// Cleans text that is pasted from elsewhere.
import { isTextNode } from '../../services/nodes';
import { removeTypedMarker } from './lists';

declare const _assetDataUrlCache: Map<string, string>;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function generateTodoId(): string;
declare function sanitizeHtmlContent(html: string): string;

const KEPT_TAGS = new Set([
  'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'mark', 'code', 'a',
  'ul', 'ol', 'li', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'blockquote',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption', 'pre', 'input', 'sub', 'sup',
]);
const DROPPED_TAGS = new Set(['style', 'script', 'title', 'meta', 'link', 'noscript', 'template', 'colgroup', 'col', 'head']);
const LINE_TAGS = new Set(['div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'address', 'dt', 'dd', 'h4', 'h5', 'h6', 'tfoot', 'caption']);
/** The parts of tasks, decisions, mentions and formulas, which are copied within the notes. */
const OWN_PARTS = '.note-todo, .note-todo-badge, .note-todo-text, .note-decision-wrapper, .pill-decision, .note-decision-text, .pill-mention, .pill-delegation, .todo-urgency-label, .todo-urgency-label *, .note-math, .note-math-block';
const BLOCKS = 'p, div, section, article, ul, ol, table, h1, h2, h3, h4, h5, h6, blockquote, pre, hr, figure';

/** The styles of the classes in the pasted text. Excel and Word write bold and alignment only there. */
function readClassStyles(doc: Document): Map<string, string> {
  const styles = new Map<string, string>();
  doc.querySelectorAll('style').forEach(style => {
    for (const [, names, rules] of (style.textContent || '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const name of names.split(',')) {
        const found = /^\s*(?:<!--)?\s*(?:td|p|span|li)?\.([\w-]+)\s*$/i.exec(name);
        if (found) styles.set(found[1], `${styles.get(found[1]) || ''};${rules}`);
      }
    }
  });
  return styles;
}

function lastValue(css: string, name: string): string {
  const values = [...css.matchAll(new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+)`, 'gi'))];
  return (values[values.length - 1]?.[1] || '').trim().toLowerCase();
}

const isBoldValue = (value: string): boolean => /^(bold|bolder|[6-9]00)/.test(value);

/** Word writes lists as paragraphs with the bullet or number as text. */
function rebuildWordLists(root: HTMLElement): void {
  const items = Array.from(root.querySelectorAll<HTMLElement>('p')).filter(p => /mso-list\s*:\s*l\d/i.test(p.getAttribute('style') || ''));
  let previous: HTMLElement | null = null;
  let lists: HTMLElement[] = [];
  for (const p of items) {
    const level = Number(/level(\d+)/i.exec(p.getAttribute('style') || '')?.[1] || 1);
    const sign = Array.from(p.querySelectorAll<HTMLElement>('span')).find(span => /mso-list\s*:\s*ignore/i.test(span.getAttribute('style') || ''));
    const tag = /^[\s\u00A0]*(\d+|[a-z]{1,4})[.)]/i.test(sign?.textContent || '') ? 'ol' : 'ul';
    sign?.remove();
    if (!previous || p.previousElementSibling !== lists[0]) lists = [];
    lists = lists.slice(0, level);
    while (lists.length < level) {
      const list = document.createElement(tag);
      const above = lists[lists.length - 1];
      if (above) (above.lastElementChild || above.appendChild(document.createElement('li'))).appendChild(list);
      else p.before(list);
      lists.push(list);
    }
    const li = document.createElement('li');
    li.append(...Array.from(p.childNodes));
    lists[level - 1].appendChild(li);
    previous = p;
    p.remove();
  }
}

/* ── HTML Paste Sanitizer (Merge Formatting) ── */
export function sanitizePastedHTML(htmlString: string): string {
  const doc = new DOMParser().parseFromString(htmlString, 'text/html');
  const classStyles = readClassStyles(doc);
  rebuildWordLists(doc.body);

  /** Puts the text into the tags for the formats that are only given as a style. */
  function withFormats(el: HTMLElement, css: string, content: DocumentFragment): DocumentFragment {
    const tags: string[] = [];
    // The browser adds the look of the place that was copied from, such as the slant of a quote. That is no format.
    if (/-webkit-text-stroke-width/i.test(css)) return content;
    if (isBoldValue(lastValue(css, 'font-weight')) && !el.closest('h1, h2, h3, h4, h5, h6, th, b, strong')) tags.push('b');
    if (/^(italic|oblique)/.test(lastValue(css, 'font-style')) && !el.closest('i, em')) tags.push('i');
    const line = `${lastValue(css, 'text-decoration')} ${lastValue(css, 'text-decoration-line')}`;
    if (/underline/.test(line) && !el.closest('a, u')) tags.push('u');
    if (/line-through/.test(line) && !el.closest('s, strike, del')) tags.push('s');
    if (!tags.length || !(content.textContent || '').trim() || Array.from(content.children).some(child => child.matches(BLOCKS))) return content;
    let inner: Node = content;
    for (const tag of tags.reverse()) {
      const format = document.createElement(tag);
      format.appendChild(inner);
      inner = format;
    }
    const wrapped = document.createDocumentFragment();
    wrapped.appendChild(inner);
    return wrapped;
  }

  function cleanChildren(el: Element): DocumentFragment {
    const content = document.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) content.appendChild(cleaned);
    }
    return content;
  }

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      // Line breaks in the source are no text, except in code
      if (parent?.closest('pre') || /white-space:\s*pre/i.test(parent?.closest('[style*="white-space"]')?.getAttribute('style') || '')) return node.cloneNode(true);
      if (parent && /^(TABLE|THEAD|TBODY|TFOOT|TR|UL|OL)$/.test(parent.tagName) && !(node.textContent || '').trim()) return null;
      return document.createTextNode((node.textContent || '').replace(/[ \t]*[\r\n]+[ \t\r\n]*/g, ' '));
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const el = node as HTMLElement;
    const tagName = el.tagName.toLowerCase();
    if (DROPPED_TAGS.has(tagName)) return null;
    const css = `${Array.from(el.classList).map(name => classStyles.get(name) || '').join(';')};${el.getAttribute('style') || ''}`;
    if (lastValue(css, 'display') === 'none') return null;

    // Only a part of a task or decision was copied: this is text
    const pill = el.closest('.note-todo, .note-decision-wrapper');
    if (pill && !pill.querySelector('.note-todo-badge, .pill-decision')) return cleanChildren(el);

    if (el.matches(OWN_PARTS)) {
      const part = document.createElement(tagName === 'div' ? 'div' : tagName === 'strong' ? 'strong' : 'span');
      part.className = el.className;
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.startsWith('data-') || attr.name === 'contenteditable') part.setAttribute(attr.name, attr.value);
      }
      // A formula is drawn again from its text
      if (!el.matches('.note-math, .note-math-block')) part.appendChild(cleanChildren(el));
      return part;
    }

    if (!KEPT_TAGS.has(tagName)) {
      const content = withFormats(el, css, cleanChildren(el));
      if (!LINE_TAGS.has(tagName)) return content;
      if (tagName === 'tfoot') return content;
      const hasBlocks = Array.from(content.children).some(child => child.matches(BLOCKS));
      if (hasBlocks || !(content.textContent || '').trim() && !content.querySelector('img, br')) return content;
      if (el.parentElement?.closest('td, th, li, p, h1, h2, h3, pre')) {
        // No paragraph can be here, so the lines are kept apart by a line break
        if (el.nextSibling && (el.nextSibling.textContent || '').trim()) content.appendChild(document.createElement('br'));
        return content;
      }
      const line = document.createElement(/^h[456]$/.test(tagName) ? 'h3' : 'p');
      line.appendChild(content);
      return line;
    }

    // Google Docs puts the whole text into a <b> that is not bold
    if (/^(b|strong)$/.test(tagName) && lastValue(css, 'font-weight') && !isBoldValue(lastValue(css, 'font-weight'))) {
      return cleanChildren(el);
    }

    const cleanEl = document.createElement(tagName);
    if (tagName === 'a') {
      const href = el.getAttribute('href');
      if (href) cleanEl.setAttribute('href', href);
      if (el.matches('.note-link, .wiki-link')) {
        cleanEl.className = 'note-link wiki-link';
        // The browser makes a full address of the app out of it
        if (href && /^https?:.*#$/.test(href)) cleanEl.setAttribute('href', '#');
        for (const name of ['data-note-id', 'data-note-path']) if (el.hasAttribute(name)) cleanEl.setAttribute(name, el.getAttribute(name) || '');
      } else {
        cleanEl.setAttribute('target', '_blank');
      }
    } else if (tagName === 'td' || tagName === 'th') {
      for (const name of ['colspan', 'rowspan']) {
        const value = Number(el.getAttribute(name));
        if (value > 1 && value <= 1000) cleanEl.setAttribute(name, String(value));
      }
      const align = lastValue(css, 'text-align') || (el.getAttribute('align') || '').toLowerCase();
      if (/^(center|right)$/.test(align)) cleanEl.style.textAlign = align;
    } else if (tagName === 'ol') {
      for (const name of ['type', 'start']) if (el.hasAttribute(name)) cleanEl.setAttribute(name, el.getAttribute(name) || '');
    } else if (tagName === 'img') {
      const src = el.getAttribute('src');
      const dataAssetPath = el.getAttribute('data-asset-path');
      cleanEl.setAttribute('data-id', 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
      for (const name of ['alt', 'width', 'height', 'data-asset-path', 'data-pending-asset', 'style']) {
        const value = el.getAttribute(name);
        if (value) cleanEl.setAttribute(name, value);
      }

      let resolvedSrc = src;
      if (src && !src.startsWith('data:') && !src.startsWith('http://') && !src.startsWith('https://')) {
        const cache = (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null) || (typeof window !== 'undefined' && window._assetDataUrlCache ? window._assetDataUrlCache : null);
        if (cache) {
          const cached = (dataAssetPath ? cache.get(dataAssetPath) : undefined) || cache.get(src) || cache.get(src.replace(/^(\.\/|\.\.\/)+/, ''));
          if (cached) resolvedSrc = cached;
        }
      }
      if (resolvedSrc) cleanEl.setAttribute('src', resolvedSrc);
      cleanEl.setAttribute('title', (typeof t === 'function' ? t('editor.imageDblClickFullscreen') : null) || 'Double-click to view fullscreen');
    } else if (tagName === 'figure') {
      cleanEl.className = el.className || 'note-image-figure';
      const style = el.getAttribute('style');
      if (style) cleanEl.setAttribute('style', style);
    } else if (tagName === 'figcaption') {
      cleanEl.className = 'note-image-caption';
      cleanEl.setAttribute('contenteditable', 'true');
      const placeholder = el.getAttribute('data-placeholder') || (typeof t === 'function' ? t('editor.imageCaptionPlaceholder') : null) || 'Add image caption...';
      cleanEl.setAttribute('data-placeholder', placeholder);
    } else if (tagName === 'input') {
      if (el.getAttribute('type') !== 'checkbox') return null;
      cleanEl.setAttribute('type', 'checkbox');
      if ((el as HTMLInputElement).checked || el.hasAttribute('checked')) cleanEl.setAttribute('checked', 'checked');
    }
    if (el.classList.contains('note-highlight')) cleanEl.className = 'note-highlight';

    cleanEl.appendChild(withFormats(el, css, cleanChildren(el)));
    // A single paragraph in a cell or item is only its text
    if (/^(td|th|li)$/.test(tagName) && cleanEl.childNodes.length && Array.from(cleanEl.childNodes).filter(child => (child.textContent || '').trim() || child.nodeType === Node.ELEMENT_NODE).length === 1
      && cleanEl.firstElementChild?.tagName === 'P') {
      cleanEl.replaceChildren(...Array.from(cleanEl.firstElementChild.childNodes));
    }
    // Spaces at both ends of a cell come from the line breaks in the source
    if (/^(td|th)$/.test(tagName)) {
      cleanEl.querySelectorAll('br').forEach(br => {
        if (isTextNode(br.nextSibling)) br.nextSibling.data = br.nextSibling.data.replace(/^ +/, '');
      });
      if (!(cleanEl.textContent || '').trim() && !cleanEl.querySelector('img, input')) cleanEl.innerHTML = '';
    }
    return cleanEl;
  }

  const result = document.createElement('div');
  result.appendChild(cleanChildren(doc.body));
  // Blanks between the blocks would become empty lines
  if (result.querySelector(':scope > p, :scope > table, :scope > ul, :scope > ol, :scope > h1, :scope > h2, :scope > h3')) {
    Array.from(result.childNodes).forEach(node => {
      if (node.nodeType === Node.TEXT_NODE && !(node.textContent || '').trim()) node.remove();
    });
  }
  result.querySelectorAll('li').forEach(removeTypedMarker);
  if (typeof sanitizeHtmlContent === 'function') {
    return sanitizeHtmlContent(result.innerHTML);
  }
  return result.innerHTML;
}

/** A copy of a task in the same note is a new task, because two places cannot both be the text of one task. */
export function renewCopiedTasks(html: string, editorEl: HTMLElement): string {
  if (!html.includes('data-todo-id')) return html;
  const holder = document.createElement('template');
  holder.innerHTML = html;
  const used = new Set(Array.from(editorEl.querySelectorAll('[data-todo-id]')).map(el => el.getAttribute('data-todo-id')));
  holder.content.querySelectorAll('[data-todo-id]').forEach(el => {
    if (used.has(el.getAttribute('data-todo-id'))) el.setAttribute('data-todo-id', generateTodoId());
    used.add(el.getAttribute('data-todo-id'));
  });
  return holder.innerHTML;
}
