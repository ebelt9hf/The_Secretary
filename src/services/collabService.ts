/**
 * Pure domain service for Collab (colleagues, org hierarchy), Workstreams, and Decisions (Step 3.6c).
 * Zero DOM or UI dependencies.
 */

export interface ColleagueDomainRecord {
  id: string;
  label?: string;
  name?: string;
  managerId?: string | null;
  teamId?: string | null;
  important?: boolean;
}

export interface DecisionDomainItem {
  text: string;
  status?: string;
  major_topic_tags?: string[];
  noteTitle?: string;
  date?: string;
}

export function normalizeCollaboratorKey(name: string | null | undefined): string {
  return (name || '').trim().toLowerCase();
}

export function normalizeColleagueLabel(value: unknown): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toColleagueSlug(value: unknown): string {
  const base = normalizeColleagueLabel(value).toLowerCase();
  const cleaned = base
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'colleague';
}

export function looksLikeSyntheticColleagueToken(value: unknown): boolean {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/^col-[a-z0-9-]+$/i.test(raw)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) {
    return true;
  }
  if (/^\d+$/.test(raw)) return true;
  return false;
}

function scoreColleagueLabel(label: string): number {
  const text = String(label || '').trim();
  if (!text) return -1000;
  let score = 0;
  if (!looksLikeSyntheticColleagueToken(text)) score += 100;
  if (/[A-Z]/.test(text)) score += 10;
  if (/\s/.test(text)) score += 2;
  score -= Math.max(0, text.length - 24) * 0.2;
  return score;
}

export function pickPreferredColleagueLabel(
  existing: unknown,
  candidate: unknown,
): string {
  const a = normalizeColleagueLabel(existing);
  const b = normalizeColleagueLabel(candidate);
  if (!a) return b;
  if (!b) return a;
  const sa = scoreColleagueLabel(a);
  const sb = scoreColleagueLabel(b);
  if (sb > sa) return b;
  if (sa > sb) return a;
  return b.length < a.length ? b : a;
}

/** Walks up `managerId` links without infinite loops on cycles. */
export function getColleagueManagerChain(
  byId: ReadonlyMap<string, ColleagueDomainRecord>,
  colleagueId: string,
): ColleagueDomainRecord[] {
  const chain: ColleagueDomainRecord[] = [];
  const visited = new Set<string>([colleagueId]);
  let current = byId.get(colleagueId);
  while (current?.managerId) {
    const mgrId = current.managerId;
    if (visited.has(mgrId)) break;
    visited.add(mgrId);
    const manager = byId.get(mgrId);
    if (!manager) break;
    chain.push(manager);
    current = manager;
  }
  return chain;
}

export function getColleagueDirects(
  byId: ReadonlyMap<string, ColleagueDomainRecord>,
  colleagueId: string,
): ColleagueDomainRecord[] {
  const directs: ColleagueDomainRecord[] = [];
  for (const record of byId.values()) {
    if (record.id !== colleagueId && record.managerId === colleagueId) {
      directs.push(record);
    }
  }
  return directs;
}

export function getColleaguePeers(
  byId: ReadonlyMap<string, ColleagueDomainRecord>,
  colleagueId: string,
): ColleagueDomainRecord[] {
  const target = byId.get(colleagueId);
  if (!target?.managerId) return [];
  const peers: ColleagueDomainRecord[] = [];
  for (const record of byId.values()) {
    if (record.id !== colleagueId && record.managerId === target.managerId) {
      peers.push(record);
    }
  }
  return peers;
}

export function getNoteWorkstreamNames(note: {
  workstream?: string;
  workstreams?: readonly string[];
  major_topic_tags?: readonly string[];
}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown) => {
    for (const part of String(raw || '').split(',')) {
      const clean = part.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  };
  if (Array.isArray(note.workstreams)) {
    for (const ws of note.workstreams) add(ws);
  }
  add(note.workstream);
  return out;
}

export function getPrimaryNoteWorkstream(note: {
  workstream?: string;
  workstreams?: readonly string[];
  major_topic_tags?: readonly string[];
} | null | undefined): string {
  if (!note) return '';
  return getNoteWorkstreamNames(note)[0] || '';
}

export function filterDecisionsByQueryAndStatus<T extends DecisionDomainItem>(
  decisions: readonly T[],
  options: { query?: string; status?: string; workstream?: string } = {},
): T[] {
  const query = String(options.query || '').trim().toLowerCase();
  const status = String(options.status || '').trim().toLowerCase();
  const workstream = String(options.workstream || '').trim().toLowerCase();

  return decisions.filter((item) => {
    if (status && String(item.status || 'active').toLowerCase() !== status) return false;
    if (
      workstream &&
      !(item.major_topic_tags || []).some((t) => t.toLowerCase() === workstream)
    ) {
      return false;
    }
    if (query) {
      const hay = `${item.text || ''} ${item.noteTitle || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}
