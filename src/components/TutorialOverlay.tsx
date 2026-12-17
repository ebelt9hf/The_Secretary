import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import {
  setSetupWizardViewState,
  setTutorialOverlayState,
  useTutorialStore,
} from '../store/tutorialStore';
import { SetupWizardModal } from './SetupWizardModal';

interface PopoverGeometry {
  hasTarget: boolean;
  ringStyle: React.CSSProperties;
  popoverStyle: React.CSSProperties;
}

const DEFAULT_GEOMETRY: PopoverGeometry = {
  hasTarget: false,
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

  useEffect(() => {
    window.__secretaryTutorialBridge = {
      syncTutorial: (nextState) => {
        setTutorialOverlayState(nextState);
      },
      syncSetupWizard: (nextState) => {
        setSetupWizardViewState(nextState);
      },
    };
    return () => {
      if (window.__secretaryTutorialBridge) {
        delete window.__secretaryTutorialBridge;
      }
    };
  }, []);

  const step = tutorial.isActive ? tutorial.steps[tutorial.currentStep] : undefined;

  const measureGeometry = useCallback(() => {
    if (!tutorial.isActive || !step) {
      setGeometry(DEFAULT_GEOMETRY);
      return;
    }

    const targetEl = step.selector ? document.querySelector<HTMLElement>(step.selector) : null;
    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    const computed = targetEl && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(targetEl)
      : null;
    const isVisible = Boolean(
      targetEl &&
        rect &&
        rect.width > 0 &&
        rect.height > 0 &&
        (!computed || (computed.display !== 'none' && computed.visibility !== 'hidden'))
    );

    if (!isVisible || !rect) {
      setGeometry(DEFAULT_GEOMETRY);
      return;
    }

    const padding = 6;
    const targetHeight = Math.min(rect.height, Math.max(120, window.innerHeight * 0.45));
    const popoverWidth = 340;
    const popoverHeight = popoverRef.current?.offsetHeight || 180;

    let top: number;
    if (rect.top + targetHeight + popoverHeight + 20 < window.innerHeight) {
      top = rect.top + targetHeight + 12;
    } else if (rect.top - popoverHeight - 12 > 0) {
      top = rect.top - popoverHeight - 12;
    } else {
      top = Math.max(16, (window.innerHeight - popoverHeight) / 2);
    }

    let left = rect.left + rect.width / 2 - popoverWidth / 2;
    left = Math.max(16, Math.min(left, window.innerWidth - popoverWidth - 16));
    top = Math.max(16, Math.min(top, window.innerHeight - popoverHeight - 16));

    setGeometry({
      hasTarget: true,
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
    window.addEventListener('resize', measureGeometry);
    return () => {
      window.removeEventListener('resize', measureGeometry);
    };
  }, [tutorial.isActive, measureGeometry]);

  const ctrl = () => window.TutorialController;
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
                className={`tutorial-popover${!geometry.hasTarget ? ' tutorial-popover-centered' : ''}`}
                style={geometry.hasTarget ? geometry.popoverStyle : undefined}
                role="dialog"
                aria-modal={isLast || isFirst ? 'true' : undefined}
                aria-labelledby="tutorial-popover-title"
              >
                <div className="tutorial-popover-header">
                  <h4 id="tutorial-popover-title" className="tutorial-popover-title">
                    {t(step.titleKey)}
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

                <div className="tutorial-popover-body">{t(step.textKey)}</div>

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
                    ) : step.id === 'create-block' ? (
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
                    ) : step.id === 'open-block' ? (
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
