import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { registerNoteEditOverlayElement, resetNoteEditorHostStore } from '../../src/store/noteEditorHostStore';
import { getTutorialCreateBlockTarget, resetTutorialStore } from '../../src/store/tutorialStore';
import { getTourLabels } from '../../src/services/tourLabels';
import { TutorialController } from '../../src/modules/tutorial';
import { translate } from '../../src/bridge/useI18n';

const LANGUAGES = ['en', 'de', 'fr', 'cs', 'es', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk'];
const NOTE_ID = 'note-secretary-guide';
const BLOCK_ID = 'evt-intro-tutorial';

/** The tour: the user plans the block "Learn to use the Secretary", opens its note, then sees where things start. */
describe('Interactive tour', () => {
  const tour = TutorialController;
  const goTo = (id) => tour.goToStepById(id);
  const block = () => plannerEvents.filter((e) => e.id === BLOCK_ID);

  beforeEach(() => {
    document.body.innerHTML = '<div id="note-edit-overlay" style="display:none;"></div>';
    localStorage.clear();
    resetTutorialStore();
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/translations.js', 'js/app-i18n.js', 'js/app-tutorial.js']);
    const overlay = document.getElementById('note-edit-overlay');
    registerNoteEditOverlayElement(overlay);
    globalThis.manifest = [];
    globalThis.plannerEvents = [];
    globalThis.currentNote = null;
    vi.stubGlobal('switchTab', vi.fn(async () => true));
    vi.stubGlobal('saveManifest', vi.fn(async () => true));
    vi.stubGlobal('savePlanner', vi.fn(async () => true));
    vi.stubGlobal('renderPlanner', vi.fn());
    vi.stubGlobal('openNoteOverlay', vi.fn(async (path) => {
      overlay.style.display = 'block';
      globalThis.currentNote = manifest.find((n) => n.path === path);
    }));
    vi.stubGlobal('closeNoteOverlay', vi.fn(async () => { overlay.style.display = 'none'; }));
    vi.stubGlobal('StorageAPI', { writeNoteContent: vi.fn(async () => true) });
    tour.start();
  });

  afterEach(() => {
    tour.stop();
    setAppLanguage('en');
    resetNoteEditorHostStore();
    vi.unstubAllGlobals();
  });

  it('plans the block at the highlighted time, then opens its note', async () => {
    await goTo('createBlock');
    const target = getTutorialCreateBlockTarget();
    expect(target).toMatchObject({ date: expect.any(String), startTime: expect.any(String) });
    expect(block()).toHaveLength(0);

    await tour.scheduleIntroBlock();
    expect(tour.steps[tour.currentStep].id).toBe('openBlock');
    expect(getTutorialCreateBlockTarget()).toBeNull();
    expect(block()).toHaveLength(1);
    expect(block()[0]).toMatchObject({ ...target, title: 'Learn to use the Secretary', duration: 15, noteId: NOTE_ID });

    await tour.openIntroBlock();
    expect(tour.steps[tour.currentStep].id).toBe('guideNote');
    expect(openNoteOverlay).toHaveBeenCalledWith(
      expect.stringContaining(NOTE_ID), null, null, false, null, expect.objectContaining({ sameWindow: true }),
    );
  });

  it('keeps the note open for the steps in it and closes it for the others', async () => {
    await goTo('guideNote');
    await goTo('insert');
    expect(openNoteOverlay).toHaveBeenCalledTimes(1);
    expect(closeNoteOverlay).not.toHaveBeenCalled();
    await goTo('quickBar');
    expect(closeNoteOverlay).toHaveBeenCalledWith(true);
  });

  it('moves the block when the tour runs again, and does not overwrite the note', async () => {
    plannerEvents = [{ id: 'other' }, { id: BLOCK_ID, noteId: 'note-intro-tutorial', date: '2020-01-01', startTime: '09:00' }];
    await goTo('createBlock');
    const target = getTutorialCreateBlockTarget();
    await tour.scheduleIntroBlock();
    expect(block()).toHaveLength(1);
    expect(block()[0]).toMatchObject(target);
    expect(plannerEvents.some((e) => e.id === 'other')).toBe(true);

    await goTo('createBlock');
    await tour.scheduleIntroBlock();
    expect(manifest.filter((n) => n.id === NOTE_ID)).toHaveLength(1);
    expect(StorageAPI.writeNoteContent).toHaveBeenCalledTimes(1);
  });

  it('shows every part of the app at a button that does something', () => {
    expect(tour.steps.map((s) => [s.id, s.tab])).toEqual([
      ['welcome', null], ['createBlock', 'planner'], ['openBlock', 'planner'], ['guideNote', null], ['insert', null],
      ['quickBar', 'planner'], ['calendar', 'planner'], ['newTask', 'todos'], ['findNotes', 'notes'],
      ['workstreams', 'decisions'], ['team', 'team'], ['dailyReview', 'planner'], ['assistant', 'planner'],
      ['finish', 'planner'],
    ]);
    const inBetween = tour.steps.slice(1, -1);
    expect(inBetween.every((s) => s.selector)).toBe(true);
  });

  it.each(LANGUAGES)('names the buttons as they stand on the screen (%s)', async (lang) => {
    setAppLanguage(lang);
    const labels = getTourLabels(translate);
    const texts = tour.steps.flatMap((s) => [translate(s.titleKey, undefined, labels), translate(s.textKey, undefined, labels)]);
    const note = await tour.ensureGuideNote();
    const noteText = new DOMParser().parseFromString(note.mainHTML, 'text/html').body.textContent;

    for (const text of [...texts, noteText, note.summary]) {
      expect(text).toBeTruthy();
      expect(text).not.toMatch(/\{\w+\}|tutorial\.|undefined/);
    }
    expect(texts.join()).toContain(t('planner.connectCalendar'));
    expect(noteText).toContain(t('planner.connectCalendar'));
    expect(noteText).toContain(t('editor.insertTodoTitle'));
  });

  it('remembers that the tour was finished', () => {
    tour.currentStep = tour.steps.length - 1;
    tour.next();
    expect(tour.isActive).toBe(false);
    expect(localStorage.getItem('secretary_tutorial_completed')).toBe('true');
  });
});
