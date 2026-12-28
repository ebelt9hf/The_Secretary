// Notices when the events or the proposals were changed on disk.
import { renderPlanner } from './render';
import { plWin } from './shared';
import type { PlannerEventItem, PlannerProposalItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let plannerProposals: PlannerProposalItem[];
declare let _lastProposalsJSON: string;
declare let _lastPlannerFileCheckedAt: number;
declare let _lastPlannerSelfSavedAt: number;
declare let _isPlannerRefreshing: boolean;
declare let activeTab: string;
declare let rootHandle: unknown;
declare const StorageAPI: {
  getStorageEngine?: () => string;
  hasPlanner?: () => Promise<boolean>;
  readPlanner?: () => Promise<{ events?: PlannerEventItem[] } | null>;
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals?: () => Promise<{ proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  deleteNoteContent?: (path: string) => Promise<void>;
  _persistNoteTier1?: (...args: unknown[]) => Promise<void>;
  _isProcessingSyncQueue?: boolean;
  _syncQueue?: Set<string>;
  _noteCache?: Map<string, string>;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function loadPlanner(): Promise<void>;
declare function loadPlannerProposals(): Promise<void>;
declare function isPlannerProposalInPast(proposal: PlannerProposalItem | null | undefined, now?: Date): boolean;
declare function normalizePlannerEventsStrict(events: PlannerEventItem[]): { events: PlannerEventItem[]; mutated: boolean };

let _lastProposalsToastAt = 0;

let _plannerRenderDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export function _debouncedRenderPlanner(): void {
  if (_plannerRenderDebounceTimer) clearTimeout(_plannerRenderDebounceTimer);
  _plannerRenderDebounceTimer = setTimeout(() => {
    _plannerRenderDebounceTimer = null;
    if (typeof renderPlanner === 'function' && typeof activeTab !== 'undefined' && activeTab === 'planner') {
      renderPlanner();
    }
  }, 100);
}

export async function checkPlannerRefresh(): Promise<void> {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;

  const isPlannerActive = typeof activeTab !== 'undefined' && activeTab === 'planner';
  const now = Date.now();
  const minInterval = isPlannerActive ? 3000 : 15000;
  if (now - _lastPlannerFileCheckedAt < minInterval) return;
  if (_isPlannerRefreshing) return;
  _lastPlannerFileCheckedAt = now;
  _isPlannerRefreshing = true;

  try {
    const isPlannerSyncInFlight = typeof StorageAPI !== 'undefined' && (
      StorageAPI._syncQueue?.has('doc:planner:events') || StorageAPI._isProcessingSyncQueue
    );
    if (isPlannerActive && !isPlannerSyncInFlight && (now - _lastPlannerSelfSavedAt >= 5000) && typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlanner === 'function' && await StorageAPI.hasPlanner()) {
      const data = await StorageAPI.readPlanner?.();
      const rawEvents = (data && Array.isArray(data.events)) ? data.events : [];
      const newEvents = (typeof normalizePlannerEventsStrict === 'function')
        ? normalizePlannerEventsStrict(rawEvents).events
        : rawEvents;
      
      const currentEvents = plannerEvents || [];
      if (data && (currentEvents.length !== newEvents.length || JSON.stringify(currentEvents) !== JSON.stringify(newEvents))) {
        console.log('Planner file change detected on disk. Reloading...');
        await (plWin().loadPlanner || loadPlanner)();
        _debouncedRenderPlanner();
      }
    }

    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlannerProposals === 'function' && await StorageAPI.hasPlannerProposals()) {
      const propData = await StorageAPI.readPlannerProposals?.();
      const propJSON = JSON.stringify(propData || {});
      if (propJSON !== _lastProposalsJSON) {
        const prevPendingCount = (Array.isArray(plannerProposals) ? plannerProposals : []).filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !(plannerEvents || []).some(e => e && e.proposalId === p.id)).length;
        _lastProposalsJSON = propJSON;
        await loadPlannerProposals();
        const nextPendingCount = (Array.isArray(plannerProposals) ? plannerProposals : []).filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !(plannerEvents || []).some(e => e && e.proposalId === p.id)).length;
        
        // Anti-spam toast rate limiter (at most once every 5 seconds)
        if (nextPendingCount > prevPendingCount && (now - _lastProposalsToastAt >= 5000) && typeof toast === 'function') {
          _lastProposalsToastAt = now;
          toast(t('planner.proposalsDetected'));
        }
        if (isPlannerActive) {
          _debouncedRenderPlanner();
        }
      }
    }
  } catch (err) {
    console.warn('Failed to check planner updates from disk', err);
  } finally {
    _isPlannerRefreshing = false;
  }
}

window.addEventListener('focus', () => {
  if (typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
});

setInterval(() => {
  if (typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
}, 5000);
