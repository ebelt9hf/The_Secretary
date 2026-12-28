import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChatOnboarding } from '../../src/components/ChatOnboarding';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

declare const setAppLanguage: (lang: string) => void;

describe('Setup steps for a local AI', () => {
  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    loadScriptsIntoGlobal(['js/translations.js', 'js/app-i18n.js']);
  });

  afterEach(() => setAppLanguage('en'));

  it.each([
    ['en', 'Download a model (e.g. qwen2.5-coder-7b-instruct).'],
    ['de', 'Ein Modell herunterladen (z. B. qwen2.5-coder-7b-instruct).'],
  ])('shows every address and command inside its sentence (%s)', (lang, sentence) => {
    setAppLanguage(lang);
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<ChatOnboarding />));

    expect(host.textContent).toContain(sentence);
    expect(host.textContent).not.toContain('{code}');
    expect([...host.querySelectorAll('code')].map((el) => el.textContent)).toEqual([
      'qwen2.5-coder-7b-instruct',
      'http://localhost:1234/v1',
      'ollama run qwen2.5-coder:7b',
      'http://localhost:11434/v1',
      'http://localhost:1337/v1',
    ]);
    act(() => root.unmount());
  });
});
