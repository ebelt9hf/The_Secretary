import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { dayHeading, shortMonthName, twoLetterDayNames } from '../../src/services/dateNames';
import { registerChatPanelRefs } from '../../src/store/chatPanelStore';

const LANGUAGES = ['de', 'fr', 'cs', 'es', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk'];
const COMMANDS = [
  'search-notes', 'find-decisions', 'review-notes', 'list-tasks', 'create-task', 'check-schedule',
  'schedule-meeting', 'search-colleagues', 'explore-workstreams', 'synthesize-memory',
];

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('Interface texts follow the app language', () => {
  beforeAll(() => {
    globalThis.toast = vi.fn();
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js',
      'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-llm.js', 'js/app-chat.js',
    ]);
  });

  afterEach(() => setAppLanguage('en'));

  function promptFor(command) {
    const textarea = document.createElement('textarea');
    registerChatPanelRefs({ textareaEl: textarea });
    AIChatController.triggerQuickCommand(command);
    registerChatPanelRefs({ textareaEl: null });
    return textarea.value;
  }

  it.each(COMMANDS)('offers the ready-made chat prompt "%s" in every language', (command) => {
    setAppLanguage('en');
    const english = promptFor(command);
    expect(english).not.toMatch(/^(chat\.|$)/);
    for (const lang of LANGUAGES) {
      setAppLanguage(lang);
      const text = promptFor(command);
      expect(text, lang).not.toMatch(/^(chat\.|$)/);
      expect(text, lang).not.toBe(english);
    }
  });

  it('has no fixed English label on accept and reject buttons', () => {
    const fixed = sourceFiles('src').filter((file) =>
      /class="inline-hover-btn[^>]*>[^<$]*[A-Za-z]{3,}[^<$]*<\/button>/.test(readFileSync(file, 'utf8')),
    );
    expect(fixed).toEqual([]);
  });

  it('names days and months in the language of the app', () => {
    setAppLanguage('en');
    expect(dayHeading(new Date(2020, 8, 1))).toBe('Tue - Sep 1, 2020');
    expect(twoLetterDayNames()).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    setAppLanguage('de');
    expect(dayHeading(new Date(2020, 8, 1))).toMatch(/^Di\., 1\. Sept?\.? 2020$/);
    expect(twoLetterDayNames()).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(shortMonthName(11)).toBe('Dez');
  });

  it('has no half-translated texts', () => {
    // English letters stand out in Cyrillic, so these two languages show whether a text was only partly translated.
    const english = /\b(the|this|these|all|and|with|from|open|delete|edit|show|hide|search|update|create|schedule|linked|related|delegated|associated|completed|untitled|created|saved|deleted|selected|notes?|tasks?|colleagues?|event|groups?|done|week|day|next|last|new)\b/i;
    const withoutQuotes = (text) =>
      text.replace(/\{[^}]*\}|<[^>]+>|'[^']*'|"[^"]*"|«[^»]*»|„[^“]*“|\([^)]*\)|\S*[\\/_@]\S*|All Day|DELETE/g, ' ');
    const left = [];
    for (const [key, texts] of Object.entries(window.APP_TRANSLATIONS_BUNDLE.translations)) {
      for (const lang of ['ru', 'uk']) {
        if (typeof texts[lang] === 'string' && english.test(withoutQuotes(texts[lang]))) left.push(`${key} (${lang}): ${texts[lang]}`);
      }
    }
    expect(left).toEqual([]);
  });
});
