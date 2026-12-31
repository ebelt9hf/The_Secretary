import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { OmnibarModal } from '../../src/components/OmnibarUI';
import { PlannerContextMenu } from '../../src/components/PlannerContextMenu';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { resetOmnibarStore, setOmnibarSegmentedBarStore, syncOmnibarShellStore } from '../../src/store/omnibarStore';
import { resetPlannerContextMenuStore } from '../../src/store/plannerContextMenuStore';
import { prefsAiStoreBridge, resetPrefsStore } from '../../src/store/prefsStore';
import { setPlannerEvents } from '../../src/store/domain/plannerDataStore';
import { collabOverlaysStoreBridge, resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';
import { sendMagicLinkForCurrentAccountUI } from '../../src/modules/cloudAccount';
import { finalizeSaves } from '../../src/modules/fs';
import { openMathFormulaEditor } from '../../src/modules/noteEditor/mathEditor';
import { promptCancelOverlappingBlocs } from '../../src/modules/planner/outOfOffice';

/**
 * Messages with values, with the real `t()` and the real translations. `t()` replaces a placeholder without a value
 * by nothing, so a caller that fills in the value afterwards shows a message without it.
 */
const g = globalThis as unknown as Record<string, any>;

describe('messages show their values', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-state.js',
      'js/app-utils.js',
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-llm.js',
      'js/app-omnibar.js',
      'js/app-planner.js',
      'js/app-dailyreview.js',
      'js/app-chat.js',
      'js/app-fs.js',
    ]);
  });

  beforeEach(() => {
    document.body.innerHTML = '<div id="prefs-panel"></div>';
    g.appLanguage = 'en';
    g.toast = vi.fn();
    g.savePlanner = vi.fn().mockResolvedValue(undefined);
    g.renderPlanner = vi.fn();
  });

  afterEach(() => {
    cleanup();
    resetOmnibarStore();
    resetPlannerContextMenuStore();
    resetPrefsStore();
    resetCollabOverlaysStore();
    setPlannerEvents([]);
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const call = () => ({
    id: 'call-1', title: 'Client call', type: 'call', date: '2026-09-16', startTime: '10:00', endTime: '11:00',
  });

  it('planner: a new duration, and what was undone', () => {
    setPlannerEvents([call()]);
    g.setPlannerEventDuration('call-1', 45);
    expect(g.toast).toHaveBeenLastCalledWith('Duration set to 45m');

    g.undoPlannerAction();
    expect(g.toast).toHaveBeenLastCalledWith('Undone: Change duration');
  });

  it('planner: the events that overlap with days out of office', async () => {
    g.showConfirmDialog = vi.fn().mockResolvedValue(true);
    setPlannerEvents([call()]);
    await promptCancelOverlappingBlocs({ id: 'ooo', type: 'ooo', date: '2026-09-15', endDate: '2026-09-17' } as never);

    expect(g.showConfirmDialog.mock.calls[0][0]).toMatch(/\b1\b.*\b3\b/);
    expect(g.toast.mock.lastCall[0]).toMatch(/\b1\b/);
  });

  it('planner: the context menu of a call', () => {
    render(<PlannerContextMenu />);
    setPlannerEvents([call()]);
    act(() => {
      g.showPlannerEventContextMenu(new MouseEvent('contextmenu', { clientX: 10, clientY: 10 }), 'call-1');
    });

    const menu = document.querySelector('[data-react-planner-context-menu="true"]') as HTMLElement;
    expect(menu.textContent).toContain('09:30 - 10:00');
    expect((menu.querySelector('.planner-ctx-pill-btn') as HTMLElement).title).toBe('Set block duration to 15 minutes');
  });

  it('daily review: the progress of a batch', () => {
    const setView = vi.spyOn(g.DailyReviewController, 'setView').mockImplementation(() => {});
    g.DailyReviewController.updateBatchProgress(1, 5, 0, '');
    expect(setView).toHaveBeenCalledWith(expect.objectContaining({ batchProgressStatus: expect.stringContaining('(2/5)') }));
  });

  it('AI connection test: the time or the error, also in another language', async () => {
    const test = vi.spyOn(g.LLMService, 'testConnection').mockResolvedValue({ elapsedMs: 42 });
    await g.testLocalLLMConnection({});
    expect(g.toast.mock.lastCall[0]).toContain('42 ms');

    g.appLanguage = 'de';
    test.mockRejectedValue(new Error('Connection refused'));
    await g.testLocalLLMConnection({});
    expect(g.toast.mock.lastCall[0]).toContain('Connection refused');
  });

  it('preferences: the discovered models and the time of the connection test', () => {
    render(<PrefsPanel />);
    act(() => {
      prefsAiStoreBridge.setDiscoveredModels(['llama3.2']);
      prefsAiStoreBridge.setTestState({ status: 'success', elapsedMs: 42 });
    });
    expect((document.querySelector('.prefs-ai-discovered-model-item') as HTMLElement).title).toBe('Use discovered model llama3.2');
    expect(document.getElementById('prefs-ai-test-status')?.textContent).toContain('42 ms');
  });

  it('omnibar: the date and time that a button sets', () => {
    render(<OmnibarModal />);
    act(() => {
      syncOmnibarShellStore({ isOpen: true });
      setOmnibarSegmentedBarStore({
        visible: true,
        activeSectionIndex: 0,
        comboOpen: true,
        comboSectionIndex: 0,
        date: 'today',
        time: '15:30',
        calYear: 2026,
        calMonth: 11,
        sections: [{ type: 'datetime', label: 'Date', value: 'today', isSelective: true }],
      } as never);
    });
    const chips = [...document.querySelectorAll<HTMLElement>('.omnibar-dt-chip')];
    expect(chips).toHaveLength(2);
    for (const chip of chips) expect(chip.title).toBe(`Set date to ${chip.textContent?.trim()}`);
    const time = document.querySelector('.omnibar-dt-time-pill') as HTMLElement;
    expect(time.title).toBe(`Set time to ${time.textContent?.trim()}`);
  });

  it('planner: what was undone, in the language of the app, also after a redo', () => {
    g.appLanguage = 'de';
    setPlannerEvents([call()]);
    g.setPlannerEventDuration('call-1', 45);
    g.undoPlannerAction();
    expect(g.toast).toHaveBeenLastCalledWith('Rückgängig gemacht: Dauer ändern');
    g.redoPlannerAction();
    g.undoPlannerAction();
    expect(g.toast).toHaveBeenLastCalledWith('Rückgängig gemacht: Dauer ändern');
  });

  it('workstream tags: the tag that a click removes', () => {
    render(<CollabOverlaysHost />);
    act(() => {
      collabOverlaysStoreBridge.openAssignTagGroupModal({
        topicName: 'API V2',
        isEditMode: true,
        initialTags: { group: 'Engineering', major: '', topic: '' },
        getKnownTags: () => [],
        evaluateSelection: () => ({
          isAllEmpty: false,
          isWildcardAll: false,
          hierarchy: null,
          notesCount: 0,
          decisionsCount: 0,
          tasksCount: 0,
          totalCovered: 0,
          previewNotes: [],
          previewDecisions: [],
          previewTasks: [],
        }),
        onSave: async () => true,
      } as never);
    });
    const titles = [...document.querySelectorAll('#modal-assign-tag [title]')].map((el) => el.getAttribute('title'));
    expect(titles).toContain('Click to remove Engineering');
  });

  it('chat: why copying failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Not allowed'));
    g.AIChatController.messages = [{ role: 'assistant', content: 'Hello' }];
    await g.AIChatController.copyMessageText(null, 0);
    expect(g.toast).toHaveBeenLastCalledWith('Copy failed: Not allowed', true);
  });

  it('closing: why saving failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const write = Promise.reject(new Error('Disk full'));
    g._activeWrites.add(write);
    const update = vi.fn();
    try {
      await finalizeSaves({ update });
    } finally {
      g._activeWrites.delete(write);
    }
    expect(update).toHaveBeenCalledWith('Save failed: Disk full (1/1)', 100);
  });

  it('formula editor: the example keeps its braces', () => {
    const editor = document.createElement('div');
    document.body.appendChild(editor);
    openMathFormulaEditor(null, editor);
    const field = document.getElementById('math-editor-textarea') as HTMLTextAreaElement;
    expect(field.placeholder).toContain('\\frac{a}{b}');
  });

  it('AI prompt: a note with formulas arrives unchanged', async () => {
    vi.spyOn(g.LLMService, 'ensureReadyForCalls').mockReturnValue({});
    const execute = vi.spyOn(g.LLMService, 'executeRequest').mockResolvedValue({ reply: '' });
    await g.LLMService.generateNoteSummary({ title: 'Costs $& {content}', date: '2026-09-16' }, 'Energy: $$E = mc^2$$');
    const prompt = (execute.mock.calls[0][0] as any).messages[1].content;
    expect(prompt).toContain('Costs $& {content}');
    expect(prompt).toContain('$$E = mc^2$$');
  });

  it('account: the address that gets the login link', async () => {
    g.showToast = vi.fn();
    g.FirebaseSyncService = {
      getAuthUser: () => ({ email: 'someone@example.com' }),
      sendSignInLink: vi.fn().mockResolvedValue(undefined),
    };
    await sendMagicLinkForCurrentAccountUI();
    expect(g.showToast.mock.lastCall[0]).toContain('someone@example.com');
    delete g.FirebaseSyncService;
    delete g.showToast;
  });
});
