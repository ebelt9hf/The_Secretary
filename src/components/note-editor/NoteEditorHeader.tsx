import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { registerOverlayAiButton, useIsFloatingChatOpen } from '../../store/appChromeStore';
import { toggleWindowMaximizeIfElectron } from '../../services/platformGateway';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { ContextMenu } from '../ui/ContextMenu';
import { ChevronDownIcon } from '../ui/Icons';

interface HeaderIconButtonProps {
  id: string;
  title: string;
  onClick: () => void;
  variant?: 'default' | 'danger' | 'close';
  visible?: boolean;
  disabled?: boolean;
  /** `display` while visible ('' keeps the stylesheet's). */
  visibleDisplay?: string;
  extraClassName?: string;
  extraStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/** On a phone, the actions that have no room in the bar (see css/app-phone.css). */
function MoreActionsMenu({ isDeleteVisible }: { isDeleteVisible: boolean }): React.ReactElement {
  const { t } = useI18n();
  const [anchor, setAnchor] = React.useState<{ x: number; y: number } | null>(null);
  const close = React.useCallback(() => setAnchor(null), []);
  const label = t('planner.moreOptions', 'More options');
  return (
    <>
      <button
        type="button"
        id="overlay-more-btn"
        className="topbar-icon-btn overlay-icon-btn"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(e) => {
          const { right, bottom } = e.currentTarget.getBoundingClientRect();
          setAnchor(anchor ? null : { x: right, y: bottom + 6 });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      <ContextMenu
        isOpen={anchor !== null}
        onClose={close}
        anchorX={anchor?.x ?? 0}
        anchorY={anchor?.y ?? 0}
        zIndex={100000}
        items={[
          { id: 'ai', label: t('editor.aiFloatingBtnTooltip', 'Open Secretary AI floating assistant'), closeBeforeSelect: true, onSelect: () => window.toggleFloatingChat?.() },
          { id: 'share', label: t('share.openShareTooltip', 'Share note (Slack, Teams, Email)'), closeBeforeSelect: true, onSelect: () => window.openNoteShareModal?.() },
          { id: 'history', label: t('history.openHistoryTooltip', 'View revision history'), closeBeforeSelect: true, onSelect: () => window.openNoteHistoryModal?.() },
          ...(isDeleteVisible
            ? [{ id: 'delete', label: t('editor.deleteNoteTooltip', 'Delete note'), variant: 'danger' as const, closeBeforeSelect: true, onSelect: () => void window.deleteCurrentNote?.() }]
            : []),
        ]}
      />
    </>
  );
}

/** Same markup as OverlayIconButton, with its visibility and extra classes rendered from state. */
function HeaderIconButton({
  id,
  title,
  onClick,
  variant = 'default',
  visible = true,
  disabled = false,
  visibleDisplay = '',
  extraClassName = '',
  extraStyle,
  children,
}: HeaderIconButtonProps): React.ReactElement {
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  React.useLayoutEffect(() => {
    const el = btnRef.current;
    if (!el) return;
    if (!visible) {
      el.style.setProperty('display', 'none', 'important');
    } else if (visibleDisplay) {
      el.style.setProperty('display', visibleDisplay);
    } else {
      el.style.removeProperty('display');
    }
  }, [visible, visibleDisplay]);

  const variantClass = variant === 'default' ? '' : ` overlay-icon-btn--${variant}`;
  const display = visible ? visibleDisplay : 'none';
  const style =
    display || extraStyle
      ? { ...(extraStyle || {}), ...(display ? { display } : {}) }
      : undefined;
  return (
    <button
      ref={btnRef}
      type="button"
      id={id}
      className={`topbar-icon-btn overlay-icon-btn${variantClass}${extraClassName ? ` ${extraClassName}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={style}
    >
      {children}
    </button>
  );
}

/** Label of the daily review "validate" button, without the leading check mark of the translations. */
function stripCheckMark(text: string): string {
  return text.replace(/^✓\s*/, '');
}

/** Save state text in `#overlay-save-indicator`, with a retry button after an error. */
function SaveIndicator({ hidden }: { hidden: boolean }): React.ReactElement {
  const { t } = useI18n();
  const indicator = noteEditorRepository.useValue('saveIndicator');
  const state = indicator?.state || '';
  return (
    <span
      id="overlay-save-indicator"
      className={state ? `save-indicator ${state}` : 'save-indicator'}
      title={state === 'error' ? indicator.tooltip : ''}
      style={{ flexShrink: 0, ...(hidden ? { display: 'none' } : {}) }}
    >
      {state === 'error' ? (
        <>
          <span className="save-indicator-text">{indicator.label}</span>
          <span className="save-indicator-interval" style={{ marginLeft: '4px' }}>
            {indicator.interval}
          </span>
          <button
            type="button"
            id="overlay-save-retry-btn"
            className="save-indicator-retry-btn"
            title={t('common.saveIndicatorRetryTooltip', 'Retry saving the note now')}
            data-i18n-title="common.saveIndicatorRetryTooltip"
            onClick={(e) =>
              (window as unknown as { retrySaveNote?: (e?: unknown) => void }).retrySaveNote?.(e.nativeEvent)
            }
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
            <span>{t('common.saveIndicatorRetry', 'Retry')}</span>
          </button>
        </>
      ) : state === 'saving' || state === 'saved' ? (
        indicator.label
      ) : null}
    </span>
  );
}

/**
 * Top header bar of the Note Editor Overlay (`#overlay-header`).
 */
export function NoteEditorHeader(): React.ReactElement {
  const { t } = useI18n();
  const isViewMode = noteEditorRepository.useValue('isViewMode');
  const isRefactorLocked = noteEditorRepository.useValue('isRefactorLocked');
  const isFloatingChatOpen = useIsFloatingChatOpen();
  const isMetaCollapsed = noteEditorRepository.useValue('isMetaCollapsed');
  const isBackVisible = noteEditorRepository.useValue('isBackVisible');
  const isDeleteVisible = noteEditorRepository.useValue('isDeleteVisible');
  const isNewWindowVisible = noteEditorRepository.useValue('isNewWindowVisible');
  const isValidateVisible = noteEditorRepository.useValue('isValidateVisible');
  const isCloseVisible = noteEditorRepository.useValue('isCloseVisible');
  const isNoteReviewed = noteEditorRepository.useValue('isNoteReviewed');
  const metaTitlePreview = noteEditorRepository.useValue('metaTitlePreview');
  const metaToggleTitle = isMetaCollapsed ? t('editor.editInfo', 'Edit Info') : t('editor.hideInfo', 'Hide Info');
  const validateLabel = stripCheckMark(
    isNoteReviewed
      ? t('dailyreview.reviewedState', '✓ Note revue')
      : t('dailyreview.markReviewed', '✓ Marquer comme revue'),
  );

  return (
    <div
      className="overlay-header-container"
      style={{
        borderBottom: '1px solid var(--card-border)',
        flexShrink: 0,
        borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
      }}
    >
      <div
        className="overlay-header edit-meta-header"
        id="overlay-header"
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (!target?.closest('button, input, select, textarea, a, [role="button"]')) {
            toggleWindowMaximizeIfElectron();
          }
        }}
        style={{ borderRadius: 'var(--radius-md) var(--radius-md) 0 0' }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flex: 1, minWidth: 0 }}
          data-react-note-overlay-header="true"
        >
          <button
            type="button"
            id="overlay-back-btn"
            className="overlay-icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              window.closeNoteOverlay?.();
            }}
            title={t('editor.backTooltip', 'Back')}
            style={{ marginRight: '.4rem', flexShrink: 0, ...(isBackVisible ? {} : { display: 'none' }) }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>

          <div
            className="topbar-title-wrap"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: '6px', flexShrink: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="topbar-title"
              onClick={() => window.OmnibarController?.open()}
              style={{ cursor: 'pointer' }}
              title={t('omnibar.inputPlaceholder', 'Open Omnibar')}
            >
              <img className="topbar-logo" src="icon.svg" alt="" />
              Secretary
            </span>
            <button
              ref={registerOverlayAiButton}
              type="button"
              id="btn-overlay-ai"
              className={`topbar-ai-btn${isFloatingChatOpen ? ' active' : ''}`}
              onClick={() => window.toggleFloatingChat?.()}
              title={t('editor.aiFloatingBtnTooltip', 'Open Secretary AI floating assistant')}
            >
              AI
            </button>
            <button
              type="button"
              id="btn-overlay-toggle-meta"
              className={`overlay-meta-btn ${isMetaCollapsed ? 'collapsed' : 'active'}`}
              onClick={() => window.toggleMetadataCollapse?.()}
              title={metaToggleTitle}
              aria-expanded={isMetaCollapsed ? 'false' : 'true'}
            >
              <span className="overlay-meta-btn-text">{t('editor.metaInfoLabel', 'Info')}</span>
              <span
                className={`overlay-meta-btn-icon${isMetaCollapsed ? ' collapsed' : ''}`}
                id="edit-meta-chevron"
              >
                <ChevronDownIcon size={12} />
              </span>
            </button>
          </div>

          <span className="edit-meta-title-preview" id="edit-meta-title-preview" style={{ flex: 1 }}>
            {metaTitlePreview}
          </span>
          <span id="edit-meta-proposal-indicator" className="meta-proposal-indicator" style={{ display: 'none' }} />
          <SaveIndicator hidden={isViewMode} />
        </div>

        <div
          className="overlay-header-actions"
          style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}
          onClick={(e) => e.stopPropagation()}
        >
          <HeaderIconButton
            visible={isViewMode}
            id="overlay-edit-btn"
            onClick={() => window.enterOverlayEditMode?.()}
            title={t('editor.editNoteTooltip', 'Edit note')}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </HeaderIconButton>

          <HeaderIconButton
            visible={isDeleteVisible}
            id="overlay-delete-note-btn"
            variant="danger"
            onClick={() => window.deleteCurrentNote?.()}
            title={t('editor.deleteNoteTooltip', 'Delete note')}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </HeaderIconButton>

          <HeaderIconButton
            visible={isValidateVisible}
            disabled={isRefactorLocked}
            visibleDisplay="inline-flex"
            extraClassName={isNoteReviewed ? 'reviewed' : ''}
            extraStyle={isRefactorLocked ? { pointerEvents: 'none', opacity: 0.45 } : undefined}
            id="overlay-validate-note-btn"
            onClick={() => window.DailyReviewController?.markCurrentNoteAsReviewed?.()}
            title={
              isNoteReviewed
                ? t('dailyreview.noteValidatedToast', 'Note marquée comme revue !')
                : t('dailyreview.markReviewedTooltip', 'Validate note')
            }
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span className="validate-note-label">{validateLabel}</span>
          </HeaderIconButton>

          <button
            type="button"
            id="overlay-share-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.openNoteShareModal?.()}
            title={t('share.openShareTooltip', 'Share note (Slack, Teams, Email)')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          </button>

          <button
            type="button"
            id="overlay-history-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.openNoteHistoryModal?.()}
            title={t('history.openHistoryTooltip', 'View revision history')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 14 14" />
              <path d="M4 12a8 8 0 0 1 8-8" />
            </svg>
          </button>

          <HeaderIconButton
            visible={isNewWindowVisible}
            id="overlay-newwindow-btn"
            onClick={() => window.openNoteInNewWindow?.()}
            title={t('editor.openInNewWindowTooltip', 'Open in new window')}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </HeaderIconButton>

          <MoreActionsMenu isDeleteVisible={isDeleteVisible} />

          <HeaderIconButton
            visible={isCloseVisible}
            id="overlay-close-note-btn"
            variant="close"
            onClick={() => window.closeNoteOverlay?.(true)}
            title={t('editor.closeTooltip', 'Close (ESC)')}
          >
            <svg
              width="16"
              height="16"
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
          </HeaderIconButton>
        </div>
      </div>
    </div>
  );
}
