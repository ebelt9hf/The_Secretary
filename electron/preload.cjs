const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  onFullscreenChange: (callback) => {
    const handler = (event, isFullScreen) => callback(isFullScreen);
    ipcRenderer.on('fullscreen-change', handler);
    return () => ipcRenderer.removeListener('fullscreen-change', handler);
  },
  openNoteWindow: (noteId, path) => {
    ipcRenderer.send('open-note-window', { noteId, path });
  },
  notifyActiveNoteChanged: (noteId, path) => {
    ipcRenderer.send('note-window-active-note-changed', { noteId, path });
  },
  notifyNoteWindowReady: () => {
    ipcRenderer.send('note-window-ready');
  },
  getOpenNotes: () => ipcRenderer.invoke('get-open-note-windows'),
  onOpenNotesChanged: (callback) => {
    const handler = (event, notes) => callback(notes);
    ipcRenderer.on('open-notes-changed', handler);
    return () => ipcRenderer.removeListener('open-notes-changed', handler);
  },
  onOpenNote: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('open-note', handler);
    return () => ipcRenderer.removeListener('open-note', handler);
  },
  openChatWindow: () => {
    ipcRenderer.send('open-chat-window');
  },
  onFlashWindowUpward: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('flash-window-upward', handler);
    return () => ipcRenderer.removeListener('flash-window-upward', handler);
  },
  onChatWindowStateChange: (callback) => {
    const handler = (event, isOpen) => callback(isOpen);
    ipcRenderer.on('chat-window-state-change', handler);
    return () => ipcRenderer.removeListener('chat-window-state-change', handler);
  },
  isChatWindowOpen: () => ipcRenderer.invoke('is-chat-window-open'),
  openFocusPipWindow: () => {
    ipcRenderer.send('open-focus-pip-window');
  },
  showSaveDialog: (options) => {
    return ipcRenderer.invoke('show-save-dialog', options);
  },
  onOmnibarTrigger: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('trigger-omnibar', handler);
    return () => ipcRenderer.removeListener('trigger-omnibar', handler);
  },
  broadcastSync: (msg) => {
    ipcRenderer.send('sync-broadcast', msg);
  },
  onSyncMessage: (callback) => {
    const handler = (event, msg) => callback(msg);
    ipcRenderer.on('sync-message', handler);
    return () => ipcRenderer.removeListener('sync-message', handler);
  },
  // Window Controls
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  unmaximizeWindow: () => ipcRenderer.send('window-unmaximize'),
  toggleMaximizeWindow: () => ipcRenderer.send('window-toggle-maximize'),
  isWindowMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  onWindowMaximizeChange: (callback) => {
    const handler = (event, isMaximized) => callback(isMaximized);
    ipcRenderer.on('window-maximized-change', handler);
    return () => ipcRenderer.removeListener('window-maximized-change', handler);
  },
  closeWindow: () => ipcRenderer.send('window-close'),
  hideWindow: () => ipcRenderer.send('window-hide'),
  onMainWindowCloseRequest: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('main-window-close-request', handler);
    return () => ipcRenderer.removeListener('main-window-close-request', handler);
  },
  checkForUpdate: () => ipcRenderer.invoke('check-for-update'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  restartForUpdate: (isWanted) => ipcRenderer.invoke('restart-for-update', isWanted),
  onUpdateProgress: (callback) => {
    const handler = (event, percent) => callback(percent);
    ipcRenderer.on('update-progress', handler);
    return () => ipcRenderer.removeListener('update-progress', handler);
  },
  closeAppConfirmed: () => ipcRenderer.send('app-close-confirmed'),
  closeOtherWindowsToQuit: (texts) => ipcRenderer.invoke('close-other-windows-to-quit', texts),
  onRequestSave: (callback) => {
    const handler = (event, options) => callback(options);
    ipcRenderer.on('request-save-window', handler);
    return () => ipcRenderer.removeListener('request-save-window', handler);
  },
  notifySaveComplete: (isSaved) => ipcRenderer.send('note-save-complete', isSaved),
  closeOtherWindows: () => ipcRenderer.invoke('close-other-windows'),
  // Native File System & Workspace IPC
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  getWorkspacePath: () => ipcRenderer.invoke('get-workspace-path'),
  setWorkspacePath: (folderPath, options) => ipcRenderer.invoke('set-workspace-path', folderPath, options),
  readFile: (relativePath) => ipcRenderer.invoke('fs-read-file', relativePath),
  readAsset: (relativePath) => ipcRenderer.invoke('fs-read-asset', relativePath),
  downloadImage: (url) => ipcRenderer.invoke('download-image', url),
  downloadCalendar: (url) => ipcRenderer.invoke('download-calendar', url),
  writeFile: (relativePath, content) => ipcRenderer.invoke('fs-write-file', relativePath, content),
  deleteFile: (relativePath) => ipcRenderer.invoke('fs-delete-file', relativePath),
  fileExists: (relativePath) => ipcRenderer.invoke('fs-file-exists', relativePath),
  listFiles: (subDir) => ipcRenderer.invoke('fs-list-files', subDir),
  getSyncScriptPath: (workspacePath) => ipcRenderer.invoke('get-sync-script-path', workspacePath),
  runCalendarSyncScript: (workspacePath) => ipcRenderer.invoke('run-calendar-sync-script', workspacePath),
  notifyThemeChanged: (theme) => ipcRenderer.send('theme-changed', theme),
  // Windows Taskbar & DWM System Integration
  securePassphrase: {
    isAvailable: () => ipcRenderer.invoke('secure-passphrase-available'),
    save: (passphrase) => ipcRenderer.invoke('secure-passphrase-save', passphrase),
    get: () => ipcRenderer.invoke('secure-passphrase-get'),
    clear: () => ipcRenderer.invoke('secure-passphrase-clear')
  },
  secureSecrets: {
    isAvailable: () => ipcRenderer.invoke('secure-secrets-available'),
    save: (key, value) => ipcRenderer.invoke('secure-secrets-save', key, value),
    get: (key) => ipcRenderer.invoke('secure-secrets-get', key),
    clear: (key) => ipcRenderer.invoke('secure-secrets-clear', key)
  },
  getSystemAccentColor: () => ipcRenderer.invoke('get-system-accent-color'),
  onSystemAccentColorChanged: (callback) => {
    const handler = (event, color) => callback(color);
    ipcRenderer.on('system-accent-color-changed', handler);
    return () => ipcRenderer.removeListener('system-accent-color-changed', handler);
  },
  setProgressBar: (progress, options) => ipcRenderer.send('set-progress-bar', { progress, options }),
  onAppAction: (callback) => {
    const handler = (event, action) => callback(action);
    ipcRenderer.on('app-action', handler);
    return () => ipcRenderer.removeListener('app-action', handler);
  }
});
