import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const CHAT = '.secretary/chat-history.json';
const INDEX = 'raw/topic-memories/index.json';
const now = new Date().toISOString();
const chatHistory = (id) => JSON.stringify({
  conversations: [{ id, title: id, created: now, lastModified: now }], currentConversationId: id,
  messages: { [id]: [{ role: 'user', content: id }] }, attachments: {},
});
const topic = (key) => ({ key, topicName: key, status: 'active', lastUpdated: now, summary: `about ${key}` });

let folders;
let currentPath;
let held; // { path, release } of a read that does not finish yet
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => {
    const content = folders.get(currentPath).get(path) ?? null;
    if (held?.path === path) {
      const { promise } = held;
      held = null;
      await promise;
    }
    return content;
  },
  readAsset: async () => null,
  writeFile: async (path, content) => { folders.get(currentPath).set(path, content); return true; },
  deleteFile: async (path) => folders.get(currentPath).delete(path),
  fileExists: async (path) => folders.get(currentPath).has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => { currentPath = path; return { path, name: path }; },
};
const holdNextRead = (path) => {
  let release;
  const promise = new Promise((resolve) => { release = resolve; });
  held = { path, promise };
  return release;
};
const open = (name) => mountFolder({ name, path: `/${name}` });
const chats = () => AIChatController.conversations.map((entry) => entry.id);
const file = (name, path) => JSON.parse(folders.get(`/${name}`).get(path) ?? 'null');

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js',
    'js/app-planner.js', 'js/app-todos-board.js', 'js/app-topic-memory.js', 'js/app-collab.js', 'js/app-chat.js', 'js/app-init.js',
  ]);
  window.AIChatController = AIChatController;
  window.broadcastSync = vi.fn();
  window.renderInspectorPanel = vi.fn();
});

beforeEach(async () => {
  localStorage.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true;
  window.FirebaseSyncService = undefined;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
  held = null;
  folders = new Map([
    ['/old', new Map([[CHAT, chatHistory('chat-old')], [INDEX, JSON.stringify({ topics: [topic('alpha')] })],
      ['raw/topic-memories/alpha.json', JSON.stringify(topic('alpha'))]])],
    ['/new', new Map([[CHAT, chatHistory('chat-new')]])],
    ['/empty', new Map()],
  ]);
  currentPath = '/old';
  currentNote = null;
  rootHandle = null;
  AIChatController._historyLoad = null;
  AIChatController.conversations = [];
  await open('old');
  await AIChatController.loadChatHistoryFromFolder();
  await preloadAllWorkstreamMemories();
});

describe('AI chats after another workspace was opened', () => {
  it('ignores a history that arrives late', async () => {
    const release = holdNextRead(CHAT);
    const late = AIChatController.loadChatHistoryFromFolder();
    await vi.waitFor(() => expect(held).toBeNull());
    await open('new');
    await AIChatController.loadChatHistoryFromFolder();
    release();
    await late;
    expect(chats()).toEqual(['chat-new']);
  });

  it('does not save the old chats into the new workspace before its own are loaded', async () => {
    const release = holdNextRead(CHAT);
    const opened = open('new');
    await vi.waitFor(() => expect(currentPath).toBe('/new'));
    await AIChatController.saveChatHistoryToFolder();
    release();
    await opened;
    expect(file('new', CHAT).conversations.map((entry) => entry.id)).toEqual(['chat-new']);
  });

  it('starts without chats in a workspace that has none', async () => {
    await open('empty');
    await AIChatController.loadChatHistoryFromFolder();
    await AIChatController.saveChatHistoryToFolder();
    expect(chats()).not.toContain('chat-old');
    expect(file('empty', CHAT).conversations.map((entry) => entry.id)).not.toContain('chat-old');
    expect(file('old', CHAT).conversations.map((entry) => entry.id)).toEqual(['chat-old']);
  });

  it('starts without them after a restart as well', async () => {
    AIChatController._historyLoad = null;
    await open('empty');
    await AIChatController.saveChatHistoryToFolder();
    expect(file('empty', CHAT)).toBeNull();
    await AIChatController.loadChatHistoryFromFolder();
    expect(chats()).not.toContain('chat-old');
  });

  it('keeps chats from before they were stored in the folder', async () => {
    localStorage.clear();
    AIChatController._historyLoad = null;
    await open('empty');
    await AIChatController.loadChatHistoryFromFolder();
    expect(chats()).toEqual(['chat-old']);
  });
});

describe('Workstream memory after another workspace was opened', () => {
  it('does not show or save the old memory there', async () => {
    expect(getMajorTopicMemorySync('alpha')).not.toBeNull();
    await open('empty');
    expect(getMajorTopicMemorySync('alpha')).toBeNull();
    expect((await loadTopicMemoriesIndex()).topics).toEqual([]);
    expect(await getMajorTopicMemory('alpha')).toBeNull();
    await saveMajorTopicMemory('beta', { summary: 'new' });
    expect(file('empty', INDEX).topics.map((entry) => entry.key)).toEqual(['beta']);
    expect(file('old', INDEX).topics.map((entry) => entry.key)).toEqual(['alpha']);
  });

  it.each([
    ['index', INDEX, () => loadTopicMemoriesIndex()],
    ['memory', 'raw/topic-memories/alpha.json', () => getMajorTopicMemory('alpha', { forceReload: true })],
  ])('ignores a late %s', async (_name, path, load) => {
    const release = holdNextRead(path);
    const late = load();
    await vi.waitFor(() => expect(held).toBeNull());
    await open('empty');
    await loadTopicMemoriesIndex();
    release();
    await late;
    expect(getMajorTopicMemorySync('alpha')).toBeNull();
    expect(_topicMemoriesIndexCache.topics).toEqual([]);
  });

  it('does not save a late AI summary there', async () => {
    let answer;
    window.LLMService = globalThis.LLMService = { synthesizeWorkstreamMemory: () => new Promise((resolve) => { answer = resolve; }) };
    const synthesis = synthesizeWorkstreamMemoryWithAI('alpha');
    await vi.waitFor(() => expect(answer).toBeTypeOf('function'));
    await open('empty');
    answer({ summary: 'late' });
    expect(await synthesis).toBeNull();
    delete globalThis.LLMService;
    expect([...folders.get('/empty').keys()].filter((path) => path.startsWith('raw/'))).toEqual([]);
  });
});
