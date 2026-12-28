import fs from 'node:fs';
import path from 'node:path';

const DEV_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

function parseUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** Only the app's own pages may use the desktop functions. Compares the exact origin, never a part of the text. */
export function isAppUrl(url, isDev) {
  const parsed = parseUrl(url);
  if (!parsed) return false;
  if (parsed.protocol === 'app:') return parsed.host === 'secretary';
  return Boolean(isDev) && DEV_ORIGINS.has(parsed.origin);
}

/** Links that the operating system may open in the user's browser, mail or phone app. */
export function isExternalUrl(url) {
  return EXTERNAL_PROTOCOLS.has(parseUrl(url)?.protocol);
}

function realPathOfNearest(target) {
  for (let at = target; ; at = path.dirname(at)) {
    try {
      return fs.realpathSync.native(at);
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
      // A link to something missing would come into being at its destination.
      if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return null;
      if (path.dirname(at) === at) return null;
    }
  }
}

/**
 * Resolves a path inside the workspace folder. Follows links on the way, so that a link in the folder
 * (it can come with a shared or synced workspace) does not lead to files elsewhere on the computer.
 */
export function resolveInsideFolder(folder, relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) throw new Error('Invalid relative path');
  if (path.isAbsolute(relPath) || relPath.includes('\0')) {
    throw new Error('Access denied: absolute paths or null bytes disallowed');
  }
  const contains = (root, target) => target === root || target.startsWith(root + path.sep);
  const target = path.resolve(folder, relPath);
  if (!contains(folder, target)) throw new Error('Access denied outside workspace directory');

  const realFolder = realPathOfNearest(folder);
  const realTarget = realPathOfNearest(target);
  if (!realFolder || !realTarget || !contains(realFolder, realTarget)) {
    // The code tells the window that the file exists, so that it does not take the data for empty.
    throw Object.assign(new Error('Access denied: the path leads outside the workspace directory'), { code: 'EACCES' });
  }
  return target;
}
