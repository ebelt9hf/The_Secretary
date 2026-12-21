declare global {
  interface Window {
    /** js/app-firebase-sync.js: only what the setup dialog uses. */
    FirebaseSyncService?: {
      generateDefaultPassphrase?: () => string;
      evaluatePassphraseStrength?: (passphrase: string) => {
        score: string;
        length: number;
        textKey: string;
      };
    };
  }
}

export interface PassphraseStrength {
  textKey: string;
  length: number;
  color: string;
  background: string;
  border: string;
}

const COLORS: Record<string, Pick<PassphraseStrength, 'color' | 'background' | 'border'>> = {
  ultra: { color: '#10b981', background: 'rgba(16, 185, 129, 0.15)', border: 'rgba(16, 185, 129, 0.3)' },
  strong: { color: '#3b82f6', background: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.3)' },
  acceptable: { color: '#f59e0b', background: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.3)' },
};
const WEAK = { color: '#ef4444', background: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.3)' };

/** For the badge beside the passphrase field. */
export function ratePassphrase(passphrase: string): PassphraseStrength {
  const rating = window.FirebaseSyncService?.evaluatePassphraseStrength?.(passphrase) ?? {
    score: passphrase.length >= 35 ? 'ultra' : 'acceptable',
    length: passphrase.length,
    textKey: 'sync.badgeUltraSecure',
  };
  return { textKey: rating.textKey, length: rating.length, ...(COLORS[rating.score] || WEAK) };
}

/** How long a supercomputer needs for the passphrase. */
export function rateCrackTime(passphrase: string): { textKey: string; color: string } {
  const { length } = passphrase.trim();
  if (length < 10) return { textKey: 'sync.crackTimeTooShort', color: '#ef4444' };
  if (length < 25) return { textKey: 'sync.crackTimeMillionsYears', color: '#3b82f6' };
  return { textKey: 'sync.crackTimeTrillionsYears', color: '#10b981' };
}
