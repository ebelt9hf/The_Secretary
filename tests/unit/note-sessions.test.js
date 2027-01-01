import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forEachNoteSession, getMainNoteSession, getNoteSession, getOwnNoteSessions, holdNote, backToNote, bindNote, isInNoteWindow, perNote,
  placeNoteInWindow, removeNoteSession, resetNoteSessions, runInNoteSession,
} from '../../src/services/noteSessions';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import { addNoteSession } from '../../development/keep-note-session.js';

const fakeWindow = () => {
  const win = new EventTarget();
  win.document = document.implementation.createHTMLDocument();
  return win;
};
const openWindow = () => placeNoteInWindow(fakeWindow()).session;

beforeEach(() => resetNoteSessions());
afterEach(() => resetNoteSessions());

describe('Notes open at the same time', () => {
  it('each have their own values', () => {
    const text = perNote(() => 'empty');
    const a = openWindow();
    const b = openWindow();
    runInNoteSession(a, () => text.set('A'));
    runInNoteSession(b, () => text.set('B'));
    expect([text.get(a), text.get(b), text.get()]).toEqual(['A', 'B', 'empty']);
  });

  it('a note that moves to a window takes its values along, and the main window starts empty', () => {
    const text = perNote(() => 'empty');
    text.set('typed');
    const before = getMainNoteSession();
    const { session } = placeNoteInWindow(fakeWindow(), before);
    expect(session).toBe(before);
    expect(text.get(session)).toBe('typed');
    expect(getMainNoteSession()).not.toBe(before);
    expect(text.get()).toBe('empty');
  });

  it('work for a closed note never reaches the note of the main window', () => {
    const text = perNote(() => 'empty');
    const a = openWindow();
    runInNoteSession(a, () => {
      removeNoteSession(a);
      text.set('late');
    });
    const late = runInNoteSession(a, () => getNoteSession());
    expect(late).toBe(a);
    expect(text.get(getMainNoteSession())).toBe('empty');
  });

  it('returns to the note from before, also after an error', () => {
    const a = openWindow();
    expect(() => runInNoteSession(a, () => { throw new Error('x'); })).toThrow('x');
    expect(isInNoteWindow()).toBe(false);
  });

  it('visits every open note, also if one closes meanwhile', async () => {
    const [a, b] = [openWindow(), openWindow()];
    const seen = [];
    await forEachNoteSession(() => {
      seen.push(getNoteSession());
      if (getNoteSession() === a) removeNoteSession(b);
    });
    expect(seen).toEqual([getMainNoteSession(), a]);
    expect(getOwnNoteSessions()).toEqual([a]);
  });
});

/** Runs code the way the build changes it. */
const build = (source, values = {}) => {
  const changed = addNoteSession(`(() => { ${source} })();`, 'sessions').toString();
  const body = `return ${changed.replace(/import [^;]*;/, '').trim()}`;
  const names = { __hold: holdNote, __back: backToNote, __bind: bindNote, note: () => getNoteSession().id, ...values };
  return new Function(...Object.keys(names), body)(...Object.values(names));
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

describe('Work that waits stays with the note it started with', () => {
  const startInBoth = async (source) => {
    const [a, b] = [openWindow(), openWindow()];
    const run = build(source, { wait });
    const results = await Promise.all([
      runInNoteSession(a, () => run(20)),
      runInNoteSession(b, () => run(5)), // finishes first
    ]);
    await wait(0);
    expect(isInNoteWindow()).toBe(false);
    expect(results).toEqual([a.id, b.id]);
  };

  it.each([
    ['await', 'return async (ms) => { await wait(ms); return note(); };'],
    ['several awaits in one line', 'return async (ms) => [await wait(ms), await wait(1), note()][2];'],
    ['a loop', 'return async (ms) => { for (let i = 0; i < 3; i++) await wait(ms); return note(); };'],
    ['catch', 'return async (ms) => { try { await wait(ms).then(() => { throw 1; }); } catch { return note(); } };'],
    ['finally', 'return async (ms) => { let n; try { await wait(ms); } finally { n = note(); } return n; };'],
    ['a promise', 'return (ms) => wait(ms).then(() => note());'],
    ['a rejected promise', 'return (ms) => wait(ms).then(() => { throw 1; }).catch(() => note());'],
    ['a timer', 'return (ms) => new Promise((done) => { setTimeout(() => done(note()), ms); });'],
    ['a function without braces', 'return async (ms) => (await wait(ms), note());'],
    ['a called function', 'const inner = async (ms) => { await wait(ms); return note(); }; return async (ms) => { await wait(1); return inner(ms); };'],
  ])('with %s', (_name, source) => startInBoth(source));

  it('leaves code without waiting as it is', () => {
    expect(addNoteSession('const a = 1;', 'sessions')).toBeNull();
  });
});

describe('The closing warning', () => {
  it('counts the notes, and says nothing while none has its own window', async () => {
    vi.stubGlobal('t', (key, params) => `${key}:${params?.count}`);
    const { openNotesWarning } = await import('../../src/modules/appExit');
    overlaysRepository.set('noteEdit', true);
    expect(openNotesWarning()).toBe('');
    openWindow();
    openWindow();
    expect(openNotesWarning()).toBe('confirm.closeOpenNotes:3');
    overlaysRepository.set('noteEdit', false);
    expect(openNotesWarning()).toBe('confirm.closeOpenNotes:2');
    vi.unstubAllGlobals();
  });
});
