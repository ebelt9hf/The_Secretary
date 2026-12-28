import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { app, BrowserWindow, shell, Menu, protocol, net, ipcMain, dialog, globalShortcut, nativeTheme, screen, session, systemPreferences, safeStorage } from 'electron';
import { createSecurePassphraseStore, createSecureSecretsStore } from './secure-passphrase.js';
import {
  APP_ID,
  resolveAppIconPath,
  configureAppUserModelId,
  applyWindowAppDetails,
  getTitleBarOverlayOptions as getTitleBarOverlayOptionsUtil,
  getWindowFrameOptions as getWindowFrameOptionsUtil,
  formatSystemAccentColor,
  applyWindowProgressBar,
  configureWindowsJumpList,
  parseCommandLineAction
} from './window-utils.js';
import { isAppUrl, isExternalUrl, resolveInsideFolder } from './access-rules.js';
import { createAppUpdater } from './app-update.js';
import { downloadCalendar } from './remote-calendar.js';
import { downloadImage } from './remote-image.js';
import { createWorkspaceAccess, saveAndCloseWindows, saveBeforeClosing } from './workspace-windows.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged || process.env.NODE_ENV === 'development';
const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const isLinux = process.platform === 'linux';

// Configure explicit process-level AppUserModelID on Windows immediately for taskbar pinning & window grouping
configureAppUserModelId(app, process.platform);

// Configure Windows Taskbar Jump List with quick actions
configureWindowsJumpList(app, process.platform, process.execPath);

const appIconPath = resolveAppIconPath(process.platform, __dirname);

let currentWorkspacePath = '';
const appDataConfigPath = path.join(app.getPath('userData'), 'secretary-workspace.json');
try {
  if (fs.existsSync(appDataConfigPath)) {
    const cfg = JSON.parse(fs.readFileSync(appDataConfigPath, 'utf8'));
    if (cfg && cfg.workspacePath && fs.existsSync(cfg.workspacePath)) {
      currentWorkspacePath = cfg.workspacePath;
    }
  }
} catch (e) {}

function saveWorkspacePathConfig(wsPath) {
  currentWorkspacePath = wsPath;
  try {
    fs.writeFileSync(appDataConfigPath, JSON.stringify({ workspacePath: wsPath }, null, 2), 'utf8');
  } catch (e) {}
}

const workspaceAccess = createWorkspaceAccess();
// Folders that the user picked in the system's dialog, and the one from the last start. The page can only open these.
const approvedWorkspacePaths = new Set();
if (currentWorkspacePath) {
  try { approvedWorkspacePaths.add(path.resolve(currentWorkspacePath)); } catch (e) {}
}

function isSafeWorkspaceDirectory(folderPath) {
  if (!folderPath || typeof folderPath !== 'string') return false;
  try {
    const resolved = path.resolve(folderPath);
    if (!fs.existsSync(resolved)) return false;
    const stat = fs.statSync(resolved);
    if (!stat.isDirectory()) return false;

    // Disallow filesystem root
    const parsed = path.parse(resolved);
    if (resolved === parsed.root) return false;

    // Disallow critical system directories on Unix / Windows
    const lower = resolved.toLowerCase();
    const systemDirs = [
      '/bin', '/sbin', '/usr', '/etc', '/var', '/dev', '/proc', '/sys', '/system', '/library',
      'c:\\windows', 'c:\\program files', 'c:\\program files (x86)', 'c:\\system32'
    ];
    if (systemDirs.some(sys => lower === sys || lower.startsWith(sys + path.sep))) {
      return false;
    }

    // Disallow raw user home folder directly (must be a subfolder)
    try {
      const homePath = app.getPath('home');
      if (homePath && resolved === path.resolve(homePath)) {
        return false;
      }
    } catch (e) {}

    return true;
  } catch (e) {
    return false;
  }
}

function isApprovedWorkspace(folderPath) {
  return isSafeWorkspaceDirectory(folderPath) && approvedWorkspacePaths.has(path.resolve(folderPath));
}

function isAuthorizedSender(sender) {
  if (!sender) return false;
  try {
    return isAppUrl(sender.getURL(), isDev);
  } catch (e) {
    return false;
  }
}

let lastKnownTheme = '';

function getWindowBackgroundColor() {
  try {
    if (lastKnownTheme === 'light') return '#f8fafc';
    if (lastKnownTheme === 'dark') return '#0f172a';
    if (currentWorkspacePath) {
      const settingsPath = path.join(currentWorkspacePath, 'secretary-settings.json');
      if (fs.existsSync(settingsPath)) {
        const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
        const t = s?.ui?.theme || s?.theme;
        if (t === 'light') return '#f8fafc';
        if (t === 'dark') return '#0f172a';
      }
    }
  } catch (e) {}
  return nativeTheme.shouldUseDarkColors ? '#0f172a' : '#f8fafc';
}

function getTitleBarOverlayOptions() {
  const isDark = lastKnownTheme === 'dark' || (lastKnownTheme !== 'light' && nativeTheme.shouldUseDarkColors);
  return getTitleBarOverlayOptionsUtil(isDark);
}

function getWindowFrameOptions() {
  const isDark = lastKnownTheme === 'dark' || (lastKnownTheme !== 'light' && nativeTheme.shouldUseDarkColors);
  return getWindowFrameOptionsUtil(process.platform, isDark);
}

// Process exception handlers to prevent main process crashes
process.on('uncaughtException', (err) => {
  console.error('[Secretary Main] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Secretary Main] Unhandled Rejection:', reason);
});

// Enforce single instance lock
const gotTheLock = app.requestSingleInstanceLock();
let mainWindow = null;

// Track application quit state and active windows
let isQuitting = false;
let isAppCloseConfirmed = false;

// Store active note windows by noteId or path to enforce single window instance per note
const openNoteWindows = new Map();

function discardNoteWindowPool() {
  for (const poolWin of [...noteWindowPool, prewarmingNoteWindow]) {
    if (poolWin && !poolWin.isDestroyed()) {
      try { poolWin.destroy(); } catch (e) {}
    }
  }
  noteWindowPool = [];
}

function closeAllAuxiliaryWindows() {
  discardNoteWindowPool();

  for (const [k, noteWin] of openNoteWindows.entries()) {
    if (noteWin && !noteWin.isDestroyed()) {
      try { noteWin.destroy(); } catch (e) {}
    }
  }
  openNoteWindows.clear();

  if (openChatWindowInstance && !openChatWindowInstance.isDestroyed()) {
    try { openChatWindowInstance.destroy(); } catch (e) {}
    openChatWindowInstance = null;
  }

  if (openFocusPipInstance && !openFocusPipInstance.isDestroyed()) {
    try { openFocusPipInstance.destroy(); } catch (e) {}
    openFocusPipInstance = null;
  }

  const allWins = BrowserWindow.getAllWindows();
  for (const win of allWins) {
    if (win && !win.isDestroyed() && win !== mainWindow && !win._isClosingAux) {
      win._isClosingAux = true;
      try { win.destroy(); } catch (e) {}
    }
  }
}

function getOpenNotesList() {
  const openKeys = new Set();
  for (const [k, v] of openNoteWindows.entries()) {
    if (v && !v.isDestroyed() && v !== mainWindow) {
      if (k) openKeys.add(k);
    } else {
      openNoteWindows.delete(k);
    }
  }
  return Array.from(openKeys);
}

function broadcastOpenNotesChanged() {
  const list = getOpenNotesList();
  const allWins = BrowserWindow.getAllWindows();
  for (const win of allWins) {
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('open-notes-changed', list);
      } catch (e) {}
    }
  }
}

function trackNoteWindow(win, noteId, normPath) {
  if (!win || win.isDestroyed() || win === mainWindow) return;
  const targetNoteId = noteId && typeof noteId === 'string' ? noteId.replace(/\\/g, '/').trim() : '';
  const targetPath = normPath && typeof normPath === 'string' ? normalizeNotePath(normPath) : '';

  // Clean up any stale mappings pointing to this window or matching the target keys
  for (const [k, v] of openNoteWindows.entries()) {
    if (!v || v.isDestroyed() || v === win || (targetNoteId && k === targetNoteId) || (targetPath && k === targetPath)) {
      openNoteWindows.delete(k);
    }
  }
  if (targetNoteId) {
    openNoteWindows.set(targetNoteId, win);
  }
  if (targetPath) {
    openNoteWindows.set(targetPath, win);
  }
  broadcastOpenNotesChanged();
}

function untrackNoteWindow(win) {
  let changed = false;
  for (const [k, v] of openNoteWindows.entries()) {
    if (!v || v.isDestroyed() || v === win) {
      openNoteWindows.delete(k);
      changed = true;
    }
  }
  if (changed) {
    broadcastOpenNotesChanged();
  }
}

ipcMain.handle('get-open-note-windows', (event) => {
  if (!isAuthorizedSender(event.sender)) return null;
  return getOpenNotesList();
});

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    // Route command-line action (e.g. from Windows Jump List)
    const action = parseCommandLineAction(commandLine);
    if (action && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-action', action);
    }

    // Route file argument to dedicated note window if passed via CLI
    if (Array.isArray(commandLine)) {
      const fileArg = commandLine.find(arg => arg && typeof arg === 'string' && (arg.endsWith('.html') || arg.endsWith('.md')));
      if (fileArg && fs.existsSync(fileArg)) {
        const rel = path.relative(currentWorkspacePath || path.dirname(fileArg), fileArg);
        const norm = normalizeNotePath(rel);
        if (norm) {
          openNoteWindowInstance({ path: norm, sourceWin: mainWindow });
        }
      }
    }
  });

  // macOS open-file event (e.g. file dropped on dock or opened from Finder)
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (filePath && fs.existsSync(filePath)) {
      const rel = path.relative(currentWorkspacePath || path.dirname(filePath), filePath);
      const norm = normalizeNotePath(rel);
      if (norm) {
        openNoteWindowInstance({ path: norm, sourceWin: mainWindow });
      }
    }
  });
}

function normalizeNotePath(p) {
  if (!p) return '';
  return String(p).replace(/\\/g, '/').replace(/^\/+/, '').trim();
}

// Workspace & Storage IPC Handlers
ipcMain.handle('select-folder', async (event) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(win, {
    title: 'Select Secretary Workspace Folder',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return null;
  }
  const folderPath = path.resolve(result.filePaths[0]);
  if (!isSafeWorkspaceDirectory(folderPath)) {
    throw new Error('Selected path is not a permitted workspace directory');
  }
  // The window switches with 'set-workspace-path' once its saves to the current folder are done.
  approvedWorkspacePaths.add(folderPath);
  return { path: folderPath, name: path.basename(folderPath) };
});

ipcMain.handle('get-workspace-path', async (event) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  if (currentWorkspacePath && fs.existsSync(currentWorkspacePath)) {
    return { path: currentWorkspacePath, name: path.basename(currentWorkspacePath) };
  }
  return null;
});

// Without a path, the window has opened a workspace that has no folder. `isTemporary` keeps the
// folder for the next start. `isReopened` says that the main window opens a workspace again, which
// can be another one in the same folder.
ipcMain.handle('set-workspace-path', async (event, folderPath, { isTemporary = false, isReopened = false } = {}) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  if (folderPath && !isApprovedWorkspace(folderPath)) return null;
  const resolved = folderPath ? path.resolve(folderPath) : '';
  const isMainWindow = BrowserWindow.fromWebContents(event.sender) === mainWindow;
  if (resolved !== currentWorkspacePath || (isMainWindow && isReopened)) {
    if (!isMainWindow) return null; // it would move all windows to another workspace
    discardNoteWindowPool();
    workspaceAccess.startNext(event.sender);
    if (isTemporary) currentWorkspacePath = resolved;
    else saveWorkspacePathConfig(resolved);
    isChangingWorkspace = false;
    setTimeout(prewarmNoteWindow, 800);
  }
  workspaceAccess.join(event.sender);
  return { path: resolved, name: path.basename(resolved) };
});

/** Resolves to the windows that could not save. They stay open. */
function saveAndCloseOtherWindows() {
  discardNoteWindowPool();
  const others = BrowserWindow.getAllWindows().filter(win => !win.isDestroyed() && win !== mainWindow);
  return saveAndCloseWindows(others, 20000, { sendToCloud: true });
}

function bringToFront(win) {
  if (win.isMinimized()) win.restore();
  win.show();
}

/**
 * The main window calls this before it changes or leaves its workspace. Resolves to false if a
 * window has changes that it cannot save; that window stays open. The change can still be
 * cancelled afterwards: windows lose access to the workspace only when the next one opens.
 */
ipcMain.handle('close-other-windows', async (event) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  if (BrowserWindow.fromWebContents(event.sender) !== mainWindow) return true;
  isChangingWorkspace = true;
  const [unsavedWin] = await saveAndCloseOtherWindows();
  if (unsavedWin) {
    isChangingWorkspace = false;
    bringToFront(unsavedWin);
    return false;
  }
  return true;
});

function resolveWorkspaceFilePath(relPath, sender) {
  workspaceAccess.assertCurrent(sender);
  if (!currentWorkspacePath) throw new Error('No workspace directory active');
  return resolveInsideFolder(currentWorkspacePath, relPath);
}

ipcMain.handle('fs-read-file', async (event, relPath) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  try {
    const target = resolveWorkspaceFilePath(relPath, event.sender);
    return await fs.promises.readFile(target, 'utf8');
  } catch (e) {
    if (!e.code || e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    // The file exists. The window must know, or it would treat the data as empty and save over it.
    console.warn('fs-read-file error for:', relPath, e.message);
    throw e;
  }
});

ipcMain.handle('fs-read-asset', async (event, relPath) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  try {
    let target = resolveWorkspaceFilePath(relPath, event.sender);
    let exists = false;
    try {
      await fs.promises.access(target, fs.constants.F_OK);
      exists = true;
    } catch {
      exists = false;
    }

    if (!exists) {
      const fileName = path.basename(relPath);
      const cleanRel = String(relPath).replace(/^[./\\]+/, '').replace(/^notes\//, '');
      const candidates = [
        resolveWorkspaceFilePath(`notes/_assets/${fileName}`, event.sender),
        resolveWorkspaceFilePath(`_assets/${fileName}`, event.sender),
        resolveWorkspaceFilePath(`_migrated_to_cloud_backup/notes/_assets/${fileName}`, event.sender),
        resolveWorkspaceFilePath(`_migrated_to_cloud_backup/_assets/${fileName}`, event.sender),
        resolveWorkspaceFilePath(`_migrated_to_cloud_backup/notes/${cleanRel}`, event.sender),
        resolveWorkspaceFilePath(`_migrated_to_cloud_backup/${relPath}`, event.sender),
        resolveWorkspaceFilePath(`_migrated_to_cloud_backup/${cleanRel}`, event.sender)
      ];
      for (const cand of candidates) {
        try {
          await fs.promises.access(cand, fs.constants.F_OK);
          target = cand;
          exists = true;
          break;
        } catch {}
      }
      if (!exists) return null;
    }
    const ext = path.extname(target).toLowerCase().replace('.', '');
    const mimeMap = {
      svg: 'image/svg+xml',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      avif: 'image/avif',
      ico: 'image/x-icon',
      bmp: 'image/bmp'
    };
    const mime = mimeMap[ext] || 'image/png';
    const buf = await fs.promises.readFile(target);
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch (e) {
    console.error('fs-read-asset failed:', relPath, e);
    return null;
  }
});

ipcMain.handle('download-image', async (event, url) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  return downloadImage(url, (address, options) => net.fetch(address, options));
});

ipcMain.handle('download-calendar', async (event, url) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  return downloadCalendar(url, (address, options) => net.fetch(address, options));
});

ipcMain.handle('fs-write-file', async (event, relPath, content) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  const target = resolveWorkspaceFilePath(relPath, event.sender);
  const targetDir = path.dirname(target);
  await fs.promises.mkdir(targetDir, { recursive: true });

  const isDataImg = typeof content === 'string' && content.startsWith('data:image/');
  let bufferToWrite = null;
  if (isDataImg) {
    const commaIdx = content.indexOf(',');
    const header = commaIdx >= 0 ? content.slice(0, commaIdx) : '';
    const body = commaIdx >= 0 ? content.slice(commaIdx + 1) : '';
    if (header.includes(';base64')) {
      bufferToWrite = Buffer.from(body.replace(/\s+/g, ''), 'base64');
    } else {
      try {
        bufferToWrite = Buffer.from(decodeURIComponent(body), 'utf8');
      } catch (e) {
        bufferToWrite = Buffer.from(body, 'utf8');
      }
    }
  }

  // Use atomic temporary file rename to prevent zero-byte or corrupted note files on sudden interruptions
  const tempTarget = path.join(targetDir, `.tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  try {
    if (bufferToWrite) {
      await fs.promises.writeFile(tempTarget, bufferToWrite);
    } else {
      await fs.promises.writeFile(tempTarget, content, 'utf8');
    }
    await fs.promises.rename(tempTarget, target);
    return true;
  } catch (atomicErr) {
    console.error('[fs-write-file] Atomic write/rename failed:', relPath, atomicErr);
    try {
      await fs.promises.unlink(tempTarget);
    } catch (cleanErr) {
      if (cleanErr && cleanErr.code !== 'ENOENT') {
        console.warn('[fs-write-file] Failed to clean up temp file:', tempTarget, cleanErr);
      }
    }
    // Never fall back to direct in-place overwrite when atomic rename fails, as overwriting a locked
    // or troubled target risks zero-byte truncation and corruption. Propagate the error so the
    // storage layer can preserve the work by creating an emergency recovery snapshot in .history/.
    throw atomicErr;
  }
});

ipcMain.handle('fs-delete-file', async (event, relPath) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  try {
    const target = resolveWorkspaceFilePath(relPath, event.sender);
    await fs.promises.unlink(target);
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('fs-delete-file warning:', relPath, e.message);
  }
  return true;
});

ipcMain.handle('fs-file-exists', async (event, relPath) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  try {
    const target = resolveWorkspaceFilePath(relPath, event.sender);
    await fs.promises.access(target, fs.constants.F_OK);
    return true;
  } catch (e) {
    return Boolean(e.code) && e.code !== 'ENOENT' && e.code !== 'ENOTDIR';
  }
});

ipcMain.handle('fs-list-files', async (event, subDir) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  try {
    const target = resolveWorkspaceFilePath(subDir || '', event.sender);
    const entries = await fs.promises.readdir(target, { withFileTypes: true });
    return entries.map(ent => ({
      name: ent.name,
      isDirectory: ent.isDirectory(),
      isFile: ent.isFile()
    }));
  } catch (e) {
    return [];
  }
});

// Run calendar sync shell script in separate background process/thread
ipcMain.handle('get-sync-script-path', async (event, customWorkspace) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  const isWin = process.platform === 'win32';
  const scriptName = isWin ? 'sync_local_calendar.ps1' : 'sync_local_calendar.sh';
  const wsPath = isApprovedWorkspace(customWorkspace)
    ? path.resolve(customWorkspace)
    : currentWorkspacePath;

  if (wsPath) {
    const wsScript = path.join(wsPath, scriptName);
    if (fs.existsSync(wsScript)) {
      return wsScript;
    }
  }

  const appScript = path.resolve(__dirname, '..', 'development', scriptName);
  if (fs.existsSync(appScript)) {
    return appScript;
  }

  return wsPath ? path.join(wsPath, scriptName) : '';
});

ipcMain.handle('run-calendar-sync-script', async (event, customWorkspace) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  const wsPath = isApprovedWorkspace(customWorkspace)
    ? path.resolve(customWorkspace)
    : currentWorkspacePath;
  if (!wsPath) throw new Error('No workspace active');

  const isWin = process.platform === 'win32';
  const scriptPath = isWin
    ? path.resolve(__dirname, '..', 'development', 'sync_local_calendar.ps1')
    : path.resolve(__dirname, '..', 'development', 'sync_local_calendar.sh');
  const cmd = isWin ? 'powershell.exe' : '/bin/bash';
  const args = isWin
    ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, wsPath]
    : [scriptPath, wsPath];

  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: wsPath,
      env: { ...process.env, WORKSPACE_DIR: wsPath }
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      resolve({
        success: code === 0,
        code,
        stdout,
        stderr
      });
    });
    child.on('error', (err) => {
      resolve({
        success: false,
        error: err.message,
        stdout,
        stderr
      });
    });
  });
});

// Window Control IPC Handlers
ipcMain.on('window-minimize', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) win.minimize();
});

ipcMain.on('window-maximize', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed() && !win.isMaximized()) win.maximize();
});

ipcMain.on('window-unmaximize', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed() && win.isMaximized()) win.unmaximize();
});

let lastToggleMaximizeTime = 0;
ipcMain.on('window-toggle-maximize', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const now = Date.now();
  if (now - lastToggleMaximizeTime < 300) return;
  lastToggleMaximizeTime = now;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  }
});

ipcMain.handle('window-is-maximized', (event) => {
  if (!isAuthorizedSender(event.sender)) return null;
  const win = BrowserWindow.fromWebContents(event.sender);
  return win && !win.isDestroyed() ? win.isMaximized() : false;
});

ipcMain.on('window-close', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  if (win === mainWindow) {
    if (!isAppCloseConfirmed) {
      win.webContents.send('main-window-close-request');
      return;
    }
  }
  win.close();
});

ipcMain.on('window-hide', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    win.hide();
  }
});

const appUpdater = createAppUpdater({
  currentVersion: app.getVersion(),
  platform: process.platform,
  arch: process.arch,
  execPath: process.execPath,
  downloadsPath: app.getPath('downloads'),
  fetchFn: (address, options) => net.fetch(address, options),
  showFile: (filePath) => shell.showItemInFolder(filePath),
});

ipcMain.handle('check-for-update', async (event) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  return app.isPackaged ? appUpdater.check() : null;
});

ipcMain.handle('download-update', async (event) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  return appUpdater.download((percent) => {
    if (!event.sender.isDestroyed()) event.sender.send('update-progress', percent);
  });
});

ipcMain.handle('restart-for-update', (event, isWanted) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  appUpdater.setRestart(isWanted);
});

app.on('will-quit', () => appUpdater.installOnQuit(process.pid, process.argv.slice(1).filter((arg) => arg.startsWith('--'))));

ipcMain.on('app-close-confirmed', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  isAppCloseConfirmed = true;
  isQuitting = true;
  closeAllAuxiliaryWindows();
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.destroy();
    } catch (e) {}
    mainWindow = null;
  }
  app.quit();
});

/**
 * The main window calls this before it quits. Resolves to false if a window could not save and the
 * user wants to keep it. The question is a native one, so it also works if that window hangs.
 */
ipcMain.handle('close-other-windows-to-quit', async (event, { message, quitLabel, stayLabel }) => {
  if (!isAuthorizedSender(event.sender)) throw new Error('Unauthorized sender');
  for (const win of await saveAndCloseOtherWindows()) {
    if (win.isDestroyed()) continue;
    bringToFront(win);
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', message, buttons: [stayLabel, quitLabel], defaultId: 0, cancelId: 0, noLink: true
    });
    if (win.isDestroyed()) continue;
    if (response !== 1) return false;
    win.destroy();
  }
  return true;
});

// Secure vault passphrase storage (OS keychain via safeStorage; never plaintext)
const securePassphraseStore = createSecurePassphraseStore({ safeStorage, userDataPath: app.getPath('userData') });
ipcMain.handle('secure-passphrase-available', (event) => isAuthorizedSender(event?.sender) && securePassphraseStore.isAvailable());
ipcMain.handle('secure-passphrase-save', (event, passphrase) => isAuthorizedSender(event?.sender) && securePassphraseStore.save(passphrase));
ipcMain.handle('secure-passphrase-get', (event) => isAuthorizedSender(event?.sender) ? securePassphraseStore.get() : null);
ipcMain.handle('secure-passphrase-clear', (event) => isAuthorizedSender(event?.sender) && securePassphraseStore.clear());

// Secure secrets storage (for AI API keys, local tokens; OS keychain via safeStorage)
const secureSecretsStore = createSecureSecretsStore({ safeStorage, userDataPath: app.getPath('userData') });
ipcMain.handle('secure-secrets-available', (event) => isAuthorizedSender(event?.sender) && secureSecretsStore.isAvailable());
ipcMain.handle('secure-secrets-save', (event, key, val) => isAuthorizedSender(event?.sender) && secureSecretsStore.save(key, val));
ipcMain.handle('secure-secrets-get', (event, key) => isAuthorizedSender(event?.sender) ? secureSecretsStore.get(key) : null);
ipcMain.handle('secure-secrets-clear', (event, key) => isAuthorizedSender(event?.sender) && secureSecretsStore.clear(key));

// Windows System Accent Color IPC & Dynamic Listener
ipcMain.handle('get-system-accent-color', (event) => {
  if (!isAuthorizedSender(event.sender)) return null;
  try {
    if (process.platform === 'win32' && systemPreferences && typeof systemPreferences.getAccentColor === 'function') {
      return formatSystemAccentColor(systemPreferences.getAccentColor());
    }
  } catch (e) {}
  return null;
});

if (process.platform === 'win32' && systemPreferences && typeof systemPreferences.on === 'function') {
  try {
    systemPreferences.on('accent-color-changed', (event, newColor) => {
      const formatted = formatSystemAccentColor(newColor);
      const allWindows = BrowserWindow.getAllWindows();
      for (const win of allWindows) {
        if (win && !win.isDestroyed()) {
          win.webContents.send('system-accent-color-changed', formatted);
        }
      }
    });
  } catch (e) {}
}

// Windows Taskbar Progress Reporting
ipcMain.on('set-progress-bar', (event, { progress, options } = {}) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  applyWindowProgressBar(win, progress, options);
});

// Multi-Window Note Handlers & Pre-warmed Window Pool
let noteWindowPool = [];
let prewarmingNoteWindow = null; // loading, not in the pool yet
let isChangingWorkspace = false; // a window prepared now would open the workspace that is being left

function checkAllWindowsClosed() {
  if (isQuitting) return;
  const nonPoolWindows = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !noteWindowPool.includes(w));
  if (nonPoolWindows.length === 0) {
    for (const poolWin of noteWindowPool) {
      if (poolWin && !poolWin.isDestroyed()) {
        try {
          poolWin.destroy();
        } catch (e) {}
      }
    }
    noteWindowPool = [];
    openNoteWindows.clear();
    if (!isMac) {
      isQuitting = true;
      app.quit();
    }
  }
}

let cascadeOffsetCount = 0;
function getNextNoteWindowBounds(sourceWin) {
  try {
    let display = null;
    if (sourceWin && !sourceWin.isDestroyed()) {
      try {
        const b = sourceWin.getBounds();
        display = screen.getDisplayNearestPoint({
          x: Math.round(b.x + b.width / 2),
          y: Math.round(b.y + b.height / 2)
        });
      } catch (e) {}
    }
    if (!display) {
      display = screen.getPrimaryDisplay();
    }
    const { x: workX, y: workY, width: screenWidth, height: screenHeight } = display.workArea;
    const winWidth = Math.min(1100, Math.max(700, screenWidth - 60));
    const winHeight = Math.min(750, Math.max(500, screenHeight - 60));

    const baseX = workX + Math.max(0, Math.round((screenWidth - winWidth) / 2));
    const baseY = workY + Math.max(0, Math.round((screenHeight - winHeight) / 2));

    const offset = (cascadeOffsetCount % 8) * 26;
    cascadeOffsetCount++;

    const minX = workX;
    const maxX = Math.max(workX, workX + screenWidth - winWidth);
    const minY = workY;
    const maxY = Math.max(workY, workY + screenHeight - winHeight);

    const clampedX = Math.min(Math.max(minX, baseX + offset), maxX);
    const clampedY = Math.min(Math.max(minY, baseY + offset), maxY);

    return {
      x: clampedX,
      y: clampedY,
      width: winWidth,
      height: winHeight
    };
  } catch (e) {
    return { width: 1100, height: 750 };
  }
}

function prewarmNoteWindow() {
  if (isQuitting || prewarmingNoteWindow || isChangingWorkspace) return;
  noteWindowPool = noteWindowPool.filter(w => w && !w.isDestroyed());
  const nonPoolWindows = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !noteWindowPool.includes(w));
  if (nonPoolWindows.length === 0) return;
  if (noteWindowPool.length >= 1) return;

  try {
    const frameOpts = getWindowFrameOptions();
    const preWin = new BrowserWindow({
      width: 1100,
      height: 750,
      minWidth: 700,
      minHeight: 500,
      title: 'Secretary Note',
      icon: appIconPath,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: getWindowBackgroundColor(),
      ...frameOpts,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    prewarmingNoteWindow = preWin;
    setupWindowOpenHandler(preWin);
    applyWindowAppDetails(preWin, process.platform, appIconPath);

    const cleanupAndRetry = () => {
      prewarmingNoteWindow = null;
      noteWindowPool = noteWindowPool.filter(w => w !== preWin && !w.isDestroyed());
      untrackNoteWindow(preWin);
      try { preWin.destroy(); } catch (e) {}
      if (!isQuitting) {
        const remaining = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !noteWindowPool.includes(w));
        if (remaining.length > 0) {
          setTimeout(prewarmNoteWindow, 1000);
        }
      }
    };

    preWin.webContents.on('did-fail-load', cleanupAndRetry);
    preWin.webContents.on('render-process-gone', cleanupAndRetry);
    preWin.on('unresponsive', cleanupAndRetry);

    const baseUrl = isDev
      ? 'http://localhost:5173/note-window.html#preloaded=true'
      : 'app://secretary/note-window.html#preloaded=true';
    preWin.loadURL(baseUrl);

    preWin.once('ready-to-show', () => {
      prewarmingNoteWindow = null;
      if (!preWin.isDestroyed() && !preWin.isVisible()) {
        noteWindowPool.push(preWin);
      }
    });

    preWin.once('closed', () => {
      prewarmingNoteWindow = null;
      noteWindowPool = noteWindowPool.filter(w => w !== preWin && !w.isDestroyed());
      untrackNoteWindow(preWin);
      checkAllWindowsClosed();
    });
  } catch (e) {
    prewarmingNoteWindow = null;
    console.warn('[Secretary Main] Failed to prewarm note window:', e);
  }
}

function attachNoteWinLifecycle(win) {
  if (!win || win.isDestroyed() || win._hasNoteLifecycle) return;
  win._hasNoteLifecycle = true;

  saveBeforeClosing(win, 10000, () => isQuitting);
  win.on('closed', () => {
    untrackNoteWindow(win);
    noteWindowPool = noteWindowPool.filter(w => w !== win && !w.isDestroyed());
    checkAllWindowsClosed();
    if (!isQuitting) {
      setTimeout(prewarmNoteWindow, 300);
    }
  });
  win.webContents.on('render-process-gone', () => {
    untrackNoteWindow(win);
    noteWindowPool = noteWindowPool.filter(w => w !== win && !w.isDestroyed());
  });
  win.on('unresponsive', () => {
    untrackNoteWindow(win);
    noteWindowPool = noteWindowPool.filter(w => w !== win && !w.isDestroyed());
  });
}

function openNoteWindowInstance({ noteId, path: notePath, sourceWin } = {}) {
  isChangingWorkspace = false; // the change was cancelled, as the workspace is still in use
  const normPath = normalizeNotePath(notePath);
  const cleanNoteId = noteId && typeof noteId === 'string' ? noteId.replace(/\\/g, '/').trim() : null;
  const windowKey = cleanNoteId || normPath;
  if (!windowKey) return null;

  // Prune any destroyed windows from openNoteWindows map
  for (const [k, v] of openNoteWindows.entries()) {
    if (!v || v.isDestroyed()) {
      openNoteWindows.delete(k);
    }
  }

  const existingWin = (cleanNoteId && openNoteWindows.get(cleanNoteId)) || (normPath && openNoteWindows.get(normPath)) || openNoteWindows.get(windowKey);
  if (existingWin && !existingWin.isDestroyed()) {
    if (existingWin.isMinimized()) existingWin.restore();
    if (!existingWin.isVisible()) existingWin.show();
    if (isMac) {
      try { app.focus({ steal: true }); } catch (e) {}
    }
    existingWin.focus();

    const dispatchToExisting = () => {
      if (!existingWin.isDestroyed()) {
        existingWin.webContents.send('open-note', { noteId: cleanNoteId, path: normPath });
      }
    };
    if (existingWin.webContents.isLoading()) {
      existingWin.webContents.once('did-finish-load', dispatchToExisting);
    } else {
      dispatchToExisting();
    }
    return existingWin;
  }

  const queryParams = [];
  if (noteId) queryParams.push(`note=${encodeURIComponent(noteId)}`);
  if (normPath) queryParams.push(`path=${encodeURIComponent(normPath)}`);
  const hashQuery = queryParams.join('&') || (noteId ? `note=${encodeURIComponent(noteId)}` : `path=${encodeURIComponent(normPath)}`);
  const targetUrl = isDev
    ? `http://localhost:5173/note-window.html#${hashQuery}`
    : `app://secretary/note-window.html#${hashQuery}`;

  const winBounds = getNextNoteWindowBounds(sourceWin || mainWindow || BrowserWindow.getFocusedWindow());
  noteWindowPool = noteWindowPool.filter(w => w && !w.isDestroyed());
  let noteWin = noteWindowPool.pop();

  if (noteWin && !noteWin.isDestroyed()) {
    try { noteWin.setBounds(winBounds); } catch (e) {}
    attachNoteWinLifecycle(noteWin);
    trackNoteWindow(noteWin, noteId, normPath);

    const dispatchOpen = () => {
      if (!noteWin.isDestroyed()) {
        noteWin.webContents.send('open-note', { noteId, path: normPath });
        // Fallback display timer if renderer did not send note-window-ready within 450ms
        setTimeout(() => {
          if (!noteWin.isDestroyed() && !noteWin.isVisible()) {
            noteWin.show();
            if (isMac) {
              try { app.focus({ steal: true }); } catch (e) {}
            }
            noteWin.focus();
          }
        }, 450);
      }
    };

    if (noteWin.webContents.isLoading()) {
      noteWin.webContents.once('did-finish-load', dispatchOpen);
    } else {
      dispatchOpen();
    }
  } else {
    const frameOpts = getWindowFrameOptions();
    noteWin = new BrowserWindow({
      ...winBounds,
      minWidth: 700,
      minHeight: 500,
      title: 'Secretary Note',
      icon: appIconPath,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: getWindowBackgroundColor(),
      ...frameOpts,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    setupWindowOpenHandler(noteWin);
    applyWindowAppDetails(noteWin, process.platform, appIconPath);
    attachNoteWinLifecycle(noteWin);

    noteWin.loadURL(targetUrl);
    // Fallback reveal in case ready-to-show is delayed
    const showFallbackTimer = setTimeout(() => {
      if (!noteWin.isDestroyed() && !noteWin.isVisible()) {
        noteWin.show();
        if (isMac) {
          try { app.focus({ steal: true }); } catch (e) {}
        }
        noteWin.focus();
      }
    }, 750);
    noteWin.once('ready-to-show', () => {
      setTimeout(() => {
        if (!noteWin.isDestroyed() && !noteWin.isVisible()) {
          noteWin.show();
          if (isMac) {
            try { app.focus({ steal: true }); } catch (e) {}
          }
          noteWin.focus();
        }
      }, 100);
    });
    noteWin.once('closed', () => {
      clearTimeout(showFallbackTimer);
    });
  }

  trackNoteWindow(noteWin, noteId, normPath);

  if (!isQuitting) {
    setTimeout(prewarmNoteWindow, 200);
  }

  return noteWin;
}

ipcMain.on('note-window-ready', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    if (noteWindowPool.includes(win)) return;
    if (!win.isVisible()) {
      win.show();
    }
    if (isMac) {
      try { app.focus({ steal: true }); } catch (e) {}
    }
    win.focus();
  }
});

ipcMain.on('note-window-active-note-changed', (event, { noteId, path: notePath } = {}) => {
  if (!isAuthorizedSender(event.sender)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  const normPath = normalizeNotePath(notePath);
  trackNoteWindow(win, noteId, normPath);
});

ipcMain.on('open-note-window', (event, { noteId, path: notePath } = {}) => {
  if (!isAuthorizedSender(event.sender)) return;
  const senderWin = BrowserWindow.fromWebContents(event.sender);
  openNoteWindowInstance({ noteId, path: notePath, sourceWin: senderWin });
});

ipcMain.on('theme-changed', (event, theme) => {
  if (!isAuthorizedSender(event.sender)) return;
  if (typeof theme === 'string' && (theme === 'light' || theme === 'dark' || theme === 'system')) {
    lastKnownTheme = theme;
    const bg = getWindowBackgroundColor();
    const overlayOpts = getTitleBarOverlayOptions();
    const allWindows = BrowserWindow.getAllWindows();
    for (const win of allWindows) {
      if (win && !win.isDestroyed()) {
        try { win.setBackgroundColor(bg); } catch (e) {}
        if (isWin || isLinux) {
          try { win.setTitleBarOverlay(overlayOpts); } catch (e) {}
        }
      }
    }
  }
});

let openChatWindowInstance = null;
let lastChatWindowBounds = null;

function getChatWindowBounds(sourceWin) {
  try {
    let display = null;
    if (sourceWin && !sourceWin.isDestroyed()) {
      try {
        const b = sourceWin.getBounds();
        display = screen.getDisplayNearestPoint({
          x: Math.round(b.x + b.width / 2),
          y: Math.round(b.y + b.height / 2)
        });
      } catch (e) {}
    }
    if (!display) {
      display = screen.getPrimaryDisplay();
    }
    const { x: workX, y: workY, width: screenWidth, height: screenHeight } = display.workArea;

    // Check if user previously moved/resized the companion window and restore bounded by screen size
    if (lastChatWindowBounds) {
      const winWidth = Math.min(screenWidth, Math.max(720, Math.min(screenWidth, lastChatWindowBounds.width)));
      const winHeight = Math.min(screenHeight, Math.max(480, Math.min(screenHeight, lastChatWindowBounds.height)));
      const minX = workX;
      const maxX = Math.max(workX, workX + screenWidth - winWidth);
      const minY = workY;
      const maxY = Math.max(workY, workY + screenHeight - winHeight);
      const clampedX = Math.min(Math.max(minX, lastChatWindowBounds.x), maxX);
      const clampedY = Math.min(Math.max(minY, lastChatWindowBounds.y), maxY);
      return {
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        width: Math.round(winWidth),
        height: Math.round(winHeight)
      };
    }

    // Default sizing: spacious companion window bounded strictly by the screen work area
    const winWidth = Math.min(screenWidth, Math.max(720, Math.min(1150, screenWidth - 60)));
    const winHeight = Math.min(screenHeight, Math.max(480, Math.min(800, screenHeight - 60)));

    const baseX = workX + Math.max(0, Math.round((screenWidth - winWidth) / 2));
    const baseY = workY + Math.max(0, Math.round((screenHeight - winHeight) / 2));

    return {
      x: Math.round(baseX),
      y: Math.round(baseY),
      width: Math.round(winWidth),
      height: Math.round(winHeight)
    };
  } catch (e) {
    return { width: 1100, height: 750 };
  }
}

function broadcastChatWindowState(isOpen) {
  const allWindows = BrowserWindow.getAllWindows();
  for (const win of allWindows) {
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('chat-window-state-change', isOpen);
      } catch (e) {}
    }
  }
}

function flashChatWindowUpwards(win) {
  if (!win || win.isDestroyed()) return;

  if (win.isMinimized()) {
    win.restore();
  }
  if (!win.isVisible()) {
    win.show();
  }

  if (isMac) {
    try { app.focus({ steal: true }); } catch (e) {}
  }

  try { win.moveTop(); } catch (e) {}

  // Ensure window is brought to foreground above other windows
  try {
    win.setAlwaysOnTop(true);
    win.show();
    win.focus();
    setTimeout(() => {
      if (win && !win.isDestroyed()) {
        try { win.setAlwaysOnTop(false); } catch (e) {}
        try { win.focus(); } catch (e) {}
      }
    }, 150);
  } catch (e) {
    try { win.focus(); } catch (err) {}
  }

  // Flash native frame / taskbar / dock to attract attention
  try {
    win.flashFrame(true);
    setTimeout(() => {
      if (win && !win.isDestroyed()) {
        try { win.flashFrame(false); } catch (e) {}
      }
    }, 2400);
  } catch (e) {}

  // Send visual flash message to renderer
  try {
    win.webContents.send('flash-window-upward');
  } catch (e) {}
}

ipcMain.on('open-chat-window', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  const senderWin = BrowserWindow.fromWebContents(event?.sender);
  if (openChatWindowInstance && !openChatWindowInstance.isDestroyed()) {
    flashChatWindowUpwards(openChatWindowInstance);
    return;
  }

  const targetUrl = isDev
    ? 'http://localhost:5173/secretary-window.html'
    : 'app://secretary/secretary-window.html';

  const frameOpts = getWindowFrameOptions();
  const winBounds = getChatWindowBounds(senderWin);
  openChatWindowInstance = new BrowserWindow({
    ...winBounds,
    minWidth: 720,
    minHeight: 480,
    title: 'Secretary AI Companion',
    icon: appIconPath,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: getWindowBackgroundColor(),
    ...frameOpts,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  setupWindowOpenHandler(openChatWindowInstance);
  applyWindowAppDetails(openChatWindowInstance, process.platform, appIconPath);

  const saveBounds = () => {
    if (openChatWindowInstance && !openChatWindowInstance.isDestroyed() && !openChatWindowInstance.isMinimized() && !openChatWindowInstance.isMaximized()) {
      try {
        lastChatWindowBounds = openChatWindowInstance.getBounds();
      } catch (e) {}
    }
  };
  openChatWindowInstance.on('resize', saveBounds);
  openChatWindowInstance.on('move', saveBounds);

  openChatWindowInstance.webContents.on('did-fail-load', (e, errorCode) => {
    if (errorCode !== -3 && openChatWindowInstance && !openChatWindowInstance.isDestroyed()) {
      const fallbackUrl = isDev
        ? 'http://localhost:5173/app.html#chat-window=true'
        : 'app://secretary/app.html#chat-window=true';
      try { openChatWindowInstance.loadURL(fallbackUrl); } catch (err) {}
    }
  });

  openChatWindowInstance.loadURL(targetUrl);
  openChatWindowInstance.once('ready-to-show', () => {
    if (openChatWindowInstance && !openChatWindowInstance.isDestroyed()) {
      openChatWindowInstance.show();
      if (isMac) {
        try { app.focus({ steal: true }); } catch (e) {}
      }
      openChatWindowInstance.focus();
      broadcastChatWindowState(true);
    }
  });

  openChatWindowInstance.on('closed', () => {
    openChatWindowInstance = null;
    broadcastChatWindowState(false);
    checkAllWindowsClosed();
  });
});

ipcMain.handle('is-chat-window-open', (event) => {
  if (!isAuthorizedSender(event.sender)) return null;
  return !!(openChatWindowInstance && !openChatWindowInstance.isDestroyed());
});

let openFocusPipInstance = null;

ipcMain.on('open-focus-pip-window', (event) => {
  if (!isAuthorizedSender(event.sender)) return;
  if (openFocusPipInstance && !openFocusPipInstance.isDestroyed()) {
    if (openFocusPipInstance.isMinimized()) openFocusPipInstance.restore();
    openFocusPipInstance.focus();
    return;
  }

  const targetUrl = isDev
    ? 'http://localhost:5173/app.html#focus-pip=true'
    : 'app://secretary/app.html#focus-pip=true';

  openFocusPipInstance = new BrowserWindow({
    width: 320,
    height: 150,
    minWidth: 260,
    minHeight: 120,
    title: 'Secretary Focus HUD',
    icon: appIconPath,
    show: false,
    alwaysOnTop: true,
    frame: false,
    resizable: true,
    backgroundColor: getWindowBackgroundColor(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  setupWindowOpenHandler(openFocusPipInstance);
  applyWindowAppDetails(openFocusPipInstance, process.platform, appIconPath);

  openFocusPipInstance.loadURL(targetUrl);
  openFocusPipInstance.once('ready-to-show', () => {
    if (openFocusPipInstance && !openFocusPipInstance.isDestroyed()) {
      openFocusPipInstance.show();
      openFocusPipInstance.focus();
    }
  });

  openFocusPipInstance.on('closed', () => {
    openFocusPipInstance = null;
    checkAllWindowsClosed();
  });
});

ipcMain.handle('show-save-dialog', async (event, options) => {
  if (!isAuthorizedSender(event.sender)) return null;
  try {
    const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow() || mainWindow;
    if (!win || win.isDestroyed()) return { canceled: true, filePath: '' };
    return await dialog.showSaveDialog(win, options || {});
  } catch (err) {
    console.warn('[Secretary Main] show-save-dialog error:', err);
    return { canceled: true, filePath: '' };
  }
});

ipcMain.on('sync-broadcast', (event, msg) => {
  if (!isAuthorizedSender(event.sender)) return;
  const allWindows = BrowserWindow.getAllWindows();
  for (const win of allWindows) {
    if (win.webContents !== event.sender && !win.isDestroyed()) {
      win.webContents.send('sync-message', msg);
    }
  }
});

// Register custom scheme 'app' as secure so Chromium File System Access API works in production
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function createWindow() {
  const frameOptions = getWindowFrameOptions();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 900,
    minHeight: 600,
    title: 'Secretary',
    icon: appIconPath,
    show: false,
    backgroundColor: getWindowBackgroundColor(),
    ...frameOptions,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173/app.html');
  } else {
    mainWindow.loadURL('app://secretary/app.html');
  }

  setupWindowOpenHandler(mainWindow);
  applyWindowAppDetails(mainWindow, process.platform, appIconPath);

  mainWindow.webContents.once('did-finish-load', () => {
    const action = parseCommandLineAction(process.argv);
    if (action && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-action', action);
    }
    if (Array.isArray(process.argv)) {
      const fileArg = process.argv.find(arg => arg && typeof arg === 'string' && (arg.endsWith('.html') || arg.endsWith('.md')));
      if (fileArg && fs.existsSync(fileArg)) {
        const rel = path.relative(currentWorkspacePath || path.dirname(fileArg), fileArg);
        const norm = normalizeNotePath(rel);
        if (norm) {
          openNoteWindowInstance({ path: norm, sourceWin: mainWindow });
        }
      }
    }
  });

  // Custom Application Menu
  const menuTemplate = [
    {
      label: 'Secretary',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { role: 'close' },
        { type: 'separator' },
        { role: 'front' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);

  mainWindow.on('close', (e) => {
    if (isAppCloseConfirmed) {
      closeAllAuxiliaryWindows();
      return;
    }
    e.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('main-window-close-request');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    closeAllAuxiliaryWindows();
    checkAllWindowsClosed();
  });
}

const windowsWithLinkRules = new WeakSet();

function setupWindowOpenHandler(win) {
  if (!win || win.isDestroyed() || windowsWithLinkRules.has(win)) return;
  windowsWithLinkRules.add(win);

  // Other websites open in the user's browser. They must never load in a window of the app, because
  // its windows can reach the user's files.
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url, isDev)) return;
    event.preventDefault();
    if (isExternalUrl(url)) shell.openExternal(url);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    const isBlankPage = url === 'about:blank'; // the image preview
    if (!isBlankPage && !isAppUrl(url, isDev)) {
      if (isExternalUrl(url)) shell.openExternal(url);
      return { action: 'deny' };
    }
    const frameOpts = getWindowFrameOptions();
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 1100,
        height: 750,
        minWidth: 700,
        minHeight: 500,
        title: 'Secretary',
        icon: appIconPath,
        autoHideMenuBar: true,
        backgroundColor: getWindowBackgroundColor(),
        ...frameOpts,
        webPreferences: {
          ...(isBlankPage ? {} : { preload: path.join(__dirname, 'preload.cjs') }),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true
        }
      }
    };
  });
}

app.whenReady().then(() => {
  // Automatically authorize media (microphone) and notifications for local application windows
  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const isInternal = Boolean(webContents) && isAppUrl(webContents.getURL(), isDev);
      const allowed = ['media', 'notifications', 'accessibility-events', 'clipboard-read', 'fullscreen'];
      if (isInternal && allowed.includes(permission)) {
        return callback(true);
      }
      callback(false);
    });

    session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
      const isInternal = Boolean(webContents) && isAppUrl(webContents.getURL(), isDev);
      const allowed = ['media', 'notifications', 'accessibility-events', 'clipboard-read', 'fullscreen'];
      return isInternal && allowed.includes(permission);
    });
  }

  // Update background colors of pooled pre-warmed windows when theme changes
  nativeTheme.on('updated', () => {
    const bg = getWindowBackgroundColor();
    const overlayOpts = getTitleBarOverlayOptions();
    const allWindows = BrowserWindow.getAllWindows();
    for (const win of allWindows) {
      if (!win.isDestroyed()) {
        try { win.setBackgroundColor(bg); } catch (e) {}
        if (isWin || isLinux) {
          try { win.setTitleBarOverlay(overlayOpts); } catch (e) {}
        }
      }
    }
  });

  // Secure protocol handler for app://secretary/... serving dist assets
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let relativePath = url.pathname.replace(/^\/+/, '');
    if (!relativePath) {
      relativePath = 'app.html';
    }
    const distDir = path.resolve(__dirname, '../dist');
    const finalPath = path.resolve(distDir, relativePath);

    // Verify target path remains inside dist directory to prevent traversal
    if (!finalPath.startsWith(distDir + path.sep) && finalPath !== distDir) {
      return new Response('Access Denied', { status: 403 });
    }
    return net.fetch(pathToFileURL(finalPath).toString());
  });

  app.on('browser-window-created', (event, win) => {
    applyWindowAppDetails(win, process.platform, appIconPath);
    setupWindowOpenHandler(win);
    win.on('enter-full-screen', () => {
      win.webContents.send('fullscreen-change', true);
    });
    win.on('leave-full-screen', () => {
      win.webContents.send('fullscreen-change', false);
    });
    win.on('maximize', () => {
      win.webContents.send('window-maximized-change', true);
    });
    win.on('unmaximize', () => {
      win.webContents.send('window-maximized-change', false);
    });
  });

  createWindow();
  setTimeout(prewarmNoteWindow, 800);

  try {
    const omniShortcut = isMac ? 'Command+Shift+Space' : 'Control+Shift+Space';
    globalShortcut.register(omniShortcut, () => {
      const activeWindows = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && w.isVisible());
      const targetWin = BrowserWindow.getFocusedWindow() || (activeWindows.length > 0 ? activeWindows[0] : mainWindow);
      if (targetWin && !targetWin.isDestroyed()) {
        if (targetWin.isMinimized()) targetWin.restore();
        targetWin.show();
        targetWin.focus();
        setTimeout(() => {
          if (targetWin && !targetWin.isDestroyed()) {
            targetWin.webContents.send('trigger-omnibar');
          }
        }, 40);
      }
    });
  } catch (e) {
    console.warn('[Secretary Main] Failed to register global shortcut:', e);
  }

  app.on('activate', () => {
    isQuitting = false;
    const nonPoolWindows = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !noteWindowPool.includes(w));
    if (nonPoolWindows.length === 0) {
      createWindow();
      setTimeout(prewarmNoteWindow, 800);
    } else {
      const targetWin = BrowserWindow.getFocusedWindow() || nonPoolWindows[0];
      if (targetWin && !targetWin.isDestroyed()) {
        if (targetWin.isMinimized()) targetWin.restore();
        if (!targetWin.isVisible()) targetWin.show();
        if (isMac) {
          try { app.focus({ steal: true }); } catch (e) {}
        }
        targetWin.focus();
      }
    }
  });
});

app.on('before-quit', (e) => {
  if (isAppCloseConfirmed) {
    isQuitting = true;
    closeAllAuxiliaryWindows();
    return;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    e.preventDefault();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.send('main-window-close-request');
    return;
  }
  isQuitting = true;
  try {
    globalShortcut.unregisterAll();
  } catch (e) {}
  closeAllAuxiliaryWindows();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});


