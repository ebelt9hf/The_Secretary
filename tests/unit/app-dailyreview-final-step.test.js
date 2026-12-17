import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Step 5 autosave never bleeds a Step 4 meeting note title into the daily summary manifest entry.
 *    - refreshStep5SummariesList() populates todayNotes & React #dr-ai-meeting-summaries-list / #dr-step5-notes-count
 *      even when Step 4 was skipped, while excluding the daily summary note itself.
 *    - generateAISummary() does not overwrite a meeting note's mainHTML, and generateNoteSummaries()
 *      summarizes notes lacking summaries.
 * 2. Regression Target:
 *    - Fails if summary title sanitization, todayNotes exclusion, React meeting summary sync,
 *      or AI note summarization breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers Step 5 summary note lifecycle & meeting summaries list; distinct from manual-mode & AI-summary prompt tests.
 * 4. Production Code Footprint:
 *    - Zero test-only flags; mounts real React DailyReviewOverlay + NoteEditorOverlay and cleans up in afterEach.
 */
describe('Daily Review Final Step (Step 5) Note Editor & Summaries', () => {
  let DailyReviewController;
  let mockLLMService;
  let mockStorageAPI;
  let writtenFiles;
  let unmountDailyReview;
  let act;

  beforeEach(() => {
    writtenFiles = {};

    global.t = (key, params) => {
      if (key === 'notes.dailySummary') return 'Résumé quotidien';
      if (key === 'dailyreview.dailySummaryTitle') return `Résumé quotidien - ${params?.date || ''}`;
      return key;
    };
    global.toast = vi.fn();
    global.mdToPreviewHTML = (md) => `<p>${md}</p>`;
    global.escH = (str) => String(str || '');
    global.escA = (str) => String(str || '');
    global.jq = (str) => JSON.stringify(str || '');
    global.settings = { ai: { language: 'fr', enabled: true } };
    global.getAppLanguage = () => 'fr';
    global.getAppLocale = () => 'fr-FR';
    global.saveManifest = vi.fn().mockResolvedValue(true);
    global.rebuildIndexHTML = vi.fn().mockResolvedValue(true);
    global.normalizeLanguageCode = (l) => l;
    global.formatLocalDateValue = (d) => (d instanceof Date ? d.toISOString().split('T')[0] : String(d));
    global.parseLocalDateValue = (s) => new Date(s);
    global.getDefaultNoteTemplateHTML = () => '<h1>Objectif</h1><p></p><h1>Notes</h1><p></p><h1>Décisions</h1><p></p><h1>Actions</h1><p></p>';
    global.parseNoteHTML = (h) => {
      const match = /<title>([^<]*)<\/title>/.exec(h || '');
      const mainMatch = /<main>([\s\S]*?)<\/main>/.exec(h || '');
      return {
        title: match ? match[1] : '',
        mainHTML: mainMatch ? mainMatch[1] : h,
        summary: ''
      };
    };

    const mounted = mountDailyReviewForTest({ withNoteEditor: true });
    act = mounted.act;
    unmountDailyReview = mounted.unmount;

    global.manifest = [
      {
        id: 'note-meeting-1',
        path: 'notes/meeting-1.html',
        title: 'Morning Standup',
        date: '2026-09-07',
        reviewed: true,
        summary: '<p>Discussed daily goals</p>',
        preview: 'Discussed daily goals'
      },
      {
        id: 'note-meeting-2',
        path: 'notes/meeting-2.html',
        title: '1:1 with Alice',
        date: '2026-09-07',
        reviewed: true,
        summary: '<p>Discussed roadmap and Q3 priorities</p>',
        preview: 'Discussed roadmap and Q3 priorities'
      }
    ];

    global.plannerEvents = [
      { id: 'ev-1', date: '2026-09-07', startTime: '09:00', endTime: '09:30', noteId: 'note-meeting-1', title: 'Morning Standup' },
      { id: 'ev-2', date: '2026-09-07', startTime: '14:00', endTime: '15:00', noteId: 'note-meeting-2', title: '1:1 with Alice' }
    ];

    mockStorageAPI = {
      readNotesManifest: async () => global.manifest,
      readNoteContent: vi.fn().mockImplementation(async (p) => {
        return writtenFiles[p] || (p.includes('meeting-2') ? '<main><p>Alice agreed on Q3 priorities</p></main>' : '<main><p>Default note content</p></main>');
      }),
      writeNoteContent: vi.fn().mockImplementation(async (p, content) => {
        writtenFiles[p] = content;
        return true;
      })
    };
    global.StorageAPI = mockStorageAPI;

    mockLLMService = {
      isEnabled: () => true,
      chat: vi.fn().mockResolvedValue({
        parsed: {
          action: 'finalize_summary',
          properties: {
            final_summary: '### Résumé de la journée\nProgression sur tous les sujets.',
            final_suggestions: '- Préparer la démo',
            workstream_updates: []
          }
        }
      }),
      extractJsonPayloadFromText: () => ({ parsed: null }),
      renderThinkingAccordionHTML: (txt) => `<details>${txt}</details>`
    };
    global.LLMService = mockLLMService;

    global.openNoteOverlay = vi.fn().mockImplementation(async (path) => {
      const raw = await mockStorageAPI.readNoteContent(path);
      const parsed = global.parseNoteHTML(raw);
      const mItem = global.manifest.find(m => m.path === path);
      global.currentNote = {
        path,
        title: mItem?.title || parsed.title || 'Untitled',
        id: mItem?.id || 'note-id',
        mainHTML: parsed.mainHTML
      };
      const editArea = document.getElementById('edit-textarea');
      if (editArea) {
        editArea.innerHTML = parsed.mainHTML || global.getDefaultNoteTemplateHTML();
      }
    });

    const code = fs.readFileSync(path.resolve(__dirname, '../../js/app-dailyreview.js'), 'utf8');
    const fn = new Function('window', 'document', 'StorageAPI', 'StashService', 'LLMService', 'WorkstreamMemoryEngine', code + '\nreturn DailyReviewController;');
    DailyReviewController = fn(
      global,
      document,
      mockStorageAPI,
      { list: async () => [] },
      mockLLMService,
      { getTopicMemoriesCatalog: async () => [], getMajorTopicMemory: async () => null }
    );
  });

  afterEach(() => {
    unmountDailyReview?.();
    unmountDailyReview = null;
    vi.restoreAllMocks();
    delete global.DailyReviewController;
    delete global.currentNote;
    delete global.AIChatController;
    delete global.openNoteOverlay;
    delete global.t;
    delete global.toast;
    delete global.mdToPreviewHTML;
    delete global.escH;
    delete global.escA;
    delete global.jq;
    delete global.settings;
    delete global.getAppLanguage;
    delete global.getAppLocale;
    delete global.saveManifest;
    delete global.rebuildIndexHTML;
    delete global.normalizeLanguageCode;
    delete global.formatLocalDateValue;
    delete global.parseLocalDateValue;
    delete global.getDefaultNoteTemplateHTML;
    delete global.parseNoteHTML;
    delete global.manifest;
    delete global.plannerEvents;
    delete global.StorageAPI;
    delete global.LLMService;
  });

  it('does NOT save meeting title as daily summary title when autosaveAISummaryNote runs with currentNote being a meeting', async () => {
    global.currentNote = {
      id: 'note-meeting-2',
      path: 'notes/meeting-2.html',
      title: '1:1 with Alice',
      mainHTML: '<p>Alice 1:1 notes</p>'
    };

    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = global.manifest.slice();

    const titleInput = document.getElementById('dr-ai-summary-title');
    titleInput.value = '';

    const editArea = document.getElementById('edit-textarea');
    editArea.innerHTML = '<p>Daily summary content</p>';

    await DailyReviewController.autosaveAISummaryNote();

    const summaryPath = 'notes/daily-summary-2026-09-07.html';
    const summaryManifest = global.manifest.find(m => m.path === summaryPath);
    expect(summaryManifest).not.toBeUndefined();
    expect(summaryManifest.title).not.toBe('1:1 with Alice');
    expect(summaryManifest.title).toContain('Résumé quotidien');
  });

  it('populates todayNotes and renders React meeting summary cards in Step 5 even if Step 4 was skipped', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = [];

    const collected = DailyReviewController.collectTodayNotes('2026-09-07');
    expect(collected.length).toBe(2);
    expect(collected.map(n => n.id)).toEqual(['note-meeting-1', 'note-meeting-2']);

    await act(async () => {
      await DailyReviewController.refreshStep5SummariesList();
    });

    const countBadge = document.getElementById('dr-step5-notes-count');
    expect(countBadge.textContent).toBe('2');

    const cards = document.querySelectorAll('.dr-meeting-summary-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Morning Standup');
    expect(cards[1].textContent).toContain('1:1 with Alice');
  });

  it('does not include the daily summary note itself in todayNotes or meeting summaries list', () => {
    global.manifest.push({
      id: 'summary-2026-09-07',
      path: 'notes/daily-summary-2026-09-07.html',
      title: 'Résumé quotidien - 07/09/2026',
      date: '2026-09-07',
      major_topic_tags: ['Daily Summary'],
      group_tags: ['Summary']
    });

    const collected = DailyReviewController.collectTodayNotes('2026-09-07');
    expect(collected.some(n => n.id === 'summary-2026-09-07')).toBe(false);
    expect(collected.some(n => n.path.includes('daily-summary'))).toBe(false);
  });

  it('does not mutate currentNote.mainHTML of a meeting note during generateAISummary', async () => {
    const meetingNote = {
      id: 'note-meeting-2',
      path: 'notes/meeting-2.html',
      title: '1:1 with Alice',
      mainHTML: '<p>Original meeting content</p>'
    };
    global.currentNote = meetingNote;

    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = [
      { id: 'note-meeting-1', title: 'Meeting 1', summary: '<p>Summary 1</p>' },
      { id: 'note-meeting-2', title: 'Meeting 2', summary: '<p>Summary 2</p>' }
    ];

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(meetingNote.mainHTML).toBe('<p>Original meeting content</p>');
    expect(global.currentNote.id).toBe('summary-2026-09-07');
  });

  it('does not suppress AI note summarization when notes lack summaries', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');

    const notes = [
      { id: 'n1', path: 'notes/n1.html', title: 'N1', summary: '' },
      { id: 'n2', path: 'notes/n2.html', title: 'N2', summary: '' }
    ];
    DailyReviewController.todayNotes = notes;

    global.AIChatController = {
      generateNoteSummaries: vi.fn().mockImplementation(async (notesToSummarize) => {
        notesToSummarize.forEach(n => {
          n.summary = `<p>AI Summary for ${n.title}</p>`;
        });
      })
    };

    await DailyReviewController.generateNoteSummaries();

    expect(global.AIChatController.generateNoteSummaries).toHaveBeenCalledTimes(1);
    const passedNotes = global.AIChatController.generateNoteSummaries.mock.calls[0][0];
    expect(passedNotes.length).toBe(2);
    expect(notes[0].summary).toBe('<p>AI Summary for N1</p>');
    expect(notes[1].summary).toBe('<p>AI Summary for N2</p>');
  });
});
