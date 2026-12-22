import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import {
  createEventBus,
  eventBus,
  installGlobalEventBus,
} from '../../src/services/eventBus';
import { initEventBusSubscriptions } from '../../src/services/eventBusSubscriptions';
import { resetToastStore, useToastState } from '../../src/store/toastStore';
import { resetAppChromeStore, useCloudSyncUiState } from '../../src/store/appChromeStore';
import { resetDialogStore } from '../../src/store/dialogStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `createEventBus()` supports `on`, `once`, `off`, `emit`, `clear`, and `listenerCount`,
 *      returning working unsubscribe functions, isolating exceptions across listeners, and
 *      allowing `off()` to cancel pending `once()` listeners.
 *    - `eventBus` registers on `window.__secretaryEventBus` on load and via `installGlobalEventBus()`.
 *    - `initEventBusSubscriptions()` wires domain events (`app:toast`, `sync:status`, `notes:changed`,
 *      `planner:changed`, `sync:conflict`, `planner:open-event-modal`, `app:lifecycle`,
 *      `app:confirm-request`) to React stores and UI coordinators, and is idempotent across
 *      repeated initialization calls.
 * 2. Regression Target:
 *    - Fails if an unhandled listener exception blocks subsequent listeners, if `once()` fires
 *      twice or cannot be cancelled, if `initEventBusSubscriptions()` double-subscribes on
 *      re-initialization, or if any domain event stops routing to its target store/coordinator.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering `src/services/eventBus.ts` and `src/services/eventBusSubscriptions.ts`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; uses authentic module contracts, `resetToastStore()`,
 *      `resetAppChromeStore()`, `resetDialogStore()`, and restores all globals/DOM/mocks in `afterEach`.
 */
describe('Domain Event Bus & Subscriptions', () => {
  let activeSubCleanup: (() => void) | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    resetToastStore();
    resetAppChromeStore();
    resetDialogStore();
    eventBus.clear();
  });

  afterEach(() => {
    if (activeSubCleanup) {
      activeSubCleanup();
      activeSubCleanup = null;
    }
    cleanup();
    eventBus.clear();
    resetToastStore();
    resetAppChromeStore();
    resetDialogStore();
    delete window.renderBoard;
    delete window.renderPlanner;
    delete window.updateCloudSyncUI;
    delete window.ConflictResolverController;
    delete window.openPlanEventModal;
    delete window.openPlanEventModalFromProposal;
    delete window.showLandingStep;
    delete window.__secretaryDialogBridge;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    installGlobalEventBus();
  });

  describe('createEventBus', () => {
    it('delivers typed payloads via on(), decrements listenerCount on unsubscribe, and stops delivery', () => {
      const bus = createEventBus();
      const handler = vi.fn();

      const unsub = bus.on('notes:changed', handler);
      expect(bus.listenerCount('notes:changed')).toBe(1);

      bus.emit('notes:changed', { reason: 'saved', noteId: 'n-1', source: 'editor' });
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith({ reason: 'saved', noteId: 'n-1', source: 'editor' });

      unsub();
      expect(bus.listenerCount('notes:changed')).toBe(0);

      bus.emit('notes:changed', { reason: 'deleted', noteId: 'n-1' });
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('invokes once() listeners at most once and allows cancellation via off() before emit', () => {
      const bus = createEventBus();
      const firedHandler = vi.fn();
      const cancelledHandler = vi.fn();

      bus.once('todos:changed', firedHandler);
      bus.once('todos:changed', cancelledHandler);
      expect(bus.listenerCount('todos:changed')).toBe(2);

      bus.off('todos:changed', cancelledHandler);
      expect(bus.listenerCount('todos:changed')).toBe(1);

      bus.emit('todos:changed', { reason: 'created', todoId: 't-1' });
      bus.emit('todos:changed', { reason: 'updated', todoId: 't-1' });

      expect(firedHandler).toHaveBeenCalledTimes(1);
      expect(firedHandler).toHaveBeenCalledWith({ reason: 'created', todoId: 't-1' });
      expect(cancelledHandler).not.toHaveBeenCalled();
      expect(bus.listenerCount('todos:changed')).toBe(0);
    });

    it('isolates exceptions thrown by a listener so subsequent listeners still run', () => {
      const bus = createEventBus();
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const badListener = vi.fn(() => {
        throw new Error('listener boom');
      });
      const goodListener = vi.fn();

      bus.on('collab:changed', badListener);
      bus.on('collab:changed', goodListener);

      bus.emit('collab:changed', { collaboratorId: 'c-42', source: 'sync' });

      expect(badListener).toHaveBeenCalledTimes(1);
      expect(goodListener).toHaveBeenCalledTimes(1);
      expect(goodListener).toHaveBeenCalledWith({ collaboratorId: 'c-42', source: 'sync' });
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it('clears a single event channel when event is given, or all channels when omitted', () => {
      const bus = createEventBus();
      const notesHandler = vi.fn();
      const settingsHandler = vi.fn();

      bus.on('notes:changed', notesHandler);
      bus.on('settings:changed', settingsHandler);

      bus.clear('notes:changed');
      expect(bus.listenerCount('notes:changed')).toBe(0);
      expect(bus.listenerCount('settings:changed')).toBe(1);

      bus.clear();
      expect(bus.listenerCount('settings:changed')).toBe(0);
    });
  });

  describe('global eventBus registration', () => {
    it('exposes the singleton eventBus on window.__secretaryEventBus and re-installs via installGlobalEventBus()', () => {
      expect(window.__secretaryEventBus).toBe(eventBus);

      delete window.__secretaryEventBus;
      expect(window.__secretaryEventBus).toBeUndefined();

      const installed = installGlobalEventBus();
      expect(installed).toBe(eventBus);
      expect(window.__secretaryEventBus).toBe(eventBus);
    });
  });

  describe('initEventBusSubscriptions', () => {
    it('routes app:toast events into toastStore with error flag and duration', () => {
      activeSubCleanup = initEventBusSubscriptions();
      const { result } = renderHook(() => useToastState());

      act(() => {
        eventBus.emit('app:toast', { message: 'Saved successfully', type: 'success', duration: 0 });
      });
      expect(result.current.visible).toBe(true);
      expect(result.current.message).toBe('Saved successfully');
      expect(result.current.isError).toBe(false);

      act(() => {
        eventBus.emit('app:toast', { message: 'Disk full', type: 'error', duration: 0 });
      });
      expect(result.current.visible).toBe(true);
      expect(result.current.message).toBe('Disk full');
      expect(result.current.isError).toBe(true);
    });

    it('routes sync:status to window.updateCloudSyncUI when available and falls back to appChromeStore', () => {
      activeSubCleanup = initEventBusSubscriptions();
      const updateCloudSyncUIMock = vi.fn();
      window.updateCloudSyncUI = updateCloudSyncUIMock;

      const statusPayload = { engine: 'firebase', status: 'syncing', notesCount: 12 };
      eventBus.emit('sync:status', { status: statusPayload, source: 'storage' });
      expect(updateCloudSyncUIMock).toHaveBeenCalledTimes(1);
      expect(updateCloudSyncUIMock).toHaveBeenCalledWith(statusPayload);

      delete window.updateCloudSyncUI;
      const { result } = renderHook(() => useCloudSyncUiState());

      act(() => {
        eventBus.emit('sync:status', {
          status: { engine: 'filesystem', status: 'synced', folderName: 'Vault', notesCount: 5 },
        });
      });

      expect(result.current).toEqual({
        engine: 'filesystem',
        status: 'synced',
        error: null,
        folderName: 'Vault',
        syncCode: null,
        notesCount: 5,
        todosCount: 0,
        plannerCount: 0,
        vaultUnlocked: false,
        passphraseValue: null,
        passphrasePlaceholder: undefined,
        user: null,
        username: undefined,
        activePrefsTab: undefined,
      });
    });

    it('routes notes:changed, planner:changed, sync:conflict, and planner:open-event-modal to UI coordinators', () => {
      activeSubCleanup = initEventBusSubscriptions();
      const renderBoardMock = vi.fn();
      const renderPlannerMock = vi.fn();
      const onConflictDetectedMock = vi.fn();
      const openPlanEventModalMock = vi.fn();

      window.renderBoard = renderBoardMock;
      window.renderPlanner = renderPlannerMock;
      window.ConflictResolverController = { onConflictDetected: onConflictDetectedMock };
      window.openPlanEventModal = openPlanEventModalMock;

      eventBus.emit('notes:changed', { reason: 'remote-sync' });
      expect(renderBoardMock).toHaveBeenCalledTimes(1);

      eventBus.emit('planner:changed', { reason: 'proposal-accepted' });
      expect(renderPlannerMock).toHaveBeenCalledTimes(1);

      const conflictObj = { id: 'note-7', path: 'notes/note-7.html' };
      eventBus.emit('sync:conflict', { conflict: conflictObj });
      expect(onConflictDetectedMock).toHaveBeenCalledTimes(1);
      expect(onConflictDetectedMock).toHaveBeenCalledWith(conflictObj);

      const prefill = { title: 'Team Sync', date: '2026-10-01', startTime: '09:30' };
      eventBus.emit('planner:open-event-modal', { proposalId: 'prop-1', prefill });
      expect(openPlanEventModalMock).toHaveBeenCalledTimes(1);
      expect(openPlanEventModalMock).toHaveBeenCalledWith(prefill);

      eventBus.emit('planner:open-event-modal', { proposalId: 'prop-2' });
      expect(openPlanEventModalMock).toHaveBeenCalledTimes(2);
      expect(openPlanEventModalMock).toHaveBeenLastCalledWith({ proposalId: 'prop-2' });
    });

    it('refreshes the AI editor toolbar on settings:changed only when the language changed', () => {
      const original = window.updateLLMToolbarVisibility;
      const refresh = vi.fn();
      window.updateLLMToolbarVisibility = refresh;
      try {
        initEventBusSubscriptions();
        eventBus.emit('settings:changed', { key: 'theme', value: 'dark' });
        expect(refresh).not.toHaveBeenCalled();
        eventBus.emit('settings:changed', { key: 'language', value: 'fr' });
        expect(refresh).toHaveBeenCalledTimes(1);
      } finally {
        window.updateLLMToolbarVisibility = original;
      }
    });

    it('handles app:lifecycle workspace-wiped by resetting screen DOM and calling showLandingStep("welcome")', () => {
      activeSubCleanup = initEventBusSubscriptions();
      const screenMain = document.createElement('div');
      screenMain.id = 'screen-main';
      screenMain.className = 'screen active';
      const screenConnect = document.createElement('div');
      screenConnect.id = 'screen-connect';
      screenConnect.className = 'screen loading';
      screenConnect.style.display = 'none';
      document.body.appendChild(screenMain);
      document.body.appendChild(screenConnect);

      const showLandingStepMock = vi.fn();
      window.showLandingStep = showLandingStepMock;
      const setNav = vi.fn();
      const setStart = vi.fn();
      (window as unknown as { SecretaryUI: unknown }).SecretaryUI = {
        navigation: { set: setNav },
        startScreen: { set: setStart },
      };

      eventBus.emit('app:lifecycle', { action: 'workspace-opened', source: 'init' });
      expect(screenMain.classList.contains('active')).toBe(true);
      expect(showLandingStepMock).not.toHaveBeenCalled();

      eventBus.emit('app:lifecycle', { action: 'workspace-wiped', source: 'storage' });
      expect(setNav).toHaveBeenCalledWith('screen', 'connect');
      expect(setStart).toHaveBeenCalledWith('isBusy', false);
      expect(showLandingStepMock).toHaveBeenCalledTimes(1);
      expect(showLandingStepMock).toHaveBeenCalledWith('welcome');
    });

    it('routes app:confirm-request through __secretaryDialogBridge.showConfirm and resolves caller callback', async () => {
      activeSubCleanup = initEventBusSubscriptions();
      const showConfirmMock = vi.fn().mockResolvedValue(true);
      window.__secretaryDialogBridge = {
        showConfirm: showConfirmMock,
        showPrompt: vi.fn(),
        showAlert: vi.fn(),
        showUnsavedChanges: vi.fn(),
        showChoice: vi.fn(),
      };
      const resolveSpy = vi.fn();

      eventBus.emit('app:confirm-request', {
        message: 'Delete local workspace?',
        confirmLabel: 'Delete',
        cancelLabel: 'Keep',
        danger: true,
        resolve: resolveSpy,
      });

      await vi.waitFor(() => {
        expect(resolveSpy).toHaveBeenCalledWith(true);
      });
      expect(showConfirmMock).toHaveBeenCalledWith('Delete local workspace?', {
        isDanger: true,
        confirmLabel: 'Delete',
        cancelLabel: 'Keep',
      });
    });

    it('is idempotent across repeated calls and removes all subscriptions when cleaned up', () => {
      const renderBoardMock = vi.fn();
      window.renderBoard = renderBoardMock;

      const firstCleanup = initEventBusSubscriptions();
      const secondCleanup = initEventBusSubscriptions();
      activeSubCleanup = secondCleanup;

      eventBus.emit('notes:changed', { reason: 'edit' });
      expect(renderBoardMock).toHaveBeenCalledTimes(1);

      // Calling superseded cleanup is a safe no-op for the active registration.
      firstCleanup();
      expect(eventBus.listenerCount('notes:changed')).toBe(1);

      secondCleanup();
      activeSubCleanup = null;
      expect(eventBus.listenerCount('app:toast')).toBe(0);
      expect(eventBus.listenerCount('sync:status')).toBe(0);
      expect(eventBus.listenerCount('notes:changed')).toBe(0);
      expect(eventBus.listenerCount('planner:changed')).toBe(0);
      expect(eventBus.listenerCount('sync:conflict')).toBe(0);
      expect(eventBus.listenerCount('planner:open-event-modal')).toBe(0);
      expect(eventBus.listenerCount('app:lifecycle')).toBe(0);
      expect(eventBus.listenerCount('app:confirm-request')).toBe(0);

      eventBus.emit('notes:changed', { reason: 'after-cleanup' });
      expect(renderBoardMock).toHaveBeenCalledTimes(1);
    });
  });
});
