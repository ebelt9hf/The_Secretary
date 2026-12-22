import { describe, it, expect } from 'vitest';
import {
  computeRefactorMetrics,
  countPlainWords,
  getChatCompletionsUrl,
  parseLlmJson,
  stripMarkdownCodeFences,
} from '../../src/services/llmService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `llmService` strips markdown fences, extracts and parses JSON from noisy LLM replies,
 *      computes refactor word/diff/reading-time metrics, and normalizes OpenAI-compatible URLs.
 * 2. Regression Target:
 *    - Fails if fenced JSON or prose-wrapped JSON fails to parse, if diff percentages divide by
 *      zero, or if endpoint URLs double-append `/v1/chat/completions`.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the pure TypeScript `llmService` module.
 * 4. Production Code Footprint:
 *    - Zero DOM or network dependencies.
 */
describe('llmService (Step 3.6d)', () => {
  it('extracts JSON from fenced and prose-wrapped LLM responses', () => {
    expect(stripMarkdownCodeFences('```json\n{"a":1}\n```')).toBe('{"a":1}');

    const fenced = parseLlmJson<{ ok: boolean }>('```json\n{"ok": true}\n```');
    expect(fenced.ok).toBe(true);
    expect(fenced.data).toEqual({ ok: true });

    const proseWrapped = parseLlmJson<{ items: number[] }>(
      'Here is the output:\n{"items": [1, 2]}\nDone.',
    );
    expect(proseWrapped.ok).toBe(true);
    expect(proseWrapped.data).toEqual({ items: [1, 2] });

    expect(parseLlmJson('')).toMatchObject({ ok: false, error: 'Empty text' });
  });

  it('computes word counts, refactor diff metrics, and chat completions URLs', () => {
    expect(countPlainWords('<p>One two three</p>')).toBe(3);
    expect(computeRefactorMetrics('one two three four', 'one two three four five six')).toEqual({
      words: 6,
      diffPercent: 50,
      readMinutes: 1,
    });
    expect(computeRefactorMetrics('', 'hello')).toEqual({
      words: 1,
      diffPercent: 0,
      readMinutes: 1,
    });

    expect(getChatCompletionsUrl('http://localhost:1234')).toBe(
      'http://localhost:1234/v1/chat/completions',
    );
    expect(getChatCompletionsUrl('https://api.openai.com/v1/')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );
    expect(getChatCompletionsUrl('https://api.openai.com/v1/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );
  });
});
