import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountNoteEditorOverlayForTest } from '../helpers/mount-note-editor-overlay.tsx';
import { getNoteInspectorState, setNoteInspectorState } from '../../src/store/noteInspectorStore.ts';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import fs from 'fs';
import path from 'path';

describe('Note Window Close Button & Planner Loading State', () => {
  beforeAll(() => {
    globalThis.t = (key) => key;
    globalThis.normalizeLanguageCode = (code) => code || 'en';
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.toast = vi.fn();
    globalThis.renderPlanner = vi.fn();
    globalThis.renderBoard = vi.fn();
    globalThis.autoSaveNote = vi.fn().mockResolvedValue(true);
    globalThis.hasUnsavedNoteOverlayChanges = vi.fn().mockReturnValue(false);

    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-fs.js',
      'js/app-state.js',
      'js/app-notes.js',
      'js/app-platform.js',
      'js/app-overlay.js',
      'js/app-planner.js',
      'js/app-init.js'
    ]);
  });

  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = `
      <div id="screen-connect"></div>
      <div id="screen-main">
        <div id="note-edit-overlay" style="display:flex">
          <div class="overlay-panel">
            <button id="overlay-close-note-btn">X</button>
            <input id="edit-title" />
            <div id="editor-main-block-container"></div>
            <div id="overlay-planner-blocks-row" style="display:none">
              <div id="overlay-planner-blocks"></div>
            </div>
            <div id="overlay-right-panel" style="display:none"></div>
          </div>
        </div>
      </div>
    `;
    globalThis.currentNote = { id: 'note-1', path: 'notes/note-1.html', title: 'Note 1', date: '2026-12-02' };
    globalThis.plannerEvents = [];
    globalThis.plannerLoadState = 'idle';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hides #overlay-close-note-btn in focused-note-mode and note-window-standalone without requiring is-electron', () => {
    const cssPath = path.resolve(process.cwd(), 'css/app-misc.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Must hide the in-app close button for focused/standalone note windows in the webapp too,
    // not only when body.is-electron is present.
    expect(css).toMatch(/body\.focused-note-mode\s+#overlay-close-note-btn/);
    expect(css).toMatch(/body\.note-window-standalone\s+#overlay-close-note-btn/);
  });

  it('mountFolder triggers loadPlanner in focused-note-mode fast-path so plannerLoadState does not stay idle', async () => {
    globalThis._isFocusedMode = true;
    window.location.hash = '#note=note-1';

    globalThis.StorageAPI = {
      clearNoteCache: vi.fn(),
      hasPlanner: vi.fn().mockResolvedValue(true),
      readPlanner: vi.fn().mockResolvedValue({ events: [] }),
      hasPlannerProposals: vi.fn().mockResolvedValue(false),
      writePlannerProposals: vi.fn().mockResolvedValue(true),
      setStorageEngine: vi.fn()
    };
    globalThis.loadSettingsFromFolder = vi.fn().mockResolvedValue(undefined);
    globalThis.loadManifest = vi.fn().mockResolvedValue(undefined);
    globalThis.applyHashState = vi.fn().mockResolvedValue(undefined);
    globalThis.saveLocalSettings = vi.fn();

    const mockHandle = { name: 'Demo Workspace (Sandbox)', isVirtual: true };
    await globalThis.mountFolder(mockHandle);

    // Allow background loadPlanner promise to settle
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(globalThis.StorageAPI.hasPlanner).toHaveBeenCalled();
    expect(globalThis.plannerLoadState).toBe('ready');
  });

  it('refreshOverlayPlannerBlocksIfOpen refreshes both overlay blocks and visible inspector panel', () => {
    document.body.innerHTML = '';
    const { act, unmount } = mountNoteEditorOverlayForTest({ withOverlaysHost: true });
    try {
      const renderBlocksSpy = vi.spyOn(globalThis, '_renderPlannerBlocksForNote').mockImplementation(() => {});
      const renderInspectorSpy = vi.spyOn(globalThis, 'renderInspectorPanel').mockResolvedValue(undefined);

      act(() => {
        overlaysRepository.set('noteEdit', true);
        setNoteInspectorState({
          ...getNoteInspectorState(),
          synced: true,
          visible: true,
        });
      });

      globalThis.refreshOverlayPlannerBlocksIfOpen();

      expect(renderBlocksSpy).toHaveBeenCalledWith('note-1');
      expect(renderInspectorSpy).toHaveBeenCalledTimes(1);
    } finally {
      unmount();
    }
  });

  it('does not show loadingPlannedBlocks when plannerLoadState is error', async () => {
    const prevRelatedNotesOpen = globalThis.relatedNotesOpen;
    const prevActiveInspectorTab = globalThis.activeInspectorTab;
    document.body.innerHTML = '';
    const { act, unmount } = mountNoteEditorOverlayForTest({ withOverlaysHost: true });
    try {
      globalThis.plannerLoadState = 'error';
      globalThis.plannerEvents = [];
      globalThis.relatedNotesOpen = true;
      globalThis.activeInspectorTab = 'A';

      await act(async () => {
        globalThis._renderPlannerBlocksForNote('note-1');
        await globalThis.renderInspectorPanel();
      });

      const loadingText = globalThis.t('editor.loadingPlannedBlocks');
      const mainBlockContainer = document.getElementById('editor-main-block-container');
      const assocRow = document.getElementById('overlay-planner-blocks-row');
      expect(mainBlockContainer.textContent).not.toContain(loadingText);
      expect(assocRow.style.display).toBe('none');

      const inspectorPanel = document.getElementById('overlay-right-panel');
      expect(inspectorPanel.textContent).not.toContain(loadingText);
      expect(inspectorPanel.textContent).toContain(globalThis.t('editor.inspectorBlocAssociationsNone'));
    } finally {
      unmount();
      globalThis.relatedNotesOpen = prevRelatedNotesOpen;
      globalThis.activeInspectorTab = prevActiveInspectorTab;
    }
  });
});
