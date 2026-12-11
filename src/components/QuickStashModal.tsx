import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
import { showToast } from '../store/toastStore';
import {
  closeQuickStash,
  openQuickStash,
  useQuickStashState,
} from '../store/quickStashStore';

function extractDraftPreview(raw: string): { text: string; tags: string[] } {
  if (typeof window !== 'undefined' && window.QuickStashController?.processRawInput) {
    return window.QuickStashController.processRawInput(raw);
  }
  const text = String(raw || '').trim();
  if (!text) return { text: '', tags: [] };
  const tags: string[] = [];
  const cleanText = text
    .replace(/#([a-zA-Z0-9_-]+)/g, (_, tag: string) => {
      tags.push(tag);
      return '';
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
  return { text: cleanText || text, tags };
}

function notifyToast(msg: string, isError = false): void {
  if (typeof window !== 'undefined' && typeof window.toast === 'function') {
    window.toast(msg, isError);
    return;
  }
  showToast(msg, isError);
}

/**
 * React Quick Stash Capture Modal portaled into #modal-quick-stash.
 * Registers `window.__secretaryQuickStashBridge` so Cmd/Ctrl+Shift+S and
 * legacy `QuickStashController` entrypoints drive the React modal seamlessly.
 */
export function QuickStashModal(): React.ReactElement {
  const { isOpen, openCount } = useQuickStashState();
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const isSavingRef = useRef(isSaving);
  isSavingRef.current = isSaving;

  const processed = useMemo(() => extractDraftPreview(draft), [draft]);

  const handleClose = useCallback(() => {
    if (isSavingRef.current) return;
    closeQuickStash();
  }, []);

  const handleSave = useCallback(async () => {
    if (isSavingRef.current) return;
    const raw = (draftRef.current || textareaRef.current?.value || '').trim();
    if (!raw) return;

    const parsed = extractDraftPreview(raw);
    const contentToSave =
      parsed.tags.length > 0
        ? `${parsed.text}\n\nTags: ${parsed.tags.map((tag) => `#${tag}`).join(' ')}`
        : parsed.text;

    setIsSaving(true);
    isSavingRef.current = true;
    try {
      if (typeof window !== 'undefined' && window.StashService?.add) {
        await window.StashService.add(contentToSave);
      }
      setDraft('');
      closeQuickStash();
      notifyToast(t('stash.quickStashSuccess', 'Saved to Stash!'));
      if (typeof window !== 'undefined' && typeof window.renderStashList === 'function') {
        window.renderStashList();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.errorSaving', 'Error saving changes');
      notifyToast(message, true);
    } finally {
      setIsSaving(false);
      isSavingRef.current = false;
    }
  }, [t]);

  useEffect(() => {
    window.__secretaryQuickStashBridge = {
      openModal: openQuickStash,
      closeModal: handleClose,
      saveFromUI: handleSave,
    };

    return () => {
      delete window.__secretaryQuickStashBridge;
    };
  }, [handleClose, handleSave]);

  useEffect(() => {
    if (!isOpen) return;
    setDraft('');
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
    return () => clearTimeout(focusTimer);
  }, [isOpen, openCount]);

  useEffect(() => {
    const overlay = document.getElementById('modal-quick-stash');
    if (!overlay) return;

    if (isOpen) {
      overlay.style.display = 'flex';
      overlay.classList.remove('closing');
      overlay.classList.add('active');
    } else {
      overlay.classList.remove('active', 'closing');
      overlay.style.display = '';
    }

    if (!isOpen) return;

    const onOverlayClick = (e: MouseEvent) => {
      if (e.target === overlay) {
        handleClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };

    overlay.addEventListener('click', onOverlayClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      overlay.removeEventListener('click', onOverlayClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, handleClose]);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <PortalSlot targetId="modal-quick-stash" clearOnMount>
      <div className="modal" style={{ maxWidth: '520px', width: '90%' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <svg
              className="app-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>{t('stash.quickCaptureTitle', 'Quick Stash Capture')}</span>
          </h2>
          <button
            type="button"
            className="btn btn-secondary modal-close-icon-btn"
            onClick={handleClose}
            title={t('common.closeTooltip', 'Close dialog')}
            aria-label={t('common.close', 'Close')}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div style={{ marginBottom: '12px' }}>
          <textarea
            ref={textareaRef}
            id="quick-stash-textarea"
            name="quick-stash-textarea"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            disabled={isSaving}
            title={t('stash.quickCaptureShortcutHint', 'Press Cmd/Ctrl + Enter to stash instantly')}
            placeholder={t(
              'stash.quickCapturePlaceholder',
              'Capture a thought, idea, or reminder... (use #tags to organize)',
            )}
            style={{
              width: '100%',
              height: '120px',
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid var(--card-border)',
              background: 'var(--card-bg-alt)',
              color: 'var(--text)',
              resize: 'none',
              boxSizing: 'border-box',
              fontSize: '0.9rem',
            }}
          />
          {processed.tags.length > 0 && (
            <div
              className="quick-stash-tags-preview"
              data-testid="quick-stash-tags-preview"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}
            >
              {processed.tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  className="tag-badge"
                  style={{
                    fontSize: '0.75rem',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'var(--accent-soft, rgba(99, 102, 241, 0.14))',
                    color: 'var(--accent, #6366f1)',
                    border: '1px solid var(--card-border)',
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {t('stash.quickCaptureShortcutHint', 'Press Cmd/Ctrl + Enter to stash instantly')}
          </div>
        </div>

        <div
          className="modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
        >
          <button
            type="button"
            className="btn"
            onClick={handleClose}
            disabled={isSaving}
            title={t('common.cancelTooltip', 'Cancel this dialog and discard unsaved changes')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleSave()}
            disabled={isSaving || !draft.trim()}
            title={t('stash.saveTooltip', 'Save to stash')}
          >
            {t('stash.stashBtn', 'Stash It')}
          </button>
        </div>
      </div>
    </PortalSlot>
  );
}
