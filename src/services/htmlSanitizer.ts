import DOMPurify from 'dompurify';

/**
 * The one filter for HTML that the app did not write itself: notes, AI answers, pasted and imported text.
 * It removes everything that could run code, and the attributes that trigger the app's own actions.
 */
export interface SanitizeOptions {
  /**
   * For AI answers: a picture address could carry private text to a stranger's server as soon as it is
   * shown, so pictures from the internet become links that only load when the user opens them.
   */
  blockRemoteMedia?: boolean;
  /** The note the AI worked on: pictures it already contained are the user's own and stay. */
  originalHtml?: string;
}

const ADD_TAGS = ['include'];
const ADD_ATTR = ['contenteditable', 'spellcheck', 'target', 'viewbox'];
// Styles would apply to the whole app; forms could send what the user types to another site.
const FORBID_TAGS = ['style', 'form', 'link', 'meta', 'base', 'iframe', 'object', 'embed', 'animate', 'set', 'animatemotion', 'animatetransform'];
const MEDIA_TAGS = ['video', 'audio', 'source', 'track', 'picture', 'image', 'feimage', 'use'];
const ALLOWED_URI_REGEXP =
  /^(?:(?:https?|ftps?|mailto|tel|callto|sms|cid|xmpp|matrix|note|file|app|blob|webcal|msteams|zoommtg|slack|obsidian|onenote|vscode):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

const isLocalAddress = (url: string): boolean => {
  // Browsers ignore spaces and control characters here and read a backslash as a slash
  // eslint-disable-next-line no-control-regex
  const clean = url.replace(/[\u0000-\u0020\u007f-\u00a0]/g, '').replace(/\\/g, '/');
  return !clean.startsWith('//') && (/^(?:data:image\/|blob:|app:)/i.test(clean) || !/^[a-z][a-z0-9+.-]*:/i.test(clean));
};

let isBlockingRemoteMedia = false;
let knownPictures = new Set<string>();
let isReady = false;

function prepare(): void {
  if (isReady) return;
  isReady = true;
  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    // The app's own buttons use these (see inlineActions); foreign HTML must not press them.
    if (data.attrName.startsWith('data-on-')) data.keepAttr = false;
    if (isBlockingRemoteMedia && (data.attrName === 'srcset' || data.attrName === 'background')) data.keepAttr = false;
    // `\` can spell "url" in a way that a search does not find
    if (isBlockingRemoteMedia && data.attrName === 'style' && /url|image|src|\\/i.test(data.attrValue)) data.keepAttr = false;
  });
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!isBlockingRemoteMedia || node.nodeName !== 'IMG') return;
    const src = node.getAttribute('src');
    if (src === null || isLocalAddress(src) || knownPictures.has(src)) return;
    const link = node.ownerDocument.createElement('a');
    link.setAttribute('href', src);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.textContent = node.getAttribute('alt') || src;
    node.removeAttribute('src');
    node.parentNode?.replaceChild(link, node);
  });
}

function pictureAddresses(html: string): Set<string> {
  if (!/<img/i.test(html)) return new Set();
  const images = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img[src]');
  return new Set(Array.from(images, (img) => img.getAttribute('src') || ''));
}

export function sanitizeUntrustedHtml(html: unknown, { blockRemoteMedia = false, originalHtml = '' }: SanitizeOptions = {}): string {
  if (typeof html !== 'string' || !html) return '';
  // Without a DOM the library returns its input unchanged, so show the markup as text instead.
  if (!DOMPurify.isSupported) return html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  prepare();
  isBlockingRemoteMedia = blockRemoteMedia;
  knownPictures = blockRemoteMedia ? pictureAddresses(originalHtml) : new Set();
  try {
    return DOMPurify.sanitize(html, {
      ADD_TAGS,
      ADD_ATTR,
      ALLOWED_URI_REGEXP,
      FORBID_TAGS: blockRemoteMedia ? [...FORBID_TAGS, ...MEDIA_TAGS] : FORBID_TAGS,
      FORBID_ATTR: ['formaction', 'action', 'ping'],
    });
  } finally {
    isBlockingRemoteMedia = false;
  }
}

// Earlier versions of the app wrote these into notes. They are blocked like all others, but no reason to warn.
const OWN_OLD_HANDLER =
  /^\s*(?:event\.(?:stopPropagation|preventDefault)\(\);?\s*)*(?:window\.)?(?:openNestedNote|(?:accept|reject)Inline\w+)\([^()]*\);?\s*(?:return false;?)?\s*$/;

/** Whether HTML, such as a note file, holds anything that could run code. Only tells: the filter above removes it. */
export function containsCode(html: unknown): boolean {
  if (typeof html !== 'string' || !/<(?:script|iframe|object|embed)|\son\w+\s*=|script\s*:|srcdoc|&#|&(?:colon|tab|newline);/i.test(html)) return false;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (doc.querySelector('script:not([type="application/json"], [type="application/ld+json"]), iframe, object, embed')) return true;
  return Array.from(doc.querySelectorAll('*')).some((element) =>
    Array.from(element.attributes).some(({ name, value }) => {
      if (/^on/i.test(name)) return !OWN_OLD_HANDLER.test(value);
      // eslint-disable-next-line no-control-regex
      return /^(?:javascript|vbscript|data:text\/html)/i.test(value.replace(/[\u0000-\u0020]/g, '')) && /^(?:xlink:)?(?:href|src|action|formaction|to|values)$/i.test(name);
    }),
  );
}

/** For text that comes from an AI, before it is shown or put into a note. */
export function sanitizeAiHtml(html: unknown, originalHtml = ''): string {
  return sanitizeUntrustedHtml(html, { blockRemoteMedia: true, originalHtml });
}
