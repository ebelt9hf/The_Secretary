import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getLanguageName } from '../../src/services/constants';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

describe('Language of the note chat', () => {
  beforeAll(() => {
    globalThis.toast = vi.fn();
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js',
      'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-chat.js',
    ]);
  });

  afterEach(() => {
    setAppLanguage('en');
    delete globalThis.LLMService;
  });

  it.each(['en', 'de'])('asks for answers in the language of the app (%s)', async (code) => {
    setAppLanguage(code);
    const chat = vi.fn(async () => ({ reply: 'ok' }));
    globalThis.LLMService = { chat, extractJsonPayloadFromText: () => ({ parsed: null }) };

    await AIChatController.runNoteAgentLoop('Hello');

    const system = chat.mock.calls[0][0][0].content;
    expect(system).toContain(`strictement en ${getLanguageName(code)} (${code})`);
    expect(system).not.toContain('Réponds toujours en français');
  });

  it('has no French text in an English app', () => {
    setAppLanguage('en');
    const box = document.createElement('div');
    AIChatController._inspectorRefs = { messagesEl: box };
    AIChatController.noteMessages = [];
    AIChatController.renderNoteMessages();
    expect(box.textContent).toContain('No messages yet.');
  });
});
