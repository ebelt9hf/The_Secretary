import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const PATH = 'planner-proposals.json';
const proposal = (id, more = {}) => ({
  id, title: id, date: '2099-12-02', startTime: '14:00', endTime: '15:00', type: 'work', status: 'pending', ...more
});

let file;
let vaultDoc;
let isFailing;
let sync;
const setFile = (...proposals) => { file = JSON.stringify({ _notice: 'Agents', version: 1, proposals }); };
const inFile = () => JSON.parse(file).proposals;
const appendByAgent = (...proposals) => setFile(...inFile(), ...proposals);
const pending = () => getPlannerProposals().filter((entry) => entry.status === 'pending').map((entry) => entry.id);

beforeAll(() => {
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/storage-migration.js', 'js/app-planner.js',
    'js/app-planner-proposals.js',
  ]);
});

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  globalThis.broadcastSync = window.broadcastSync = vi.fn();
  globalThis.renderPlanner = window.renderPlanner = vi.fn();
  file = null;
  vaultDoc = null;
  isFailing = false;
  const stored = new Map();
  vi.spyOn(VaultIDBStorage, 'getRecord').mockImplementation(async (store, id) => stored.get(id) || null);
  vi.spyOn(VaultIDBStorage, 'putRecord').mockImplementation(async (store, record) => { stored.set(record.id, record); });
  vi.spyOn(VaultIDBStorage, 'deleteRecord').mockImplementation(async (store, id) => { stored.delete(id); });
  vi.spyOn(VaultIDBStorage, 'getAllRecords').mockImplementation(async () => [...stored.values()]);
  rootHandle = { name: 'folder', path: '/folder' };
  window.AppBridge = { fs: {
    hasNativeFS: () => true,
    readFile: async (path) => {
      if (path === PATH && isFailing) throw new Error('EBUSY');
      return path === PATH ? file : null;
    },
    writeFile: async (path, content) => { if (path === PATH) file = content; return true; },
    fileExists: async (path) => path === PATH && file !== null,
    listFiles: async () => [],
    deleteFile: async () => true,
  } };
  sync = window.FirebaseSyncService = {
    state: { engine: 'filesystem', isUnlocked: true },
    getDoc: async (kind, id) => (id === 'proposals' ? vaultDoc : null),
    putDoc: async (kind, id, data) => { if (id === 'proposals') vaultDoc = JSON.parse(JSON.stringify(data)); return true; },
  };
  StorageAPI.clearSyncQueue();
  plannerEvents = [];
  setPlannerProposals([]);
});

afterEach(() => {
  StorageAPI.clearSyncQueue();
  delete window.FirebaseSyncService;
  vi.restoreAllMocks();
});

describe.each(['filesystem', 'firebase'])('Proposals with the %s engine', (engine) => {
  beforeEach(() => { sync.state.engine = engine; });

  it('keeps what an agent adds, unknown fields and entries the app cannot use', async () => {
    setFile(proposal('a', { agentField: { x: 1 }, timezone: 'Asia/Tokyo' }), proposal('b'), 'not an entry', { title: 'no id' });
    await loadPlannerProposals();
    appendByAgent(proposal('late', { agentField: 2 }));
    await dismissPlannerProposal('a');
    expect(inFile()).toEqual([
      proposal('a', { agentField: { x: 1 }, timezone: 'Asia/Tokyo', status: 'dismissed' }), proposal('b'),
      'not an entry', { title: 'no id', id: 'prop-date-3' }, proposal('late', { agentField: 2 }),
    ]);
    expect(JSON.parse(file)._notice).toBe('Agents');
    await loadPlannerProposals();
    expect(pending()).toEqual(['b', 'prop-date-3', 'late']);
  });

  it('marks an accepted proposal and does not offer it again', async () => {
    setFile(proposal('a'), proposal('b'));
    await loadPlannerProposals();
    await quickAcceptPlannerProposal('a');
    plannerEvents = [];
    await loadPlannerProposals();
    expect(pending()).toEqual(['b']);
    expect(inFile()[0].status).toBe('accepted');
  });

  it('keeps more proposals than the app shows', async () => {
    setFile(...Array.from({ length: 1005 }, (_, index) => proposal(`p${index}`)));
    await loadPlannerProposals();
    await dismissPlannerProposal('p1004');
    expect(inFile()).toHaveLength(1005);
  });

  it('keeps a discarded draft in the file, but does not show it', async () => {
    setFile(proposal('a'));
    await loadPlannerProposals();
    const draft = proposal('draft-1', { isDraft: true, source: 'Draft' });
    setPlannerProposals([...getPlannerProposals(), draft]);
    await persistPlannerProposals([draft]);
    await loadPlannerProposals();
    expect(pending()).toEqual(['a', 'draft-1']);
    await dismissPlannerProposal('draft-1');
    expect(inFile().map((entry) => entry.status)).toEqual(['pending', 'dismissed']);
    await loadPlannerProposals();
    expect(pending()).toEqual(['a']);
  });

  it('uses the times of a draft made from a proposal', async () => {
    setFile(proposal('a', { startDateTime: '2099-12-02T14:00:00Z', timezone: 'Asia/Tokyo', agentField: 1 }));
    await loadPlannerProposals();
    await persistPlannerProposals([proposal('a', { isDraft: true, source: 'Draft', startTime: '08:00', endTime: '08:30' })]);
    await loadPlannerProposals();
    expect(getPlannerProposals()[0]).toMatchObject({ startTime: '08:00', endTime: '08:30', status: 'pending' });
    expect(inFile()[0].agentField).toBe(1);
  });

  it.each(['half-written', 'empty', 'unreadable'])('does not replace a file that is %s for a moment', async (problem) => {
    setFile(proposal('a'), proposal('b'));
    await loadPlannerProposals();
    const before = file;
    if (problem === 'half-written') file = before.slice(0, 80);
    if (problem === 'empty') file = '';
    if (problem === 'unreadable') isFailing = true;
    const broken = file;
    await dismissPlannerProposal('a');
    await loadPlannerProposals();
    expect(file).toBe(broken);
    expect(pending()).not.toContain('a');

    file = before;
    isFailing = false;
    appendByAgent(proposal('late'));
    await loadPlannerProposals();
    expect(pending()).toEqual(['b', 'late']);
    await dismissPlannerProposal('b');
    expect(inFile().map((entry) => entry.status)).toEqual(['dismissed', 'dismissed', 'pending']);
  });

  it('adds calendar events to what is in the file', async () => {
    setFile(proposal('a'));
    const add = window.CalendarSyncService._mergeIntoProposals([proposal('webcal-1')]);
    await Promise.all([add, StorageAPI.writePlannerProposals({ proposals: [proposal('a', { status: 'dismissed' })] })]);
    expect(inFile().map((entry) => [entry.id, entry.status])).toEqual([['a', 'dismissed'], ['webcal-1', 'pending']]);
  });
});

describe('A change made while the file cannot be read', () => {
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    setFile(proposal('a'), proposal('b'));
    await loadPlannerProposals();
    file = '{ "proposals": [ half written';
    await dismissPlannerProposal('a');
  });

  afterEach(() => vi.useRealTimers());

  it('is written once the file is readable again, however long that takes', async () => {
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(file).toBe('{ "proposals": [ half written');
    setFile(proposal('a'), proposal('b'), proposal('late'));
    await vi.advanceTimersByTimeAsync(40 * 1000);
    expect(inFile().map((entry) => [entry.id, entry.status])).toEqual([['a', 'dismissed'], ['b', 'pending'], ['late', 'pending']]);
  });

  it('is not written into the next workspace, but still when its own is open again', async () => {
    rootHandle = { name: 'other', path: '/other' };
    setFile(proposal('of-other'));
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(inFile()).toEqual([proposal('of-other')]);

    rootHandle = { name: 'folder', path: '/folder' };
    setFile(proposal('a'), proposal('b'));
    await loadPlannerProposals();
    expect(pending()).toEqual(['b']);
  });

  it('is still known after a restart', async () => {
    StorageAPI.clearSyncQueue();
    setPlannerProposals([]);
    setFile(proposal('a'), proposal('b'));
    await loadPlannerProposals();
    expect(pending()).toEqual(['b']);
    await dismissPlannerProposal('b');
    expect(inFile().map((entry) => entry.status)).toEqual(['dismissed', 'dismissed']);
  });
});

describe('Proposals while the vault is in use', () => {
  beforeEach(() => { sync.state.engine = 'firebase'; });

  it('sends what an agent adds to the file to the vault, once', async () => {
    setFile(proposal('a'));
    vaultDoc = { version: 1, proposals: [proposal('in-vault'), proposal('a', { title: 'Edited elsewhere' })] };
    const putDoc = vi.spyOn(sync, 'putDoc');
    await loadPlannerProposals();
    await StorageAPI._proposalsQueue;
    expect(putDoc).not.toHaveBeenCalled();

    appendByAgent(proposal('late'));
    await loadPlannerProposals();
    await vi.waitFor(() => expect(vaultDoc.proposals.map((entry) => entry.id).sort()).toEqual(['a', 'in-vault', 'late']));
    await loadPlannerProposals();
    await StorageAPI._proposalsQueue;
    expect(putDoc).toHaveBeenCalledOnce();
  });

  it('shows those of the file and of the vault, and keeps both', async () => {
    setFile(proposal('shared'), proposal('in-file'));
    vaultDoc = { version: 1, proposals: [proposal('shared', { status: 'dismissed' }), proposal('in-vault')] };
    await loadPlannerProposals();
    expect(pending()).toEqual(['in-file', 'in-vault']);
    await dismissPlannerProposal('in-vault');
    const expected = [['shared', 'dismissed'], ['in-file', 'pending'], ['in-vault', 'dismissed']];
    expect(inFile().map((entry) => [entry.id, entry.status])).toEqual(expected);
    expect(vaultDoc.proposals.map((entry) => [entry.id, entry.status])).toEqual(expected);
  });

  it('sends what was dismissed while the vault was locked, without replacing the vault list', async () => {
    setFile(proposal('a'));
    vaultDoc = { version: 1, proposals: [proposal('a'), proposal('other-device')] };
    sync.state.isUnlocked = false;
    await loadPlannerProposals();
    await dismissPlannerProposal('a');
    sync.state.isUnlocked = true;
    await StorageAPI.sendLockedEdits();
    expect(vaultDoc.proposals.map((entry) => [entry.id, entry.status])).toEqual([['a', 'dismissed'], ['other-device', 'pending']]);
  });

  it('writes those of the vault into the file when going back to the folder', async () => {
    setFile(proposal('in-file'));
    vaultDoc = { version: 1, proposals: [proposal('in-vault')] };
    sync.exportToFilesystem = async () => ({ manifest: [], notes: [] });
    await StorageMigration.revertToFilesystem();
    expect(inFile().map((entry) => entry.id)).toEqual(['in-file', 'in-vault']);
  });
});
