import React, { useCallback, useEffect, useRef } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  clearFocusPipCelebration,
  startFocusPip,
  stopFocusPip,
  tickFocusPip,
  toggleFocusPipRunning,
  triggerFocusPipCelebration,
  useFocusPipState,
} from '../store/focusPipStore';

function formatDigits(secondsRemaining: number): string {
  const mins = Math.floor(secondsRemaining / 60);
  const secs = secondsRemaining % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * React Focus Mode Mini PiP HUD portaled into #focus-pip-hud.
 * Registers `window.__secretaryFocusPipBridge` and manages countdown interval,
 * pause/resume, celebration burst, and window close cleanly.
 */
export function FocusPipHud(): React.ReactElement {
  const { active, taskLabel, secondsRemaining, isRunning, celebrating } = useFocusPipState();
  const { t } = useI18n();
  const notifiedZeroRef = useRef(false);

  const handleClose = useCallback(() => {
    stopFocusPip();
    if (window.AppBridge?.windowControls?.close) {
      window.AppBridge.windowControls.close();
    } else if (typeof window !== 'undefined' && typeof window.close === 'function') {
      try {
        window.close();
      } catch {
        // Ignore window.close restrictions in non-popup tabs
      }
    }
  }, []);

  useEffect(() => {
    window.__secretaryFocusPipBridge = {
      renderFocusPipHud: (label?: string) => {
        notifiedZeroRef.current = false;
        startFocusPip(label || '');
      },
      toggleFocusPipTimer: () => {
        toggleFocusPipRunning();
      },
      closeFocusPipWindow: handleClose,
      triggerCelebration: () => {
        triggerFocusPipCelebration();
      },
    };

    return () => {
      delete window.__secretaryFocusPipBridge;
    };
  }, [handleClose]);

  useEffect(() => {
    if (!active || !isRunning || secondsRemaining <= 0) return;
    const interval = setInterval(() => {
      tickFocusPip();
    }, 1000);
    return () => clearInterval(interval);
  }, [active, isRunning, secondsRemaining]);

  useEffect(() => {
    if (!celebrating) {
      if (secondsRemaining > 0) {
        notifiedZeroRef.current = false;
      }
      return;
    }

    if (!notifiedZeroRef.current) {
      notifiedZeroRef.current = true;
      if (window.AppBridge?.notifications?.show) {
        window.AppBridge.notifications.show('Secretary', {
          body: t('focus.completedNotification', 'Focus session complete! Take a break.'),
        });
      }
    }

    const burstTimer = setTimeout(() => {
      clearFocusPipCelebration();
    }, 2000);
    return () => clearTimeout(burstTimer);
  }, [celebrating, secondsRemaining, t]);

  return (
    <div id="focus-pip-hud">
      <div className="focus-pip-hud-top" data-react-focus-pip="true">
        <span className="focus-pip-hud-title" id="focus-pip-hud-title">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ verticalAlign: 'middle', marginRight: '4px' }}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          {t('focus.session', 'Focus Session')}
        </span>
        <div className="focus-pip-hud-controls">
          <button
            type="button"
            className="focus-pip-btn"
            id="btn-pip-toggle-timer"
            onClick={() => toggleFocusPipRunning()}
            title={t('focus.pauseResume', 'Pause or resume timer')}
            aria-label={t('focus.pauseResume', 'Pause or resume timer')}
          >
            {isRunning ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            className="focus-pip-btn"
            id="btn-pip-close"
            onClick={handleClose}
            title={t('focus.closeHud', 'Close Mini HUD')}
            aria-label={t('focus.closeHud', 'Close Mini HUD')}
          >
            <svg
              width="12"
              height="12"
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
      </div>

      <div className="focus-pip-timer-display">
        <div
          className="focus-pip-digits"
          id="focus-pip-digits"
          style={secondsRemaining === 0 && active ? { color: '#10b981' } : undefined}
        >
          {formatDigits(secondsRemaining)}
        </div>
        <div className="focus-pip-task-label" id="focus-pip-task-label">
          {taskLabel || t('focus.deepWork', 'Deep Work Focus')}
        </div>
      </div>

      {celebrating && (
        <div className="focus-celebration-burst">
          🎉 <span style={{ fontWeight: 'bold', marginLeft: '4px' }}>{t('focus.cycleComplete', 'Cycle Complete!')}</span>
        </div>
      )}
    </div>
  );
}
