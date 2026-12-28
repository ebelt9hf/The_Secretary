import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import { drWin } from './shared';
import type { DailyReviewNoteItem, DailyReviewWorkstreamUpdateStatus, WorkstreamMemoryEngineShape } from './types';

declare const manifest: DailyReviewNoteItem[];
declare const _topicMemoriesIndexCache: { topics?: Array<{ topicName?: string; key?: string; status?: string }> } | undefined;
declare const WorkstreamMemoryEngine: WorkstreamMemoryEngineShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function switchTab(tab: string): Promise<void> | void;
declare function getKnownWorkstreamsList(manifestList: DailyReviewNoteItem[]): string[];
declare function openTopicMemoryModal(wsName: string): void;

/** Passing what happened today on to the workstreams. */
export const workstreamUpdatesPart = definePart({
  openWorkstreamDossier(wsName: string): void {
    if (!wsName) return;
    if (typeof switchTab === 'function') {
      switchTab('decisions');
    }
    if (typeof openTopicMemoryModal === 'function') {
      openTopicMemoryModal(wsName);
    }
  },

  renderStep5WorkstreamUpdatesList(): void {
    const list = this.workstreamUpdateStatuses || [];
    const bridge = dailyReviewStoreBridge;
    bridge?.syncStep5WorkstreamUpdates?.(
      list.map((item) => ({
        workstream: item.workstream || '',
        updates: item.updates || '',
        status: item.status || 'syncing',
        isUntaggedSource: Boolean(item.is_untagged_source),
      })),
    );
  },

  updateStep5SyncBanner(options: { hide?: boolean; complete?: boolean; currentItem?: DailyReviewWorkstreamUpdateStatus } = {}): void {
    if (options.hide || !this.workstreamUpdateStatuses || this.workstreamUpdateStatuses.length === 0) {
      this.setView({ wsSyncVisible: false, wsSyncComplete: false });
      return;
    }

    const total = this.workstreamUpdateStatuses.length;
    const syncedCount = this.workstreamUpdateStatuses.filter(s => s.status === 'synced').length;
    const isFinished = (syncedCount >= total) || options.complete;
    const currentItem = options.currentItem || this.workstreamUpdateStatuses.find(s => s.status === 'syncing');

    if (isFinished) {
      this.setView({
        wsSyncVisible: true,
        wsSyncComplete: true,
        wsSyncPercent: 100,
        wsSyncText: (typeof t === 'function'
          ? t('dailyreview.workstreamSyncComplete', { total })
          : `Tous les ${total} dossiers thématiques ont été actualisés`)
      });
    } else {
      const currentIdx = currentItem ? this.workstreamUpdateStatuses.indexOf(currentItem) + 1 : Math.min(syncedCount + 1, total);
      const progressPercent = total > 0 ? Math.round(((currentIdx - 1) / total) * 100) : 0;
      const name = currentItem?.workstream || '';
      this.setView({
        wsSyncVisible: true,
        wsSyncComplete: false,
        wsSyncPercent: progressPercent,
        wsSyncText: (typeof t === 'function'
          ? t('dailyreview.workstreamSyncingProgress', { current: currentIdx, total, name })
          : `Mise à jour du dossier thématique (${currentIdx}/${total}) : "${name}"...`)
      });
    }

    const drBridge = dailyReviewStoreBridge;
    if (this.currentStep === 5 && !this.isClosingDay && drBridge) {
      drBridge.setNextMode(!isFinished && !options.hide ? 'syncing' : 'commit');
    }
  },

  processWorkstreamUpdatesInBackground(updates: DailyReviewWorkstreamUpdateStatus[] = []): void {
    this.cancelWorkstreamUpdates();
    if (!Array.isArray(updates) || updates.length === 0) {
      this.workstreamUpdateStatuses = [];
      this.renderStep5WorkstreamUpdatesList();
      this.updateStep5SyncBanner({ hide: true });
      return;
    }

    // Filter updates against known active workstreams to avoid rogue syncs
    const validWorkstreams = new Set<string>();
    if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
      _topicMemoriesIndexCache.topics.filter(topic => topic && topic.status !== 'archived').forEach(topic => {
        const name = (topic.topicName || topic.key || '').trim().toLowerCase();
        if (name) validWorkstreams.add(name);
      });
    }
    if (validWorkstreams.size === 0 && typeof getKnownWorkstreamsList === 'function') {
      const knownList = getKnownWorkstreamsList(typeof manifest !== 'undefined' ? manifest : []);
      knownList.forEach(w => {
        const name = String(w || '').trim().toLowerCase();
        if (name) validWorkstreams.add(name);
      });
    }

    const filteredUpdates = (validWorkstreams.size > 0)
      ? updates.filter(u => u && u.workstream && validWorkstreams.has(String(u.workstream).trim().toLowerCase()))
      : updates;

    if (filteredUpdates.length === 0) {
      this.workstreamUpdateStatuses = [];
      this.renderStep5WorkstreamUpdatesList();
      this.updateStep5SyncBanner({ hide: true });
      return;
    }

    this.workstreamUpdatesAbortController = new AbortController();
    const signal = this.workstreamUpdatesAbortController.signal;

    this.workstreamUpdateStatuses = filteredUpdates.map(u => ({
      workstream: u.workstream || 'Workstream',
      updates: u.updates || '',
      is_untagged_source: !!u.is_untagged_source,
      status: 'syncing'
    }));

    this.renderStep5WorkstreamUpdatesList();
    this.updateStep5SyncBanner();

    this.workstreamSyncPromise = this.runBackgroundWorkstreamSync(signal).catch(err => {
      if ((err as { name?: string })?.name !== 'AbortError') {
        console.error('Error in background workstream sync:', err);
      }
    });
  },

  async runBackgroundWorkstreamSync(signal: AbortSignal): Promise<void> {
    if (!Array.isArray(this.workstreamUpdateStatuses) || this.workstreamUpdateStatuses.length === 0) return;

    for (let i = 0; i < this.workstreamUpdateStatuses.length; i++) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const item = this.workstreamUpdateStatuses[i];
      if (!item.workstream || !item.updates) continue;

      this.updateStep5SyncBanner({ currentItem: item });

      try {
        const engine = (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine) || drWin().WorkstreamMemoryEngine;
        if (engine && typeof engine.synthesizeWorkstreamMemoryWithAI === 'function') {
          await engine.synthesizeWorkstreamMemoryWithAI(item.workstream, {
            prompt: item.updates,
            mode: 'incremental',
            signal: signal
          });
        }
        if (!signal.aborted) {
          item.status = 'synced';
          this.renderStep5WorkstreamUpdatesList();
          this.updateStep5SyncBanner();
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        console.warn(`Workstream Agent background update failed for "${item.workstream}":`, err);
        item.status = 'failed';
        this.renderStep5WorkstreamUpdatesList();
        this.updateStep5SyncBanner();
      }
    }

    if (!signal.aborted) {
      this.updateStep5SyncBanner({ complete: true });
    }
  },

  cancelWorkstreamUpdates(): void {
    if (this.workstreamUpdatesAbortController) {
      this.workstreamUpdatesAbortController.abort();
      this.workstreamUpdatesAbortController = null;
    }
    this.workstreamSyncPromise = null;
    if (Array.isArray(this.workstreamUpdateStatuses)) {
      this.workstreamUpdateStatuses.forEach(u => {
        if (u.status === 'syncing') u.status = 'cancelled';
      });
      this.renderStep5WorkstreamUpdatesList();
    }
    this.updateStep5SyncBanner({ hide: true });
  },
});
