'use strict';

/**
 * Secretary: Worker Pipeline (js/app-sync-pipeline.js)
 *
 * Sends calendar data to the Web Worker js/app-sync-worker.js, or to SyncWorkerEngine in this thread
 * where there are no Web Workers.
 */
const SyncPipeline = {
  _worker: null,
  _pendingRequests: new Map(),
  _eventListeners: new Map(),
  _isInitialized: false,
  _mode: 'uninitialized', // 'worker' | 'direct' | 'uninitialized'
  _status: 'idle', // 'idle' | 'syncing' | 'locked' | 'unlocked' | 'error'

  /**
   * Initialize the sync pipeline and start the background worker thread
   */
  async init() {
    if (this._isInitialized && this._worker) {
      return { ready: true };
    }

    this._mode = 'direct';
    this._status = 'idle';

    // Check if standard Web Worker is supported in current environment
    const hasWorkerSupport = typeof window !== 'undefined' && typeof window.Worker === 'function';

    if (hasWorkerSupport) {
      try {
        // Resolve script path with optional cache busting
        const scriptUrl = 'js/app-sync-worker.js';
        this._worker = new window.Worker(scriptUrl);

        this._worker.onmessage = (event) => {
          this._handleWorkerMessage(event.data);
        };

        this._worker.onerror = (error) => {
          console.warn('[SyncPipeline] Worker encountered an error:', error);
          this._emit('pipeline:error', { error: error?.message || 'Worker thread error' });
        };

        this._mode = 'worker';
      } catch (err) {
        console.warn('[SyncPipeline] Failed to spawn Web Worker, falling back to direct mode:', err);
        this._worker = null;
        this._mode = 'direct';
      }
    }

    this._isInitialized = true;
    this._emit('pipeline:status', { status: this._status, mode: this._mode });

    return { ready: true };
  },

  /**
   * Check whether the pipeline is running on a true background worker thread
   */
  isWorkerMode() {
    return this._mode === 'worker' && this._worker !== null;
  },

  /**
   * Get current pipeline status
   */
  getStatus() {
    return this._status;
  },

  // ── Calendar Proposals & Script Results Pipeline Operations ──

  async parseCalendarResults(content, fileType = 'json', options = {}) {
    return await this._send('PARSE_CALENDAR_RESULTS', { content, fileType, options });
  },

  async normalizeProposals(proposals, existingEvents = []) {
    return await this._send('NORMALIZE_PROPOSALS', { proposals, existingEvents });
  },

  // ── Event Bus ──

  on(event, handler) {
    if (!this._eventListeners.has(event)) {
      this._eventListeners.set(event, new Set());
    }
    this._eventListeners.get(event).add(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    if (!this._eventListeners.has(event)) return;
    this._eventListeners.get(event).delete(handler);
  },

  _emit(event, data = {}) {
    if (this._eventListeners.has(event)) {
      for (const handler of this._eventListeners.get(event)) {
        try { handler(data); } catch (e) { console.warn(`[SyncPipeline] Listener error (${event}):`, e); }
      }
    }
  },

  // ── Message Multiplexing & Communication ──

  _send(action, payload = {}) {
    return new Promise((resolve, reject) => {
      const id = 'req_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
      const message = { id, action, payload };

      // Set request timeout (30 seconds)
      const timer = setTimeout(() => {
        if (this._pendingRequests.has(id)) {
          this._pendingRequests.delete(id);
          reject(new Error(`[SyncPipeline] Request ${action} timed out after 30s`));
        }
      }, 30000);

      this._pendingRequests.set(id, { resolve, reject, timer });

      if (this._mode === 'worker' && this._worker) {
        this._worker.postMessage(message);
      } else {
        // Fallback to direct SyncWorkerEngine handling
        this._dispatchDirect(message);
      }
    });
  },

  async _dispatchDirect(message) {
    const engine = (typeof SyncWorkerEngine !== 'undefined' ? SyncWorkerEngine : null)
      || (typeof window !== 'undefined' && window.SyncWorkerEngine ? window.SyncWorkerEngine : null)
      || (typeof globalThis !== 'undefined' && globalThis.SyncWorkerEngine ? globalThis.SyncWorkerEngine : null);

    const handler = (typeof handleWorkerMessage === 'function' ? handleWorkerMessage : null)
      || (typeof window !== 'undefined' && typeof window.handleWorkerMessage === 'function' ? window.handleWorkerMessage : null)
      || (typeof globalThis !== 'undefined' && typeof globalThis.handleWorkerMessage === 'function' ? globalThis.handleWorkerMessage : null);

    if (engine && typeof engine.setResponseHandler === 'function') {
      engine.setResponseHandler((msg) => {
        this._handleWorkerMessage(msg);
      });
    }

    if (handler) {
      try {
        await handler({ data: message });
      } catch (err) {
        this._handleWorkerMessage({ id: message.id, success: false, error: { message: err.message } });
      }
    } else {
      this._handleWorkerMessage({
        id: message.id,
        success: false,
        error: { message: 'SyncWorkerEngine handler is not available' }
      });
    }
  },

  _handleWorkerMessage(msg) {
    if (!msg) return;

    // Handle streamed events from worker
    if (msg.isEvent) {
      this._emit(msg.event, msg.data);
      return;
    }

    // Handle request response
    const pending = this._pendingRequests.get(msg.id);
    if (!pending) return;

    clearTimeout(pending.timer);
    this._pendingRequests.delete(msg.id);

    if (msg.success) {
      pending.resolve(msg.data);
    } else {
      const err = new Error(msg.error?.message || 'SyncWorker operation failed');
      if (msg.error?.stack) err.stack = msg.error.stack;
      pending.reject(err);
    }
  },

  /**
   * Terminate background worker and cleanup active requests
   */
  destroy() {
    if (this._worker) {
      try { this._worker.terminate(); } catch (e) {}
      this._worker = null;
    }
    for (const [, req] of this._pendingRequests) {
      clearTimeout(req.timer);
      req.reject(new Error('[SyncPipeline] Destroyed'));
    }
    this._pendingRequests.clear();
    this._eventListeners.clear();
    this._isInitialized = false;
    this._mode = 'uninitialized';
    this._status = 'idle';
  }
};

if (typeof window !== 'undefined') {
  window.SyncPipeline = SyncPipeline;
}
if (typeof globalThis !== 'undefined') {
  globalThis.SyncPipeline = SyncPipeline;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SyncPipeline;
}
