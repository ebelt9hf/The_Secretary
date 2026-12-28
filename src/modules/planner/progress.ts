// The progress window shown while a note or an event is created.
import { _plannerDialogsBridge, plGlobal, plWin } from './shared';
import type { PlannerEventItem } from './types';

declare const StorageAPI: {
  getStorageEngine?: () => string;
  hasPlanner?: () => Promise<boolean>;
  readPlanner?: () => Promise<{ events?: PlannerEventItem[] } | null>;
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals?: () => Promise<{ proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  deleteNoteContent?: (path: string) => Promise<void>;
  _persistNoteTier1?: (...args: unknown[]) => Promise<void>;
  _isProcessingSyncQueue?: boolean;
  _syncQueue?: Set<string>;
  _noteCache?: Map<string, string>;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;

export function getPlannerNoteSavingStageText(): string {
  const isCloud = typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase';
  return isCloud
    ? (t('planner.writingNoteContent') || 'Encrypting and saving note content...')
    : (t('planner.savingNoteContentLocal') || 'Saving note content...');
}
if (typeof window !== 'undefined') plWin().getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;
if (typeof globalThis !== 'undefined') plGlobal().getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;

interface PlannerProgressCloser {
  (): void;
  updateStage: (stageText?: string, detailText?: string | null, percentage?: number) => void;
  update: (nextMessage?: string, percentage?: number) => void;
  close: () => void;
}

export function _createPlannerProgressDialog(logName: string, resolvedTitle: string, resolvedMessage: string): PlannerProgressCloser {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.showProgress === 'function') {
    dialogsBridge.showProgress({ title: resolvedTitle, message: resolvedMessage });
    let isClosed = false;
    const closeCore = () => {
      if (isClosed) return;
      isClosed = true;
      clearTimeout(watchdogTimer);
      if (typeof window !== 'undefined' && plWin().AppBridge?.setProgressBar) {
        try { plWin().AppBridge?.setProgressBar?.(-1); } catch (_e) {}
      }
      dialogsBridge.hideProgress?.();
    };
    const updateStage = (stageText?: string, detailText?: string | null, percentage?: number) => {
      dialogsBridge.updateProgress?.({
        message: stageText || undefined,
        detail: detailText || '',
        percentage,
      });
      if (percentage !== undefined && typeof window !== 'undefined' && plWin().AppBridge?.setProgressBar) {
        const pct = Math.max(0, Math.min(100, typeof percentage === 'number' ? percentage : 0));
        try { plWin().AppBridge?.setProgressBar?.(pct / 100); } catch (_e) {}
      }
    };
    const closeFn: PlannerProgressCloser = Object.assign(closeCore, {
      updateStage,
      update: (nextMessage?: string, percentage?: number) => updateStage(nextMessage, null, percentage),
      close: closeCore,
    });
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn(`[${logName}] Watchdog timer fired: auto-dismissing progress dialog`);
        closeFn();
      }
    }, 10000);
    return closeFn;
  }
  const noopCore = () => {};
  const noopClose: PlannerProgressCloser = Object.assign(noopCore, {
    updateStage: () => {},
    update: () => {},
    close: noopCore,
  });
  return noopClose;
}

export function showPlannerNoteGenerationProgress(message?: string, customTitle?: string): PlannerProgressCloser {
  return _createPlannerProgressDialog(
    'showPlannerNoteGenerationProgress',
    customTitle || t('planner.generatingNoteTitle') || 'Generating note',
    message || t('planner.generatingNoteMessage') || 'Please wait while the note is being generated...'
  );
}

export function showPlannerBlocCreationProgress(message?: string, customTitle?: string): PlannerProgressCloser {
  return _createPlannerProgressDialog(
    'showPlannerBlocCreationProgress',
    customTitle || t('planner.creatingBlocTitle') || 'Creating bloc',
    message || t('planner.creatingBlocMessage') || 'Please wait while the bloc is being scheduled...'
  );
}
