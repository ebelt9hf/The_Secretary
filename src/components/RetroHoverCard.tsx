import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  hideRetroHover,
  showRetroHover,
  useRetroHoverState,
} from '../store/retroHoverStore';

/**
 * React hover tooltip card rendered under `#tab-retro-wrapper` (`#retro-hover-card`).
 * Registers `window.__secretaryRetroHoverBridge` so `showRetroHoverCard()` /
 * `hideRetroHoverCard()` in `js/app-retro.js` drive it declaratively.
 */
export function RetroHoverCard(): React.ReactElement {
  const state = useRetroHoverState();
  const { t } = useI18n();

  useEffect(() => {
    window.__secretaryRetroHoverBridge = {
      show: showRetroHover,
      hide: hideRetroHover,
    };

    return () => {
      delete window.__secretaryRetroHoverBridge;
    };
  }, []);

  const titleText = t('retro.reviewTodayHoverTitle', 'Review Today');
  const descText = t(
    'retro.reviewTodayHoverDesc',
    'Complete your end-of-day walkthrough & organize thoughts',
  );
  const notesText =
    state.unreviewedCount > 0
      ? t('retro.notesToReviewCount', '{count} note(s) to review today', {
          count: state.unreviewedCount,
        })
      : t('retro.noNotesToReview', 'No notes to review today');
  const ctaText = t('retro.startDailyReviewBtn', 'Review Today');
  const ctaTooltip = t(
    'retro.startDailyReviewBtnTooltip',
    'Launch the end-of-day Daily Review wizard for today',
  );
  const showEstimate =
    typeof state.estimateMinutes === 'number' && state.estimateMinutes <= 30;
  const estText = showEstimate
    ? t('retro.estimatedTimeMin', '~{count} min', { count: state.estimateMinutes! })
    : '';

  return (
    <div
      className="retro-hover-card"
      id="retro-hover-card"
      data-react-retro-hover="true"
      role="tooltip"
      aria-live="polite"
      style={
        state.visible
          ? { display: 'flex', top: `${state.top}px`, left: `${state.left}px` }
          : { display: 'none' }
      }
      onMouseEnter={() => window.showRetroHoverCard?.()}
      onMouseLeave={() => window.hideRetroHoverCard?.()}
    >
      {state.visible && (
        <>
          <div className="retro-hover-header">
            <div className="retro-hover-title">
              <span>🌙</span>
              <span>{titleText}</span>
            </div>
            {showEstimate && (
              <span className="retro-hover-badge estimate-badge" title={estText}>
                {estText}
              </span>
            )}
          </div>
          <div className="retro-hover-desc">{descText}</div>
          <div className="retro-hover-meta">
            <span className="retro-hover-badge" title={notesText}>
              {`📝 ${notesText}`}
            </span>
          </div>
          <button
            type="button"
            className="retro-hover-cta-btn"
            onClick={(e) => {
              e.stopPropagation();
              window.startDailyReview?.(state.todayStr);
            }}
            title={ctaTooltip}
          >
            <span>{ctaText}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
