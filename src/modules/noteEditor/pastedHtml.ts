// Cleans text that is pasted from elsewhere.

declare const _assetDataUrlCache: Map<string, string>;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function sanitizeHtmlContent(html: string): string;

/* ── HTML Paste Sanitizer (Merge Formatting) ── */
export function sanitizePastedHTML(htmlString: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  const container = doc.body;

  const allowedTags = new Set([
    'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'mark', 'code', 'a',
    'ul', 'ol', 'li', 'p', 'br', 'h1', 'h2', 'h3', 'blockquote',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption', 'pre', 'input'
  ]);

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.cloneNode(true);
    }
    
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const tagName = el.tagName.toLowerCase();
      
      if (allowedTags.has(tagName)) {
        const cleanEl = document.createElement(tagName);
        
        if (tagName === 'a') {
          const href = el.getAttribute('href');
          if (href) cleanEl.setAttribute('href', href);
          cleanEl.setAttribute('target', '_blank');
        } else if (tagName === 'img') {
          const src = el.getAttribute('src');
          const alt = el.getAttribute('alt');
          const width = el.getAttribute('width');
          const height = el.getAttribute('height');
          const dataAssetPath = el.getAttribute('data-asset-path');
          const style = el.getAttribute('style');
          const newId = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
          cleanEl.setAttribute('data-id', newId);
          if (alt) cleanEl.setAttribute('alt', alt);
          if (width) cleanEl.setAttribute('width', width);
          if (height) cleanEl.setAttribute('height', height);
          if (dataAssetPath) cleanEl.setAttribute('data-asset-path', dataAssetPath);
          if (style) cleanEl.setAttribute('style', style);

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
          const type = el.getAttribute('type');
          if (type === 'checkbox') {
            cleanEl.setAttribute('type', 'checkbox');
            if ((el as HTMLInputElement).checked || el.hasAttribute('checked')) {
              cleanEl.setAttribute('checked', 'checked');
            }
          }
        }
        
        if (el.classList.contains('note-todo') || el.classList.contains('note-todo-text')) {
          cleanEl.className = el.className;
          for (const attr of el.attributes) {
            if (attr.name.startsWith('data-todo-')) {
              cleanEl.setAttribute(attr.name, attr.value);
            }
          }
        } else if (el.classList.contains('note-decision-wrapper') || el.classList.contains('note-decision-text')) {
          cleanEl.className = el.className;
          for (const attr of el.attributes) {
            if (attr.name.startsWith('data-decision-')) {
              cleanEl.setAttribute(attr.name, attr.value);
            }
          }
        } else if (el.classList.contains('note-highlight')) {
          cleanEl.className = 'note-highlight';
        } else if (el.classList.contains('pill-mention')) {
          cleanEl.className = el.className;
          const label = el.getAttribute('data-colleague-label');
          const id = el.getAttribute('data-colleague-id');
          if (label) cleanEl.setAttribute('data-colleague-label', label);
          if (id) cleanEl.setAttribute('data-colleague-id', id);
        }

        for (let i = 0; i < el.childNodes.length; i++) {
          const cleanedChild = cleanNode(el.childNodes[i]);
          if (cleanedChild) cleanEl.appendChild(cleanedChild);
        }
        
        return cleanEl;
      } else {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < el.childNodes.length; i++) {
          const cleanedChild = cleanNode(el.childNodes[i]);
          if (cleanedChild) frag.appendChild(cleanedChild);
        }
        return frag;
      }
    }
    return null;
  }

  const fragment = document.createDocumentFragment();
  while (container.firstChild) {
    const cleaned = cleanNode(container.firstChild);
    if (cleaned) fragment.appendChild(cleaned);
    container.removeChild(container.firstChild);
  }
  
  const tempDiv = document.createElement('div');
  tempDiv.appendChild(fragment);
  const resultHTML = tempDiv.innerHTML;
  if (typeof sanitizeHtmlContent === 'function') {
    return sanitizeHtmlContent(resultHTML);
  }
  return resultHTML;
}
