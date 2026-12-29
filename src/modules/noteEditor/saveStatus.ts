// Shows whether the note is saved, and says what went wrong if it is not.
import type { UiValues } from '../../types/secretary';
import { _lastNoteSaveError, _noteSaveRetryCount } from './autosave';
import { getNoteEditorUI, setNoteEditorUI } from './shared';
import type { OverlaySaveErrorInfo, OverlaySaveIndicatorOptions } from './types';

declare function t(key: string, params?: Record<string, unknown> | string): string;

export function classifySaveError(err: unknown): OverlaySaveErrorInfo {
  if (!err) {
    return {
      type: 'file',
      message: '',
      isNetwork: false
    };
  }

  const errObj = err as { message?: unknown; name?: unknown };
  const msg = String(errObj.message || err || '');
  const lowerMsg = msg.toLowerCase();
  const name = String(errObj.name || '').toLowerCase();
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const isNetwork = isOffline ||
    name === 'networkerror' ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('offline') ||
    lowerMsg.includes('internet') ||
    lowerMsg.includes('econnrefused') ||
    lowerMsg.includes('enotfound') ||
    lowerMsg.includes('etimedout') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('unavailable') ||
    lowerMsg.includes('connection');

  if (isNetwork) {
    return {
      type: 'network',
      message: msg,
      isNetwork: true
    };
  }

  return {
    type: 'file',
    message: msg,
    isNetwork: false
  };
}

export function getNextRetryDelayMs(retryCount: number): number {
  const delays = [1000, 2000, 4000, 8000, 16000, 30000];
  const idx = Math.max(0, Math.min(retryCount - 1, delays.length - 1));
  return delays[idx];
}

/**
 * Publishes the save state that NoteEditorHeader renders in #overlay-save-indicator:
 * '' | 'saving' | 'saved' | 'error' | 'closing'. For 'error', the label, retry interval and
 * tooltip are computed here.
 */
export function setSaveIndicator(state: UiValues['noteEditor']['saveIndicator']['state'], options: OverlaySaveIndicatorOptions = {}): void {
  const tr = (key: string, params?: Record<string, string>, fallback = ''): string => (typeof t === 'function' ? t(key, params) : fallback);
  const next: UiValues['noteEditor']['saveIndicator'] = { state: state || '', label: '', interval: '', tooltip: '' };
  if (state === 'saving') {
    next.label = tr('common.saveIndicatorSaving', undefined, 'Saving...');
  } else if (state === 'saved') {
    next.label = tr('common.saveIndicatorSaved', undefined, 'Saved ✓');
    setTimeout(() => {
      if (getNoteEditorUI('saveIndicator')?.state === 'saved') {
        setNoteEditorUI('saveIndicator', { state: '', label: '', interval: '', tooltip: '' });
      }
    }, 2000);
  } else if (state === 'error') {
    const errorInfo = options?.errorInfo || _lastNoteSaveError || { type: 'file', message: '', isNetwork: false };
    const retryCount = options?.retryCount || _noteSaveRetryCount || 1;
    const delayMs = options?.delayMs || getNextRetryDelayMs(retryCount);
    const seconds = Math.max(1, Math.round(delayMs / 1000));
    const isNetwork = errorInfo.type === 'network';
    const detailMessage = errorInfo.message || '';

    let primaryLabel = isNetwork
      ? tr('common.saveErrorNetwork', undefined, 'Network issue')
      : tr('common.saveErrorFile', undefined, 'File issue');
    if (!isNetwork && retryCount >= 3 && detailMessage) {
      primaryLabel = `${primaryLabel}: ${detailMessage}`;
    }
    next.label = primaryLabel;
    next.interval = tr('common.saveRetryingInterval', { seconds: String(seconds) }, `(${seconds}s)`);
    if (isNetwork) {
      next.tooltip = tr('common.saveErrorNetworkTooltip', { seconds: String(seconds) }, `Network connectivity issue detected. Retrying automatically in ${seconds}s...`);
    } else {
      const fileTooltip = tr('common.saveErrorFileTooltip', { seconds: String(seconds) }, `File storage issue detected. Retrying automatically in ${seconds}s...`);
      next.tooltip = detailMessage ? `${fileTooltip}: ${detailMessage}` : fileTooltip;
    }
  }
  setNoteEditorUI('saveIndicator', next);
}
