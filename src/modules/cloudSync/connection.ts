import { _getGlobalScope } from './scope';
import { definePart } from './service';
import type { FirebaseConfigShape, FirebaseSettingsShape, FirebaseBridgeApi } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const settings: FirebaseSettingsShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function saveFolderSettingsDebounced(): void;

/** The connection to Firebase: its configuration and the invite code. */
export const connectionPart = definePart({
  // ── Firebase Bridge & Cloud Connectivity ──
  getCustomFirebaseConfig(): FirebaseConfigShape | null {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('secretary_custom_firebase_config');
        if (stored) {
          const parsed = JSON.parse(stored) as FirebaseConfigShape | null;
          if (parsed && typeof parsed === 'object' && parsed.apiKey) return parsed;
        }
      }
      if (typeof settings !== 'undefined' && settings?.customFirebaseConfig?.apiKey) {
        return settings.customFirebaseConfig;
      }
    } catch (e) {}
    return null;
  },

  setCustomFirebaseConfig(config: FirebaseConfigShape | null | undefined): boolean {
    if (!config || typeof config !== 'object' || !config.apiKey) return false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_custom_firebase_config', JSON.stringify(config));
      }
      if (typeof settings !== 'undefined' && settings) {
        settings.customFirebaseConfig = config;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      this.state.config = config;
      this.ensureBridgeInitialized(config);
      return true;
    } catch (e) {
      console.warn('Failed to save custom Firebase config', e);
      return false;
    }
  },

  clearCustomFirebaseConfig(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_custom_firebase_config');
      }
      if (typeof settings !== 'undefined' && settings) {
        delete settings.customFirebaseConfig;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
      this.state.config = defaultCfg;
      this.ensureBridgeInitialized(defaultCfg);
      return true;
    } catch (e) {
      return false;
    }
  },

  VALID_INVITE_CODES: [
    'ETIENNE-BETA',
    'SECRETARY-2026',
    'ETIENNE-VIP',
    'SECRETARY-VIP',
    'VIP-ACCESS',
    'ETIENNE-CLOUD',
    'ETIENNE-ACCESS',
    'SECRETARY-CLOUD',
    'INVITE-2026'
  ],

  isEtienneFirebase(config: FirebaseConfigShape | null = null): boolean {
    const customCfg = this.getCustomFirebaseConfig();
    if (customCfg && customCfg.apiKey && customCfg.projectId && customCfg.projectId !== 'secretary-98cdd') {
      return false;
    }
    const cfg = config || this.state?.config || customCfg || _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    if (!cfg || !cfg.apiKey) return false;
    return cfg.projectId === 'secretary-98cdd' || (!cfg.projectId && !customCfg);
  },

  validateInviteCode(rawCode: string | null | undefined): boolean {
    if (!rawCode || typeof rawCode !== 'string') return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    if (!normalized) return false;

    // Check stored code if already verified
    const current = this.getInviteCode?.();
    if (current && current === normalized) return true;

    const validList = this.VALID_INVITE_CODES || [];
    if (validList.includes(normalized)) return true;

    const customList = _getGlobalScope().ETIENNE_VALID_INVITE_CODES;
    if (Array.isArray(customList) && customList.some(c => String(c).trim().toUpperCase().replace(/[\s_]+/g, '-') === normalized)) {
      return true;
    }

    if (/^SEC-INV-[A-Z0-9]{4,}$/.test(normalized)) return true;
    if (/^ETN-[A-Z0-9-]{4,}$/.test(normalized)) return true;

    return false;
  },

  async verifyInviteCodeRemote(rawCode: string | null | undefined): Promise<boolean> {
    if (!rawCode || typeof rawCode !== 'string') return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    if (!normalized) return false;

    // Fast-path: local override or development list
    const customList = _getGlobalScope().ETIENNE_VALID_INVITE_CODES;
    if (Array.isArray(customList) && customList.some(c => String(c).trim().toUpperCase().replace(/[\s_]+/g, '-') === normalized)) {
      return true;
    }

    const bridge = this._getBridge();
    if (bridge && typeof bridge.checkInviteCode === 'function') {
      try {
        const res = await bridge.checkInviteCode(normalized);
        if (res && res.valid === true) {
          return true;
        }
        if (res && res.reason === 'not_found') {
          return false;
        }
      } catch (e) {
        console.warn('[FirebaseSyncService] Remote invite check error:', e);
      }
    }

    // Fallback to local regex/patterns if bridge is offline or unavailable
    return this.validateInviteCode(rawCode);
  },

  setInviteCode(rawCode: string, skipValidate = false): boolean {
    if (!skipValidate && !this.validateInviteCode(rawCode)) return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_etienne_invite_code', normalized);
      }
      if (typeof settings !== 'undefined' && settings) {
        settings.etienneInviteCode = normalized;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      if (this.state) {
        this.state.inviteCode = normalized;
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  getInviteCode(): string | null {
    try {
      if (this.state?.inviteCode) return this.state.inviteCode;
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('secretary_etienne_invite_code');
        if (stored) return stored;
      }
      if (typeof settings !== 'undefined' && settings?.etienneInviteCode) {
        return settings.etienneInviteCode;
      }
    } catch (e) {}
    return null;
  },

  hasValidInviteCode(): boolean {
    const code = this.getInviteCode();
    return !!code && (this.validateInviteCode(code) || (typeof code === 'string' && code.trim().length >= 4));
  },

  clearInviteCode(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_etienne_invite_code');
      }
      if (typeof settings !== 'undefined' && settings) {
        delete settings.etienneInviteCode;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      if (this.state) {
        delete this.state.inviteCode;
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  requiresInviteCode(config: FirebaseConfigShape | null = null): boolean {
    if (!this.isEtienneFirebase(config)) return false;
    return !this.hasValidInviteCode();
  },

  parseFirebaseConfigString(str: string | null | undefined): FirebaseConfigShape | null {
    if (!str || typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (!trimmed) return null;

    // 1. Direct JSON.parse
    try {
      const parsed = JSON.parse(trimmed) as FirebaseConfigShape | null;
      if (parsed && typeof parsed === 'object' && parsed.apiKey) {
        return parsed;
      }
    } catch (e) {}

    // 2. Extract JSON-like object from JS snippet (e.g. const firebaseConfig = { ... };)
    try {
      const match = trimmed.match(/\{[\s\S]*\}/);
      if (match) {
        const jsonStr = match[0]
          .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
          .replace(/'/g, '"')
          .replace(/,\s*\}/g, '}');
        const parsed = JSON.parse(jsonStr) as FirebaseConfigShape | null;
        if (parsed && typeof parsed === 'object' && (parsed.apiKey || parsed.projectId)) {
          return parsed;
        }
      }
    } catch (e) {}

    // 3. Fallback regex extraction of standard fields
    const apiKey = (trimmed.match(/apiKey\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const projectId = (trimmed.match(/projectId\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const authDomain = (trimmed.match(/authDomain\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const databaseURL = (trimmed.match(/databaseURL\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const storageBucket = (trimmed.match(/storageBucket\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const appId = (trimmed.match(/appId\s*[:=]\s*["']([^"']+)["']/i) || [])[1];

    if (apiKey || projectId) {
      const res: FirebaseConfigShape = {};
      if (apiKey) res.apiKey = apiKey;
      if (projectId) res.projectId = projectId;
      if (authDomain) res.authDomain = authDomain;
      if (databaseURL) res.databaseURL = databaseURL;
      if (storageBucket) res.storageBucket = storageBucket;
      if (appId) res.appId = appId;
      return res;
    }

    return null;
  },

  _getBridge(): FirebaseBridgeApi | null {
    return _getGlobalScope().FirebaseBridge
      || this.bridge
      || null;
  },

  _validateEmail(email: string | null | undefined): string {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      throw new Error(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address');
    }
    return email.trim();
  },

  _validatePassword(password: string | null | undefined): string {
    if (!password || typeof password !== 'string' || password.length < 6) {
      throw new Error(typeof t === 'function' ? t('sync.accountPasswordTooShort') : 'Account password must be at least 6 characters');
    }
    return password;
  },

  async ensureBridgeInitialized(config: FirebaseConfigShape | null = null): Promise<boolean> {
    const bridge = this._getBridge();
    if (!bridge) return false;

    const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    const customCfg = this.getCustomFirebaseConfig();
    const hasConfig = Boolean(config?.apiKey); // callers also pass other options in it
    const cfg = hasConfig ? config : (this.state.config || customCfg || defaultCfg);

    if (cfg && cfg.apiKey && typeof bridge.init === 'function') {
      bridge.init(cfg);
    }

    this._authUid = null;
    try {
      if (typeof bridge.ensureAuth === 'function') {
        const user = await bridge.ensureAuth();
        if (user && user.uid) {
          this._authUid = user.uid;
          this.state.userId = user.uid;
          this.state.userEmail = user.email || null;
          this.state.isAnonymous = !!user.isAnonymous;
        }
      }
    } catch (e) {
      console.warn('Authentication with Firebase failed, using fallback userId', e);
    }
    // Without its account signed in, this device's data must not be sent to another one
    const owner = VaultIDBStorage.getAccount?.();
    if (owner && !owner.isGuest && (!this._authUid || this.state.isAnonymous)) this.state.userId = owner.userId;
    return true;
  },
});
