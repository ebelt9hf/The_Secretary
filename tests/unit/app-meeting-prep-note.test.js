import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { collabOverlaysStoreBridge } from '../../src/store/collabOverlaysStore';

describe('Meeting preparation', () => {
  let dialog;
  let finishBriefing;
  let savedPlanner;

  const meeting = () => ({ id: 'm1', type: 'call', title: 'Kickoff', date: '2026-11-12', startTime: '10:00', endTime: '11:00', noteId: 'n1', linkedNoteIds: ['n1'] });

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js',
      'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-planner.js', 'js/app-collab.js',
    ]);
    globalThis.broadcastSync = vi.fn();
    globalThis.toast = vi.fn();
  });

  beforeEach(async () => {
    manifest = [];
    plannerEvents = [meeting()];
    vi.spyOn(collabOverlaysStoreBridge, 'openMeetingPrepBriefingModal').mockImplementation((options) => { dialog = options; });
    vi.spyOn(collabOverlaysStoreBridge, 'updateMeetingPrepBriefingModal').mockImplementation(vi.fn());
    vi.spyOn(collabOverlaysStoreBridge, 'closeMeetingPrepBriefingModal').mockImplementation(vi.fn());
    globalThis.WorkstreamMemoryEngine = {
      generateMeetingAgendaWithAI: () => new Promise((resolve) => { finishBriefing = resolve; }),
    };
    vi.spyOn(StorageAPI, 'writeNoteContent').mockResolvedValue();
    vi.spyOn(StorageAPI, 'writeNotesManifest').mockResolvedValue();
    vi.spyOn(StorageAPI, 'writeNotesManifestJS').mockResolvedValue();
    vi.spyOn(StorageAPI, 'writePlanner').mockImplementation(async (data) => { savedPlanner = structuredClone(data.events); });

    const opening = openMeetingPrepBriefingModal(plannerEvents[0], 'Alpha');
    // The planner is loaded again while the briefing is written.
    plannerEvents = [meeting()];
    finishBriefing({ objective: 'Agree on the plan', talkingPoints: ['Budget'] });
    await opening;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete globalThis.WorkstreamMemoryEngine;
  });

  it('saves the new note, its list entry and its link to the meeting', async () => {
    await dialog.onInjectPrepNote();

    const [entry] = StorageAPI.writeNotesManifest.mock.lastCall[0];
    expect(entry).toMatchObject({ title: 'Prep: Kickoff', date: '2026-11-12', major_topic_tags: ['Alpha'] });
    const [path, html] = StorageAPI.writeNoteContent.mock.lastCall;
    expect(path).toBe(entry.path);
    expect(parseNoteHTML(html)).toMatchObject({ id: entry.id, title: 'Prep: Kickoff', major_topic_tags: ['Alpha'] });
    expect(savedPlanner[0]).toMatchObject({ noteId: entry.id, linkedNoteIds: [entry.id, 'n1'] });
  });

  it('saves the agenda in the description of the meeting', async () => {
    await dialog.onInjectPlannerDesc();
    expect(savedPlanner[0].description).toContain('Agree on the plan');
  });

  it('writes the note in the language of the app', async () => {
    setAppLanguage('de');
    try {
      await dialog.onInjectPrepNote();
      const html = StorageAPI.writeNoteContent.mock.lastCall[1];
      expect(html).toContain('Ziel des Meetings');
      expect(html).not.toMatch(/Objectif|Ordre du Jour|Réunion/);
    } finally {
      setAppLanguage('en');
    }
  });
});
