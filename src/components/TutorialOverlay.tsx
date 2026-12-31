import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { resolveTutorialTargetRect, useTutorialStore } from '../store/tutorialStore';
import { getTourLabels } from '../services/tourLabels';
import { SetupWizardModal } from './SetupWizardModal';

interface PopoverGeometry {
  ringStyle: React.CSSProperties;
  popoverStyle: React.CSSProperties;
}

const DEFAULT_GEOMETRY: PopoverGeometry = {
  ringStyle: { display: 'none' },
  popoverStyle: {},
};

/**
 * Interactive Tutorial spotlight + Setup Wizard host mounted at the app root.
 * Replaces raw createElement/innerHTML rendering in js/app-tutorial.js.
 */
export function TutorialOverlay(): React.ReactElement | null {
  const { tutorial, setupWizard } = useTutorialStore();
  const { t } = useI18n();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [geometry, setGeometry] = useState<PopoverGeometry>(DEFAULT_GEOMETRY);

  const step = tutorial.isActive ? tutorial.steps[tutorial.currentStep] : undefined;

  const measureGeometry = useCallback(() => {
    if (!tutorial.isActive || !step) {
      setGeometry(DEFAULT_GEOMETRY);
      return;
    }

    const rect = resolveTutorialTargetRect(step.selector);

    if (!rect) {
      // The highlighted button may have led to another screen: the text makes room for it
      setGeometry(step.selector ? { ...DEFAULT_GEOMETRY, popoverStyle: { right: '16px', bottom: '16px' } } : DEFAULT_GEOMETRY);
      return;
    }

    const padding = 6;
    const isInCorner = step.opensMenu || rect.height > window.innerHeight * 0.5;
    const targetHeight = Math.min(rect.height, window.innerHeight - rect.top - padding * 2);
    const popoverWidth = 340;
    const popoverHeight = popoverRef.current?.offsetHeight || 180;

    let top: number;
    if (isInCorner) {
      // Next to a large area there is no room, and next to a button its menu opens (upwards at the bottom of a phone)
      top = rect.top > window.innerHeight / 2 ? 0 : window.innerHeight;
    } else if (rect.top + targetHeight + popoverHeight + 20 < window.innerHeight) {
      top = rect.top + targetHeight + 12;
    } else if (rect.top - popoverHeight - 12 > 0) {
      top = rect.top - popoverHeight - 12;
    } else {
      top = Math.max(16, (window.innerHeight - popoverHeight) / 2);
    }

    let left = isInCorner ? window.innerWidth : rect.left + rect.width / 2 - popoverWidth / 2;
    left = Math.max(16, Math.min(left, window.innerWidth - popoverWidth - 16));
    top = Math.max(16, Math.min(top, window.innerHeight - popoverHeight - 16));

    setGeometry({
      ringStyle: {
        display: 'block',
        top: `${rect.top - padding}px`,
        left: `${rect.left - padding}px`,
        width: `${rect.width + padding * 2}px`,
        height: `${targetHeight + padding * 2}px`,
      },
      popoverStyle: {
        top: `${top}px`,
        left: `${left}px`,
      },
    });
  }, [tutorial.isActive, step]);

  useLayoutEffect(() => {
    measureGeometry();
  }, [measureGeometry, tutorial.currentStep, tutorial.positionTick]);

  useEffect(() => {
    if (!tutorial.isActive) return;
    // The highlighted part moves when the user scrolls, or uses the button it points at
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measureAfterClick = (): void => {
      clearTimeout(timer);
      timer = setTimeout(measureGeometry, 250);
    };
    window.addEventListener('resize', measureGeometry);
    window.addEventListener('scroll', measureGeometry, true);
    window.addEventListener('click', measureAfterClick, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measureGeometry);
      window.removeEventListener('scroll', measureGeometry, true);
      window.removeEventListener('click', measureAfterClick, true);
    };
  }, [tutorial.isActive, measureGeometry]);

  const ctrl = () => window.TutorialController;
  const labels = getTourLabels(t);
  const totalSteps = tutorial.steps.length;
  const isFirst = tutorial.currentStep === 0;
  const isLast = totalSteps > 0 && tutorial.currentStep === totalSteps - 1;
  const hasBackdrop = tutorial.currentStep === 0 || isLast;

  return (
    <>
      {tutorial.isActive && step
        ? createPortal(
            <div className={`tutorial-overlay active${hasBackdrop ? ' has-backdrop' : ''}`}>
              <div className="tutorial-focus-ring" style={geometry.ringStyle} />
              <div
                ref={popoverRef}
                className={`tutorial-popover${step.selector ? '' : ' tutorial-popover-centered'}`}
                style={geometry.popoverStyle}
                role="dialog"
                aria-modal={isLast || isFirst ? 'true' : undefined}
                aria-labelledby="tutorial-popover-title"
              >
                <div className="tutorial-popover-header">
                  <h4 id="tutorial-popover-title" className="tutorial-popover-title">
                    {t(step.titleKey, undefined, labels)}
                  </h4>
                  <button
                    type="button"
                    className="tutorial-popover-close"
                    onClick={() => ctrl()?.stop?.()}
                    title={t('editor.closeTooltip') || 'Close'}
                    aria-label={t('editor.closeTooltip') || 'Close'}
                  >
                    ✕
                  </button>
                </div>

                <div className="tutorial-popover-body">{t(step.textKey, undefined, labels)}</div>

                <div className="tutorial-popover-footer">
                  <div className="tutorial-dots-row">
                    <div className="tutorial-dots">
                      {tutorial.steps.map((st, idx) => (
                        <div
                          key={st.id}
                          className={`tutorial-dot${idx === tutorial.currentStep ? ' active' : ''}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="tutorial-actions-row">
                    <button
                      type="button"
                      className="tutorial-btn tutorial-btn-text"
                      onClick={() => ctrl()?.skip?.()}
                      title={t('tutorial.skipTooltip') || 'Skip this tutorial tour'}
                    >
                      {t('tutorial.skipBtn') || 'Skip'}
                    </button>

                    {isFirst ? (
                      <button
                        type="button"
                        className="tutorial-btn tutorial-btn-primary"
                        onClick={() => ctrl()?.next?.()}
                        title={t('tutorial.startTooltip') || 'Begin the interactive tour'}
                      >
                        {t('tutorial.startBtn') || 'Start Tour'}
                      </button>
                    ) : step.id === 'createBlock' ? (
                      <div className="tutorial-actions-right">
                        <button
                          type="button"
                          className="tutorial-btn"
                          onClick={() => ctrl()?.prev?.()}
                          title={t('tutorial.prevTooltip') || 'Return to the previous step'}
                        >
                          {t('tutorial.prevBtn') || 'Back'}
                        </button>
                        <button
                          type="button"
                          className="tutorial-btn tutorial-btn-accent"
                          onClick={() => ctrl()?.scheduleIntroBlock?.()}
                          title={t('tutorial.scheduleBlockTooltip') || 'Schedule 15-minute intro block'}
                        >
                          {t('tutorial.scheduleBlockBtn')}
                        </button>
                      </div>
                    ) : step.id === 'openBlock' ? (
                      <div className="tutorial-actions-right">
                        <button
                          type="button"
                          className="tutorial-btn"
                          onClick={() => ctrl()?.prev?.()}
                          title={t('tutorial.prevTooltip') || 'Return to the previous step'}
                        >
                          {t('tutorial.prevBtn') || 'Back'}
                        </button>
                        <button
                          type="button"
                          className="tutorial-btn tutorial-btn-accent"
                          onClick={() => ctrl()?.openIntroBlock?.()}
                          title={t('tutorial.openBlockTooltip') || 'Open intro block note'}
                        >
                          {t('tutorial.openBlockBtn')}
                        </button>
                      </div>
                    ) : (
                      <div className="tutorial-actions-right">
                        <button
                          type="button"
                          className="tutorial-btn"
                          onClick={() => ctrl()?.prev?.()}
                          title={t('tutorial.prevTooltip') || 'Return to the previous step'}
                        >
                          {t('tutorial.prevBtn') || 'Back'}
                        </button>
                        <button
                          type="button"
                          className="tutorial-btn tutorial-btn-primary"
                          onClick={() => ctrl()?.next?.()}
                          title={
                            isLast
                              ? (t('tutorial.finishTooltip') || 'Finish the tour')
                              : (t('tutorial.nextTooltip') || 'Go to the next step')
                          }
                        >
                          {isLast
                            ? (t('tutorial.finishBtn') || 'Finish')
                            : (t('tutorial.nextBtn') || 'Next')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <SetupWizardModal wizard={setupWizard} />
    </>
  );
}
