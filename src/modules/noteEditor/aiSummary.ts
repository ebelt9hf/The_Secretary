// The summary written by the AI.
import { sanitizeAiHtml } from '../../services/htmlSanitizer';
import { iconHtml } from '../../services/iconHtml';
import { changeNote } from '../../store/domain/notesStore';
import {
  getMainEditorElement, getSummaryAiButtonElement, getSummaryEditorElement,
} from '../../store/noteEditorHostStore';
import { autoSaveNote, saveCurrentNote } from './autosave';
import type {
  OverlayDailyReviewControllerExtra, OverlayNoteRecord, OverlaySaveChanges, OverlaySnapshotItem,
} from './types';
import { syncPreview } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const StorageAPI: {
  _deleteNoteTier1?: (id: string, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  writeAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  readAsset?: (relPath: string) => Promise<string | null>;
  on?: (event: string, cb: (e: any) => void) => void;
  saveSnapshot?: (path: string, html: string, reason?: string) => Promise<void>;
  listSnapshots: (path: string) => Promise<OverlaySnapshotItem[]>;
  restoreSnapshot: (path: string, snapshotId: string) => Promise<string>;
  getNoteFromCache: (path: string) => string | null | undefined;
};
declare const DailyReviewController: OverlayDailyReviewControllerExtra | undefined;
declare const LLMService: {
  isEnabled: () => boolean;
  generateNoteSummary?: (note: OverlayNoteRecord, noteContent: string) => Promise<string>;
} | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function applyNoteEdits(originalHtml: string | null | undefined, changes: OverlaySaveChanges): string;
declare function setAiActionState(state: string): void;

export async function generateNoteSummaryWithAI(): Promise<void> {
  if (typeof LLMService === 'undefined' || !LLMService.isEnabled()) {
    toast(typeof t === 'function' ? t('llm.disabledToast') || 'AI is not enabled' : 'AI is not enabled', true);
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  const ta = getMainEditorElement();
  if (!ta) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  const summaryEl = getSummaryEditorElement();
  if (!summaryEl) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  // Strictly capture the target note context
  const targetNote = (typeof currentNote !== 'undefined' && currentNote) ? { ...currentNote } : null;
  const targetPath = targetNote?.path || (typeof currentNote !== 'undefined' ? currentNote?.path : '');
  const targetId = targetNote?.id || (typeof currentNote !== 'undefined' ? currentNote?.id : '');
  if (!targetNote || !targetPath) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  if (typeof setAiActionState === 'function') {
    setAiActionState('summarizing');
  } else {
    const btn = getSummaryAiButtonElement() as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = `${iconHtml('sparkles')} ${typeof t === 'function' ? t('editor.aiSummaryGenerating') || 'Generating...' : 'Generating...'}`;
      btn.title = typeof t === 'function' ? t('editor.aiSummaryGeneratingTooltip') || 'Generating meeting summary with AI...' : 'Generating meeting summary with AI...';
    }
  }

  try {
    const mainHTML = ta.innerHTML;
    const summaryResult = sanitizeAiHtml(await LLMService.generateNoteSummary?.(targetNote, mainHTML));
    if (summaryResult) {
      const isCurrent = typeof currentNote !== 'undefined' && currentNote && (currentNote.path === targetPath || (targetId && currentNote.id === targetId));

      if (isCurrent && currentNote) {
        summaryEl.innerHTML = summaryResult;
        changeNote(currentNote, { summary: summaryResult });
        summaryEl.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof autoSaveNote === 'function') {
          autoSaveNote({ silent: false });
        } else if (typeof saveCurrentNote === 'function') {
          saveCurrentNote();
        }
        if (typeof syncPreview === 'function') {
          syncPreview();
        }
      } else {
        // User switched to a different note while AI was summarizing — persist directly to target note file & manifest
        try {
          const originalHTML = await StorageAPI.readNoteContent(targetPath);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
          const changes = {
            title: targetNote.title ?? parsed?.title ?? '',
            date: targetNote.date ?? parsed?.date ?? '',
            group_tags: targetNote.group_tags ?? parsed?.group_tags ?? [],
            major_topic_tags: targetNote.major_topic_tags ?? parsed?.major_topic_tags ?? [],
            topic_tags: targetNote.topic_tags ?? parsed?.topic_tags ?? [],
            extra_tags: targetNote.extra_tags ?? parsed?.extra_tags ?? [],
            mainHTML: targetNote.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
            summary: summaryResult,
            reviewed: targetNote.reviewed ?? parsed?.reviewed ?? false
          };
          const updatedHTML = applyNoteEdits(originalHTML, changes);
          await StorageAPI.writeNoteContent(targetPath, updatedHTML);
          upsertManifest({ ...targetNote, ...changes, summary: summaryResult, modified: new Date().toISOString() });
          await saveManifest({ force: true });
        } catch (saveErr) {
          console.warn('Failed to background-save summary for target note:', targetPath, saveErr);
        }
      }

      // Update Daily Review note list state if active
      if (typeof DailyReviewController !== 'undefined' && typeof DailyReviewController.updateNoteSummaryBadge === 'function') {
        DailyReviewController.updateNoteSummaryBadge(targetPath, summaryResult);
      }

      toast(typeof t === 'function' ? t('common.summaryGenerated') || 'Summary generated!' : 'Summary generated!');
    } else {
      toast(t('editor.summaryEmpty'), true);
    }
  } catch (e: unknown) {
    console.error('AI Summary generation failed:', e);
    toast(t('editor.summaryFailed', { message: e instanceof Error ? e.message : String(e) }), true);
  } finally {
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    } else {
      const btn = getSummaryAiButtonElement() as HTMLButtonElement | null;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('loading');
        btn.innerHTML = `${iconHtml('sparkles')} ${typeof t === 'function' ? t('editor.aiSummaryShort') || 'AI' : 'AI'}`;
        btn.title = typeof t === 'function' ? t('editor.aiSummaryTooltip') || 'Generate summary with AI' : 'Generate summary with AI';
      }
    }
  }
}

window.generateNoteSummaryWithAI = generateNoteSummaryWithAI;
