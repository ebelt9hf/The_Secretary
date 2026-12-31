import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { DEFAULT_PREFS_AI_PROVIDERS } from '../../src/store/prefsStore';

/** What the connection test in the settings sends. Only the network is replaced. */
describe('AI connection test', () => {
  const provider = (id) => {
    const { endpoint, model } = DEFAULT_PREFS_AI_PROVIDERS.find((p) => p.id === id);
    return { provider: id, endpoint, model };
  };
  const lastRequest = () => {
    const [url, init] = fetch.mock.calls.at(-1);
    return { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
  };

  beforeEach(() => {
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/translations.js', 'js/app-i18n.js', 'js/app-llm.js']);
    window.settings = { language: 'en', ui: {}, ai: {} };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ choices: [{ message: { content: 'OK' } }], content: [{ type: 'text', text: 'OK' }] }),
      { status: 200 },
    )));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not send the saved key of one provider to another', async () => {
    window.settings.ai = { provider: 'openai', apiKey: 'saved-key' };
    await LLMService.testConnection(provider('groq'));
    expect(lastRequest().url).toContain('api.groq.com');
    expect(JSON.stringify(fetch.mock.calls)).not.toContain('saved-key');

    await LLMService.testConnection(provider('openai'));
    expect(lastRequest().headers.Authorization).toBe('Bearer saved-key');
  });

  it('sends Anthropic the headers it needs, and no temperature', async () => {
    await LLMService.testConnection({ ...provider('anthropic'), apiKey: 'anthropic-key' });
    const { url, headers, body } = lastRequest();
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(headers).toMatchObject({
      'x-api-key': 'anthropic-key',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    });
    expect(body).not.toHaveProperty('temperature');
  });

  it('sends OpenAI no parameters that its current models refuse', async () => {
    await LLMService.testConnection(provider('openai'));
    const { body } = lastRequest();
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('max_tokens');
    expect(body.max_completion_tokens).toBeGreaterThan(0);
  });

  it('still sends temperature to local models', async () => {
    await LLMService.testConnection(provider('lmstudio'));
    expect(lastRequest().body).toMatchObject({ temperature: 0, max_tokens: expect.any(Number) });
  });

  it('suggests no models that are retired', () => {
    expect(JSON.stringify(DEFAULT_PREFS_AI_PROVIDERS)).not.toMatch(/gpt-4o|claude-3|gemini-2|llama-3\.3/);
  });
});
