/**
 * Pure domain service for Notes metadata, decisions normalization, and manifest merging (Step 3.6a).
 * Zero DOM or UI dependencies.
 */

export interface NoteDecisionInput {
  text?: string;
  status?: string;
  isLinked?: boolean;
  major_topic_tags?: string[];
  authority?: string;
  impact?: string;
  rationale?: string;
  context?: string;
}

export interface NormalizedNoteDecision {
  text: string;
  status: 'active' | 'superseded' | 'proposed';
  isLinked: boolean;
  major_topic_tags: string[];
  authority: string;
  impact: string;
  rationale: string;
  context: string;
}

export interface NoteStats {
  todoMarkers: number;
  mentions: number;
  decisions: number;
}

export interface NoteManifestInput {
  id?: string;
  path?: string;
  title?: string;
  workstream?: string;
  workstreams?: string[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
  date?: string;
  modified?: string;
  preview?: string;
  summary?: string;
  decisionsReady?: boolean;
  decisions?: NoteDecisionInput[];
  stats?: Partial<NoteStats>;
  reviewed?: boolean;
}

export interface NormalizedNoteMetadata {
  id: string;
  path: string;
  title: string;
  workstream: string;
  workstreams: string[];
  group_tags: string[];
  major_topic_tags: string[];
  topic_tags: string[];
  extra_tags: string[];
  date: string;
  modified: string;
  preview: string;
  summary: string;
  decisionsReady: boolean;
  decisions: NormalizedNoteDecision[];
  stats: NoteStats;
  reviewed: boolean;
}

/** Extract plain text from an HTML string using token-safe string stripping. */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return '';
  const text = html.replace(/<\/?[a-zA-Z!/][^>]*>/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

export function normalizeMetadataDecisionText(rawText: string | null | undefined): string {
  if (!rawText) return '';
  let text = String(rawText);
  text = text.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  text = text.replace(
    /\((?:reference|r[ée]f[ée]rence|supersedes|remplace)\s*:\s*"[^"]*"\)\s*$/i,
    '',
  );
  text = text
    .replace(/^[\s*\-+]+(?:\s+|$)/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/^"+|"+$/g, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

export function isMeaningfulMetadataDecisionText(text: string | null | undefined): boolean {
  if (!text) return false;
  if (text.length < 4) return false;
  if (!/[\p{L}\p{N}]/u.test(text)) return false;
  const punctuationNoise = text.replace(/[\p{L}\p{N}\s]/gu, '');
  if (punctuationNoise.length > 0 && punctuationNoise.length >= text.length * 0.6) return false;
  return true;
}

export function normalizeMetadataDecisions(
  decisions: NoteDecisionInput[] | null | undefined,
): NormalizedNoteDecision[] {
  const out: NormalizedNoteDecision[] = [];
  const seen = new Set<string>();
  for (const entry of decisions || []) {
    const statusRaw = String(entry?.status || 'active').toLowerCase();
    const status: 'active' | 'superseded' | 'proposed' =
      statusRaw === 'superseded' || statusRaw === 'proposed' ? statusRaw : 'active';
    const text = normalizeMetadataDecisionText(entry?.text || '');
    if (!isMeaningfulMetadataDecisionText(text)) continue;
    const isLinked = Boolean(entry?.isLinked);
    const major_topic_tags = Array.isArray(entry?.major_topic_tags)
      ? entry.major_topic_tags.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const authority = entry?.authority || '';
    const impact = entry?.impact || '';
    const rationale = entry?.rationale || entry?.context || '';
    const key = `${status}::${isLinked ? '1' : '0'}::${text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      text,
      status,
      isLinked,
      major_topic_tags,
      authority,
      impact,
      rationale,
      context: rationale,
    });
  }
  return out;
}

export function manifestEntryScore(entry: NoteManifestInput | null | undefined): number {
  if (!entry) return 0;
  let score = 0;
  if ((entry.group_tags || []).length) score += 8;
  if ((entry.major_topic_tags || []).length) score += 8;
  if ((entry.topic_tags || []).length) score += 4;
  if ((entry.extra_tags || []).length) score += 2;
  if (entry.date) score += 1;
  if (entry.modified) score += 1;
  return score;
}

export function mergeManifestEntries(
  a: NoteManifestInput,
  b: NoteManifestInput,
): NoteManifestInput {
  const preferred = manifestEntryScore(b) >= manifestEntryScore(a) ? b : a;
  const preferredDecisions = Array.isArray(b.decisions)
    ? b.decisions
    : Array.isArray(a.decisions)
      ? a.decisions
      : [];
  const preferredDecisionReady = b.decisionsReady === true || a.decisionsReady === true;
  return {
    id: preferred.id || a.id || b.id || '',
    title: preferred.title || a.title || b.title || '',
    path: preferred.path || a.path || b.path || '',
    group_tags: [...new Set([...(a.group_tags || []), ...(b.group_tags || [])])],
    major_topic_tags: [...new Set([...(a.major_topic_tags || []), ...(b.major_topic_tags || [])])],
    topic_tags: [...new Set([...(a.topic_tags || []), ...(b.topic_tags || [])])],
    extra_tags: [...new Set([...(a.extra_tags || []), ...(b.extra_tags || [])])],
    date: preferred.date || a.date || b.date || '',
    modified: preferred.modified || a.modified || b.modified || '',
    preview: preferred.preview || a.preview || b.preview || '',
    summary: preferred.summary || a.summary || b.summary || '',
    decisionsReady: preferredDecisionReady,
    decisions: normalizeMetadataDecisions(preferredDecisions),
    stats: {
      todoMarkers: Number(preferred.stats?.todoMarkers || a.stats?.todoMarkers || b.stats?.todoMarkers || 0),
      mentions: Number(preferred.stats?.mentions || a.stats?.mentions || b.stats?.mentions || 0),
      decisions: preferredDecisionReady
        ? normalizeMetadataDecisions(preferredDecisions).length
        : Number(preferred.stats?.decisions || a.stats?.decisions || b.stats?.decisions || 0),
    },
    reviewed: a.reviewed === true || b.reviewed === true,
  };
}

export function normalizeManifestEntries(
  entries: NoteManifestInput[] | null | undefined,
): NoteManifestInput[] {
  const byPath = new Map<string, NoteManifestInput>();
  for (const entry of entries || []) {
    if (!entry || !entry.path) continue;
    const current = byPath.get(entry.path);
    byPath.set(entry.path, current ? mergeManifestEntries(current, entry) : { ...entry });
  }
  return [...byPath.values()];
}

export function normalizeMetadataEntry(
  entry: NoteManifestInput | null | undefined,
): NormalizedNoteMetadata | null {
  if (!entry || !entry.path) return null;
  const hasDecisionsField = Object.prototype.hasOwnProperty.call(entry, 'decisions');
  const normalizedDecisions = normalizeMetadataDecisions(hasDecisionsField ? entry.decisions : []);
  const decisionsReady = entry.decisionsReady === true || hasDecisionsField;
  const resolvedDecisionCount = decisionsReady
    ? normalizedDecisions.length
    : Number(entry.stats?.decisions || 0);
  return {
    id: entry.id || '',
    path: entry.path,
    title: entry.title || '',
    workstream: entry.workstream || '',
    workstreams: Array.isArray(entry.workstreams)
      ? [...entry.workstreams]
      : entry.workstream
        ? entry.workstream
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    group_tags: [...(entry.group_tags || [])],
    major_topic_tags: [...(entry.major_topic_tags || [])],
    topic_tags: [...(entry.topic_tags || [])],
    extra_tags: [...(entry.extra_tags || [])],
    date: entry.date || '',
    modified: entry.modified || '',
    preview: entry.preview || '',
    summary: entry.summary || '',
    decisionsReady,
    decisions: normalizedDecisions,
    stats: {
      todoMarkers: Number(entry.stats?.todoMarkers || 0),
      mentions: Number(entry.stats?.mentions || 0),
      decisions: resolvedDecisionCount,
    },
    reviewed: entry.reviewed === true,
  };
}

export function manifestEntryToMetadata(
  entry: NoteManifestInput | null | undefined,
): NormalizedNoteMetadata | null {
  if (!entry) return null;
  return normalizeMetadataEntry({
    ...entry,
    preview: entry.preview || '',
    decisionsReady: entry.decisionsReady === true,
    decisions: entry.decisions || [],
    stats: entry.stats || { todoMarkers: 0, mentions: 0, decisions: 0 },
  });
}
