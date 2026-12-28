/**
 * Pure domain service for LLM client configuration, JSON response extraction,
 * refactor metrics, and chat context budgeting (Step 3.6d).
 * Zero DOM or UI dependencies.
 */

export interface LlmJsonParseResult<T = unknown> {
  ok: boolean;
  data: T | null;
  raw: string;
  error?: string;
}

export interface RefactorProposalMetrics {
  words: number;
  diffPercent: number;
  readMinutes: number;
}

export function stripMarkdownCodeFences(text: string): string {
  return String(text || '')
    .replace(/^```(?:json|markdown|md)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();
}

export function extractJsonPayloadFromText<T = unknown>(
  text: string | null | undefined,
): { parsed: T | null; extractedJsonPayload: string } {
  const raw = String(text || '').trim();
  if (!raw) return { parsed: null, extractedJsonPayload: '' };

  const candidates = [raw, stripMarkdownCodeFences(raw)];
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(raw.slice(firstBrace, lastBrace + 1));
  }
  const firstBracket = raw.indexOf('[');
  const lastBracket = raw.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(raw.slice(firstBracket, lastBracket + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as T;
      return { parsed, extractedJsonPayload: candidate };
    } catch {
      // try next candidate
    }
  }
  return { parsed: null, extractedJsonPayload: '' };
}

export function parseLlmJson<T = unknown>(text: string | null | undefined): LlmJsonParseResult<T> {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, data: null, raw: '', error: 'Empty text' };
  const res = extractJsonPayloadFromText<T>(raw);
  if (res.parsed !== null && res.parsed !== undefined) {
    return { ok: true, data: res.parsed, raw: res.extractedJsonPayload || raw };
  }
  return { ok: false, data: null, raw, error: 'Could not parse JSON from response' };
}

export function countPlainWords(text: string | null | undefined): number {
  const clean = String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? clean.split(' ').length : 0;
}

export function computeRefactorMetrics(
  originalText: string | null | undefined,
  proposalText: string | null | undefined,
): RefactorProposalMetrics {
  const rawWords = countPlainWords(originalText);
  const proposalWords = countPlainWords(proposalText);
  const diffPercent =
    rawWords > 0 ? Math.round(((proposalWords - rawWords) / rawWords) * 100) : 0;
  const readMinutes = Math.max(1, Math.round(proposalWords / 200));
  return { words: proposalWords, diffPercent, readMinutes };
}

export function getChatCompletionsUrl(
  endpoint: string | null | undefined,
  provider?: string | null,
): string {
  const base = String(endpoint || '')
    .trim()
    .replace(/\/+$/, '');
  if (!base) return '';
  const normProvider = String(provider || '').toLowerCase();
  if (normProvider === 'anthropic') {
    if (base.endsWith('/v1/messages')) return base;
    if (base.endsWith('/v1')) return `${base}/messages`;
    return `${base}/v1/messages`;
  }
  if (
    /\/chat\/completions$/i.test(base) ||
    /\/api\/chat$/i.test(base) ||
    /\/api\/generate$/i.test(base)
  ) {
    return base;
  }
  if (/\/v1$/i.test(base)) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}
