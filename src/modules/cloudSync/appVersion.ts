import { _getGlobalScope } from './scope';
import { definePart } from './service';
import type { FirebaseAppInfo, FirebaseVersionStatus } from './types';

/** Whether this version of the app may still use the cloud. */
export const appVersionPart = definePart({
  // ── Version Compatibility & Autodetection ──
  getCurrentVersion(): string {
    if (
      typeof window !== 'undefined' &&
      typeof window.__SECRETARY_APP_VERSION__ === 'string' &&
      window.__SECRETARY_APP_VERSION__.trim()
    ) {
      return window.__SECRETARY_APP_VERSION__.trim();
    }
    return '4.0.0';
  },

  compareSemver(v1: string | null | undefined, v2: string | null | undefined): number {
    if (!v1 && !v2) return 0;
    if (!v1) return -1;
    if (!v2) return 1;
    const clean = (v: string) => String(v).trim().replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
    const [maj1 = 0, min1 = 0, pat1 = 0] = clean(v1);
    const [maj2 = 0, min2 = 0, pat2 = 0] = clean(v2);
    if (maj1 !== maj2) return maj1 > maj2 ? 1 : -1;
    if (min1 !== min2) return min1 > min2 ? 1 : -1;
    if (pat1 !== pat2) return pat1 > pat2 ? 1 : -1;
    return 0;
  },

  checkVersionCompatibility(appInfo: FirebaseAppInfo | null | undefined, currentVersion: string | null = null): FirebaseVersionStatus {
    const current = currentVersion || this.getCurrentVersion();
    if (!appInfo || typeof appInfo !== 'object') {
      return { status: 'unknown', currentVersion: current };
    }

    const minVer = appInfo.minVersion ? String(appInfo.minVersion).trim() : null;
    const depVer = appInfo.deprecatedVersion ? String(appInfo.deprecatedVersion).trim() : null;
    const latVer = appInfo.latestVersion ? String(appInfo.latestVersion).trim() : null;
    const downloadUrl = appInfo.downloadUrl || 'https://github.com/ebelt9hf/The_Secretary';
    const releaseNotes = appInfo.releaseNotes || '';

    // 1. Check declined / minimum required version
    if (minVer && this.compareSemver(current, minVer) < 0) {
      return {
        status: 'declined',
        currentVersion: current,
        minVersion: minVer,
        latestVersion: latVer || minVer,
        downloadUrl,
        releaseNotes
      };
    }

    // 2. Check deprecation warning
    if (depVer && this.compareSemver(current, depVer) <= 0) {
      return {
        status: 'deprecated',
        currentVersion: current,
        deprecatedVersion: depVer,
        latestVersion: latVer || depVer,
        downloadUrl,
        releaseNotes
      };
    }

    // 3. Check if new version update available
    if (latVer && this.compareSemver(current, latVer) < 0) {
      return {
        status: 'update_available',
        currentVersion: current,
        latestVersion: latVer,
        downloadUrl,
        releaseNotes
      };
    }

    return {
      status: 'up_to_date',
      currentVersion: current,
      latestVersion: latVer || current,
      downloadUrl,
      releaseNotes
    };
  },

  applyVersionStatus(versionResult: FirebaseVersionStatus): void {
    this.state.versionStatus = versionResult;
    if (versionResult && versionResult.status === 'declined') {
      this.state.status = this.STATUS.DECLINED;
      if (this._remoteUnsubscribe) {
        this._remoteUnsubscribe();
        this._remoteUnsubscribe = null;
      }
      this._notifyStatus('Version below minimum required version. Cloud sync declined.');
    }
    for (const listener of this._versionListeners) {
      try { listener(versionResult); } catch (e) { console.warn('Version listener error', e); }
    }
  },

  onVersionChange(listener: (status: FirebaseVersionStatus) => void): () => void {
    if (typeof listener === 'function') {
      this._versionListeners.add(listener);
      if (this.state.versionStatus) {
        try { listener(this.state.versionStatus); } catch (e) {}
      }
    }
    return () => this._versionListeners.delete(listener);
  },

  _versionRetryCount: 0,
  _versionRetryTimer: null as ReturnType<typeof setTimeout> | null,

  _scheduleAppVersionRetry(): void {
    if (this._versionRetryTimer) return;
    this._versionRetryCount = (this._versionRetryCount || 0) + 1;
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s max
    const delays = [1000, 2000, 4000, 8000, 16000, 32000];
    const delayMs = delays[Math.min(this._versionRetryCount - 1, delays.length - 1)];
    this._versionRetryTimer = setTimeout(() => {
      this._versionRetryTimer = null;
      this.listenAppVersion();
    }, delayMs);
  },

  listenAppVersion(): () => void {
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.listenAppInfo !== 'function') return () => {};

    const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    if (defaultCfg && !bridge.app && typeof bridge.init === 'function') {
      bridge.init(defaultCfg);
    }

    if (this._versionUnsubscribe) {
      try { this._versionUnsubscribe(); } catch (e) {}
      this._versionUnsubscribe = null;
    }
    if (this._versionRetryTimer) {
      clearTimeout(this._versionRetryTimer);
      this._versionRetryTimer = null;
    }

    this._versionUnsubscribe = bridge.listenAppInfo(
      (appInfo) => {
        this._versionRetryCount = 0;
        if (this._versionRetryTimer) {
          clearTimeout(this._versionRetryTimer);
          this._versionRetryTimer = null;
        }
        const result = this.checkVersionCompatibility(appInfo);
        this.applyVersionStatus(result);
      },
      (err) => {
        if (this._versionUnsubscribe) {
          try { this._versionUnsubscribe(); } catch (e) {}
          this._versionUnsubscribe = null;
        }
        if (this._isPermissionDeniedError(err)) {
          this._versionRetryCount = 0;
          return;
        }
        console.warn('listenAppInfo error:', err);
        this._scheduleAppVersionRetry();
      }
    );

    return () => {
      if (this._versionUnsubscribe) {
        try { this._versionUnsubscribe(); } catch (e) {}
        this._versionUnsubscribe = null;
      }
      if (this._versionRetryTimer) {
        clearTimeout(this._versionRetryTimer);
        this._versionRetryTimer = null;
      }
      this._versionRetryCount = 0;
    };
  },
});
