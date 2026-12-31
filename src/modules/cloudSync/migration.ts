import { definePart } from './service';
import type { FirebaseConfigShape, FirebaseVaultMeta, FirebaseNoteRecord, FirebaseAssetRecord } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function formatLocalDateValue(date: Date): string;

/** Moving notes between a folder and the vault. */
export const migrationPart = definePart({
  // ── Full Bidirectional Migration Assistent ──
  /** For "overwrite the cloud": deletes from the open vault what the folder replaces or does not have. */
  async _deleteEntriesExcept(notes: Array<{ id?: string; path?: string }>): Promise<void> {
    const keptIds = new Set(notes.map((note) => this._normalizeId(note.id || note.path)));
    for (const { id } of this.getManifest()) {
      if (!keptIds.has(this._normalizeId(id))) await this.deleteNote(id);
    }
    for (const kind of ['todos', 'planner', 'colleagues', 'chat', 'trash', 'stash', 'topic_memories']) {
      for (const { id } of await this.getAllDocs(kind)) {
        if (id !== 'proposals') await this.deleteDoc(kind, id);
      }
    }
  },

  async migrateFromFilesystem(
    rawNotesList: FirebaseNoteRecord[] = [],
    passphrase: string,
    config: FirebaseConfigShape = {},
    additionalData: {
      todosManifest?: unknown;
      todosOrder?: unknown;
      planner?: unknown;
      colleagues?: unknown;
      colleaguesMigration?: unknown;
      chatHistory?: unknown;
      trashManifest?: unknown;
      trashNotes?: Array<{ filename?: string; [key: string]: unknown }>;
      stashFiles?: Array<{ name?: string; [key: string]: unknown }>;
      topicMemories?: { index?: unknown; memories?: Array<{ key?: string; data?: unknown }> };
      assets?: Array<{ id?: string; data?: string; meta?: { mimeType?: string } }>;
      settings?: Record<string, unknown>;
    } = {},
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ vaultMeta: FirebaseVaultMeta | null; notesCount: number }> {
    if (!passphrase) throw new Error('Master passphrase is required for migration');

    // 1. Initialize E2EE Vault, or empty the existing one and keep its key
    if (config.replaceOpenVault) await this._deleteEntriesExcept(rawNotesList);
    const { vaultMeta } = config.replaceOpenVault ? this.state : await this.setupVault(passphrase, config);
    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'vault',
        percent: 20,
        message: typeof t === 'function' ? t('sync.migrationProgressEncrypting', { current: 0, total: rawNotesList.length }) : 'Encrypting notes with AES-256-GCM…'
      });
    }

    // 2. Load notes in batches into local memory & IndexedDB in plaintext
    const BATCH_SIZE = 200;
    let batch: FirebaseNoteRecord[] = [];
    const totalNotes = rawNotesList.length;

    for (let i = 0; i < totalNotes; i++) {
      const note = rawNotesList[i];
      if (!note) continue;
      const rawId = note.id || note.path?.replace(/^notes\//, '').replace(/\.html$/, '') || ('note_' + Date.now());
      const cleanId = this._normalizeId(rawId);
      const contentHtml = note.contentHtml || note.html || '';
      const bodyHash = this._hashContent(contentHtml);
      const metaPayload = {
        id: cleanId,
        path: note.path || `notes/${cleanId}.html`,
        title: note.title || 'Untitled',
        date: note.date || formatLocalDateValue(new Date()),
        // Newer than a replaced note, so that other devices take it over
        updatedAt: Math.max(note.updatedAt || Date.now(), (this.state.manifestCache.get(cleanId)?.updatedAt || 0) + 1),
        tags: Array.isArray(note.tags) ? note.tags : [],
        workstream: note.workstream || '',
        pinned: !!note.pinned,
        archived: !!note.archived,
        favorite: !!note.favorite,
        bodyHash,
        deleted: false,
        schemaVersion: this.SCHEMA_VERSION,
        appVersion: this.getCurrentVersion()
      };

      const docRecord: FirebaseNoteRecord = {
        ...metaPayload,
        contentHtml,
        html: contentHtml
      };

      this.state.localCache.set(cleanId, docRecord);
      this._updateManifestCache(cleanId, metaPayload);
      this.state.pendingQueue.set(cleanId, {
        id: cleanId,
        metaPayload,
        contentHtml,
        bodyChanged: true,
        updatedAt: metaPayload.updatedAt,
        deleted: false
      });
      batch.push(docRecord);

      if (batch.length >= BATCH_SIZE) {
        try {
          await VaultIDBStorage.putNotesBatch(batch);
        } catch (e) {
          console.warn('Failed to persist batch in IndexedDB', e);
        }
        batch = [];
        if (typeof onProgress === 'function') {
          const pct = 20 + Math.round(((i + 1) / Math.max(1, totalNotes)) * 50);
          onProgress({
            stage: 'notes',
            current: i + 1,
            total: totalNotes,
            percent: Math.min(70, pct),
            message: typeof t === 'function'
              ? t('sync.migrationProgressEncrypting', { current: i + 1, total: totalNotes })
              : `Migrating notes… (${i + 1}/${totalNotes})`
          });
        }
        // Yield to event loop during large batch migrations
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    if (batch.length > 0) {
      try {
        await VaultIDBStorage.putNotesBatch(batch);
      } catch (e) {
        console.warn('Failed to persist final batch in IndexedDB', e);
      }
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'stores',
        percent: 75,
        message: typeof t === 'function' ? t('sync.migrationProgressStores') : 'Storing planner, todos, colleagues and settings…'
      });
    }

    // 3. Migrate additional data (todos, planner, colleagues, trash, chat, stash, topicMemories, assets)
    if (additionalData.todosManifest) {
      await this.putDoc('todos', 'manifest', additionalData.todosManifest);
    }
    if (additionalData.todosOrder) {
      await this.putDoc('todos', '_order', additionalData.todosOrder);
    }
    if (additionalData.planner) {
      await this.putDoc('planner', 'events', additionalData.planner);
    }
    if (additionalData.colleagues) {
      await this.putDoc('colleagues', 'database', additionalData.colleagues);
    }
    if (additionalData.colleaguesMigration) {
      await this.putDoc('colleagues', 'migration_v1_done', additionalData.colleaguesMigration);
    }
    if (additionalData.chatHistory) {
      await this.putDoc('chat', 'history', additionalData.chatHistory);
    }
    if (additionalData.trashManifest) {
      await this.putDoc('trash', 'manifest', additionalData.trashManifest);
    }
    if (Array.isArray(additionalData.trashNotes)) {
      for (const tNote of additionalData.trashNotes) {
        if (tNote && tNote.filename) {
          await this.putDoc('trash', tNote.filename, tNote);
        }
      }
    }
    if (Array.isArray(additionalData.stashFiles)) {
      for (const sFile of additionalData.stashFiles) {
        if (sFile && sFile.name) {
          await this.putDoc('stash', sFile.name, sFile);
        }
      }
    }
    if (additionalData.topicMemories) {
      if (additionalData.topicMemories.index) {
        await this.putDoc('topic_memories', 'index', additionalData.topicMemories.index);
      }
      if (Array.isArray(additionalData.topicMemories.memories)) {
        for (const tm of additionalData.topicMemories.memories) {
          if (tm && tm.key && tm.data) {
            await this.putDoc('topic_memories', tm.key, tm.data);
          }
        }
      }
    }
    if (Array.isArray(additionalData.assets)) {
      for (const a of additionalData.assets) {
        if (a && a.id && a.data) {
          await this.saveAsset(a.id, a.data, a.meta || {});
        }
      }
    }
    if (additionalData.settings && typeof additionalData.settings === 'object') {
      const sanitized = JSON.parse(JSON.stringify(additionalData.settings)) as Record<string, unknown>;
      delete sanitized.apiKey;
      delete sanitized.llmApiKey;
      delete sanitized.rememberPassphrase;
      delete sanitized.windowState;
      if (sanitized.ai && typeof sanitized.ai === 'object') {
        delete (sanitized.ai as Record<string, unknown>).apiKey;
      }
      await this.putDoc('settings', 'config', sanitized);
    }

    // Persist manifest cache to IndexedDB
    try {
      await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
    } catch (e) {}

    // Flush any queued changes to cloud Realtime Database / Storage
    try {
      await this.flushQueue();
    } catch (e) {
      console.warn('Initial cloud flush after migration deferred:', e);
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'stores_done',
        percent: 80,
        message: typeof t === 'function' ? t('sync.migrationProgressArchiving') : 'Archiving local files to backup folder…'
      });
    }

    // 4. Switch engine mode to 'firebase'
    this.state.engine = 'firebase';
    this.state.lastSyncTimestamp = Date.now();
    this.state.status = this.STATUS.SYNCED;
    this._notifyStatus('Migrated to Firebase');

    return {
      vaultMeta,
      notesCount: this.state.localCache.size
    };
  },

  async reconcileNotes(
    notesList: FirebaseNoteRecord[] = [],
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ reconciledCount: number }> {
    if (!this.state.isUnlocked || !this.state.masterKey) {
      throw new Error('Vault is locked. Cannot reconcile notes.');
    }
    const total = notesList.length;
    const batch: FirebaseNoteRecord[] = [];

    for (let i = 0; i < total; i++) {
      const note = notesList[i];
      if (!note) continue;
      const rawId = note.id || note.path?.replace(/^notes\//, '').replace(/\.html$/, '') || ('note_' + Date.now());
      const cleanId = this._normalizeId(rawId);
      const contentHtml = note.contentHtml || note.html || '';
      const bodyHash = this._hashContent(contentHtml);
      const now = note.updatedAt || Date.now();
      const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
      let resolvedTitle = note.title || 'Untitled';
      if (isDummy(resolvedTitle, cleanId) && contentHtml) {
        const titleMatch = contentHtml.match(/<title[^>]*>([^<]+)<\/title>/i) || contentHtml.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([^<]+)<\/h1>/i) || contentHtml.match(/<h1[^>]*>([^<]+)<\/h1>/i);
        if (titleMatch && titleMatch[1]?.trim() && !isDummy(titleMatch[1].trim(), cleanId)) {
          resolvedTitle = titleMatch[1].trim();
        }
      }

      const metaPayload = {
        id: cleanId,
        path: note.path || `notes/${cleanId}.html`,
        title: resolvedTitle,
        date: note.date || formatLocalDateValue(new Date()),
        updatedAt: now,
        tags: Array.isArray(note.tags) ? note.tags : [],
        workstream: note.workstream || '',
        pinned: !!note.pinned,
        archived: !!note.archived,
        favorite: !!note.favorite,
        bodyHash,
        deleted: false,
        schemaVersion: this.SCHEMA_VERSION,
        appVersion: this.getCurrentVersion()
      };

      const docRecord: FirebaseNoteRecord = {
        ...metaPayload,
        contentHtml,
        html: contentHtml
      };

      this.state.localCache.set(cleanId, docRecord);
      this._updateManifestCache(cleanId, metaPayload);
      this.state.pendingQueue.set(cleanId, {
        id: cleanId,
        metaPayload,
        contentHtml,
        bodyChanged: true,
        updatedAt: now,
        deleted: false
      });
      batch.push(docRecord);

      if (typeof onProgress === 'function') {
        onProgress({
          stage: 'reconciling',
          current: i + 1,
          total,
          percent: Math.round(((i + 1) / Math.max(1, total)) * 100),
          message: typeof t === 'function' ? t('sync.reconcilingNotes', { done: i + 1, total }) : `${i + 1}/${total}`
        });
      }
    }

    if (batch.length > 0) {
      await VaultIDBStorage.putNotesBatch(batch);
      try {
        await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
      } catch (e) {}
    }

    try {
      await this.flushQueue();
    } catch (e) {
      console.warn('Flush after reconcile deferred:', e);
    }

    return { reconciledCount: batch.length };
  },

  async fillGaps(
    notesList: FirebaseNoteRecord[] = [],
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ reconciledCount: number }> {
    return await this.reconcileNotes(notesList, onProgress);
  },

  /** Removes this device's copy of the vault and disconnects from it. */
  async clearLocalVault(): Promise<void> {
    // Clear stores in IndexedDB
    try {
      await VaultIDBStorage.clearNotes();
      await VaultIDBStorage.clearStore('docs');
      await VaultIDBStorage.clearStore('assets');
      await VaultIDBStorage.saveMeta('vault_meta', null);
      await VaultIDBStorage.saveMeta('manifest_cache', null);
      await VaultIDBStorage.deleteMeta('cloud_versions');
      this._cloudVersions.clear();
    } catch (e) {
      console.warn('Failed to clear the vault copy in IndexedDB', e);
    }
    if (this.state.manifestCache) {
      this.state.manifestCache.clear();
    }
    if (this.state.encryptedDocs) {
      this.state.encryptedDocs.clear();
    }
    if (this.state.docsCache) {
      this.state.docsCache.clear();
    }
    if (this.state.encryptedAssets) {
      this.state.encryptedAssets.clear();
    }
    if (this.state.assetsCache) {
      this.state.assetsCache.clear();
    }
    try {
      await this.clearSavedPassphrase();
    } catch (e) {}

    // Switch engine mode back to 'filesystem'
    this.state.engine = 'filesystem';
    this.state.status = this.STATUS.DISCONNECTED;
    this._notifyStatus('Reverted to Filesystem mode');
  },

  async exportToFilesystem({ keepLocalVault = false }: { keepLocalVault?: boolean } = {}): Promise<Record<string, unknown>> {
    await this._loadAllLocalNotes();
    const allNotes = await this.getAllNotes();
    const manifestEntries = allNotes.map(n => ({
      id: n.id,
      path: n.path || `notes/${n.id}.html`,
      title: n.title || 'Untitled',
      date: n.date || '',
      updatedAt: n.updatedAt || Date.now(),
      tags: n.tags || [],
      workstream: n.workstream || '',
      pinned: !!n.pinned,
      archived: !!n.archived,
      favorite: !!n.favorite
    }));

    // Fetch all extra docs
    const todosManifest = await this.getDoc('todos', 'manifest');
    const todosOrder = await this.getDoc('todos', '_order');
    const planner = await this.getDoc('planner', 'events');
    const colleagues = await this.getDoc('colleagues', 'database');
    const colleaguesMigration = await this.getDoc('colleagues', 'migration_v1_done');
    const chatHistory = await this.getDoc('chat', 'history');
    const trashManifest = await this.getDoc('trash', 'manifest');
    const trashDocs = await this.getAllDocs('trash');
    const stashDocs = await this.getAllDocs('stash');
    const topicMemoriesIndex = await this.getDoc('topic_memories', 'index');
    const topicDocs = await this.getAllDocs('topic_memories');
    const topicMemoriesList = (topicDocs || []).filter(d => d.id !== 'index').map(d => ({ key: d.id, data: d.data !== undefined ? d.data : d }));
    const historyDocs = await this.getAllDocs('history');
    const workstreamChats = await this.getAllDocs('workstream_chat');
    const llmTraces = await this.getAllDocs('llm_traces');
    const exportedSettings = await this.getDoc('settings', 'config') as Record<string, unknown> | null;
    if (exportedSettings) delete exportedSettings.vaultMeta;

    // Fetch all assets
    const assetsMap = new Map<string, Partial<FirebaseAssetRecord>>(this.state.encryptedAssets || []);
    try {
      const allAssetRecords = await VaultIDBStorage.getAllRecords<FirebaseAssetRecord>('assets');
      for (const ar of allAssetRecords) {
        if (ar && ar.id && !assetsMap.has(ar.id)) {
          assetsMap.set(ar.id, ar);
        }
      }
    } catch (e) {}

    // Images of other devices are downloaded only when a note shows them.
    const texts = [
      ...allNotes.map((note) => note.contentHtml || note.html),
      ...[...trashDocs, ...historyDocs].map((doc) => (doc.data as { content?: string } | undefined)?.content),
    ];
    for (const text of texts) {
      for (const [, id] of String(text || '').matchAll(/_assets\/([\w.-]+)/g)) {
        if (!assetsMap.has(id)) assetsMap.set(id, { id });
      }
    }

    const exportedIds = new Set(allNotes.map((note) => note.id));
    let isComplete = ['notes', 'docs'].every((name) => this._arrivedDownloads.has(name))
      && this._isOnline()
      && this.getManifest().every((entry) => exportedIds.has(entry.id));
    const decryptedAssets: Array<{ id: string; data: string; mimeType?: string }> = [];
    for (const [id, ar] of assetsMap.entries()) {
      if (ar && !ar.deleted) {
        const val = await this.getAsset(id);
        if (val) decryptedAssets.push({ id, data: val, mimeType: ar.mimeType });
        else if (await this._isAssetInCloud(id)) isComplete = false;
      }
    }
    if (this._unreadableRecords.size > 0) isComplete = false;

    if (!keepLocalVault) await this.clearLocalVault();

    return {
      isComplete,
      manifest: manifestEntries,
      notes: allNotes,
      manifestCount: manifestEntries.length,
      notesCount: allNotes.length,
      todosManifest,
      todosOrder,
      planner,
      colleagues,
      colleaguesMigration,
      chatHistory,
      trashManifest,
      trashNotes: trashDocs.filter(d => d.id !== 'manifest').map(d => d.data),
      stashFiles: stashDocs.map(d => d.data),
      historyDocs,
      workstreamChats,
      llmTraces,
      topicMemories: {
        index: topicMemoriesIndex,
        memories: topicMemoriesList
      },
      assets: decryptedAssets,
      settings: exportedSettings
    };
  },
});
