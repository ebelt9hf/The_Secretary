import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppUpdater, findUpdate, isNewerVersion, replaceMacAppAfterQuit } from '../../electron/app-update.js';

const content = Buffer.from('the new app');
const digest = `sha256:${createHash('sha256').update(content).digest('hex')}`;
const release = (version, change = {}) => ({
  tag_name: `v${version}`,
  assets: ['arm64-mac.zip', 'win.zip'].map((end) => {
    const name = `Secretary-${version}-${end}`;
    return { name, digest, size: content.length, browser_download_url: `https://github.com/ebelt9hf/The_Secretary/releases/download/v${version}/${name}`, ...change };
  }),
});
const answers = (info, file = content) => vi.fn(async (url) => new Response(url.startsWith('https://api.') ? JSON.stringify(info) : file));
const windows = { currentVersion: '5.0.8', platform: 'win32', arch: 'x64' };

let folder;
beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), 'update-')); });
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

describe('A new version of the desktop app', () => {
  it('is one with a higher number', () => {
    expect(['5.0.9', '5.1.0', '6.0.0', 'v5.0.10'].every((version) => isNewerVersion(version, '5.0.8'))).toBe(true);
    expect(['5.0.8', '5.0.7', '4.9.9', '5.0', 'latest', undefined].some((version) => isNewerVersion(version, '5.0.8'))).toBe(false);
  });

  it('is found with the file for this computer', async () => {
    const fetchFn = answers(release('5.0.9'));
    expect(await findUpdate(windows, fetchFn)).toMatchObject({ version: '5.0.9', name: 'Secretary-5.0.9-win.zip' });
    expect(fetchFn.mock.calls[0][1].credentials).toBe('omit');
    expect(await findUpdate({ ...windows, platform: 'darwin', arch: 'arm64' }, fetchFn)).toMatchObject({ name: 'Secretary-5.0.9-arm64-mac.zip' });
    for (const other of [{ platform: 'darwin' }, { platform: 'linux' }, { currentVersion: '5.0.9' }]) {
      expect(await findUpdate({ ...windows, ...other }, fetchFn)).toBeNull();
    }
  });

  it('must come from this project and be verifiable', async () => {
    for (const change of [{ digest: null }, { digest: 'sha256:1' }, { browser_download_url: 'https://evil.example/Secretary-5.0.9-win.zip' }]) {
      expect(await findUpdate(windows, answers(release('5.0.9', change)))).toBeNull();
    }
    await expect(findUpdate(windows, async () => new Response('', { status: 403 }))).rejects.toThrow('403');
  });
});

describe('Downloading an update', () => {
  const updater = (fetchFn, showFile = vi.fn()) =>
    createAppUpdater({ ...windows, execPath: '/x', downloadsPath: folder, fetchFn, showFile });

  it('saves the published file and shows it where the app cannot replace itself', async () => {
    const showFile = vi.fn();
    const app = updater(answers(release('5.0.9')), showFile);
    expect(await app.check()).toEqual({ version: '5.0.9' });
    const onProgress = vi.fn();
    expect(await app.download(onProgress)).toBe('downloaded');
    const file = path.join(folder, 'Secretary-5.0.9-win.zip');
    expect(fs.readFileSync(file)).toEqual(content);
    expect(showFile).toHaveBeenCalledWith(file);
    expect(onProgress).toHaveBeenLastCalledWith(100);
  });

  it('keeps nothing of a file that was changed', async () => {
    const showFile = vi.fn();
    const app = updater(answers(release('5.0.9'), 'something else'), showFile);
    await app.check();
    await expect(app.download()).rejects.toThrow('not the published file');
    expect(fs.readdirSync(folder)).toEqual([]);
    expect(showFile).not.toHaveBeenCalled();
  });

  it('needs an update that was found before', async () => {
    await expect(updater(answers(release('5.0.8'))).download()).rejects.toThrow('no update');
  });
});

describe('Replacing the app after it has quit', () => {
  const app = () => path.join(folder, 'My Secretary.app');
  const stage = () => path.join(folder, '.secretary-update');
  const finished = (child) => new Promise((resolve) => child.on('exit', resolve));
  beforeEach(() => {
    fs.mkdirSync(app());
    fs.writeFileSync(path.join(app(), 'version'), 'old');
    fs.mkdirSync(path.join(stage(), 'Secretary.app'), { recursive: true });
    fs.writeFileSync(path.join(stage(), 'Secretary.app', 'version'), 'new');
  });

  it('puts the new one in its place and leaves nothing behind', async () => {
    await finished(replaceMacAppAfterQuit({ pid: 99999999, appPath: app(), stagePath: stage(), restart: false }));
    expect(fs.readFileSync(path.join(app(), 'version'), 'utf8')).toBe('new');
    expect(fs.readdirSync(folder)).toEqual(['My Secretary.app']);
  });

  it('waits while the app is still running', async () => {
    const child = replaceMacAppAfterQuit({ pid: process.pid, appPath: app(), stagePath: stage(), restart: false });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(fs.readFileSync(path.join(app(), 'version'), 'utf8')).toBe('old');
    child.kill('SIGKILL');
    await finished(child);
  });
});

it('Only the app’s own pages can start an update', () => {
  const main = fs.readFileSync('electron/main.js', 'utf8');
  for (const channel of ['check-for-update', 'download-update', 'restart-for-update']) {
    expect(main).toMatch(new RegExp(`handle\\('${channel}', (?:async )?\\([^)]*\\) => \\{\\s+if \\(!isAuthorizedSender\\(event\\.sender\\)\\) throw`));
  }
});
