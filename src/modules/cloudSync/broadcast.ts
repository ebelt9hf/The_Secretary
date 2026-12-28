import { _getGlobalScope, _emitFirebaseSyncEvent, _isMainWindow } from './scope';
import type { CloudSync } from './service';
import type { BroadcastMessagePayload } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;

/** Tells the other windows and tabs of the app about changes at once. */
export const SyncBroadcastBus = {
  _channel: null as BroadcastChannel | null,
  tabId: 'tab_' + Math.random().toString(36).slice(2, 9),

  init(syncService: CloudSync): void {
    const scope = _getGlobalScope();
    const BC = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : (scope.BroadcastChannel || null);
    if (!BC) return;
    try {
      if (this._channel) {
        try { this._channel.close(); } catch (e) {}
        this._channel = null;
      }
      this._channel = new BC('secretary_sync_bus');
      this._channel.onmessage = (event: MessageEvent<BroadcastMessagePayload>) => {
        const msg = event?.data;
        if (!msg || msg.sourceTabId === this.tabId) return;
        this.handleMessage(msg, syncService);
      };
    } catch (e) {
      console.warn('[SyncBroadcastBus] BroadcastChannel init error:', e);
    }
  },

  broadcast(type: string, payload: Record<string, unknown> = {}): void {
    const scope = _getGlobalScope();
    const BC = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : (scope.BroadcastChannel || null);
    if (!this._channel && BC) {
      try {
        this._channel = new BC('secretary_sync_bus');
      } catch (e) {}
    }
    if (!this._channel) return;
    try {
      this._channel.postMessage({
        type,
        ...payload,
        database: VaultIDBStorage.DB_NAME,
        sourceTabId: this.tabId,
        timestamp: Date.now()
      });
    } catch (e) {
      console.warn('[SyncBroadcastBus] Broadcast error:', e);
    }
  },

  handleMessage(msg: BroadcastMessagePayload, syncService: CloudSync): void {
    if (!msg || !syncService || !syncService.state.isUnlocked) return;
    if (msg.database && msg.database !== VaultIDBStorage.DB_NAME) return; // of another account
    if (msg.type === 'NOTE_UPDATED') {
      if (msg.docRecord && msg.cleanId) {
        syncService.state.localCache.set(msg.cleanId, msg.docRecord);
        if (msg.metaPayload) {
          syncService._updateManifestCache(msg.cleanId, msg.metaPayload);
        }
        syncService._notifyStatus('Local tab update received');
        _emitFirebaseSyncEvent('notes:changed', {
          reason: 'broadcast-note-updated',
          noteId: msg.cleanId,
          source: 'firebase-sync'
        });
      }
    } else if (msg.type === 'DOC_UPDATED') {
      if (msg.docKey && msg.docRecord) {
        if (!syncService.state.encryptedDocs) syncService.state.encryptedDocs = new Map();
        syncService.state.encryptedDocs.set(msg.docKey, msg.docRecord);
        if (msg.data !== undefined) {
          if (!syncService.state.docsCache) syncService.state.docsCache = new Map();
          syncService.state.docsCache.set(msg.docKey, msg.data);
          syncService._docVersionsHere.set(msg.docKey, msg.docRecord.updatedAt || 0);
        }
        syncService._notifyStatus('Local tab doc update received');
      }
    } else if (msg.type === 'EDITS_LEFT') {
      if (_isMainWindow() && msg.edits) void syncService._takeOverEdits(msg.edits);
    } else if (msg.type === 'LOCKED_EDIT_KEPT') {
      if (_isMainWindow()) _getGlobalScope().scheduleVaultListsReload?.(); // sends it first
    } else if (msg.type === 'PASSPHRASE_CHANGED') {
      if (msg.vaultMeta?.canaryCiphertext === syncService.state.vaultMeta?.canaryCiphertext) {
        syncService.state.vaultMeta = msg.vaultMeta ?? null; // same key
        if (!msg.vaultMeta?.previousKey) syncService._previousKey = null;
      } else if (syncService.state.isUnlocked && msg.vaultMeta) {
        syncService._lockIfPassphraseChanged(msg.vaultMeta);
      }
    } else if (msg.type === 'NOTE_DELETED') {
      if (msg.cleanId) {
        syncService.state.localCache.delete(msg.cleanId);
        if (syncService.state.manifestCache) syncService.state.manifestCache.delete(msg.cleanId);
        _emitFirebaseSyncEvent('notes:changed', {
          reason: 'broadcast-note-deleted',
          noteId: msg.cleanId,
          source: 'firebase-sync'
        });
      }
    }
  }
};
