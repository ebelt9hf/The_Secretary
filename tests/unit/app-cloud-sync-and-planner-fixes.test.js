import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Cloud Sync, Planner Note Resolution, and UI Fixes', () => {
  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.t = (key) => key;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.normalizeLanguageCode = (c) => c || 'en';
    globalThis.applyLocalizedUI = () => {};

    loadScriptsIntoGlobal([
      'js/app-utils.js',
      'js/app-notes.js',
      'js/app-planner.js',
      'js/app-init.js'
    ]);
  });

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="screen-connect"></div>
      <div id="screen-main"></div>
      <div id="swimlane-board" style="display:none"></div>
      <div id="prefs-panel" style="display:none"></div>
      <div id="planner-panel" style="display:none"></div>
      <div id="team-panel" style="display:none"></div>
      <div id="retro-panel" style="display:none"></div>
      <div id="group-nav"></div>
      <div id="cloud-sync-icon-wrap"></div>
      <button id="btn-cloud-sync-status"></button>
      <div id="prefs-sync-status-text"></div>
      <div id="prefs-sync-count-text"></div>
      <select id="prefs-storage-engine-select">
        <option value="filesystem">Filesystem</option>
        <option value="firebase">Firebase</option>
      </select>
      <button id="btn-prefs-migrate-firebase"></button>
      <button id="btn-prefs-revert-fs" style="display:none"></button>
      <button id="btn-prefs-rotate-pass" style="display:none"></button>
      <div id="prefs-sync-code-row" style="display:none"></div>
      <input id="prefs-sync-code-input" value="">
    `;

    globalThis.manifest = [
      { id: 'note-101', path: 'notes/note-101.html', title: 'Session Note 101' },
      { id: 'custom-id', path: 'notes/custom-id.html', title: 'Custom Title' }
    ];
    globalThis.metadataById = new Map([
      ['note-101', { id: 'note-101', path: 'notes/note-101.html', title: 'Session Note 101' }]
    ]);
    globalThis.metadataByPath = new Map([
      ['notes/note-101.html', { id: 'note-101', path: 'notes/note-101.html', title: 'Session Note 101' }]
    ]);
    globalThis.todosManifest = [
      { id: 'todo-1', title: 'Task 1', priority: 'High', status: 'Pending', noteId: 'note-101' }
    ];
    globalThis.plannerEvents = [];
    globalThis.activeTab = 'planner';
    globalThis.boardMode = 'notes';
  });

  it('Bug 1: getNoteById correctly resolves notes by clean id, full path, or extension', () => {
    expect(globalThis.getNoteById('note-101')).toBeTruthy();
    expect(globalThis.getNoteById('note-101').title).toBe('Session Note 101');

    // Should resolve when passed full path
    expect(globalThis.getNoteById('notes/note-101.html')).toBeTruthy();
    expect(globalThis.getNoteById('notes/note-101.html').id).toBe('note-101');

    // Should resolve when passed note-101.html
    expect(globalThis.getNoteById('note-101.html')).toBeTruthy();
    expect(globalThis.getNoteById('note-101.html').id).toBe('note-101');

    // Should resolve custom-id from manifest
    expect(globalThis.getNoteById('custom-id')).toBeTruthy();
    expect(globalThis.getNoteById('custom-id').title).toBe('Custom Title');
  });

  it('Bug 1: planner event note label and action recognizes existing notes in direct, linked, and prep events', () => {
    const eventWithNote = { id: 'ev-1', type: 'call', title: 'Call 1', noteId: 'note-101' };
    expect(globalThis.getPlannerEventEffectiveNoteId(eventWithNote)).toBe('note-101');
    expect(globalThis.getPlannerEventNoteActionLabel(eventWithNote)).toBe('planner.openNote');

    const eventWithLinked = { id: 'ev-2', type: 'work', title: 'Deep Work', linkedNoteIds: ['note-101'] };
    expect(globalThis.getPlannerEventEffectiveNoteId(eventWithLinked)).toBe('note-101');
    expect(globalThis.getPlannerEventNoteActionLabel(eventWithLinked)).toBe('planner.openNote');

    const prepEvent = { id: 'ev-prep', type: 'prep', prepForEventId: 'ev-1' };
    globalThis.plannerEvents = [eventWithNote, prepEvent];
    expect(globalThis.getPlannerEventEffectiveNoteId(prepEvent)).toBe('note-101');
    expect(globalThis.getPlannerEventNoteActionLabel(prepEvent)).toBe('planner.openNote');

    const brandNewEvent = { id: 'ev-new', type: 'call', title: 'Brand New Call' };
    expect(globalThis.getPlannerEventEffectiveNoteId(brandNewEvent)).toBeNull();
    expect(globalThis.getPlannerEventNoteActionLabel(brandNewEvent)).toBe('planner.generateNewNote');
  });

  it('Bug 2 & Bug 5: updateCloudSyncUI sets green color for synced status and toggles migration buttons', () => {
    // When in synced Firebase mode:
    globalThis.updateCloudSyncUI({
      status: 'synced',
      engine: 'firebase',
      notesCount: 2
    });

    const statusEl = document.getElementById('prefs-sync-status-text');
    expect(statusEl.innerHTML).toContain('color:var(--color-low, #10b981)');

    const countEl = document.getElementById('prefs-sync-count-text');
    expect(countEl.textContent).toContain('2 sync.notesCached');
    expect(countEl.textContent).toContain('1 sync.todosCached');

    // Migrate button hidden, Revert/Rotate buttons visible
    const btnMigrate = document.getElementById('btn-prefs-migrate-firebase');
    const btnRevert = document.getElementById('btn-prefs-revert-fs');
    const btnRotate = document.getElementById('btn-prefs-rotate-pass');

    expect(btnMigrate.style.display).toBe('none');
    expect(btnRevert.style.display).toBe('');
    expect(btnRotate.style.display).toBe('');

    // When in Filesystem mode:
    globalThis.updateCloudSyncUI({
      status: 'disconnected',
      engine: 'filesystem',
      notesCount: 2
    });

    expect(btnMigrate.style.display).toBe('');
    expect(btnRevert.style.display).toBe('none');
    expect(btnRotate.style.display).toBe('none');
  });

  it('Bug 3: Checkboxes in cloud sync setup modal have proper inline-flex alignment styling', () => {
    const modalsHtml = fs.readFileSync(path.resolve(__dirname, '../../templates/modals.html'), 'utf-8');
    document.body.innerHTML = modalsHtml;
    const { unmount } = render(React.createElement(CloudSyncModals));
    try {
      const remPass = document.getElementById('sync-setup-remember-pass');
      const dontShow = document.getElementById('sync-setup-dont-show-again');
      expect(remPass).not.toBeNull();
      expect(dontShow).not.toBeNull();

      const remLabel = remPass.closest('label');
      const dontLabel = dontShow.closest('label');
      expect(remLabel?.style.display).toBe('inline-flex');
      expect(remLabel?.style.alignItems).toBe('center');
      expect(remLabel?.style.gap).toBe('8px');
      expect(dontLabel?.style.display).toBe('inline-flex');
      expect(dontLabel?.style.alignItems).toBe('center');
      expect(dontLabel?.style.gap).toBe('8px');
    } finally {
      unmount();
      cleanup();
    }
  });

  it('Bug 6: _readTodosManifestFromDisk does not wipe todos in Firebase mode when doc does not exist', async () => {
    globalThis.StorageAPI = {
      getStorageEngine: () => 'firebase',
      hasTodosManifest: async () => false,
      readTodosManifest: async () => []
    };

    globalThis.todosManifest = [{ id: 'task-keep', title: 'Keep this task', priority: 'High' }];
    globalThis.todosLoadState = 'unloaded';

    await globalThis.ensureTodosManifestFullyLoaded();

    expect(globalThis.todosManifest.length).toBe(1);
    expect(globalThis.todosManifest[0].id).toBe('task-keep');
  });

  it('drawCurrentTimeLine renders time indicator line and time badges on today column and time column', () => {
    const todayStr = globalThis.formatLocalDateValue(new Date());
    document.body.innerHTML += `
      <div id="planner-panel">
        <div id="planner-grid-body">
          <div class="planner-time-col"></div>
          <div class="planner-day-col today" data-date="${todayStr}"></div>
        </div>
      </div>
    `;

    globalThis.drawCurrentTimeLine();

    const indicator = document.querySelector('.planner-current-time-indicator');
    expect(indicator).toBeTruthy();
    expect(indicator.querySelector('.planner-current-time-badge')).toBeTruthy();

    const gutterBadge = document.querySelector('.planner-current-time-gutter-badge');
    expect(gutterBadge).toBeTruthy();
  });

  it('showPlannerNoteGenerationProgress creates spinner modal and supports real-time updateStage and progress bar', () => {
    const closeProgress = globalThis.showPlannerNoteGenerationProgress('Initial message');
    const overlay = document.querySelector('.planner-progress-overlay');
    expect(overlay).toBeTruthy();

    const spinner = overlay.querySelector('.planner-progress-spinner');
    expect(spinner).toBeTruthy();

    const message = overlay.querySelector('.planner-progress-message');
    expect(message.textContent).toBe('Initial message');

    const barContainer = overlay.querySelector('.planner-progress-bar-container');
    expect(barContainer).toBeTruthy();

    const barFill = overlay.querySelector('.planner-progress-bar-fill');
    expect(barFill).toBeTruthy();
    expect(barFill.style.width).toBe('0%');

    const detail = overlay.querySelector('.planner-progress-detail');
    expect(detail).toBeTruthy();

    expect(typeof closeProgress.updateStage).toBe('function');
    closeProgress.updateStage('Step 2: Encrypting and saving note content...', 'Writing data...', 45);

    expect(message.textContent).toBe('Step 2: Encrypting and saving note content...');
    expect(detail.textContent).toBe('Writing data...');
    expect(barFill.style.width).toBe('45%');

    closeProgress.update('Opening note editor...', 95);
    expect(message.textContent).toBe('Opening note editor...');
    expect(barFill.style.width).toBe('95%');

    closeProgress();
    expect(document.querySelector('.planner-progress-overlay')).toBeNull();
  });

  it('Bug 1: checkPlannerRefresh checks updates when rootHandle is null in Firebase mode', async () => {
    let readPlannerCalled = false;
    globalThis.rootHandle = null;
    globalThis.StorageAPI = {
      getStorageEngine: () => 'firebase',
      hasPlanner: async () => true,
      readPlanner: async () => {
        readPlannerCalled = true;
        return { events: [{ id: 'ev-1', title: 'Remote sync event' }] };
      },
      hasPlannerProposals: async () => false,
      readPlannerProposals: async () => null
    };

    globalThis._lastPlannerFileCheckedAt = 0;
    globalThis._isPlannerRefreshing = false;
    globalThis.plannerEvents = [];

    await globalThis.checkPlannerRefresh();

    expect(readPlannerCalled).toBe(true);
  });

  it('Bug 2: CSS does not shift planner cards with translateY on hover and marks background slots as pointer-events: none', () => {
    const plannerCss = fs.readFileSync(path.resolve(__dirname, '../../css/app-planner.css'), 'utf-8');
    
    // Check that event card hover rules use transform: none to avoid infinite hover oscillation loops
    const cardHoverMatches = plannerCss.match(/\.planner-event-card:hover\s*\{[^}]+\}/g);
    expect(cardHoverMatches).toBeTruthy();
    for (const match of cardHoverMatches) {
      expect(match).not.toContain('translateY(-2px)');
      expect(match).toContain('transform: none;');
    }

    // Check pointer-events none on unplanned and off-hours zones
    expect(plannerCss).toContain('.planner-unplanned-slot {\n  position: absolute;\n  left: 0;\n  right: 0;\n  pointer-events: none !important;');
    expect(plannerCss).toContain('.planner-off-hours {\n  position: absolute;\n  left: 0;\n  right: 0;\n  pointer-events: none !important;');
  });

  /**
   * 1. Protected Behavior: `checkPlannerRefresh()` normalizes disk events before comparing against in-memory
   *    `plannerEvents` and skips disk polling while a planner save/sync is in flight.
   * 2. Regression Target: False-positive "Planner file change detected on disk. Reloading..." loops every 5s
   *    on single-user machines when `normalizePlannerEventsStrict` adds `noteId: ''` / `linkedNoteIds: []` in memory.
   * 3. Coverage Overlap / Redundancy: None; existing Bug 1 test only checks Firebase polling when `rootHandle` is null.
   * 4. Production Code Footprint: None; exercises production `checkPlannerRefresh()`.
   */
  it('checkPlannerRefresh does not falsely reload when disk events only differ by default normalization or sync is in flight', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    let readCount = 0;

    globalThis.rootHandle = { name: 'vault' };
    globalThis.activeTab = 'planner';
    globalThis._lastPlannerFileCheckedAt = 0;
    globalThis._isPlannerRefreshing = false;

    const rawDiskEvent = { id: 'ev-norm-1', title: 'Focus Block', type: 'work', date: '2026-11-16', startTime: '09:00', endTime: '10:00' };
    globalThis.plannerEvents = [{ ...rawDiskEvent, noteId: '', linkedNoteIds: [] }];

    globalThis.StorageAPI = {
      getStorageEngine: () => 'filesystem',
      _isProcessingSyncQueue: false,
      _syncQueue: new Map(),
      hasPlanner: async () => true,
      readPlanner: async () => {
        readCount += 1;
        return { events: [rawDiskEvent] };
      },
      hasPlannerProposals: async () => false,
      readPlannerProposals: async () => null
    };

    await globalThis.checkPlannerRefresh();
    expect(readCount).toBe(1);
    expect(logSpy).not.toHaveBeenCalledWith('Planner file change detected on disk. Reloading...');

    // Also verify polling is skipped when sync queue is actively flushing planner
    globalThis._lastPlannerFileCheckedAt = 0;
    globalThis.StorageAPI._isProcessingSyncQueue = true;
    await globalThis.checkPlannerRefresh();
    expect(readCount).toBe(1);

    logSpy.mockRestore();
  });
});
