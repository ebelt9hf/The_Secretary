// Finds the people that a field can offer.
import type { OverlayColleagueRecord } from './types';

declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function getAllColleagueRecords(opts?: Record<string, unknown>): OverlayColleagueRecord[];
declare function getAllKnownCollaboratorNames(): string[];
declare function getCollaboratorDisplayName(idOrName: string): string;
declare function isUserCollaborator(name: string): boolean;

export function getDelegationCollaborators(options: { includeMe?: boolean } = {}): Array<{ id: string; label: string }> {
  const includeMe = options.includeMe === true;
  const records = (typeof getAllColleagueRecords === 'function')
    ? getAllColleagueRecords({ includeMe: true, includeHidden: false })
    : [];

  // Single source of truth: only the colleague DB records.
  return records
    .filter(rec => includeMe || rec.id !== 'me')
    .map(rec => ({ id: String(rec.id || ''), label: String(rec.label || rec.id || '') }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function normalizeCollaboratorSelection(value: string, options: { includeMe?: boolean; allowCreate?: boolean } = {}): { id: string; label: string } | null {
  const includeMe = options.includeMe === true;
  const allowCreate = options.allowCreate === true;
  const clean = String(value || '').trim();
  if (!clean) return includeMe ? { id: 'me', label: (typeof getCollaboratorDisplayName === 'function' ? getCollaboratorDisplayName('me') : '') || 'Me' } : null;

  const known = getDelegationCollaborators({ includeMe });
  const exactById = known.find(item => item.id === clean);
  if (exactById) return exactById;

  const exactByLabel = known.find(item => item.label.toLowerCase() === clean.toLowerCase());
  if (exactByLabel) return exactByLabel;

  const resolvedId = (typeof resolveColleagueId === 'function')
    ? resolveColleagueId(clean, { allowCreate, allowMe: includeMe })
    : '';
  if (resolvedId) {
    const label = typeof getColleagueLabelById === 'function'
      ? getColleagueLabelById(resolvedId, clean)
      : clean;
    return { id: resolvedId, label };
  }

  if (includeMe && isUserCollaborator(clean)) {
    return { id: 'me', label: (typeof getCollaboratorDisplayName === 'function' ? getCollaboratorDisplayName('me') : '') || 'Me' };
  }
  return null;
}

export function getKnownCollaboratorRecords(options: { includeMe?: boolean; includeHidden?: boolean } = {}): Array<{ id: string; label: string }> {
  const includeMe = options.includeMe !== false;
  const includeHidden = options.includeHidden !== false;

  if (typeof getAllColleagueRecords === 'function') {
    return getAllColleagueRecords({ includeMe, includeHidden })
      .map(rec => ({
        id: String(rec.id || '').trim(),
        label: String(rec.label || rec.id || '').trim()
      }))
      .filter(rec => rec.label)
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  if (typeof getAllKnownCollaboratorNames === 'function') {
    return getAllKnownCollaboratorNames()
      .filter(Boolean)
      .map(label => ({ id: label, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  return [];
}

export function resolveCollaboratorPickerEntry(
  value: string,
  options: { includeMe?: boolean; allowCreate?: boolean; allowEphemeral?: boolean; isExact?: boolean } = {}
): { id: string; label: string } | null {
  const includeMe = options.includeMe !== false;
  const allowCreate = options.allowCreate === true;
  const allowEphemeral = options.allowEphemeral === true;
  const clean = String(value || '').trim();
  if (!clean) return null;

  const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
  const exactById = known.find(item => item.id === clean);
  if (exactById) return exactById;

  const exactByLabel = known.find(item => item.label.toLowerCase() === clean.toLowerCase());
  if (exactByLabel) return exactByLabel;

  const resolvedId = (typeof resolveColleagueId === 'function')
    ? resolveColleagueId(clean, { allowCreate, allowMe: includeMe })
    : '';
  if (resolvedId) {
    const label = typeof getColleagueLabelById === 'function'
      ? getColleagueLabelById(resolvedId, clean)
      : clean;
    return { id: resolvedId, label };
  }

  if (!options.isExact) {
    const prefixMatch = known.find(item => item.label.toLowerCase().startsWith(clean.toLowerCase()));
    if (prefixMatch && !allowCreate) return prefixMatch;

    const subMatch = known.find(item => item.label.toLowerCase().includes(clean.toLowerCase()));
    if (subMatch && !allowCreate) return subMatch;
  }

  if (allowCreate || allowEphemeral) return { id: clean, label: clean };
  return null;
}
