import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const REPOSITORY = 'ebelt9hf/The_Secretary';
const DOWNLOADS = `https://github.com/${REPOSITORY}/releases/download/`;
const MAX_BYTES = 600 * 1024 * 1024;
const run = promisify(execFile);

const numbers = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(version))?.slice(1).map(Number);

export function isNewerVersion(version, current) {
  const [a, b] = [numbers(version), numbers(current)];
  if (!a || !b) return false;
  const at = a.findIndex((part, i) => part !== b[i]);
  return at >= 0 && a[at] > b[at];
}

function fileNameFor(version, platform, arch) {
  if (platform === 'darwin' && arch === 'arm64') return `Secretary-${version}-arm64-mac.zip`;
  if (platform === 'win32') return `Secretary-${version}-win.zip`;
  return null;
}

/** The newer release for this computer, or null. Throws if GitHub cannot be asked. */
export async function findUpdate({ currentVersion, platform, arch }, fetchFn) {
  const response = await fetchFn(`https://api.github.com/repos/${REPOSITORY}/releases/latest`, {
    credentials: 'omit',
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const release = await response.json();
  const version = numbers(release.tag_name)?.join('.');
  if (!version || !isNewerVersion(version, currentVersion)) return null;
  const name = fileNameFor(version, platform, arch);
  const asset = release.assets?.find((file) => file.name === name);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest || '')?.[1];
  if (!sha256 || asset.browser_download_url !== `${DOWNLOADS}${release.tag_name}/${name}`) return null;
  return { version, name, sha256, url: asset.browser_download_url, size: asset.size };
}

/** Saves the file of an update. It is deleted again if it is not exactly the published one. */
export async function downloadUpdate(update, filePath, fetchFn, onProgress = () => {}) {
  const response = await fetchFn(update.url, { credentials: 'omit' });
  if (!response.ok || !response.body) throw new Error(`The download answered ${response.status}`);
  const file = await fs.promises.open(filePath, 'w');
  const hash = createHash('sha256');
  let size = 0;
  let percent = 0;
  try {
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) throw new Error('The update is too large');
      hash.update(chunk);
      await file.write(chunk);
      const now = Math.min(100, Math.floor((size / update.size) * 100));
      if (now > percent) onProgress(percent = now);
    }
    if (hash.digest('hex') !== update.sha256) throw new Error('The download is not the published file');
  } catch (error) {
    await file.close();
    await fs.promises.rm(filePath, { force: true });
    throw error;
  }
  await file.close();
}

/** The .app folder that is running, if it can be replaced: not from a disk image or a folder of another user. */
export function replaceableMacApp(execPath) {
  const appPath = path.resolve(execPath, '../../..');
  if (!appPath.endsWith('.app') || appPath.includes('/AppTranslocation/')) return null;
  try {
    fs.accessSync(path.dirname(appPath), fs.constants.W_OK);
    fs.accessSync(appPath, fs.constants.W_OK);
    return appPath;
  } catch {
    return null;
  }
}

/** Unpacks the new app next to the running one, so that it only has to be renamed when the app quits. */
export async function unpackMacUpdate(zipPath, stagePath, version) {
  await run('/usr/bin/ditto', ['-x', '-k', zipPath, stagePath]);
  await fs.promises.rm(zipPath, { force: true });
  const newApp = path.join(stagePath, 'Secretary.app');
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', newApp]); // complete and unchanged
  const read = async (key) => (await run('/usr/bin/plutil', ['-extract', key, 'raw', path.join(newApp, 'Contents/Info.plist')])).stdout.trim();
  if (await read('CFBundleIdentifier') !== 'com.secretary.app' || await read('CFBundleShortVersionString') !== version) {
    throw new Error('The download contains another app');
  }
  return newApp;
}

// Runs after the app has quit. If the new app cannot take the place of the old one, the old one returns.
const REPLACE_SCRIPT = `
pid=$1; app=$2; stage=$3; restart=$4; page=$5; shift 5
tries=0
while kill -0 "$pid" 2>/dev/null; do
  tries=$((tries + 1)); [ "$tries" -gt 300 ] && exit 1
  sleep 0.2
done
if mv "$app" "$stage/old.app"; then
  mv "$stage/Secretary.app" "$app" || { mv "$stage/old.app" "$app"; open "$page"; }
else
  open "$page"
fi
[ -d "$app" ] && rm -rf "$stage"
[ "$restart" = yes ] && open -n "$app" --args "$@"
exit 0
`;

export function replaceMacAppAfterQuit({ pid, appPath, stagePath, restart, args = [] }) {
  const page = `https://github.com/${REPOSITORY}/releases/latest`;
  const child = spawn('/bin/sh', ['-c', REPLACE_SCRIPT, 'update', String(pid), appPath, stagePath, restart ? 'yes' : 'no', page, ...args], {
    cwd: '/', detached: true, stdio: 'ignore',
  });
  child.unref();
  return child;
}

/** One update at a time, from asking GitHub to replacing the app when it quits. */
export function createAppUpdater({ currentVersion, platform, arch, execPath, downloadsPath, fetchFn, showFile }) {
  let update = null;
  let ready = null; // { appPath, stagePath }
  let running = null;
  let restart = false;

  const prepare = async (onProgress) => {
    const appPath = platform === 'darwin' ? replaceableMacApp(execPath) : null;
    if (!appPath) {
      const filePath = path.join(downloadsPath, update.name);
      await downloadUpdate(update, filePath, fetchFn, onProgress);
      showFile(filePath);
      return 'downloaded';
    }
    const stagePath = path.join(path.dirname(appPath), '.secretary-update');
    await fs.promises.rm(stagePath, { recursive: true, force: true });
    await fs.promises.mkdir(stagePath);
    try {
      const zipPath = path.join(stagePath, update.name);
      await downloadUpdate(update, zipPath, fetchFn, onProgress);
      await unpackMacUpdate(zipPath, stagePath, update.version);
    } catch (error) {
      await fs.promises.rm(stagePath, { recursive: true, force: true });
      throw error;
    }
    ready = { appPath, stagePath };
    return 'ready';
  };

  return {
    async check() {
      if (!ready && !running) update = await findUpdate({ currentVersion, platform, arch }, fetchFn);
      return update && { version: update.version };
    },
    /** Resolves to 'ready' if the app is replaced when it quits, or to 'downloaded' if the user has to do it. */
    async download(onProgress) {
      if (!update) throw new Error('There is no update');
      if (ready) return 'ready';
      running ??= prepare(onProgress).finally(() => { running = null; });
      return running;
    },
    setRestart(value) {
      restart = Boolean(value);
    },
    installOnQuit(pid, args) {
      if (!ready) return;
      replaceMacAppAfterQuit({ pid, ...ready, restart, args });
      ready = null;
    },
  };
}
