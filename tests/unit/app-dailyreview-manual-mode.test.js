import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';
import { installDailyReviewModule } from '../../src/modules/dailyReview';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - When AI is disabled, Step 5 renders manual summary titles/descriptions, hides AI suggestions,
 *      regenerate wrapper, and workstreams tab while expanding the left panel.
 *    - compileManualDailySummary() compiles structured sections/notes/time spent, mountStep5NoteEditor()
 *      preserves existing user-written summary content, and React meeting cards allow inserting notes.
 * 2. Regression Target:
 *    - Fails if manual-mode Step 5 layout toggling, template compilation, existing summary preservation,
 *      or React meeting card tooltips/insertion actions regress.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole suite covering Daily Review Step 5 behavior when LLMService.isEnabled() === false.
 * 4. Production Code Footprint:
 *    - Zero test-only flags; mounts real React DailyReviewOverlay + NoteEditorOverlay and cleans up in afterEach.
 */
describe('Daily Review Manual Mode (When AI is disabled)', () => {
  let DailyReviewController;
  let mockStorageAPI;
  let writtenFiles;
  let unmountDailyReview;
  let act;

  beforeEach(() => {
    writtenFiles = {};

    global.manifest = [
      {
        id: 'note-1',
        path: 'notes/meeting-1.html',
        title: 'Project Kickoff',
        date: '2026-09-07',
        group: 'Eng',
        summary: '<p>Discussed roadmap and milestones.</p>'
      },
      {
        id: 'note-2',
        path: 'notes/meeting-2.html',
        title: 'Design Review',
        date: '2026-09-07',
        group: 'Design',
        summary: '<p>Agreed on color palette and typography.</p>'
      }
    ];

    global.plannerEvents = [
      {
        id: 'ev-1',
        title: 'Project Kickoff',
        date: '2026-09-07',
        startTime: '09:00',
        endTime: '10:00',
        duration: 60,
        noteId: 'note-1',
        type: 'event'
      },
      {
        id: 'ev-2',
        title: 'Focus Sprint',
        date: '2026-09-07',
        startTime: '14:00',
        endTime: '16:00',
        duration: 120,
        type: 'event'
      }
    ];

    mockStorageAPI = {
      readNoteContent: vi.fn().mockImplementation(async (p) => {
        return writtenFiles[p] || '<main><p>Default note content</p></main>';
      }),
      writeNoteContent: vi.fn().mockImplementation(async (p, content) => {
        writtenFiles[p] = content;
        return true;
      })
    };
    global.StorageAPI = mockStorageAPI;

    global.LLMService = {
      isEnabled: () => false
    };
    global.settings = {
      ai: { enabled: false }
    };

    global.parseLocalDateValue = (s) => (s ? new Date(s + 'T00:00:00') : new Date());
    global.formatLocalDateValue = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
    global.escH = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    global.escA = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    global.t = (key, params) => {
      const frMap = {
        'notes.dailySummary': 'Résumé quotidien',
        'dailyreview.stepManualSummaryTitle': 'Résumé quotidien',
        'dailyreview.stepManualSummaryDesc': 'Rédigez un résumé de votre journée. Les résumés de réunions sont affichés dans l\'onglet dédié.',
        'dailyreview.summarySectionDay': 'Résumé de la journée',
        'dailyreview.summarySectionProjects': 'Progrès par projet',
        'dailyreview.summarySectionPending': 'Sujets en attente ou nouveaux à aborder',
        'dailyreview.summarySectionReviewedNotes': `Notes et activités révisées (${params?.count ?? 0})`,
        'dailyreview.summarySectionTimeSpent': 'Temps passé par sujet',
        'dailyreview.summaryLargeBlockFlag': 'bloc de temps important',
        'dailyreview.noNotesReviewedToday': 'Aucune note créée ou révisée aujourd\'hui.',
        'dailyreview.readNoteBtn': 'Lire la note',
        'dailyreview.readNoteBtnTooltip': 'Ouvrir cette note en mode lecture dans une fenêtre séparée',
        'dailyreview.insertIntoSummaryBtn': 'Insérer dans le résumé',
        'dailyreview.insertIntoSummaryTooltip': 'Insérer le titre et le résumé de cette note dans votre note journalière',
        'dailyreview.noteInsertedToast': 'Note insérée dans le résumé',
        'dailyreview.noSummaryAvailable': 'Aucun résumé disponible.',
        'editor.openNoteTooltip': 'Ouvrir cette note en mode lecture',
        'dailyreview.stepIndicator': `Étape ${params?.current} sur ${params?.total}`,
        'dailyreview.stepAITitle': "Synthèse Quotidienne par l'IA",
        'dailyreview.stepAIDesc': "L'IA a agrégé les notes de toutes vos réunions du jour dans une note journalière structurée.",
        'dailyreview.cancelAISummaryBtn': 'Annuler',
        'dailyreview.cancelAISummaryTooltip': 'Annuler la génération du résumé quotidien',
        'dailyreview.summaryNoteTab': 'Résumé quotidien',
        'dailyreview.summaryNoteTooltip': 'Éditer le résumé quotidien',
        'dailyreview.summariesListTab': 'Résumés des notes',
        'dailyreview.summariesListTooltip': 'Afficher la liste des synthèses de notes',
        'dailyreview.workstreamUpdatesTab': 'Workstreams',
        'dailyreview.workstreamUpdatesTabTooltip': 'Afficher les mises à jour des Workstreams extraites des notes'
      };
      return frMap[key] || key;
    };
    global.getAppLanguage = () => 'fr';
    global.getAppLocale = () => 'fr-FR';
    global.toast = vi.fn();
    global.saveManifest = vi.fn().mockResolvedValue(true);
    global.rebuildIndexHTML = vi.fn().mockResolvedValue(true);
    global.parseNoteHTML = (html) => ({
      title: 'Daily Summary',
      mainHTML: html ? html.replace(/<\/?main>/g, '') : '',
      summary: ''
    });

    const mounted = mountDailyReviewForTest({ withNoteEditor: true });
    act = mounted.act;
    unmountDailyReview = mounted.unmount;

    global.openNoteOverlay = vi.fn().mockImplementation(async (path) => {
      const raw = await mockStorageAPI.readNoteContent(path);
      const parsed = global.parseNoteHTML(raw);
      global.currentNote = {
        path,
        title: 'Résumé quotidien - 07/09/2026',
        id: 'summary-2026-09-07',
        mainHTML: parsed.mainHTML
      };
      const editArea = document.getElementById('edit-textarea');
      if (editArea) {
        editArea.innerHTML = parsed.mainHTML;
      }
    });

    global.StorageAPI = mockStorageAPI;
    global.StashService = { list: async () => [] };
    global.WorkstreamMemoryEngine = { getTopicMemoriesCatalog: async () => [], getMajorTopicMemory: async () => null };
    installDailyReviewModule();
    DailyReviewController = window.DailyReviewController;
  });

  afterEach(() => {
    unmountDailyReview?.();
    unmountDailyReview = null;
    vi.restoreAllMocks();
    delete global.DailyReviewController;
    delete global.currentNote;
    delete global.openNoteOverlay;
    delete global.manifest;
    delete global.plannerEvents;
    delete global.StorageAPI;
    delete global.LLMService;
    delete global.settings;
    delete global.parseLocalDateValue;
    delete global.formatLocalDateValue;
    delete global.escH;
    delete global.escA;
    delete global.t;
    delete global.getAppLanguage;
    delete global.getAppLocale;
    delete global.toast;
    delete global.saveManifest;
    delete global.rebuildIndexHTML;
    delete global.parseNoteHTML;
  });

  it('sets step title and description to manual summary strings when AI is disabled', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');

    DailyReviewController.setStepTitle(5);
    const titleEl = document.getElementById('dr-step-title');
    expect(titleEl.textContent).toBe('Résumé quotidien');

    await act(async () => {
      await DailyReviewController.loadStep(5);
    });

    const headerDesc = document.getElementById('dr-header-desc');
    expect(headerDesc.textContent).toContain('Rédigez un résumé de votre journée');

    const step5Title = document.getElementById('dr-step5-title');
    expect(step5Title.textContent).toBe('Résumé quotidien');

    const step5Desc = document.getElementById('dr-step5-desc');
    expect(step5Desc.textContent).toContain('Rédigez un résumé de votre journée');
  });

  it('hides AI suggestions panel, regenerate wrap, and workstream tab, and expands left panel when AI is disabled', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');

    await act(async () => {
      await DailyReviewController.renderAISummaryStep();
    });

    const sugPanel = document.getElementById('dr-ai-suggestions-panel');
    expect(sugPanel.style.display).toBe('none');

    const regenWrap = document.getElementById('dr-ai-regenerate-wrap');
    expect(regenWrap.style.display).toBe('none');

    const wsTabBtn = document.getElementById('dr-tab-workstream-updates');
    expect(wsTabBtn.style.display).toBe('none');

    const leftPanel = document.getElementById('dr-ai-left-panel');
    expect(leftPanel.style.flex).toBe('1 1 100%');
  });

  it('compiles structured manual template with clear sections, notes, and time spent', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = global.manifest.slice();

    const summaryHTML = await DailyReviewController.compileManualDailySummary();

    expect(summaryHTML).toContain('Résumé quotidien');
    expect(summaryHTML).toContain('Résumé de la journée');
    expect(summaryHTML).toContain('Progrès par projet');
    expect(summaryHTML).toContain('Sujets en attente ou nouveaux à aborder');
    expect(summaryHTML).toContain('Notes et activités révisées (2)');
    expect(summaryHTML).toContain('Project Kickoff');
    expect(summaryHTML).toContain('Design Review');
    expect(summaryHTML).toContain('Temps passé par sujet');
    expect(summaryHTML).toContain('Focus Sprint');
    expect(summaryHTML).toContain('bloc de temps important');
  });

  it('does not overwrite existing user summary content when mountStep5NoteEditor runs in manual mode', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = global.manifest.slice();

    const userWrittenContent = '<p>Mon résumé personnalisé que j\'ai rédigé manuellement.</p>';
    writtenFiles['notes/daily-summary-2026-09-07.html'] = `<main>${userWrittenContent}</main>`;

    await act(async () => {
      await DailyReviewController.mountStep5NoteEditor();
    });

    const editArea = document.getElementById('edit-textarea');
    expect(editArea.innerHTML).toContain('Mon résumé personnalisé');
    expect(editArea.innerHTML).not.toContain('Progrès par projet');
  });

  it('renders React meeting cards with localized hover tooltips and inserts note into summary on click', async () => {
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = global.manifest.slice();

    await act(async () => {
      await DailyReviewController.mountStep5NoteEditor();
      await DailyReviewController.refreshStep5SummariesList();
    });

    const cardTitle = document.querySelector('.dr-card-title');
    expect(cardTitle).not.toBeNull();
    expect(cardTitle.title).toBe('Ouvrir cette note en mode lecture');

    const readBtn = document.querySelector('.dr-open-note-btn');
    expect(readBtn).not.toBeNull();
    expect(readBtn.title).toBe('Ouvrir cette note en mode lecture dans une fenêtre séparée');

    const insertBtn = document.querySelector('.dr-insert-note-btn');
    expect(insertBtn).not.toBeNull();
    expect(insertBtn.title).toBe('Insérer le titre et le résumé de cette note dans votre note journalière');

    const editArea = document.getElementById('edit-textarea');
    editArea.innerHTML = '<h3>Notes et activités révisées</h3><ul></ul>';
    global.currentNote = {
      id: 'summary-2026-09-07',
      path: 'notes/daily-summary-2026-09-07.html',
      title: 'Résumé quotidien',
      mainHTML: editArea.innerHTML
    };

    await act(async () => {
      insertBtn.click();
    });

    expect(editArea.innerHTML).toContain('Project Kickoff');
    expect(editArea.innerHTML).toContain('Discussed roadmap and milestones.');
    expect(global.toast).toHaveBeenCalledWith('Note insérée dans le résumé');
  });

  it('localizes Step 5 header, cancel button, and tab buttons with hover tooltips across React and controller', () => {
    act(() => {
      DailyReviewController.syncReviewContext();
    });

    const titleEl = document.getElementById('dr-step5-title');
    expect(titleEl.textContent).toBe('Résumé quotidien');

    const descEl = document.getElementById('dr-step5-desc');
    expect(descEl.textContent).toContain('Rédigez un résumé de votre journée');

    const cancelBtn = document.getElementById('btn-dr-ai-cancel');
    expect(cancelBtn.title).toBe('Annuler la génération du résumé quotidien');
    expect(cancelBtn.textContent).toBe('Annuler');

    const tabNote = document.getElementById('dr-tab-summary-note');
    expect(tabNote.title).toBe('Éditer le résumé quotidien');
    expect(document.getElementById('dr-tab-summary-note-label').textContent).toBe('Résumé quotidien');

    const tabList = document.getElementById('dr-tab-summaries-list');
    expect(tabList.title).toBe('Afficher la liste des synthèses de notes');
    expect(document.getElementById('dr-tab-summaries-list-label').textContent).toBe('Résumés des notes');

    const tabWs = document.getElementById('dr-tab-workstream-updates');
    expect(tabWs.title).toBe('Afficher les mises à jour des Workstreams extraites des notes');
    expect(document.getElementById('dr-tab-workstream-updates-label').textContent).toBe('Workstreams');
  });

  it('writes "&" once into the summary, not as "&amp;amp;"', async () => {
    global.manifest[0].summary = '<p>Roadmap &amp; milestones, a &lt; b.</p>';
    DailyReviewController.reviewDateValue = '2026-09-07';
    DailyReviewController.reviewDate = new Date('2026-09-07T00:00:00');
    DailyReviewController.todayNotes = global.manifest.slice();

    const box = document.createElement('div');
    box.innerHTML = await DailyReviewController.compileManualDailySummary();

    expect(box.textContent).toContain('Roadmap & milestones, a < b.');
    expect(box.textContent).not.toContain('&amp;');
  });
});
