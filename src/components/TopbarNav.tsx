import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
import {
  setActiveTabStore,
  useActiveTab,
} from '../store/navigationStore';

const ID_TO_TAB: Record<string, string> = {
  'tab-planner': 'planner',
  'tab-todos-mode': 'todos',
  'tab-retro': 'retro',
  'tab-notes': 'notes',
  'tab-decisions': 'decisions',
  'tab-team': 'team',
  'btn-prefs-icon': 'prefs',
};

function readInitialDomState(): {
  initialTab: string | null;
  installDisplay: string;
  dailyReviewDisplay: string;
} {
  if (typeof document === 'undefined') {
    return { initialTab: null, installDisplay: 'none', dailyReviewDisplay: 'none' };
  }
  const row = document.getElementById('topbar-main-row');
  if (!row || row.dataset.reactSlotCleared === 'true') {
    return { initialTab: null, installDisplay: 'none', dailyReviewDisplay: 'none' };
  }
  const activeEl = row.querySelector('.tab-btn.active, #btn-prefs-icon.active');
  const initialTab = activeEl?.id && ID_TO_TAB[activeEl.id] ? ID_TO_TAB[activeEl.id] : null;
  const installEl = document.getElementById('btn-install-app');
  const dailyEl = document.getElementById('tab-daily-review-btn');
  return {
    initialTab,
    installDisplay: installEl ? installEl.style.display || 'none' : 'none',
    dailyReviewDisplay: dailyEl ? dailyEl.style.display || 'none' : 'none',
  };
}

/**
 * React Primary Topbar Navigation Shell portaled into #topbar-main-row.
 * Registers `window.__secretaryTopbarBridge` and subscribes to `StateBus` `'nav:tab'`
 * and `'i18n:change'` so active states and localized labels update declaratively.
 */
export function TopbarNav(): React.ReactElement {
  const activeTab = useActiveTab();
  const { lang, t } = useI18n();

  const initialSnapshotRef = useRef<ReturnType<typeof readInitialDomState> | null>(null);
  if (initialSnapshotRef.current === null) {
    initialSnapshotRef.current = readInitialDomState();
  }

  const retroHoverRef = useRef<HTMLDivElement | null>(null);
  const aiBtnRef = useRef<HTMLButtonElement | null>(null);
  const tabInitRef = useRef(false);

  useLayoutEffect(() => {
    if (tabInitRef.current) return;
    tabInitRef.current = true;
    const initial = initialSnapshotRef.current;
    if (initial?.initialTab) {
      setActiveTabStore(initial.initialTab);
    }
  }, []);

  const initInstallBtn = useCallback((el: HTMLButtonElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = initialSnapshotRef.current?.installDisplay || 'none';
    }
  }, []);

  const initDailyReviewBtn = useCallback((el: HTMLButtonElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = initialSnapshotRef.current?.dailyReviewDisplay || 'none';
    }
  }, []);

  const initRetroHover = useCallback((el: HTMLDivElement | null) => {
    retroHoverRef.current = el;
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const setAiBtnRef = useCallback((el: HTMLButtonElement | null) => {
    aiBtnRef.current = el;
    if (el) {
      const floatingChat = document.getElementById('floating-secretary-chat');
      if (floatingChat) {
        el.classList.toggle('active', floatingChat.classList.contains('is-open'));
      }
    }
  }, []);

  useEffect(() => {
    window.__secretaryTopbarBridge = {
      setActiveTab: setActiveTabStore,
    };

    const unsubscribe =
      window.StateBus?.on?.('nav:tab', (payload) => {
        const nextTab = (payload as { tab?: string } | undefined)?.tab;
        if (nextTab) {
          setActiveTabStore(nextTab);
        }
      }) || (() => {});

    window.updateCloudSyncStatusUI?.();
    window.updateRetroFlashAndHoverState?.();

    return () => {
      unsubscribe();
      delete window.__secretaryTopbarBridge;
    };
  }, []);

  useEffect(() => {
    window.updateRetroFlashAndHoverState?.();
    const floatingChat = document.getElementById('floating-secretary-chat');
    if (aiBtnRef.current && floatingChat) {
      aiBtnRef.current.classList.toggle('active', floatingChat.classList.contains('is-open'));
    }
  }, [activeTab, lang]);

  const handleRowDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      window.AppBridge?.isElectron &&
      target &&
      !target.closest('button, input, select, textarea, a, .tab-item, [role="button"]')
    ) {
      window.AppBridge.windowControls?.toggleMaximize?.();
    }
  };

  return (
    <PortalSlot targetId="topbar-main-row" clearOnMount>
      <div
        className="topbar-title-wrap"
        data-react-topbar="true"
        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        onDoubleClick={handleRowDoubleClick}
      >
        <span
          className="topbar-title"
          onClick={() => window.OmnibarController?.open()}
          style={{ cursor: 'pointer' }}
          title={t('omnibar.inputPlaceholder', 'What do you want to do?')}
        >
          <img className="topbar-logo" src="icon.svg" alt="" />
          Secretary
        </span>
        <button
          ref={setAiBtnRef}
          type="button"
          id="btn-topbar-ai"
          className="topbar-ai-btn"
          onClick={() => window.toggleFloatingChat?.()}
          title={t('editor.aiFloatingBtnTooltip', 'Open Secretary AI floating assistant')}
        >
          AI
        </button>
      </div>

      <button
        type="button"
        className={`tab-btn${activeTab === 'planner' ? ' active' : ''}`}
        id="tab-planner"
        onClick={() => void window.switchTab?.('planner')}
        title={t('topbar.plannerTooltip', 'Switch to the weekly planner view to schedule calls, tasks, and meetings')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.planner', 'Planner')}</span>
      </button>

      <button
        type="button"
        className={`tab-btn${activeTab === 'todos' ? ' active' : ''}`}
        id="tab-todos-mode"
        onClick={() => void window.switchTab?.('todos')}
        title={t('topbar.todosTooltip', 'Switch to the tasks board to organize your actions by priority')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.todos', 'Todos')}</span>
      </button>

      <div
        className="retro-tab-wrapper"
        id="tab-retro-wrapper"
        onMouseEnter={() => window.showRetroHoverCard?.()}
        onMouseLeave={() => window.hideRetroHoverCard?.()}
      >
        <button
          type="button"
          className={`tab-btn${activeTab === 'retro' ? ' active' : ''}`}
          id="tab-retro"
          onClick={() => void window.switchTab?.('retro')}
          title={t(
            'topbar.retroTooltip',
            'Switch to the retrospective module to scan weekly highlights, task velocity, and technical debt',
          )}
        >
          <span className="tab-btn-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </span>
          <span className="tab-btn-label">{t('topbar.retro', 'Retrospective')}</span>
        </button>
        <div
          ref={initRetroHover}
          className="retro-hover-card"
          id="retro-hover-card"
          role="tooltip"
          aria-live="polite"
          onMouseEnter={() => window.showRetroHoverCard?.()}
          onMouseLeave={() => window.hideRetroHoverCard?.()}
        />
      </div>

      <button
        type="button"
        className={`tab-btn${activeTab === 'notes' ? ' active' : ''}`}
        id="tab-notes"
        onClick={() => void window.switchTab?.('notes')}
        title={t('topbar.notesTooltip', 'Switch to the notes board to browse and edit your Markdown files')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.notes', 'Notes')}</span>
      </button>

      <button
        type="button"
        className={`tab-btn${activeTab === 'decisions' ? ' active' : ''}`}
        id="tab-decisions"
        onClick={() => void window.switchTab?.('decisions')}
        title={t('topbar.workstreamsTooltip', 'View and manage workstreams, topics, and strategic decisions')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="18" cy="18" r="3" />
            <circle cx="6" cy="6" r="3" />
            <path d="M6 9v12" />
            <path d="M18 9a9 9 0 0 0-9 9" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.workstreams', 'Workstreams')}</span>
      </button>

      <button
        type="button"
        className={`tab-btn${activeTab === 'team' ? ' active' : ''}`}
        id="tab-team"
        onClick={() => void window.switchTab?.('team')}
        title={t('topbar.teamTooltip', 'Switch to the teams dashboard to view active collaborators')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.team', 'Team')}</span>
      </button>

      <button
        ref={initDailyReviewBtn}
        type="button"
        className={`tab-btn${activeTab === 'daily-review' ? ' active' : ''}`}
        id="tab-daily-review-btn"
        onClick={() => window.startDailyReview?.()}
        title={t('retro.startDailyReviewBtnTooltip', 'Launch the end-of-day Daily Review wizard for today')}
      >
        <span className="tab-btn-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </span>
        <span className="tab-btn-label">{t('topbar.dailyReview', 'Daily Review')}</span>
      </button>

      <span className="spacer" />

      <button
        type="button"
        className="topbar-icon-btn"
        id="btn-tutorial-icon"
        onClick={() => window.startTutorial?.()}
        title={t('prefs.tutorialDesc', 'Launches the guided walkthrough introducing key views, keyboard shortcuts, and board features.')}
        aria-label={t('prefs.interactiveTutorial', 'Interactive Tutorial')}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      </button>

      <button
        ref={initInstallBtn}
        type="button"
        className="topbar-icon-btn"
        id="btn-install-app"
        onClick={() => window.PwaManager?.promptInstall()}
        title={t('pwa.installTooltip', 'Install Secretary as a standalone desktop application')}
        aria-label={t('pwa.installApp', 'Install App')}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>

      <button
        type="button"
        className="topbar-icon-btn"
        id="btn-cloud-sync-status"
        onClick={() => window.openCloudSyncModalOrPrefs?.()}
        title={t('sync.statusTooltip', 'Cloud sync and storage status')}
        aria-label={t('sync.statusTooltip', 'Cloud sync and storage status')}
      >
        <span id="cloud-sync-icon-wrap" style={{ display: 'inline-flex', alignItems: 'center' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
          </svg>
        </span>
      </button>

      <button
        type="button"
        className={`topbar-icon-btn${activeTab === 'prefs' ? ' active' : ''}`}
        id="btn-prefs-icon"
        onClick={() => void window.switchTab?.('prefs')}
        title={t('topbar.prefsTooltip', 'Open the settings and preferences configuration panel')}
        aria-label={t('topbar.prefsTitle', 'Preferences')}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>

      <button
        type="button"
        className="topbar-icon-btn"
        id="btn-topbar-logoff"
        onClick={() => window.handleLogOffUI?.()}
        title={t('sync.logOffTooltip', 'Log off from current session')}
        aria-label={t('sync.logOffTooltip', 'Log off from current session')}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      </button>
    </PortalSlot>
  );
}
