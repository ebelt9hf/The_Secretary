import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import {
  closeDrGuidedTourStore,
  setDrGuidedTourStepStore,
  useDailyReviewGuidedTourState,
} from '../../store/dailyReviewStore';

/**
 * Interactive multi-step Daily Review walkthrough modal portaled into `document.body`.
 * Driven by `openDrGuidedTourStore` / `closeDrGuidedTourStore` via `__secretaryDailyReviewBridge`.
 */
export function DailyReviewGuidedTourModal(): React.ReactElement | null {
  const tour = useDailyReviewGuidedTourState();
  const { t } = useI18n();

  useEffect(() => {
    if (!tour.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDrGuidedTourStore();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [tour.open]);

  if (!tour.open || tour.steps.length === 0 || typeof document === 'undefined' || !document.body) {
    return null;
  }

  const currentStep = tour.steps[tour.stepIndex] || tour.steps[0];
  const isLast = tour.stepIndex === tour.steps.length - 1;
  const badgeText = t('tutorial.dailyReviewGuide.badge', 'Daily Review Guide');
  const closeLabel =
    t('tutorial.dailyReviewGuide.closeTooltip', '') || t('common.close', 'Close');
  const prevLabel = t('dailyreview.prevBtn', 'Previous');
  const prevTooltip = t('tutorial.dailyReviewGuide.prevTooltip', prevLabel);
  const nextLabel = isLast
    ? t('tutorial.dailyReviewGuide.startReviewBtn', 'Start Review')
    : t('dailyreview.nextBtn', 'Next');
  const nextTooltip = isLast
    ? t('tutorial.dailyReviewGuide.startReviewTooltip', nextLabel)
    : t('tutorial.dailyReviewGuide.nextTooltip', nextLabel);

  const handleNext = () => {
    if (!isLast) {
      setDrGuidedTourStepStore(tour.stepIndex + 1);
      return;
    }
    const onFinish = tour.onFinish;
    closeDrGuidedTourStore();
    onFinish?.();
  };

  return createPortal(
    <div id="dr-guided-tour-modal" className="dr-tour-modal" data-react-dr-tour="true">
      <div className="dr-tour-modal-card">
        <div className="dr-tour-header">
          <span className="dr-tour-badge">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ verticalAlign: '-1px', marginRight: '5px' }}
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            {badgeText}
          </span>
          <button
            type="button"
            className="dr-tour-close"
            onClick={closeDrGuidedTourStore}
            aria-label={closeLabel}
            title={closeLabel}
          >
            ✕
          </button>
        </div>
        <h3 className="dr-tour-title">{currentStep.title}</h3>
        <p className="dr-tour-text">{currentStep.text}</p>
        <div className="dr-tour-footer">
          <div className="dr-tour-dots">
            {tour.steps.map((step, i) => (
              <span
                key={`${step.title}-${i}`}
                className={`dr-tour-dot${i === tour.stepIndex ? ' active' : ''}`}
              />
            ))}
          </div>
          <div className="dr-tour-actions">
            {tour.stepIndex > 0 && (
              <button
                type="button"
                className="btn"
                id="dr-tour-prev"
                title={prevTooltip}
                onClick={() => setDrGuidedTourStepStore(tour.stepIndex - 1)}
              >
                {prevLabel}
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              id="dr-tour-next"
              title={nextTooltip}
              onClick={handleNext}
            >
              {nextLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
