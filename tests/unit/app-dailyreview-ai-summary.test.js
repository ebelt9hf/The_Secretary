import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';
import { getLanguageName } from '../../src/services/constants';
import { installDailyReviewModule } from '../../src/modules/dailyReview';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - DailyReviewController.generateAISummary() builds previous-summary context across languages (EN/DE/FR),
 *      handles missing summaries, parses array/object suggestions & workstream suggestions, handles
 *      final_step/final_step aliases, and syncs React Step 5 suggestions via __secretaryDailyReviewBridge.
 * 2. Regression Target:
 *    - Fails if AI prompt context, response parsing, React suggestion card rendering, or alias dispatch breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Distinct from core dedup tests and manual-mode tests; focuses on AI summary generation & parsing paths.
 * 4. Production Code Footprint:
 *    - Zero test-only flags; mounts real React DailyReviewOverlay + NoteEditorOverlay and cleans up in afterEach.
 */
describe('Daily Review AI Summary Generation', () => {
  let DailyReviewController;
  let mockLLMService;
  let mockStorageAPI;
  let unmountDailyReview;
  let act;

  beforeEach(() => {
    global.t = (key) => key;
    global.toast = vi.fn();
    global.mdToPreviewHTML = (md) => `<p>${md}</p>`;
    global.escH = (str) => String(str || '');
    global.escA = (str) => String(str || '');
    global.jq = (str) => JSON.stringify(str || '');
    global.settings = { ai: { language: 'en' } };
    global.getAppLanguage = () => 'en';
    global.getAppLocale = () => 'en-US';
    global.saveManifest = vi.fn().mockResolvedValue(true);
    global.normalizeLanguageCode = (l) => l;
    global.formatLocalDateValue = (d) => (d instanceof Date ? d.toISOString().split('T')[0] : String(d));
    global.parseLocalDateValue = (s) => new Date(s);
    global.parseNoteHTML = (h) => ({ mainHTML: h });
    global.plannerEvents = [];

    const mounted = mountDailyReviewForTest({ withNoteEditor: true });
    act = mounted.act;
    unmountDailyReview = mounted.unmount;

    global.manifest = [
      {
        id: 'summary-2026-08-31',
        path: 'notes/daily-summary-2026-08-31.html',
        title: 'Daily Summary - August 31',
        date: '2026-08-31',
        major_topic_tags: ['Daily Summary'],
        summary: 'Yesterday we completed the release preparation.'
      }
    ];

    mockStorageAPI = {
      readNotesManifest: async () => global.manifest,
      readNoteContent: vi.fn().mockResolvedValue('<main><p>Yesterday we completed the release preparation.</p></main>'),
      writeNoteContent: vi.fn().mockResolvedValue(true)
    };
    global.StorageAPI = mockStorageAPI;

    mockLLMService = {
      isEnabled: () => true,
      chat: vi.fn().mockImplementation(async () => ({
        parsed: {
          action: 'finalize_summary',
          properties: {
            final_summary: '### Summary of the Day\nGreat progress today.',
            final_suggestions: '- Follow up with QA (Duration: 30 min, Priority: High)',
            workstream_updates: []
          }
        }
      })),
      extractJsonPayloadFromText: () => ({ parsed: null }),
      renderThinkingAccordionHTML: (txt) => `<details>${txt}</details>`
    };
    global.LLMService = mockLLMService;

    global.StorageAPI = mockStorageAPI;
    global.StashService = { list: async () => [] };
    global.LLMService = mockLLMService;
    global.WorkstreamMemoryEngine = { getTopicMemoriesCatalog: async () => [], getMajorTopicMemory: async () => null };
    installDailyReviewModule();
    DailyReviewController = window.DailyReviewController;

    DailyReviewController.reviewDate = '2026-09-01';
    DailyReviewController.todayNotes = [
      { id: 'note-1', title: 'Sprint Planning', date: '2026-09-01', preview: 'Planned sprint tasks' }
    ];
  });

  afterEach(() => {
    unmountDailyReview?.();
    unmountDailyReview = null;
    vi.restoreAllMocks();
    delete global.DailyReviewController;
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
    delete global.normalizeLanguageCode;
    delete global.formatLocalDateValue;
    delete global.parseLocalDateValue;
    delete global.parseNoteHTML;
    delete global.plannerEvents;
    delete global.manifest;
    delete global.StorageAPI;
    delete global.LLMService;
  });

  it('generates AI summary with previous summaries context in English and updates summary content', async () => {
    global.settings = { ai: { language: 'en' } };
    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(mockLLMService.chat).toHaveBeenCalledTimes(1);
    const chatCall = mockLLMService.chat.mock.calls[0];
    const userPrompt = chatCall[0][1].content;

    expect(userPrompt).toContain('Previous daily summaries');
    expect(userPrompt).toContain('Yesterday we completed the release preparation');

    const contentTextarea = document.getElementById('dr-ai-summary-content');
    expect(contentTextarea.innerHTML).toContain('Great progress today');
  });

  it('generates AI summary cleanly in German and French', async () => {
    global.settings = { ai: { language: 'de' } };
    await act(async () => {
      await DailyReviewController.generateAISummary();
    });
    expect(mockLLMService.chat).toHaveBeenCalledTimes(1);

    global.settings = { ai: { language: 'fr' } };
    await act(async () => {
      await DailyReviewController.generateAISummary();
    });
    expect(mockLLMService.chat).toHaveBeenCalledTimes(2);
  });

  it.each(['es', 'pl', 'uk'])('asks for the summary in the language of the user (%s), not in French', async (language) => {
    global.settings = { ai: { language } };
    await act(async () => {
      await DailyReviewController.generateAISummary();
    });
    const prompt = mockLLMService.chat.mock.calls[0][0].map((message) => message.content).join('\n');
    expect(prompt).toContain(`all task titles in ${getLanguageName(language)}`);
    expect(prompt).not.toMatch(/Tu es un agent|Résumé quotidien|Réponds/);
  });

  it('generates AI summary cleanly when there are no previous daily summaries', async () => {
    global.manifest = [];
    global.settings = { ai: { language: 'en' } };
    await act(async () => {
      await DailyReviewController.generateAISummary();
    });
    expect(mockLLMService.chat).toHaveBeenCalledTimes(1);
  });

  it('parses and renders suggested workstreams in React Step 5 suggestions list', async () => {
    mockLLMService.chat = vi.fn().mockResolvedValue({
      parsed: {
        action: 'finalize_summary',
        properties: {
          final_summary: '### Summary\nExpanding workstreams detected.',
          final_suggestions: '- Deploy backend (Duration: 45 min, Priority: High)',
          workstream_updates: [],
          suggested_workstreams: [
            {
              topic_name: 'Performance Optimization',
              scope: 'Optimize queries and UI bundle',
              reason: 'Multiple performance bottlenecks discussed today',
              tags: { group: 'Engineering', major: 'Performance', topic: 'Core' }
            }
          ]
        }
      }
    });

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(DailyReviewController.suggestedWorkstreams.length).toBe(1);
    expect(DailyReviewController.suggestedWorkstreams[0].topic_name).toBe('Performance Optimization');

    const sugList = document.getElementById('dr-ai-suggestions-list');
    expect(sugList.textContent).toContain('Performance Optimization');
    expect(sugList.textContent).toContain('Multiple performance bottlenecks discussed today');
    expect(sugList.textContent).toContain('Optimize queries and UI bundle');
    expect(sugList.textContent).toContain('Engineering / Performance / Core');
  });

  it('handles final_suggestions as an array without throwing ".trim is not a function"', async () => {
    mockLLMService.chat = vi.fn().mockResolvedValue({
      parsed: {
        action: 'finalize_summary',
        properties: {
          final_summary: '### Summary\nDone with tasks.',
          final_suggestions: [
            '- Prepare deployment checklist (Duration: 20 min, Priority: High)',
            '- Review pull request #12 (Duration: 15 min, Priority: Medium)'
          ],
          workstream_updates: []
        }
      }
    });

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(global.toast).not.toHaveBeenCalledWith(expect.stringContaining('is not a function'), true);
    const contentTextarea = document.getElementById('dr-ai-summary-content');
    expect(contentTextarea.innerHTML).toContain('Done with tasks');
    expect(DailyReviewController.currentSuggestions.length).toBe(2);
    expect(DailyReviewController.currentSuggestions[0].title).toBe('Prepare deployment checklist');
  });

  it('handles action "final_step" in Step 5 mandatory finalization turn', async () => {
    let callCount = 0;
    mockLLMService.chat = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount < 5) {
        return {
          parsed: {
            action: 'update_scratchpad',
            properties: {
              scratchpad_content: `Turn ${callCount} notes`,
              draft_summary: 'Draft summary in progress'
            }
          }
        };
      }
      return {
        parsed: {
          action: 'final_step',
          properties: {
            final_summary: '### Summary of the Day\nCompleted on final step.',
            final_suggestions: ['- Complete wrap-up (Duration: 10 min, Priority: High)'],
            workstream_updates: []
          }
        }
      };
    });

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(global.toast).not.toHaveBeenCalledWith(expect.stringContaining('is not a function'), true);
    const contentTextarea = document.getElementById('dr-ai-summary-content');
    expect(contentTextarea.innerHTML).toContain('Completed on final step');
  });

  it('handles final_summary and suggestions as objects without throwing TypeError', async () => {
    mockLLMService.chat = vi.fn().mockResolvedValue({
      parsed: {
        action: 'finalize',
        properties: {
          final_summary: {
            summary: '### Summary\nHandled object summary cleanly.',
            details: 'Key points explained.'
          },
          final_suggestions: [
            { title: 'Update documentation', duration: 40, priority: 'High', dependsOn: 'task-1' }
          ],
          workstream_updates: []
        }
      }
    });

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(global.toast).not.toHaveBeenCalledWith(expect.stringContaining('is not a function'), true);
    const contentTextarea = document.getElementById('dr-ai-summary-content');
    expect(contentTextarea.innerHTML).toContain('Handled object summary cleanly');
    expect(DailyReviewController.currentSuggestions.length).toBe(1);
    expect(DailyReviewController.currentSuggestions[0].title).toBe('Update documentation');
    expect(DailyReviewController.currentSuggestions[0].duration).toBe(40);
    expect(DailyReviewController.currentSuggestions[0].priority).toBe('High');
  });

  it('ignores a text that the AI sends where a list of workstreams belongs', async () => {
    const answers = [
      { action: 'update_scratchpad', properties: { draft_suggested_workstreams: 'none', suggested_workstreams: [] } },
      { action: 'finalize_summary', properties: { final_summary: 'Done.', workstream_updates: 'none' } },
    ];
    mockLLMService.chat = vi.fn().mockImplementation(async () => ({ parsed: answers.shift() }));

    await act(async () => {
      await DailyReviewController.generateAISummary();
    });

    expect(mockLLMService.chat).toHaveBeenCalledTimes(2);
    expect(DailyReviewController.suggestedWorkstreams).toEqual([]);
    expect(DailyReviewController.extractedWorkstreamUpdates).toEqual([]);
  });

  it('exposes finalStep, finalstep, finalizeStep, and finalizeSummary aliases delegating to generateAISummary', async () => {
    expect(typeof DailyReviewController.finalStep).toBe('function');
    expect(typeof DailyReviewController.finalstep).toBe('function');
    expect(typeof DailyReviewController.finalizeStep).toBe('function');
    expect(typeof DailyReviewController.finalizeSummary).toBe('function');

    const spy = vi.spyOn(DailyReviewController, 'generateAISummary').mockResolvedValue(true);
    await DailyReviewController.finalStep({ test: true });
    expect(spy).toHaveBeenCalledWith({ test: true });

    await DailyReviewController.finalstep({ test2: true });
    expect(spy).toHaveBeenCalledWith({ test2: true });
  });
});
