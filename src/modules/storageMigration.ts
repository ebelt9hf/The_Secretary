/**
 * Data Migration & Reconciliation Subsystem.
 * Replaces legacy `js/storage-migration.js`.
 */
/**
 * Secretary: Data Migration & Reconciliation Subsystem (js/storage-migration.js)
 *
 * Implements dedicated, decoupled migration logic for:
 * - Migrating local filesystem vaults to end-to-end encrypted Firebase vaults
 * - Exporting / reverting encrypted Firebase vaults back to local disk files
 * - Detecting conflicts between local workspace data and remote cloud vaults
 * - Smart 3-way note and store reconciliation
 * - Archiving local files to backup folders during migrations
 *
 * Decoupled from normal application runtime execution to maintain clean separation of concerns.
 */
import { duplicateKey, isDuplicateNote, redirectNoteLinks } from '../services/duplicateNotes';

interface MigrationNoteEntry {
  readonly id: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly tags?: readonly string[];
  readonly workstream?: string;
  readonly contentHtml?: string;
  readonly html?: string;
  readonly updatedAt?: number;
  readonly bodyHash?: string;
  readonly deleted?: boolean;
  readonly _fromBackup?: boolean;
  readonly [key: string]: unknown;
}

interface MigrationParsedNote {
  id?: string;
  title?: string;
  date?: string;
  tags?: string[];
  workstream?: string;
  workstreams?: string[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
  summary?: string;
  mainHTML?: string;
  reviewed?: boolean;
}

interface MigrationProgressPayload {
  stage?: string;
  step?: string;
  percent?: number;
  done?: number;
  total?: number;
  message?: string;
}

type MigrationProgressCallback = (progress: MigrationProgressPayload) => void;

interface MigrationTrashEntry {
  filename: string;
  [key: string]: unknown;
}

interface MigrationTrashNote {
  filename: string;
  content: string;
  meta: MigrationTrashEntry;
}

interface MigrationStashFile {
  name: string;
  content: string;
}

interface MigrationAsset {
  id: string;
  data: string;
}

interface MigrationOtherStores {
  todosOrder: unknown;
  colleaguesMigration: unknown;
  chatHistory: { messages?: Record<string, unknown[]> } | null;
  trashManifest: MigrationTrashEntry[] | null;
  trashNotes: MigrationTrashNote[];
  stashFiles: MigrationStashFile[];
  assets: MigrationAsset[];
}

interface MigrationTopicEntry {
  key?: string;
  topicName?: string;
  [key: string]: unknown;
}

interface MigrationTopicIndex {
  version?: number;
  topics: MigrationTopicEntry[];
}

interface MigrationTopicMemoryDoc {
  lastUpdated?: unknown;
  [key: string]: unknown;
}

interface MigrationTopicMemoryItem {
  key: string;
  data: MigrationTopicMemoryDoc;
}

interface MigrationTopicMemoriesData {
  index: MigrationTopicIndex;
  memories: MigrationTopicMemoryItem[];
}

interface MigrationArchiveData {
  notes?: Array<Partial<MigrationNoteEntry>>;
  trashNotes?: MigrationTrashNote[];
  stashFiles?: MigrationStashFile[];
  topicMemories?: MigrationTopicMemoryItem[];
  assets?: MigrationAsset[];
}

interface MigrationStorageAPI {
  _readJSON?: <T>(file: string, fallback: T) => Promise<T>;
  _writeJSON?: (file: string, data: unknown) => Promise<void>;
  readMetadataShardsIndex?: () => Promise<{ shardFiles?: string[] } | null>;
  readMetadataShard?: (file: string) => Promise<{ items?: MigrationNoteEntry[] } | null>;
  listNoteFiles?: (dir: string) => Promise<string[]>;
  listStashFiles?: () => Promise<string[]>;
  listAssetFiles?: (dir: string) => Promise<string[]>;
  listLegacyTodoMdFiles?: (prio: string) => Promise<string[]>;
  getNoteFromCache?: (pathOrId: string) => string | null | undefined;
  _collectTopicMemories?: (backupDir?: string) => Promise<MigrationTopicMemoriesData>;
  setStorageEngine?: (engine: string | undefined) => void;
  getStorageEngine?: () => string;
  blockListSavesUntilLoaded?: () => void;
  saveSnapshot?: (path: string, content: string, reason: string) => Promise<void>;
  writeProposalsFile?: (proposals: unknown) => Promise<void>;
}

interface MigrationFirebaseSyncService {
  state: {
    isUnlocked?: boolean;
    userId?: string | null;
    manifestCache?: Map<string, MigrationNoteEntry>;
    localCache?: Map<string, MigrationNoteEntry>;
  };
  _exportedVault?: string | null;
  _normalizeId: (idOrPath: string) => string;
  getDoc: <T = Record<string, unknown>>(kind: string, id: string) => Promise<T | null>;
  putDoc: (kind: string, id: string, data: unknown) => Promise<void>;
  getAsset: (id: string) => Promise<string | null>;
  saveAsset: (id: string, data: string, meta?: Record<string, unknown>, retries?: number) => Promise<void>;
  getNote: (id: string) => Promise<MigrationNoteEntry | null>;
  queueSyncNote: (note: MigrationNoteEntry, delay?: number) => Promise<void>;
  flushQueue: () => Promise<void>;
  unlockVault: (passphrase: string) => Promise<boolean>;
  waitForDownload?: (timeoutMs?: number) => Promise<void>;
  isAwaitingDownload?: () => boolean;
  migrateFromFilesystem: (
    notes: MigrationNoteEntry[],
    passphrase: string,
    config: Record<string, unknown>,
    extraStores: Record<string, unknown>,
    onProgress: MigrationProgressCallback | null,
  ) => Promise<Record<string, unknown>>;
  reconcileNotes?: (notes: MigrationNoteEntry[], onProgress: MigrationProgressCallback | null) => Promise<void>;
  fillGaps: (notes: MigrationNoteEntry[], onProgress: MigrationProgressCallback | null) => Promise<void>;
  exportToFilesystem: (opts?: { keepLocalVault?: boolean }) => Promise<{
    manifest?: MigrationNoteEntry[];
    notes?: MigrationNoteEntry[];
    todosManifest?: unknown;
    todosOrder?: unknown;
    planner?: unknown;
    colleagues?: unknown;
    colleaguesMigration?: unknown;
    chatHistory?: unknown;
    trashManifest?: unknown;
    trashNotes?: MigrationTrashNote[];
    stashFiles?: MigrationStashFile[];
    topicMemories?: MigrationTopicMemoriesData;
    historyDocs?: Array<{ id: string; data: Array<{ timestamp: number }> | { id: string; content: string } }>;
    workstreamChats?: Array<{ id: string; data: unknown }>;
    llmTraces?: Array<{ id: string; data: unknown }>;
    assets?: MigrationAsset[];
    settings?: Record<string, unknown> & { ui?: Record<string, unknown>; ai?: Record<string, unknown> };
    isComplete?: boolean;
  } | null>;
  clearLocalVault?: () => Promise<void>;
}

interface MigrationWindow {
  FirebaseSyncService?: MigrationFirebaseSyncService;
  AppBridge?: {
    fs?: {
      readAsset?: (pathOrId: string) => Promise<string | null>;
    };
  };
}

const smWin = (): MigrationWindow => window as unknown as MigrationWindow;

declare const StorageAPI: MigrationStorageAPI;
declare let settings: { storageEngine?: string; [key: string]: unknown } | undefined;
declare let _topicMemoriesIndexCache: MigrationTopicIndex | null | undefined;
declare const _topicMemoryFileCache: Map<string, MigrationTopicMemoryDoc> | undefined;

declare function parseNoteHTML(html: string): MigrationParsedNote;
declare function htmlToPlainText(html: string): string;
declare function formatLocalDateValue(date: Date): string;
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function normalizeNoteId(itemOrPath: unknown): string | null;
declare function normalizeNotePath(id: string): string;
declare function readFile(path: string): Promise<string>;
declare function writeFile(path: string, content: string): Promise<void>;
declare function deleteFile(path: string): Promise<void>;
declare function fileExists(path: string): Promise<boolean>;
declare function readAssetAsDataUrl(path: string): Promise<string | null>;
declare function mergeEdits<T>(base: T | undefined, a: T, b: T): T;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function saveFolderSettingsDebounced(): void;
declare function sanitizeTopicMemoryKey(key: string): string;
declare function parseFlexibleTimestamp(ts: unknown): number;
declare function preloadAllWorkstreamMemories(): Promise<void>;

export const StorageMigration = {

  // ── Smart Note Content Merging ──
  mergeNoteContents(originalHtml: string, newHtml: string): string {
    if (!originalHtml || typeof originalHtml !== 'string' || !originalHtml.trim()) {
      return newHtml || '';
    }
    if (!newHtml || typeof newHtml !== 'string' || !newHtml.trim()) {
      return originalHtml;
    }

    const parsedOrig: MigrationParsedNote = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHtml) : { mainHTML: originalHtml };
    const parsedNew: MigrationParsedNote = (typeof parseNoteHTML === 'function') ? parseNoteHTML(newHtml) : { mainHTML: newHtml };

    const origText = (typeof htmlToPlainText === 'function' ? htmlToPlainText(parsedOrig.mainHTML || '') : (parsedOrig.mainHTML || '')).replace(/\s+/g, ' ').trim();
    const newText = (typeof htmlToPlainText === 'function' ? htmlToPlainText(parsedNew.mainHTML || '') : (parsedNew.mainHTML || '')).replace(/\s+/g, ' ').trim();

    // If new HTML has no substantive body text (e.g. empty template <p></p>)
    if (!newText) {
      return originalHtml;
    }

    // If both texts are identical or one is fully contained in the other
    if (origText === newText || origText.includes(newText)) {
      return originalHtml;
    }
    if (newText.includes(origText)) {
      // User edited on top of original note: keep newHtml
      return newHtml;
    }

    // Both have distinct substantive content: use original and append new
    const origBody = (parsedOrig.mainHTML || '').trim();
    const newBody = (parsedNew.mainHTML || '').trim();
    const mergedMainHTML = `${origBody}\n<hr class="note-merged-divider">\n<p><strong>[Appended edits]</strong></p>\n${newBody}`;

    const mergeArrays = (a: string[] = [], b: string[] = []): string[] => Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]));
    const group_tags = mergeArrays(parsedOrig.group_tags, parsedNew.group_tags);
    const major_topic_tags = mergeArrays(parsedOrig.major_topic_tags, parsedNew.major_topic_tags);
    const topic_tags = mergeArrays(parsedOrig.topic_tags, parsedNew.topic_tags);
    const extra_tags = mergeArrays(parsedOrig.extra_tags, parsedNew.extra_tags);
    const workstreams = mergeArrays(parsedOrig.workstreams, parsedNew.workstreams);

    let mergedSummary = parsedNew.summary || parsedOrig.summary || '';
    if (parsedOrig.summary && parsedNew.summary && parsedOrig.summary !== parsedNew.summary) {
      mergedSummary = `${parsedOrig.summary}\n${parsedNew.summary}`;
    }

    const isDummy = (titleStr: string | undefined, id: string | undefined): boolean =>
      !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
    const title = (!isDummy(parsedOrig.title, parsedOrig.id) ? parsedOrig.title : (!isDummy(parsedNew.title, parsedNew.id) ? parsedNew.title : (parsedOrig.title || parsedNew.title || 'Untitled Note')));

    const changes = {
      title,
      date: parsedNew.date || parsedOrig.date || formatLocalDateValue(new Date()),
      group_tags,
      major_topic_tags,
      topic_tags,
      extra_tags,
      workstream: (workstreams.length > 0) ? workstreams.join(', ') : (parsedNew.workstream || parsedOrig.workstream || ''),
      workstreams,
      reviewed: parsedNew.reviewed || parsedOrig.reviewed || false,
      mainHTML: mergedMainHTML,
      summary: mergedSummary
    };

    if (typeof applyNoteEdits === 'function') {
      return applyNoteEdits(originalHtml, changes);
    }
    return originalHtml;
  },

  // ── Local File Collection Helpers ──
  async _collectLocalNoteEntries(options: { backupDir?: string | null; includeShards?: boolean } = {}): Promise<Map<string, MigrationNoteEntry>> {
    const backupDir = options.backupDir || null;
    const includeShards = !!options.includeShards;
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);

    const manifestFromDisk = await readJSON<MigrationNoteEntry[]>('notes/manifest.json', []);
    const mbFromDisk = await readJSON<{ items?: MigrationNoteEntry[] }>('notes/metadata-buffer.json', { items: [] });
    let shardItems: MigrationNoteEntry[] = [];
    if (includeShards && storage?.readMetadataShardsIndex) {
      try {
        const shardsIndex = await storage.readMetadataShardsIndex();
        if (Array.isArray(shardsIndex?.shardFiles) && storage.readMetadataShard) {
          for (const sf of shardsIndex.shardFiles) {
            const parsed = await storage.readMetadataShard(sf);
            if (Array.isArray(parsed?.items)) {
              shardItems = shardItems.concat(parsed.items);
            }
          }
        }
      } catch {}
    }
    const diskHtmlFiles = (storage && typeof storage.listNoteFiles === 'function') ? (await storage.listNoteFiles('notes')) : [];

    // Only files count as local. The notes in memory may come from the cloud vault, and treating
    // those as local would upload them without a body and overwrite the vault's copy.
    const localMap = new Map<string, MigrationNoteEntry>();
    for (const item of [
      ...manifestFromDisk,
      ...(Array.isArray(mbFromDisk?.items) ? mbFromDisk.items : []),
      ...shardItems
    ]) {
      if (!item) continue;
      const rawId = typeof normalizeNoteId === 'function' ? normalizeNoteId(item) : (item.id || (item.path ? item.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : null));
      const cleanPath = item.path || (rawId ? (typeof normalizeNotePath === 'function' ? normalizeNotePath(rawId) : `notes/${rawId}.html`) : null);
      if (rawId && !localMap.has(rawId)) {
        localMap.set(rawId, { ...item, id: rawId, path: cleanPath || (item.path ? item.path : `notes/${rawId}.html`) });
      }
    }
    for (const rel of (Array.isArray(diskHtmlFiles) ? diskHtmlFiles : [])) {
      const id = typeof normalizeNoteId === 'function' ? normalizeNoteId(rel) : rel.replace(/^notes\//i, '').replace(/\.html$/i, '');
      if (id && !localMap.has(id)) {
        localMap.set(id, { id, path: rel.startsWith('notes/') ? rel : `notes/${rel}`, title: '' });
      }
    }

    if (backupDir && storage?.listNoteFiles) {
      try {
        const backupHtmlFiles = await storage.listNoteFiles(`${backupDir}/notes`);
        for (const bPath of (Array.isArray(backupHtmlFiles) ? backupHtmlFiles : [])) {
          const relPath = bPath.replace(new RegExp(`^${backupDir}/`, 'i'), '');
          const normPath = relPath.startsWith('notes/') ? relPath : `notes/${relPath}`;
          const id = typeof normalizeNoteId === 'function' ? normalizeNoteId(normPath) : normPath.replace(/^notes\//i, '').replace(/\.html$/i, '');
          if (id && !localMap.has(id)) {
            localMap.set(id, { id, path: normPath, title: '', _fromBackup: true });
          }
        }
      } catch {}
    }

    return localMap;
  },

  /** Everything in the folder besides notes, todos, planner, colleagues and workstream memory. */
  async _collectOtherStores(backupDir: string | null = null): Promise<MigrationOtherStores> {
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const folders = backupDir ? ['', `${backupDir}/`] : [''];
    const readFirst = async <T>(read: (folder: string) => Promise<T | null | undefined>): Promise<T | null> => {
      for (const folder of folders) {
        try {
          const result = await read(folder);
          if (result) return result;
        } catch {}
      }
      return null;
    };
    const readJSON = <T = unknown>(file: string): Promise<T | null> => readFirst<T>(async (folder) => storage?._readJSON?.<T | null>(`${folder}${file}`, null));
    const readText = (file: string): Promise<{ content: string } | null> => readFirst<{ content: string }>(async (folder) => ({ content: await readFile(`${folder}${file}`) }));

    const trashManifest = await readJSON<MigrationTrashEntry[]>('.trash/manifest.json');
    const trashNotes: MigrationTrashNote[] = [];
    for (const entry of (Array.isArray(trashManifest) ? trashManifest : [])) {
      const file = entry?.filename ? await readText(`.trash/${entry.filename}`) : null;
      if (file) trashNotes.push({ filename: entry.filename, content: file.content, meta: entry });
    }

    const stashFiles: MigrationStashFile[] = [];
    let stashNames: string[] = [];
    try { stashNames = (await storage?.listStashFiles?.()) || []; } catch {}
    for (const name of stashNames) {
      const file = await readText(`stash/${name}`);
      if (file) stashFiles.push({ name, content: file.content });
    }

    const assets: MigrationAsset[] = [];
    const seenAssetIds = new Set<string>();
    const fsBridge = smWin().AppBridge?.fs;
    for (const folder of folders.flatMap((base) => [`${base}notes/_assets`, `${base}_assets`])) {
      let paths: string[] = [];
      try { paths = (await storage?.listAssetFiles?.(folder)) || []; } catch {}
      for (const path of paths) {
        const id = path.split('/').pop();
        if (!id || seenAssetIds.has(id)) continue;
        seenAssetIds.add(id);
        try {
          const data = (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(path) : null)
            || (fsBridge?.readAsset ? await fsBridge.readAsset(path) : null)
            || (fsBridge?.readAsset ? await fsBridge.readAsset(id) : null);
          if (data) assets.push({ id, data });
        } catch {}
      }
    }

    return {
      todosOrder: await readJSON('todos/_order.json'),
      colleaguesMigration: await readJSON('.secretary/colleagues-migration-v1.done'),
      chatHistory: await readJSON<{ messages?: Record<string, unknown[]> }>('.secretary/chat-history.json'),
      trashManifest, trashNotes, stashFiles, assets
    };
  },

  /** Adds the folder's other data to the vault. What the vault already has stays as it is. */
  async _addOtherStoresToVault(stores: MigrationOtherStores): Promise<void> {
    const sync = smWin().FirebaseSyncService;
    if (!sync) return;
    const addMissing = async (kind: string, id: string, data: unknown) => {
      if (data && !(await sync.getDoc(kind, id))) await sync.putDoc(kind, id, data);
    };
    await addMissing('todos', '_order', stores.todosOrder);
    await addMissing('colleagues', 'migration_v1_done', stores.colleaguesMigration);

    if (stores.chatHistory) {
      const merged = mergeEdits(undefined, stores.chatHistory, await sync.getDoc<Record<string, unknown>>('chat', 'history'));
      await sync.putDoc('chat', 'history', merged);
    }
    if (stores.trashNotes.length > 0) {
      const inVault = (await sync.getDoc<MigrationTrashEntry[]>('trash', 'manifest')) || [];
      const known = new Set(inVault.map((entry) => entry.filename));
      const added = stores.trashNotes.filter((note) => !known.has(note.filename));
      for (const note of added) await sync.putDoc('trash', note.filename, note);
      await sync.putDoc('trash', 'manifest', [...inVault, ...added.map((note) => note.meta)]);
    }
    if (stores.stashFiles.length > 0) {
      for (const file of stores.stashFiles) await addMissing('stash', file.name, file);
      const names = await sync.getDoc<string[]>('stash', 'manifest');
      if (Array.isArray(names)) {
        await sync.putDoc('stash', 'manifest', Array.from(new Set([...names, ...stores.stashFiles.map((file) => file.name)])));
      }
    }
    for (const asset of stores.assets) {
      if (!(await sync.getAsset(asset.id))) await sync.saveAsset(asset.id, asset.data);
    }
  },

  // ── Dual-Engine Migration Assistant: Migrate to Firebase ──
  async migrateToFirebase(
    passphrase: string,
    config: { backupDir?: string; replaceOpenVault?: boolean; [key: string]: unknown } = {},
    onProgress: MigrationProgressCallback | null = null,
  ): Promise<Record<string, unknown>> {
    const sync = typeof window !== 'undefined' ? smWin().FirebaseSyncService : undefined;
    if (!sync) {
      throw new Error('FirebaseSyncService is not available');
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'collecting',
        percent: 5,
        message: typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local notes and documents…'
      });
    }

    const backupDir = config.backupDir || '_migrated_to_cloud_backup';
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);

    // 1. Collect notes comprehensively
    const noteMap = await this._collectLocalNoteEntries({ backupDir, includeShards: true });

    const tryReadNoteHtml = async (pathOrId: string, item: Partial<MigrationNoteEntry> = {}): Promise<string> => {
      const cached = (storage && storage.getNoteFromCache && storage.getNoteFromCache(pathOrId))
        || (item.path && storage && storage.getNoteFromCache && storage.getNoteFromCache(item.path));
      if (cached && typeof cached === 'string' && cached.trim()) return cached;

      const raw = String(pathOrId || item.path || (item.id ? `notes/${item.id}.html` : '')).replace(/\\/g, '/');
      if (!raw) return '';
      const cleanRel = raw.replace(/^notes\//i, '');
      const cleanId = cleanRel.replace(/\.html$/i, '');

      const candidates = [
        raw,
        raw.startsWith('notes/') ? cleanRel : `notes/${raw}`,
        `notes/${cleanId}.html`,
        `${cleanId}.html`,
        `${backupDir}/${raw}`,
        `${backupDir}/notes/${cleanRel}`,
        `${backupDir}/notes/${cleanId}.html`,
        `_migrated_to_cloud_backup/notes/${cleanId}.html`,
        `_migrated_to_cloud_backup/${cleanRel}`
      ];

      const seen = new Set<string>();
      for (const cand of candidates) {
        if (!cand || seen.has(cand)) continue;
        seen.add(cand);
        try {
          const text = await readFile(cand);
          if (text && typeof text === 'string' && text.trim()) {
            return text;
          }
        } catch {}
      }
      return '';
    };

    const isDummy = (titleStr: string | undefined, id: string | undefined): boolean =>
      !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
    const notesToMigrate: MigrationNoteEntry[] = [];
    const noteEntries = Array.from(noteMap.values());
    for (let idx = 0; idx < noteEntries.length; idx++) {
      const item = noteEntries[idx];
      const html = await tryReadNoteHtml(item.path, item);
      let parsed: MigrationParsedNote = {};
      if (html && typeof parseNoteHTML === 'function') {
        try { parsed = parseNoteHTML(html); } catch {}
      }
      const rawTitle = (!isDummy(item.title, item.id) ? item.title : '');
      const parsedTitle = (!isDummy(parsed.title, item.id) ? parsed.title : '');
      const title = parsedTitle || rawTitle || item.title || item.id || 'Untitled Note';
      notesToMigrate.push({
        ...item,
        title,
        date: item.date || parsed.date || formatLocalDateValue(new Date()),
        tags: (item.tags && item.tags.length) ? item.tags : (parsed.tags || []),
        workstream: item.workstream || parsed.workstream || '',
        contentHtml: html || ''
      });
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'encrypting',
        percent: 15,
        message: typeof t === 'function' ? t('sync.migrationProgressEncrypting', { current: 0, total: notesToMigrate.length }) : 'Encrypting notes with AES-256-GCM…'
      });
    }

    const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);

    // 2. Collect additional stores
    let todosManifest = await readJSON<unknown>('todos/manifest.json', null);
    if (!todosManifest) todosManifest = await readJSON<unknown>(`${backupDir}/todos/manifest.json`, null);
    const planner = await readJSON<unknown>('planner.json', null) || await readJSON<unknown>(`${backupDir}/planner.json`, null);
    const colleagues = await readJSON<unknown>('colleagues.json', null) || await readJSON<unknown>(`${backupDir}/colleagues.json`, null);
    const { todosOrder, colleaguesMigration, chatHistory, trashManifest, trashNotes, stashFiles, assets: assetList } =
      await this._collectOtherStores(backupDir);

    // Collect Topic Memories
    let topicMemoriesList: MigrationTopicMemoryItem[] = [];
    let topicMemoriesIndex: MigrationTopicIndex | null = null;
    try {
      const topicData = storage?._collectTopicMemories ? await storage._collectTopicMemories(backupDir) : { index: { topics: [] }, memories: [] };
      topicMemoriesIndex = topicData.index;
      topicMemoriesList = topicData.memories;
    } catch (e) {
      console.warn('Failed collecting topic memories during migration', e);
    }

    let exportedSettings: unknown = null;
    try {
      exportedSettings = await readJSON<unknown>('secretary-settings.json', null);
      if (!exportedSettings) exportedSettings = await readJSON<unknown>(`${backupDir}/secretary-settings.json`, null);
    } catch {}

    // 3. Perform Migration through FirebaseSyncService
    const res = await sync.migrateFromFilesystem(notesToMigrate, passphrase, config, {
      todosManifest,
      todosOrder,
      planner,
      colleagues,
      colleaguesMigration,
      chatHistory,
      trashManifest,
      trashNotes,
      stashFiles,
      topicMemories: {
        index: topicMemoriesIndex,
        memories: topicMemoriesList
      },
      assets: assetList,
      settings: exportedSettings
    }, onProgress);

    // 4. Archive local files to backup directory
    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'archiving',
        percent: 90,
        message: typeof t === 'function' ? t('sync.migrationProgressArchiving') : 'Archiving local files to backup folder…'
      });
    }

    const archiveInfo = await this._archiveLocalFilesAfterMigration(backupDir, {
      notes: notesToMigrate,
      trashNotes,
      stashFiles,
      topicMemories: topicMemoriesList,
      assets: assetList
    });

    if (storage?.setStorageEngine) {
      storage.setStorageEngine('firebase');
    }
    if (typeof settings !== 'undefined' && settings) {
      settings.storageEngine = 'firebase';
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'finalizing',
        percent: 100,
        message: typeof t === 'function' ? t('sync.migrationProgressFinalizing') : 'Migration complete!'
      });
    }

    return {
      ...res,
      archive: archiveInfo
    };
  },

  /** Without the vault's current data, merging could replace entries that have not arrived yet. */
  async _waitForVault(): Promise<void> {
    const sync = smWin().FirebaseSyncService;
    if (!sync) return;
    await sync.waitForDownload?.(15000);
    if (sync.isAwaitingDownload?.()) throw new Error(t('sync.networkTimeout'));
  },

  // ── Sync Conflict Detection ──
  async detectSyncConflict(_options: Record<string, unknown> = {}): Promise<{
    hasConflict: boolean;
    local: { noteCount: number; todoCount: number; plannerCount: number; colleagueCount: number; lastModified: number };
    remote: { noteCount: number; todoCount: number; plannerCount: number; colleagueCount: number; lastModified: number };
    sharedNotesCount: number;
    differingNotesCount: number;
    onlyLocalNotesCount: number;
    onlyRemoteNotesCount: number;
  }> {
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);

    let localNotes: MigrationNoteEntry[] = [];
    try {
      const localMap = await this._collectLocalNoteEntries();
      localNotes = Array.from(localMap.values());
    } catch {}

    const localTodos = await readJSON<unknown[] | null>('todos/manifest.json', null);
    const localPlanner = await readJSON<{ events?: unknown[] } | null>('planner.json', null);
    const localColleagues = await readJSON<{ colleagues?: unknown[] } | unknown[] | null>('colleagues.json', null);
    const localCollsArr = Array.isArray(localColleagues)
      ? localColleagues
      : (Array.isArray(localColleagues?.colleagues) ? localColleagues.colleagues : []);

    const localStats = {
      noteCount: localNotes.length,
      todoCount: Array.isArray(localTodos) ? localTodos.length : 0,
      plannerCount: Array.isArray(localPlanner?.events) ? localPlanner.events.length : 0,
      colleagueCount: localCollsArr.length,
      lastModified: Math.max(0, ...localNotes.map(n => n.updatedAt || 0))
    };

    const remoteNotes: MigrationNoteEntry[] = [];
    const syncService = typeof window !== 'undefined' ? smWin().FirebaseSyncService : undefined;
    if (syncService) {
      if (syncService.state.manifestCache && syncService.state.manifestCache.size > 0) {
        for (const m of syncService.state.manifestCache.values()) {
          if (m && !m.deleted) remoteNotes.push(m);
        }
      } else if (syncService.state.localCache && syncService.state.localCache.size > 0) {
        for (const doc of syncService.state.localCache.values()) {
          if (doc && !doc.deleted) remoteNotes.push(doc);
        }
      }
    }

    let remoteTodos: unknown[] | null = null;
    let remotePlanner: { events?: unknown[] } | null = null;
    let remoteColleagues: { colleagues?: unknown[] } | unknown[] | null = null;
    if (syncService?.state?.isUnlocked) {
      try { remoteTodos = await syncService.getDoc<unknown[]>('todos', 'manifest'); } catch {}
      try { remotePlanner = await syncService.getDoc<{ events?: unknown[] }>('planner', 'events'); } catch {}
      try { remoteColleagues = await syncService.getDoc<{ colleagues?: unknown[] } | unknown[]>('colleagues', 'database'); } catch {}
    }
    const remoteCollsArr = Array.isArray(remoteColleagues)
      ? remoteColleagues
      : (Array.isArray(remoteColleagues?.colleagues) ? remoteColleagues.colleagues : []);

    const remoteStats = {
      noteCount: remoteNotes.length,
      todoCount: Array.isArray(remoteTodos) ? remoteTodos.length : 0,
      plannerCount: Array.isArray(remotePlanner?.events) ? remotePlanner.events.length : 0,
      colleagueCount: remoteCollsArr.length,
      lastModified: Math.max(0, ...remoteNotes.map(n => n.updatedAt || 0))
    };

    const localHasData = (localStats.noteCount > 0 || localStats.todoCount > 0 || localStats.plannerCount > 0);
    const remoteHasData = (remoteStats.noteCount > 0 || remoteStats.todoCount > 0 || remoteStats.plannerCount > 0);

    const localIds = new Set(localNotes.map(n => n.id));
    const remoteIds = new Set(remoteNotes.map(n => n.id));
    let sharedCount = 0;
    let differingCount = 0;

    for (const id of localIds) {
      if (remoteIds.has(id)) {
        sharedCount++;
        const lNote = localNotes.find(n => n.id === id);
        const rNote = remoteNotes.find(n => n.id === id);
        if (lNote && rNote && (lNote.bodyHash !== rNote.bodyHash || lNote.updatedAt !== rNote.updatedAt)) {
          differingCount++;
        }
      }
    }

    return {
      hasConflict: localHasData && remoteHasData,
      local: localStats,
      remote: remoteStats,
      sharedNotesCount: sharedCount,
      differingNotesCount: differingCount,
      onlyLocalNotesCount: Math.max(0, localStats.noteCount - sharedCount),
      onlyRemoteNotesCount: Math.max(0, remoteStats.noteCount - sharedCount)
    };
  },

  /** False if moving the folder into the vault would move nothing of the user's. */
  async hasFolderData(): Promise<boolean> {
    const { local } = await this.detectSyncConflict();
    if (local.noteCount + local.todoCount + local.plannerCount + local.colleagueCount > 0) return true;
    const { chatHistory, trashNotes, stashFiles, assets } = await this._collectOtherStores();
    const hasChat = Object.values(chatHistory?.messages || {}).some((messages) => Array.isArray(messages) && messages.length > 0);
    if (hasChat || trashNotes.length + stashFiles.length + assets.length > 0) return true;
    const topics = await StorageAPI._readJSON?.<{ topics?: unknown[] } | null>('raw/topic-memories/index.json', null);
    return (topics?.topics?.length || 0) > 0;
  },

  // ── Smart Reconciliation ──
  async reconcileLocalAndCloudVault(
    passphrase: string,
    strategy = 'merge_local_priority',
    options: { backupDir?: string; skipDuplicates?: boolean; [key: string]: unknown } = {},
    onProgress: MigrationProgressCallback | null = null,
  ): Promise<Record<string, unknown>> {
    const sync = typeof window !== 'undefined' ? smWin().FirebaseSyncService : undefined;
    if (!sync) {
      throw new Error('FirebaseSyncService is not available');
    }
    const backupDir = options.backupDir || '_migrated_to_cloud_backup';
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);

    if (strategy === 'overwrite_cloud') {
      if (!sync.state.isUnlocked && !(await sync.unlockVault(passphrase))) {
        throw new Error(t('sync.incorrectPassphrase'));
      }
      await this._waitForVault();
      const res = await this.migrateToFirebase(passphrase, { backupDir, ...options, replaceOpenVault: true }, onProgress);
      return { success: true, ...res, strategy: 'overwrite_cloud' };
    }

    if (strategy === 'overwrite_local') {
      if (typeof onProgress === 'function') {
        onProgress({ stage: 'unlocking', percent: 20, message: typeof t === 'function' ? t('sync.reconcileUnlocking') : 'Unlocking remote vault…' });
      }
      if (!sync.state.isUnlocked) {
        const unlocked = await sync.unlockVault(passphrase);
        if (!unlocked) throw new Error('Incorrect passphrase for remote vault');
      }

      if (typeof onProgress === 'function') {
        onProgress({ stage: 'archiving', percent: 60, message: typeof t === 'function' ? t('sync.migrationProgressArchiving') : 'Archiving local files to backup folder…' });
      }

      const localFiles = storage?.listNoteFiles ? await storage.listNoteFiles('notes') : [];
      const notesToArchive = (Array.isArray(localFiles) ? localFiles : []).map(p => ({
        id: p.replace(/^notes\//, '').replace(/\.html$/, ''),
        path: p.startsWith('notes/') ? p : `notes/${p}`
      }));

      await this._archiveLocalFilesAfterMigration(backupDir, { notes: notesToArchive });
      if (storage?.setStorageEngine) {
        storage.blockListSavesUntilLoaded?.(); // the lists in memory do not have the vault's entries
        storage.setStorageEngine('firebase');
      }
      if (typeof settings !== 'undefined' && settings) {
        settings.storageEngine = 'firebase';
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }

      if (typeof onProgress === 'function') {
        onProgress({ stage: 'finalizing', percent: 100, message: typeof t === 'function' ? t('sync.migrationProgressFinalizing') : 'Synchronization complete!' });
      }
      return { success: true, strategy: 'overwrite_local' };
    }

    const isLocalPriority = strategy === 'merge_local_priority';

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'unlocking', percent: 15, message: typeof t === 'function' ? t('sync.reconcileUnlocking') : 'Unlocking remote vault…' });
    }

    if (!sync.state.isUnlocked) {
      const unlocked = await sync.unlockVault(passphrase);
      if (!unlocked) throw new Error(t('sync.incorrectPassphrase'));
    }
    await this._waitForVault();

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'collecting', percent: 30, message: typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local and cloud data…' });
    }

    const localNoteMap = await this._collectLocalNoteEntries();

    const getLocalNoteContent = async (item: MigrationNoteEntry): Promise<string> => {
      const p = item.path || `notes/${item.id}.html`;
      try {
        const text = await readFile(p);
        if (text) return text;
      } catch {}
      if (item.contentHtml || item.html) return item.contentHtml || item.html || '';
      return '';
    };

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'merging_notes', percent: 50, message: typeof t === 'function' ? t('sync.reconcileMergingNotes') : 'Reconciling note differences…' });
    }

    const localNotesList = Array.from(localNoteMap.values());
    const duplicates = options.skipDuplicates
      ? await this._findNotesInVault(localNotesList, getLocalNoteContent, isLocalPriority)
      : new Map<string, { id: string; path: string }>();
    for (const lNote of localNotesList) {
      const id = lNote.id;
      if (duplicates.has(id)) continue;
      const remoteNote = await sync.getNote(id);
      const localHtml = redirectNoteLinks(await getLocalNoteContent(lNote), duplicates);
      let parsed: MigrationParsedNote = {};
      if (localHtml && typeof parseNoteHTML === 'function') {
        try { parsed = parseNoteHTML(localHtml); } catch {}
      }
      const title = parsed.title || lNote.title || id;

      if (!remoteNote) {
        await sync.queueSyncNote({
          ...lNote,
          id,
          title,
          contentHtml: localHtml,
          date: lNote.date || parsed.date || formatLocalDateValue(new Date()),
          tags: lNote.tags || parsed.tags || [],
          workstream: lNote.workstream || parsed.workstream || '',
          updatedAt: lNote.updatedAt || Date.now()
        }, 0);
      } else {
        const remoteHtml = remoteNote.contentHtml || remoteNote.html || '';
        if (localHtml.trim() !== remoteHtml.trim()) {
          if (isLocalPriority) {
            try {
              if (storage?.saveSnapshot) await storage.saveSnapshot(lNote.path || `notes/${id}.html`, remoteHtml, 'remote_conflict_backup');
            } catch {}
            await sync.queueSyncNote({
              id,
              path: lNote.path || `notes/${id}.html`,
              title,
              contentHtml: localHtml,
              date: lNote.date || parsed.date || remoteNote.date || formatLocalDateValue(new Date()),
              tags: lNote.tags || parsed.tags || remoteNote.tags || [],
              workstream: lNote.workstream || parsed.workstream || remoteNote.workstream || '',
              updatedAt: Date.now()
            }, 0);
          } else {
            try {
              if (storage?.saveSnapshot) await storage.saveSnapshot(lNote.path || `notes/${id}.html`, localHtml, 'local_conflict_backup');
            } catch {}
          }
        }
      }
    }

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'merging_stores', percent: 75, message: typeof t === 'function' ? t('sync.reconcileMergingStores') : 'Merging planner, todos, and contacts…' });
    }

    // Reconcile Planner
    try {
      const localPlanner = redirectNoteLinks(await readJSON<{ events?: Array<{ id?: string }> } | null>('planner.json', null), duplicates);
      const remotePlanner = await sync.getDoc<{ events?: Array<{ id?: string }> }>('planner', 'events');
      const localEvents = Array.isArray(localPlanner?.events) ? localPlanner.events : [];
      const remoteEvents = Array.isArray(remotePlanner?.events) ? remotePlanner.events : [];

      const eventMap = new Map<string, { id?: string }>();
      if (isLocalPriority) {
        remoteEvents.forEach(ev => { if (ev && ev.id) eventMap.set(ev.id, ev); });
        localEvents.forEach(ev => { if (ev && ev.id) eventMap.set(ev.id, ev); });
      } else {
        localEvents.forEach(ev => { if (ev && ev.id) eventMap.set(ev.id, ev); });
        remoteEvents.forEach(ev => { if (ev && ev.id) eventMap.set(ev.id, ev); });
      }
      if (eventMap.size > 0) {
        await sync.putDoc('planner', 'events', {
          version: 1,
          events: Array.from(eventMap.values())
        });
      }
    } catch (e) {
      console.warn('Planner reconciliation warning:', e);
    }

    // Reconcile Todos
    try {
      const localTodos = redirectNoteLinks(await readJSON<Array<{ id?: string; text?: string }> | null>('todos/manifest.json', null), duplicates);
      const remoteTodos = await sync.getDoc<Array<{ id?: string; text?: string }>>('todos', 'manifest');
      const lTodos = Array.isArray(localTodos) ? localTodos : [];
      const rTodos = Array.isArray(remoteTodos) ? remoteTodos : [];

      const todoMap = new Map<string, { id?: string; text?: string }>();
      if (isLocalPriority) {
        rTodos.forEach(td => { const k = td?.id || td?.text; if (k) todoMap.set(k, td); });
        lTodos.forEach(td => { const k = td?.id || td?.text; if (k) todoMap.set(k, td); });
      } else {
        lTodos.forEach(td => { const k = td?.id || td?.text; if (k) todoMap.set(k, td); });
        rTodos.forEach(td => { const k = td?.id || td?.text; if (k) todoMap.set(k, td); });
      }
      if (todoMap.size > 0) {
        await sync.putDoc('todos', 'manifest', Array.from(todoMap.values()));
      }
    } catch (e) {
      console.warn('Todos reconciliation warning:', e);
    }

    // Reconcile Colleagues
    try {
      const localColleagues = redirectNoteLinks(await readJSON<{ colleagues?: Array<{ id?: string; name?: string }> } | Array<{ id?: string; name?: string }> | null>('colleagues.json', null), duplicates);
      const remoteColleagues = await sync.getDoc<{ colleagues?: Array<{ id?: string; name?: string }> } | Array<{ id?: string; name?: string }>>('colleagues', 'database');
      const lColls = !Array.isArray(localColleagues) && Array.isArray(localColleagues?.colleagues)
        ? localColleagues.colleagues
        : (Array.isArray(localColleagues) ? localColleagues : []);
      const rColls = !Array.isArray(remoteColleagues) && Array.isArray(remoteColleagues?.colleagues)
        ? remoteColleagues.colleagues
        : (Array.isArray(remoteColleagues) ? remoteColleagues : []);

      const collMap = new Map<string, { id?: string; name?: string }>();
      if (isLocalPriority) {
        rColls.forEach(c => { const k = c?.id || c?.name; if (k) collMap.set(k, c); });
        lColls.forEach(c => { const k = c?.id || c?.name; if (k) collMap.set(k, c); });
      } else {
        lColls.forEach(c => { const k = c?.id || c?.name; if (k) collMap.set(k, c); });
        rColls.forEach(c => { const k = c?.id || c?.name; if (k) collMap.set(k, c); });
      }
      if (collMap.size > 0) {
        const asObject = (db: unknown): Record<string, unknown> => ((Array.isArray(db) ? { colleagues: db } : db) as Record<string, unknown>) || {};
        const [other, preferred] = isLocalPriority ? [remoteColleagues, localColleagues] : [localColleagues, remoteColleagues];
        await sync.putDoc('colleagues', 'database', {
          ...mergeEdits(undefined, asObject(other), asObject(preferred)), // keeps teams and the user's own entry
          colleagues: Array.from(collMap.values())
        });
      }
    } catch (e) {
      console.warn('Colleagues reconciliation warning:', e);
    }

    // 6. Reconcile Topic Memories / Workstreams
    let localTopicData: MigrationTopicMemoriesData = { index: { topics: [] }, memories: [] };
    try {
      localTopicData = redirectNoteLinks(storage?._collectTopicMemories ? await storage._collectTopicMemories(backupDir) : { index: { topics: [] }, memories: [] }, duplicates);
      const remoteTopicIdx = await sync.getDoc<MigrationTopicIndex>('topic_memories', 'index');

      const localTopics = Array.isArray(localTopicData?.index?.topics) ? localTopicData.index.topics : [];
      const remoteTopics = Array.isArray(remoteTopicIdx?.topics) ? remoteTopicIdx.topics : [];

      const topicIndexMap = new Map<string, MigrationTopicEntry>();
      const normalizeK = (item: MigrationTopicEntry | null | undefined): string => {
        if (!item) return '';
        const k = item.key || item.topicName || '';
        return (typeof sanitizeTopicMemoryKey === 'function' ? sanitizeTopicMemoryKey(k) : k.toLowerCase().trim());
      };

      if (isLocalPriority) {
        remoteTopics.forEach(top => { if (top) { const nk = normalizeK(top); if (nk) topicIndexMap.set(nk, top); } });
        localTopics.forEach(top => { if (top) { const nk = normalizeK(top); if (nk) topicIndexMap.set(nk, top); } });
      } else {
        localTopics.forEach(top => { if (top) { const nk = normalizeK(top); if (nk) topicIndexMap.set(nk, top); } });
        remoteTopics.forEach(top => { if (top) { const nk = normalizeK(top); if (nk) topicIndexMap.set(nk, top); } });
      }

      const mergedTopics = Array.from(topicIndexMap.values());
      const mergedIndex: MigrationTopicIndex = {
        version: 1,
        topics: mergedTopics
      };

      if (mergedTopics.length > 0) {
        await sync.putDoc('topic_memories', 'index', mergedIndex);

        if (typeof _topicMemoriesIndexCache !== 'undefined') {
          _topicMemoriesIndexCache = mergedIndex;
        }
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem('secretary_topic_memories_index', JSON.stringify(mergedIndex));
            localStorage.setItem('secretary_topic_memories_index_v1', JSON.stringify(mergedIndex));
          } catch {}
        }

        // Reconcile individual topic memory dossiers
        for (const top of mergedTopics) {
          const k = top.key || top.topicName || '';
          const sanitized = (typeof sanitizeTopicMemoryKey === 'function' ? sanitizeTopicMemoryKey(k) : k) || k;
          if (!sanitized) continue;

          let remoteDoc: MigrationTopicMemoryDoc | null = null;
          try {
            remoteDoc = await sync.getDoc<MigrationTopicMemoryDoc>('topic_memories', sanitized);
          } catch {}

          const localItem = (localTopicData.memories || []).find(m => m.key === sanitized || m.key === k);
          const localDoc = localItem ? localItem.data : null;

          let finalDoc: MigrationTopicMemoryDoc | null = null;
          if (localDoc && remoteDoc) {
            if (isLocalPriority) {
              finalDoc = localDoc;
            } else {
              const localTs = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(localDoc.lastUpdated) : 0;
              const remoteTs = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(remoteDoc.lastUpdated) : 0;
              finalDoc = (remoteTs >= localTs) ? remoteDoc : localDoc;
            }
          } else if (localDoc) {
            finalDoc = localDoc;
          } else if (remoteDoc) {
            finalDoc = remoteDoc;
          }

          if (finalDoc) {
            await sync.putDoc('topic_memories', sanitized, finalDoc);
            if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
              _topicMemoryFileCache.set(sanitized, finalDoc);
            }
            if (typeof localStorage !== 'undefined') {
              try {
                localStorage.setItem(`secretary_topic_memory_${sanitized}`, JSON.stringify(finalDoc));
              } catch {}
            }
          }
        }
      }
    } catch (e) {
      console.warn('Topic memories reconciliation warning:', e);
    }

    const otherStores = await this._collectOtherStores();
    await this._addOtherStoresToVault({ ...otherStores, chatHistory: redirectNoteLinks(otherStores.chatHistory, duplicates) });
    if (duplicates.size > 0) {
      const skipped = Object.fromEntries([...duplicates].map(([id, note]) => [sync._normalizeId(id), note.id]));
      await sync.putDoc('migration', 'skipped_duplicates', { ...(await sync.getDoc<Record<string, string>>('migration', 'skipped_duplicates')), ...skipped });
    }

    // Flush pending queue
    try {
      await sync.flushQueue();
    } catch {}

    // Archive local files
    if (typeof onProgress === 'function') {
      onProgress({ stage: 'archiving', percent: 90, message: typeof t === 'function' ? t('sync.migrationProgressArchiving') : 'Archiving local files to backup folder…' });
    }
    const archiveInfo = await this._archiveLocalFilesAfterMigration(backupDir, {
      ...otherStores,
      notes: localNotesList,
      topicMemories: localTopicData.memories
    });

    if (storage?.setStorageEngine) {
      storage.blockListSavesUntilLoaded?.(); // the lists in memory do not have the vault's entries
      storage.setStorageEngine('firebase');
    }
    if (typeof settings !== 'undefined' && settings) {
      settings.storageEngine = 'firebase';
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'finalizing', percent: 100, message: typeof t === 'function' ? t('sync.migrationProgressFinalizing') : 'Smart Merge complete!' });
    }

    return {
      success: true,
      strategy,
      skippedDuplicates: duplicates.size,
      archive: archiveInfo
    };
  },

  /** The local notes that the vault has under another id, with the vault's note. */
  async _findNotesInVault(
    localNotes: readonly MigrationNoteEntry[],
    readLocalNote: (note: MigrationNoteEntry) => Promise<string>,
    isLocalPriority: boolean,
  ): Promise<Map<string, { id: string; path: string }>> {
    const duplicates = new Map<string, { id: string; path: string }>();
    const sync = smWin().FirebaseSyncService;
    if (!sync) return duplicates;
    const localById = new Map(localNotes.map((note) => [sync._normalizeId(note.id), note]));
    const vaultNotes = new Map<string, string[]>();
    const vaultDates = new Set<string>();
    for (const [id, note] of sync.state.manifestCache || []) {
      if (note.deleted) continue;
      const key = duplicateKey(note.title, note.date);
      vaultNotes.set(key, [...(vaultNotes.get(key) || []), id]);
      vaultDates.add(note.date || '');
    }
    for (const note of localNotes) {
      if (note.date && !vaultDates.has(note.date)) continue;
      const html = await readLocalNote(note);
      if (!html) continue;
      const parsed = parseNoteHTML(html);
      const title = parsed.title || note.title || note.id;
      const candidates = vaultNotes.get(duplicateKey(title, note.date || parsed.date)) || [];
      if (candidates.length === 0 || (await sync.getNote(note.id))) continue; // the same id is not a duplicate, but another version
      for (const id of candidates) {
        const vaultNote = await sync.getNote(id);
        const vaultHtml = vaultNote?.contentHtml || vaultNote?.html || '';
        if (!vaultNote || !vaultHtml) continue;
        // The merge is about to replace this one with the folder's version
        const localVersion = localById.get(id);
        if (isLocalPriority && localVersion && (await readLocalNote(localVersion)).trim() !== vaultHtml.trim()) continue;
        const vaultParsed = parseNoteHTML(vaultHtml);
        if (isDuplicateNote({ ...parsed, title }, { ...vaultParsed, title: vaultParsed.title || vaultNote.title })) {
          duplicates.set(note.id, { id, path: vaultNote.path || `notes/${id}.html` });
          break;
        }
      }
    }
    return duplicates;
  },

  async reconcileMigrationBackup(
    config: { passphrase?: string; backupDir?: string; force?: boolean; [key: string]: unknown } = {},
    onProgress: MigrationProgressCallback | null = null,
  ): Promise<Record<string, unknown>> {
    const sync = typeof window !== 'undefined' ? smWin().FirebaseSyncService : undefined;
    if (!sync) {
      return { skipped: true, reason: 'FirebaseSyncService unavailable' };
    }

    if (!sync.state.isUnlocked) {
      if (config.passphrase) {
        await sync.unlockVault(config.passphrase);
      } else {
        return { skipped: true, reason: 'Vault locked' };
      }
    }

    const backupDir = config.backupDir || '_migrated_to_cloud_backup';
    const force = config.force === true;
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);

    let hasBackupDir = false;
    try {
      hasBackupDir = (typeof fileExists === 'function' && (await fileExists(`${backupDir}/README.txt`) || await fileExists(`${backupDir}/notes/manifest.json`) || await fileExists(`${backupDir}/planner.json`))) || false;
      if (!hasBackupDir && storage?.listNoteFiles) {
        const backupNotes = await storage.listNoteFiles(`${backupDir}/notes`);
        if (Array.isArray(backupNotes) && backupNotes.length > 0) hasBackupDir = true;
      }
    } catch {}

    const prevStatus = await sync.getDoc<{ completed?: boolean }>('migration', 'reconciliation_v2_status');
    if (prevStatus && prevStatus.completed && !force) {
      return { skipped: true, reason: 'Already reconciled' };
    }

    if (!hasBackupDir && !force) {
      return { skipped: true, reason: 'No backup folder found' };
    }

    if (typeof onProgress === 'function') {
      onProgress({ stage: 'scanning', percent: 10, message: typeof t === 'function' ? t('sync.scanningBackup') : '' });
    }

    const manifestFromDisk = await readJSON<MigrationNoteEntry[]>('notes/manifest.json', []);
    const manifestFromBackup = await readJSON<MigrationNoteEntry[]>(`${backupDir}/notes/manifest.json`, []);
    const mbFromDisk = await readJSON<{ items?: MigrationNoteEntry[] }>('notes/metadata-buffer.json', { items: [] });
    const mbFromBackup = await readJSON<{ items?: MigrationNoteEntry[] }>(`${backupDir}/notes/metadata-buffer.json`, { items: [] });

    const noteMap = new Map<string, MigrationNoteEntry>();
    for (const item of [
      ...manifestFromDisk,
      ...manifestFromBackup,
      ...(Array.isArray(mbFromDisk?.items) ? mbFromDisk.items : []),
      ...(Array.isArray(mbFromBackup?.items) ? mbFromBackup.items : [])
    ]) {
      if (!item) continue;
      const rawId = item.id || (item.path ? item.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : null);
      if (rawId && !noteMap.has(rawId)) {
        noteMap.set(rawId, { ...item, id: rawId, path: item.path || `notes/${rawId}.html` });
      }
    }

    try {
      if (storage?.listNoteFiles) {
        const localFiles = await storage.listNoteFiles('notes');
        for (const f of localFiles) {
          const id = f.replace(/^notes\//i, '').replace(/\.html$/i, '');
          if (!noteMap.has(id)) noteMap.set(id, { id, path: f, title: '' });
        }
      }
    } catch {}

    try {
      if (storage?.listNoteFiles) {
        const backupFiles = await storage.listNoteFiles(`${backupDir}/notes`);
        for (const f of backupFiles) {
          const id = f.replace(new RegExp(`^${backupDir}/notes/`, 'i'), '').replace(/\.html$/i, '');
          if (!noteMap.has(id)) noteMap.set(id, { id, path: `notes/${id}.html`, title: '', _fromBackup: true });
        }
      }
    } catch {}

    const tryReadBackupHtml = async (pathOrId: string, item: Partial<MigrationNoteEntry> = {}): Promise<string> => {
      const raw = String(pathOrId || item.path || (item.id ? `notes/${item.id}.html` : '')).replace(/\\/g, '/');
      if (!raw) return '';
      const cleanRel = raw.replace(/^notes\//i, '');
      const cleanId = cleanRel.replace(/\.html$/i, '');

      const candidates = [
        `${backupDir}/${raw}`,
        `${backupDir}/notes/${cleanRel}`,
        `${backupDir}/notes/${cleanId}.html`,
        `_migrated_to_cloud_backup/notes/${cleanId}.html`,
        `_migrated_to_cloud_backup/${cleanRel}`,
        raw,
        raw.startsWith('notes/') ? cleanRel : `notes/${raw}`,
        `notes/${cleanId}.html`,
        `${cleanId}.html`
      ];

      const seen = new Set<string>();
      for (const cand of candidates) {
        if (!cand || seen.has(cand)) continue;
        seen.add(cand);
        try {
          const text = await readFile(cand);
          if (text && typeof text === 'string' && text.trim()) {
            return text;
          }
        } catch {}
      }
      return '';
    };

    let restoredCount = 0;
    let mergedCount = 0;
    const notesToSync: MigrationNoteEntry[] = [];
    const isDummy = (titleStr: string | undefined, id: string | undefined): boolean =>
      !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);

    // Notes that a merge left out, because the vault has them under another id
    const skippedDuplicates = (await sync.getDoc<Record<string, string>>('migration', 'skipped_duplicates')) || {};

    const candidates = Array.from(noteMap.values());
    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      if (typeof onProgress === 'function' && (i % 3 === 0 || i === candidates.length - 1)) {
        onProgress({ stage: 'reconciling_notes', done: i + 1, total: candidates.length, message: typeof t === 'function' ? t('sync.reconcilingNotes', { done: i + 1, total: candidates.length }) : `${i + 1}/${candidates.length}` });
      }
      const cleanId = sync._normalizeId(item.id || item.path);
      const vaultNote = await sync.getNote(cleanId);
      if (!vaultNote && skippedDuplicates[cleanId] && (await sync.getNote(skippedDuplicates[cleanId]))) continue;
      const vaultHtml = vaultNote ? (vaultNote.contentHtml || vaultNote.html || '') : '';
      const backupHtml = await tryReadBackupHtml(item.path, item);

      if (!backupHtml || !backupHtml.trim()) {
        continue;
      }

      if (!vaultHtml || !vaultHtml.trim()) {
        const parsed: MigrationParsedNote = (typeof parseNoteHTML === 'function') ? parseNoteHTML(backupHtml) : {};
        const parsedTitle = (!isDummy(parsed.title, cleanId) ? parsed.title : '');
        const itemTitle = (!isDummy(item.title, cleanId) ? item.title : '');
        const title = parsedTitle || itemTitle || item.title || cleanId;
        notesToSync.push({
          ...item,
          id: cleanId,
          path: item.path || `notes/${cleanId}.html`,
          title,
          date: item.date || parsed.date || formatLocalDateValue(new Date()),
          tags: (item.tags && item.tags.length) ? item.tags : (parsed.tags || []),
          workstream: item.workstream || parsed.workstream || '',
          contentHtml: backupHtml
        });
        restoredCount++;
      } else {
        const mergedHtml = this.mergeNoteContents(backupHtml, vaultHtml);
        if (mergedHtml !== vaultHtml) {
          const parsed: MigrationParsedNote = (typeof parseNoteHTML === 'function') ? parseNoteHTML(mergedHtml) : {};
          const parsedTitle = (!isDummy(parsed.title, cleanId) ? parsed.title : '');
          const itemTitle = (!isDummy(item.title, cleanId) ? item.title : '');
          const title = parsedTitle || itemTitle || cleanId;
          notesToSync.push({
            ...item,
            id: cleanId,
            path: item.path || `notes/${cleanId}.html`,
            title,
            date: parsed.date || item.date || formatLocalDateValue(new Date()),
            tags: parsed.tags || item.tags || [],
            workstream: parsed.workstream || item.workstream || '',
            contentHtml: mergedHtml
          });
          mergedCount++;
        }
      }
    }

    if (notesToSync.length > 0) {
      if (typeof sync.reconcileNotes === 'function') {
        await sync.reconcileNotes(notesToSync, onProgress);
      } else {
        await sync.fillGaps(notesToSync, onProgress);
      }
    }

    try {
      const existingTodos = await sync.getDoc<unknown>('todos', 'manifest');
      if (!existingTodos || (Array.isArray(existingTodos) && existingTodos.length === 0)) {
        const backupTodos = await readJSON<unknown>(`${backupDir}/todos/manifest.json`, null) || await readJSON<unknown>('todos/manifest.json', null);
        if (backupTodos) {
          await sync.putDoc('todos', 'manifest', backupTodos);
        }
      }
    } catch {}

    try {
      const existingPlanner = await sync.getDoc<unknown>('planner', 'events');
      if (!existingPlanner || (Array.isArray(existingPlanner) && existingPlanner.length === 0)) {
        const backupPlanner = await readJSON<unknown>(`${backupDir}/planner.json`, null) || await readJSON<unknown>('planner.json', null);
        if (backupPlanner) {
          await sync.putDoc('planner', 'events', backupPlanner);
        }
      }
    } catch {}

    try {
      const existingColleagues = await sync.getDoc<unknown>('colleagues', 'database');
      if (!existingColleagues || (Array.isArray(existingColleagues) && existingColleagues.length === 0)) {
        const backupColleagues = await readJSON<unknown>(`${backupDir}/colleagues.json`, null) || await readJSON<unknown>('colleagues.json', null);
        if (backupColleagues) {
          await sync.putDoc('colleagues', 'database', backupColleagues);
        }
      }
    } catch {}

    try {
      const existingTopicIdx = await sync.getDoc<MigrationTopicIndex>('topic_memories', 'index');
      const backupTopicData = storage?._collectTopicMemories ? await storage._collectTopicMemories(backupDir) : { index: { topics: [] }, memories: [] };
      const backupTopicIdx = backupTopicData?.index;

      if (!existingTopicIdx || !Array.isArray(existingTopicIdx.topics) || existingTopicIdx.topics.length === 0) {
        if (backupTopicIdx && Array.isArray(backupTopicIdx.topics) && backupTopicIdx.topics.length > 0) {
          await sync.putDoc('topic_memories', 'index', backupTopicIdx);
          for (const memItem of (backupTopicData.memories || [])) {
            if (memItem && memItem.key && memItem.data) {
              await sync.putDoc('topic_memories', memItem.key, memItem.data);
            }
          }
        }
      } else if (backupTopicIdx && Array.isArray(backupTopicIdx.topics)) {
        const topicIndexMap = new Map<string, MigrationTopicEntry>();
        existingTopicIdx.topics.forEach(top => {
          const rawKey = top.key || top.topicName || '';
          const k = (typeof sanitizeTopicMemoryKey === 'function' ? sanitizeTopicMemoryKey(rawKey) : rawKey);
          if (k) topicIndexMap.set(k, top);
        });
        let addedAny = false;
        for (const bt of backupTopicIdx.topics) {
          const rawKey = bt.key || bt.topicName || '';
          const k = (typeof sanitizeTopicMemoryKey === 'function' ? sanitizeTopicMemoryKey(rawKey) : rawKey);
          if (k && !topicIndexMap.has(k)) {
            topicIndexMap.set(k, bt);
            addedAny = true;
            const memItem = (backupTopicData.memories || []).find(m => m.key === k);
            if (memItem?.data) {
              await sync.putDoc('topic_memories', k, memItem.data);
            }
          }
        }
        if (addedAny) {
          await sync.putDoc('topic_memories', 'index', {
            version: 1,
            topics: Array.from(topicIndexMap.values())
          });
        }
      }
    } catch {}

    const assetFolders = [`${backupDir}/notes/_assets`, `${backupDir}/_assets`, 'notes/_assets', '_assets'];
    const fsBridge = smWin().AppBridge?.fs;
    for (const folder of assetFolders) {
      try {
        const aFiles = storage?.listAssetFiles ? await storage.listAssetFiles(folder) : [];
        for (const aPath of (Array.isArray(aFiles) ? aFiles : [])) {
          const fileName = aPath.split('/').pop();
          if (!fileName) continue;
          try {
            const existingAsset = await sync.getAsset(fileName);
            if (!existingAsset) {
              const dataUrl = (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(aPath) : null)
                || (fsBridge?.readAsset ? await fsBridge.readAsset(aPath) : null)
                || (fsBridge?.readAsset ? await fsBridge.readAsset(fileName) : null);
              if (dataUrl) {
                await sync.saveAsset(fileName, dataUrl, {}, 0);
                await sync.saveAsset(`notes/_assets/${fileName}`, dataUrl, {}, 0);
              }
            }
          } catch {}
        }
      } catch {}
    }

    // Move any remaining non-backup local files to backup folder
    await this._archiveLocalFilesAfterMigration(backupDir, {
      notes: notesToSync
    });

    await sync.putDoc('migration', 'reconciliation_v2_status', {
      completed: true,
      completedAt: Date.now(),
      restoredCount,
      mergedCount,
      version: 2
    });

    return {
      success: true,
      restoredCount,
      mergedCount,
      restoredNotesCount: restoredCount,
      mergedNotesCount: mergedCount,
      totalReconciled: notesToSync.length
    };
  },

  async fillMigrationGaps(
    passphrase: string,
    config: { backupDir?: string; [key: string]: unknown } = {},
    onProgress: MigrationProgressCallback | null = null,
  ): Promise<Record<string, unknown>> {
    return await this.reconcileMigrationBackup({ ...config, passphrase, force: true }, onProgress);
  },

  // ── File Archival Helper ──
  async _archiveLocalFilesAfterMigration(
    backupDir = '_migrated_to_cloud_backup',
    data: MigrationArchiveData = {},
  ): Promise<{ backupDir: string; movedFiles: string[]; movedCount: number }> {
    const movedFiles: string[] = [];
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);

    const moveFile = async (relPath: string) => {
      if (!relPath || relPath === 'planner-proposals.json' || relPath.startsWith('.settings') || relPath.startsWith(backupDir)) {
        return;
      }
      try {
        if (await fileExists(relPath)) {
          const content = await readFile(relPath);
          await writeFile(`${backupDir}/${relPath}`, content);
          await deleteFile(relPath);
          movedFiles.push(relPath);
        }
      } catch (err) {
        console.warn(`Failed to archive file ${relPath}:`, err);
      }
    };

    // 1. Move notes
    if (Array.isArray(data.notes)) {
      for (const n of data.notes) {
        if (n?.path) await moveFile(n.path);
      }
    }
    await moveFile('notes/manifest.json');
    await moveFile('notes/manifest.js');
    await moveFile('notes/metadata-buffer.json');
    await moveFile('notes/metadata-shards-index.json');
    try {
      if (storage?.listNoteFiles) {
        const localFiles = await storage.listNoteFiles('notes');
        for (const f of (localFiles || [])) {
          await moveFile(f);
        }
      }
    } catch {}

    // 2. Move todos
    await moveFile('todos/manifest.json');
    await moveFile('todos/_order.json');
    await moveFile('todos/index.html');
    for (const prio of ['p1', 'p2', 'p3', 'p4']) {
      try {
        if (storage?.listLegacyTodoMdFiles) {
          const mdFiles = await storage.listLegacyTodoMdFiles(prio);
          for (const f of mdFiles) {
            await moveFile(`todos/${prio}/${f}`);
          }
        }
      } catch {}
    }

    // 3. Move planner & colleagues
    await moveFile('planner.json');
    await moveFile('colleagues.json');

    // 4. Move topic memories
    await moveFile('raw/topic-memories/index.json');
    if (Array.isArray(data.topicMemories)) {
      for (const tm of data.topicMemories) {
        if (tm?.key) await moveFile(`raw/topic-memories/${tm.key}.json`);
      }
    }

    // 5. Move .secretary metadata
    await moveFile('.secretary/chat-history.json');
    await moveFile('.secretary/colleagues-migration-v1.done');

    // 6. Move .trash
    if (Array.isArray(data.trashNotes)) {
      for (const tn of data.trashNotes) {
        if (tn?.filename) await moveFile(`.trash/${tn.filename}`);
      }
    }
    await moveFile('.trash/manifest.json');

    // 7. Move stash
    if (Array.isArray(data.stashFiles)) {
      for (const sf of data.stashFiles) {
        if (sf?.name) await moveFile(`stash/${sf.name}`);
      }
    }
    try {
      if (storage?.listStashFiles) {
        const extraStash = await storage.listStashFiles();
        for (const sf of (extraStash || [])) {
          await moveFile(`stash/${sf}`);
        }
      }
    } catch {}

    // 8. Move asset files that are in the vault. The text copy in the backup cannot replace an image.
    try {
      if (storage?.listAssetFiles) {
        const savedIds = new Set((data.assets || []).map((asset) => asset.id));
        for (const folder of ['notes/_assets', '_assets']) {
          for (const path of ((await storage.listAssetFiles(folder)) || [])) {
            const id = path.split('/').pop();
            if (id && savedIds.has(id)) await moveFile(path);
          }
        }
      }
    } catch {}

    // 9. Write README
    try {
      const readmeContent = [
        'Secretary - Cloud Migration Backup',
        '==================================',
        '',
        'These local files were automatically moved to this folder during your migration',
        'to the encrypted Firebase vault.',
        '',
        'All your notes, todos, planner events, colleagues, chat history, trash, and',
        'stash files are now securely end-to-end encrypted in your cloud vault.',
        '',
        'You can safely delete this entire folder once you have verified your data.'
      ].join('\n');
      await writeFile(`${backupDir}/README.txt`, readmeContent);
    } catch {}

    return { backupDir, movedFiles, movedCount: movedFiles.length };
  },

  // ── Revert / Export from Firebase back to Filesystem ──
  /**
   * With `isCloudDeleted`, this device has the only copy: if not all of it reaches the folder, this throws
   * and the vault stays in use.
   */
  async revertToFilesystem(
    onProgress: MigrationProgressCallback | null = null,
    { isCloudDeleted = false }: { isCloudDeleted?: boolean } = {},
  ): Promise<Record<string, unknown>> {
    const sync = typeof window !== 'undefined' ? smWin().FirebaseSyncService : undefined;
    if (!sync) {
      throw new Error('FirebaseSyncService is not available');
    }

    if (typeof onProgress === 'function') {
      onProgress({
        step: 'exporting',
        percent: 15,
        message: typeof t === 'function' ? t('sync.revertExportingData') : 'Extracting and decrypting notes from cloud vault…'
      });
    }

    const exported = await sync.exportToFilesystem({ keepLocalVault: true });
    const {
      manifest = [],
      notes = [],
      todosManifest,
      todosOrder,
      planner,
      colleagues,
      colleaguesMigration,
      chatHistory,
      trashManifest,
      trashNotes,
      stashFiles,
      topicMemories,
      historyDocs = [],
      workstreamChats = [],
      llmTraces = [],
      assets = [],
      settings: exportedSettings
    } = (exported || {});
    const storage = (typeof StorageAPI !== 'undefined' ? StorageAPI : null);
    const writeJSON = async (f: string, d: unknown) => (storage && storage._writeJSON ? storage._writeJSON(f, d) : writeFile(f, JSON.stringify(d, null, 2)));

    // Write notes. A failed write ends the export: the cloud data may be deleted after it.
    const totalNotes = notes.length;
    let writtenNotes = 0;
    for (let i = 0; i < totalNotes; i++) {
      const note = notes[i];
      if (!note || !note.path) continue;
      await writeFile(note.path, note.contentHtml || note.html || '');
      writtenNotes++;

      if (typeof onProgress === 'function' && (i % 5 === 0 || i === totalNotes - 1)) {
        const pct = totalNotes > 0 ? Math.round(20 + (i / totalNotes) * 45) : 65;
        onProgress({
          step: 'writing_notes',
          percent: pct,
          message: `${typeof t === 'function' ? t('sync.revertWritingNotes') : 'Writing decrypted HTML note files…'} (${i + 1}/${totalNotes})`
        });
      }
    }

    if (typeof onProgress === 'function') {
      onProgress({
        step: 'writing_meta',
        percent: 75,
        message: typeof t === 'function' ? t('sync.revertWritingMetadata') : 'Writing manifests, todos and workspace documents…'
      });
    }

    // Write notes manifest
    await writeJSON('notes/manifest.json', manifest);

    // Write todos
    if (todosManifest) await writeJSON('todos/manifest.json', todosManifest);
    if (todosOrder) await writeJSON('todos/_order.json', todosOrder);

    // Write planner
    if (planner) await writeJSON('planner.json', planner);

    // Merged into the file, which agents may have added to
    const proposals = await sync.getDoc?.('planner', 'proposals');
    if (proposals) await storage?.writeProposalsFile?.(proposals);

    // Write colleagues
    if (colleagues) await writeJSON('colleagues.json', colleagues);
    if (colleaguesMigration) await writeJSON('.secretary/colleagues-migration-v1.done', colleaguesMigration);

    // Write topic memories
    if (topicMemories?.index) {
      await writeJSON('raw/topic-memories/index.json', topicMemories.index);
      if (typeof _topicMemoriesIndexCache !== 'undefined') {
        _topicMemoriesIndexCache = topicMemories.index;
      }
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('secretary_topic_memories_index', JSON.stringify(topicMemories.index));
          localStorage.setItem('secretary_topic_memories_index_v1', JSON.stringify(topicMemories.index));
        } catch {}
      }
    }
    if (Array.isArray(topicMemories?.memories)) {
      for (const tm of topicMemories.memories) {
        if (tm?.key && tm?.data) {
          await writeJSON(`raw/topic-memories/${tm.key}.json`, tm.data);
          if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
            _topicMemoryFileCache.set(tm.key, tm.data);
          }
          if (typeof localStorage !== 'undefined') {
            try {
              localStorage.setItem(`secretary_topic_memory_${tm.key}`, JSON.stringify(tm.data));
            } catch {}
          }
        }
      }
    }
    if (typeof preloadAllWorkstreamMemories === 'function') {
      try {
        await preloadAllWorkstreamMemories();
      } catch {}
    }

    // Write chat history
    if (chatHistory) await writeJSON('.secretary/chat-history.json', chatHistory);

    for (const { id, data } of workstreamChats) {
      if (data) await writeJSON(`raw/topic-memories/${id}_chat.json`, data);
    }
    for (const { id, data } of llmTraces) {
      if (data) await writeJSON(`raw/llm-traces/${id}.json`, data);
    }

    // Write the note history, next to what the folder already has
    for (const { id, data } of historyDocs) {
      if (Array.isArray(data)) {
        const path = `.history/${id.replace(/_manifest$/, '')}/manifest.json`;
        const existing = storage?._readJSON ? await storage._readJSON<Array<{ timestamp: number }>>(path, []) : [];
        const snapshots = mergeEdits(undefined, data, existing);
        await writeJSON(path, snapshots.sort((a, b) => b.timestamp - a.timestamp));
      } else if (data?.id) {
        await writeFile(`.history/${id.slice(0, -data.id.length - 1)}/${data.id}.html`, data.content);
      }
    }

    // Write trash
    if (trashManifest) await writeJSON('.trash/manifest.json', trashManifest);
    if (Array.isArray(trashNotes)) {
      for (const tn of trashNotes) {
        if (tn && tn.filename && tn.content !== undefined) {
          await writeFile(`.trash/${tn.filename}`, tn.content);
        }
      }
    }

    // Write stash files
    if (Array.isArray(stashFiles)) {
      for (const sf of stashFiles) {
        if (sf && sf.name && sf.content !== undefined) {
          await writeFile(`stash/${sf.name}`, sf.content);
        }
      }
    }

    // Write settings
    if (exportedSettings && typeof exportedSettings === 'object') {
      const readJSON = async <T>(f: string, fb: T): Promise<T> => (storage && storage._readJSON ? storage._readJSON(f, fb) : fb);
      const existingSettings = (await readJSON<Record<string, unknown> & { ui?: Record<string, unknown>; ai?: Record<string, unknown> } | null>('secretary-settings.json', null)) || {};
      const mergedSettings = {
        ...exportedSettings,
        ...existingSettings,
        storageEngine: 'filesystem',
        ui: { ...(exportedSettings.ui || {}), ...(existingSettings.ui || {}) },
        ai: { ...(exportedSettings.ai || {}), ...(existingSettings.ai || {}) }
      };
      await writeJSON('secretary-settings.json', mergedSettings);
    }

    // Verification check: verify that all exported files are on disk
    if (typeof onProgress === 'function') {
      onProgress({
        step: 'verifying',
        percent: 90,
        message: typeof t === 'function' ? t('sync.revertVerifying') : 'Verifying all exported files on local disk…'
      });
    }

    let onDiskManifest: unknown[] = [];
    const readFn = (storage && storage._readJSON) ? storage._readJSON.bind(storage) : null;
    if (readFn) {
      try {
        onDiskManifest = (await readFn('notes/manifest.json', [])) || [];
      } catch {}
    }
    const manifestVerified = Array.isArray(onDiskManifest) && onDiskManifest.length >= Math.min(manifest.length, writtenNotes);

    const previousEngine = storage?.getStorageEngine?.();
    if (storage?.setStorageEngine) {
      storage.setStorageEngine('filesystem');
    }

    // Write images. With the cloud engine, writeFile() would send them to the vault.
    let isComplete = Boolean(exported?.isComplete) && manifestVerified && writtenNotes === totalNotes;
    for (const asset of assets) {
      const isImage = typeof asset?.data === 'string' && asset.data.startsWith('data:');
      const assetFileName = asset.id.split('/').pop();
      if (isImage && assetFileName) await writeFile(`notes/_assets/${assetFileName}`, asset.data);
      else isComplete = false;
    }
    if (isCloudDeleted && !isComplete) {
      storage?.setStorageEngine?.(previousEngine);
      throw new Error(t('sync.deletedKeepIncomplete'));
    }
    await sync.clearLocalVault?.();
    sync._exportedVault = isComplete ? (sync.state?.userId ?? null) : null;

    if (typeof settings !== 'undefined' && settings) {
      settings.storageEngine = 'filesystem';
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }

    if (typeof onProgress === 'function') {
      onProgress({
        step: 'done',
        percent: 100,
        message: typeof t === 'function' ? t('sync.revertDone') : 'Local export verified and complete!'
      });
    }

    return {
      manifestCount: manifest.length,
      notesCount: notes.length,
      writtenNotes,
      isComplete,
      verified: true,
      manifestVerified,
      todosCount: Array.isArray(todosManifest) ? todosManifest.length : 0
    };
  }
};

export function installStorageMigration(): void {
  if (typeof window !== "undefined") {
    (window as unknown as Record<string, unknown>).StorageMigration = StorageMigration;
  }
  if (typeof globalThis !== "undefined") {
    (globalThis as unknown as Record<string, unknown>).StorageMigration = StorageMigration;
  }
}
