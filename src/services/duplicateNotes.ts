// Finds notes that exist twice under different ids, when a folder is merged into the cloud vault.

interface NoteContent {
  title?: string;
  mainHTML?: string;
  summary?: string;
  workstream?: string;
  workstreams?: readonly string[];
  group_tags?: readonly string[];
  major_topic_tags?: readonly string[];
  topic_tags?: readonly string[];
  extra_tags?: readonly string[];
}

const normalize = (value: unknown): string => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

export const duplicateKey = (title: unknown, date: unknown): string => `${normalize(date)}\n${normalize(title)}`;

/** What a reader sees: the text, images, links and checkmarks, but not the formatting. */
function readContent(html: string | undefined): string {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const parts: string[] = [];
  const read = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent || '');
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      readElement(node as Element);
    }
  };
  const readElement = (element: Element): void => {
    const isBlock = !/^(a|abbr|b|code|em|font|i|mark|s|small|span|strong|sub|sup|u|del|ins)$/i.test(element.tagName);
    if (isBlock) parts.push(' ');
    for (const name of ['src', 'href', 'checked', 'data-checked', 'data-note-id']) {
      if (element.hasAttribute(name)) parts.push(` [${name}=${element.getAttribute(name)}] `);
    }
    element.childNodes.forEach(read);
    if (isBlock) parts.push(' ');
  };
  doc.body.childNodes.forEach(read);
  return normalize(parts.join(''));
}

const labelsOf = (note: NoteContent): string[] =>
  [note.group_tags, note.major_topic_tags, note.topic_tags, note.extra_tags, note.workstreams, [note.workstream || '']]
    .flatMap((labels, kind) => (labels || []).filter(Boolean).map((label) => `${Math.min(kind, 4)}:${normalize(label)}`));

/** Whether nothing gets lost without `note`, because `other` has all of it. Empty notes never count as duplicates. */
export function isDuplicateNote(note: NoteContent, other: NoteContent): boolean {
  if (normalize(note.title) !== normalize(other.title)) return false;
  const content = readContent(note.mainHTML);
  if (!content || content !== readContent(other.mainHTML)) return false;
  const summary = readContent(note.summary);
  if (summary && summary !== readContent(other.summary)) return false;
  const otherLabels = new Set(labelsOf(other));
  return labelsOf(note).every((label) => otherLabels.has(label));
}

export type NoteReplacements = ReadonlyMap<string, { id: string; path: string }>;

const unescapeAttribute = (value: string): string =>
  value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function redirectText(text: string, replacements: NoteReplacements): string {
  return text
    .replace(/(?<![\w/-])notes\/([^"'<>\n]+?)\.html/g, (link, id: string) => replacements.get(unescapeAttribute(id))?.path ?? link)
    .replace(/(\bdata-note-id=)(["'])(.*?)\2/g, (link, name: string, quote: string, id: string) => {
      const replacement = replacements.get(unescapeAttribute(id));
      return replacement ? `${name}${quote}${replacement.id}${quote}` : link;
    });
}

/** A copy of notes, events, tasks or other data in which links to replaced notes lead to the notes that stay. */
export function redirectNoteLinks<T>(data: T, replacements: NoteReplacements, field = ''): T {
  if (replacements.size === 0) return data;
  if (typeof data === 'string') {
    const replacement = /note|source/i.test(field) ? replacements.get(data) : undefined;
    return (replacement?.id ?? redirectText(data, replacements)) as T;
  }
  if (Array.isArray(data)) {
    const list = data.map((item: unknown) => redirectNoteLinks(item, replacements, field));
    const isChanged = list.some((item, index) => typeof item === 'string' && item !== data[index]);
    return (isChanged ? [...new Set(list)] : list) as T;
  }
  if (data && typeof data === 'object') {
    // Entries of a list of notes name them in `id`
    return Object.fromEntries(Object.entries(data).map(([key, value]) =>
      [key, redirectNoteLinks(value, replacements, key === 'id' ? field : key)])) as T;
  }
  return data;
}
