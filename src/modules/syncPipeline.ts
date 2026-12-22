/**
 * Worker Pipeline.
 * Replaces legacy `js/app-sync-pipeline.js`.
 */

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

type PipelineHandler = (data: unknown) => void;

export const SyncPipeline = {
  _worker: null as Worker | null,
  _pendingRequests: new Map<string, PendingRequest>(),
  _eventListeners: new Map<string, Set<PipelineHandler>>(),
  _isInitialized: false,
  _mode: 'uninitialized' as 'worker' | 'direct' | 'uninitialized',
  _status: 'idle' as 'idle' | 'syncing' | 'locked' | 'unlocked' | 'error',

  async init(): Promise<{ ready: boolean }> {
    if (this._isInitialized && this._worker) {
      return { ready: true };
    }

    this._mode = 'direct';
    this._status = 'idle';

    const hasWorkerSupport = typeof window !== 'undefined' && typeof window.Worker === 'function';

    if (hasWorkerSupport) {
      try {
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

  isWorkerMode(): boolean {
    return this._mode === 'worker' && this._worker !== null;
  },

  getStatus(): string {
    return this._status;
  },

  async parseCalendarResults(content: string, fileType = 'json', options: Record<string, unknown> = {}): Promise<unknown> {
    return await this._send('PARSE_CALENDAR_RESULTS', { content, fileType, options });
  },

  async normalizeProposals(proposals: unknown[], existingEvents: unknown[] = []): Promise<unknown> {
    return await this._send('NORMALIZE_PROPOSALS', { proposals, existingEvents });
  },

  on(event: string, handler: PipelineHandler): () => void {
    if (!this._eventListeners.has(event)) {
      this._eventListeners.set(event, new Set());
    }
    this._eventListeners.get(event)!.add(handler);
    return () => this.off(event, handler);
  },

  off(event: string, handler: PipelineHandler): void {
    if (!this._eventListeners.has(event)) return;
    this._eventListeners.get(event)!.delete(handler);
  },

  _emit(event: string, data: unknown = {}): void {
    const handlers = this._eventListeners.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(data);
        } catch (e) {
          console.warn(`[SyncPipeline] Listener error (${event}):`, e);
        }
      }
    }
  },

  _send(action: string, payload: Record<string, unknown> = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const id = 'req_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
      const message = { id, action, payload };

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
        void this._dispatchDirect(message);
      }
    });
  },

  async _dispatchDirect(message: { id: string; action: string; payload: Record<string, unknown> }): Promise<void> {
    const g = globalThis as unknown as Record<string, any>;
    const w = (typeof window !== 'undefined' ? window : {}) as unknown as Record<string, any>;
    const engine = w.SyncWorkerEngine || g.SyncWorkerEngine || null;
    const handler =
      (typeof w.handleWorkerMessage === 'function' ? w.handleWorkerMessage : null) ||
      (typeof g.handleWorkerMessage === 'function' ? g.handleWorkerMessage : null);

    if (engine && typeof engine.setResponseHandler === 'function') {
      engine.setResponseHandler((msg: unknown) => {
        this._handleWorkerMessage(msg);
      });
    }

    if (handler) {
      try {
        await handler({ data: message });
      } catch (err) {
        this._handleWorkerMessage({ id: message.id, success: false, error: { message: (err as Error).message } });
      }
    } else {
      this._handleWorkerMessage({
        id: message.id,
        success: false,
        error: { message: 'SyncWorkerEngine handler is not available' },
      });
    }
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  _handleWorkerMessage(msg: any): void {
    if (!msg) return;

    if (msg.isEvent) {
      this._emit(msg.event, msg.data);
      return;
    }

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

  destroy(): void {
    if (this._worker) {
      try {
        this._worker.terminate();
      } catch {}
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
  },
};

export function installSyncPipeline(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).SyncPipeline = SyncPipeline;
  }
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).SyncPipeline = SyncPipeline;
  }
}
