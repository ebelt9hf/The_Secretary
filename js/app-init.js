// Startup: runs once all other scripts are loaded.

// Check for a remembered folder on startup
loadLocalSettings();
applySettings();
bindResponsiveLayoutHooks();
checkPendingEmailLinkAuth();

const _runWhenReactMounted = (typeof window !== 'undefined' && typeof window.__onSecretaryReactMounted === 'function')
  ? window.__onSecretaryReactMounted
  : (fn) => fn();

// Browser compatibility check for File System Access API
_runWhenReactMounted(() => {
  if (_hasActiveOrMountingWorkspace()) return;
  if (typeof isLocalFolderOptionAvailable === 'function' ? !isLocalFolderOptionAvailable() : (typeof window.showDirectoryPicker === 'undefined' && !window.AppBridge?.fs?.hasNativeFS())) {
    if (settings && settings.storageEngine === 'firebase') {
      mountFolder({ name: 'Firebase Cloud Vault' });
    } else {
      renderBrowserCompatibilityOptions();
    }
  }
});

// Hash routing: detect #note=<id> or #path=<path> or #chat-window=true
_runWhenReactMounted(function initHashRouting() {
  if (_hasActiveOrMountingWorkspace()) return;
  const hash = location.hash;
  const isCompanion = hash.includes('chat-window=true') || document.body.classList.contains('secretary-window-standalone');
  if (isCompanion) {
    document.body.classList.add('chat-window-mode');
    setTimeout(() => {
      const floating = document.getElementById('floating-secretary-chat');
      if (floating) floating.classList.add('is-open');
    }, 50);
  }
  if (hash.includes('focus-pip=true')) {
    document.body.classList.add('focus-pip-mode');
    setTimeout(() => {
      if (typeof renderFocusPipHud === 'function') renderFocusPipHud();
    }, 100);
  }
  const isPreloaded = hash.includes('preloaded=true');
  const m = !hash.includes('tab=') ? hash.match(/[#&](note|path)=([^&]+)/) : null;
  if (m || isPreloaded) {
    _isFocusedMode = true;
    document.body.classList.add('focused-note-mode');
    // Update connect screen hint
    const hint = document.querySelector('.connect-note-hint');
    if (hint && m) hint.textContent = t('common.noteLinkDetected');
  }
});

if (typeof isLocalFolderOptionAvailable === 'function' ? isLocalFolderOptionAvailable() : (typeof window.showDirectoryPicker !== 'undefined' || !!window.AppBridge?.fs?.hasNativeFS())) {
  window.checkSavedFolderPromise = new Promise((resolve, reject) => {
    _runWhenReactMounted(() => {
      Promise.resolve(checkSavedFolder()).then(resolve, reject);
    });
  });
}

// Global hashchange listener for browser Back/Forward routing
window.addEventListener('hashchange', async () => {
  if (_isApplyingHash) return;
  const hash = location.hash;
  if (hash && !hash.includes('tab=') && (hash.includes('note=') || hash.includes('path='))) {
    _isFocusedMode = true;
    document.body.classList.add('focused-note-mode');
  }
  await applyHashState();
});

// Electron IPC listener for dedicated note window dispatch
if (window.electronAPI?.onOpenNote) {
  window.electronAPI.onOpenNote(async ({ noteId, path }) => {
    _isFocusedMode = true;
    document.body.classList.add('focused-note-mode');
    const screenConnect = document.getElementById('screen-connect');
    if (screenConnect) screenConnect.style.display = 'none';
    const screenMain = document.getElementById('screen-main');
    if (screenMain) screenMain.classList.add('active');

    // Update location hash silently without triggering a synthetic hashchange event race
    const targetHash = noteId
      ? `#note=${encodeURIComponent(noteId)}`
      : (path ? `#path=${encodeURIComponent(path)}` : '');
    if (targetHash && location.hash !== targetHash) {
      try {
        history.replaceState(null, '', targetHash);
      } catch (e) {
        _isApplyingHash = true;
        location.hash = targetHash;
        setTimeout(() => { _isApplyingHash = false; }, 80);
      }
    }

    if (!rootHandle && !_isMountingFolder && window.checkSavedFolderPromise) {
      try {
        await Promise.race([
          window.checkSavedFolderPromise,
          new Promise(r => setTimeout(r, 2000))
        ]);
      } catch (e) {}
    }
    if (!rootHandle && window.AppBridge?.fs) {
      try {
        const ws = await window.AppBridge.fs.getWorkspacePath();
        if (ws) await mountFolder(ws);
      } catch (e) {}
    }

    let targetNote = (noteId ? getNoteById(noteId) : null)
      || (path ? (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null) : null)
      || (noteId ? (typeof getNoteByPath === 'function' ? getNoteByPath(noteId) : null) : null);

    // If note not found in memory manifest (e.g. freshly created in another window), try reloading manifest once
    if (!targetNote && (noteId || path)) {
      try {
        await loadManifest();
        targetNote = (noteId ? getNoteById(noteId) : null)
          || (path ? (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null) : null)
          || (noteId ? (typeof getNoteByPath === 'function' ? getNoteByPath(noteId) : null) : null);
      } catch (e) {}
    }

    const resolvedPath = targetNote?.path || path || (noteId && noteId.includes('/') ? noteId : (noteId ? getCanonicalNotePath(noteId) : null));
    if (resolvedPath) {
      try {
        await openNoteOverlay(resolvedPath, null, null, false, null, { sameWindow: true });
      } catch (e) {
        console.error('Failed to open note overlay in dedicated window:', resolvedPath, e);
      }
      if (currentNote && window.AppBridge?.noteWindow?.notifyActiveNote) {
        window.AppBridge.noteWindow.notifyActiveNote(currentNote.id, currentNote.path);
      }
    }
    if (window.electronAPI?.notifyNoteWindowReady) {
      window.electronAPI.notifyNoteWindowReady();
    }
  });
}

// Initialize Cloud Sync status listener and real-time version monitor
if (typeof window !== 'undefined' && window.FirebaseSyncService) {
  window.FirebaseSyncService.onStatusChange((status) => {
    if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI(status);
  });
  window.FirebaseSyncService.onVersionChange((versionStatus) => {
    if (typeof renderAppVersionBanner === 'function') renderAppVersionBanner(versionStatus);
  });
  // Auto-detect and monitor app version compatibility from Firebase /app_info
  if (typeof window.FirebaseSyncService.listenAppVersion === 'function') {
    window.FirebaseSyncService.listenAppVersion();
  }
}

// Electron IPC listener for application actions (e.g. Windows Taskbar Jump Lists)
if (window.AppBridge?.onAppAction || window.electronAPI?.onAppAction) {
  const listenAction = window.AppBridge?.onAppAction || window.electronAPI?.onAppAction;
  listenAction((action) => {
    if (action === 'new-note') {
      if (typeof createNote === 'function') {
        createNote();
      } else if (typeof openNoteEditModal === 'function') {
        openNoteEditModal(null, true);
      }
    } else if (action === 'planner') {
      if (typeof switchTab === 'function') {
        switchTab('planner');
      }
    }
  });
}
