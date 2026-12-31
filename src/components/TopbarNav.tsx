import React, { useCallback, useEffect, useRef } from 'react';
import { DownloadIcon, HelpCircleIcon, LogOutIcon, SearchIcon, SettingsIcon } from './ui/Icons';
import { MoreMenu } from './ui/MoreMenu';
import { useI18n } from '../bridge/useI18n';
import { navigateTab } from '../hooks/useAppUI';
import { RetroHoverCard } from './RetroHoverCard';
import { useActiveTab } from '../store/navigationStore';
import {
  registerTopbarAiButton,
  registerTopbarMainRowElement,
  useCloudSyncUiState,
  useIsFloatingChatOpen,
  usePwaInstallable,
  useRetroFlashActive,
} from '../store/appChromeStore';
import { registerRetroTabButton } from '../store/retroHoverStore';
import {
  getTutorialTargetRefRegistrar,
  registerTutorialTargetElement,
  useTutorialStore,
} from '../store/tutorialStore';
import { toggleWindowMaximizeIfElectron } from '../services/platformGateway';
import { buildCloudSyncVisual } from './cloudSyncDisplay';
import { isPhone } from '../services/touch';

/**
 * React Primary Topbar Navigation Shell portaled into #topbar-main-row.
 * The shared `activeTab` and `StateBus` `'i18n:change'` drive the active states and labels.
 */
export function TopbarNav(): React.ReactElement {
  const activeTab = useActiveTab();
  const { lang, t } = useI18n();
  const cloudSync = useCloudSyncUiState();
  const pwaInstallable = usePwaInstallable();
  const isFloatingChatOpen = useIsFloatingChatOpen();
  const retroFlashActive = useRetroFlashActive();
  const { tutorial } = useTutorialStore();
  const cloudVisual = buildCloudSyncVisual(cloudSync, t);

  useEffect(() => {
    window.updateCloudSyncStatusUI?.();
    window.updateRetroFlashAndHoverState?.();
    window.PwaManager?.updateInstallUI?.();
  }, []);

  useEffect(() => {
    window.updateRetroFlashAndHoverState?.();
  }, [activeTab, lang]);

  // The row gets tighter until everything fits: first without icons and app name, then only the open tab keeps its name
  const rowRef = useRef<HTMLDivElement | null>(null);
  const setRow = useCallback((el: HTMLDivElement | null) => {
    rowRef.current = el;
    registerTopbarMainRowElement(el);
  }, []);
  useEffect(() => {
    const row = rowRef.current;
    if (!row || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => {
      delete row.dataset.fit;
      if (isPhone()) return;
      for (const step of ['tight', 'icons']) {
        if (row.scrollWidth <= row.clientWidth) return;
        row.dataset.fit = step;
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    fit();
    return () => observer.disconnect();
  }, [activeTab, lang, pwaInstallable]);

  const handleRowDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      !target.closest('button, input, select, textarea, a, .tab-item, [role="button"]')
    ) {
      toggleWindowMaximizeIfElectron();
    }
  };

  // On a phone the top bar names the screen, and the menu holds what is rarely needed
  const screenTitle = {
    planner: t('topbar.planner', 'Planner'),
    todos: t('topbar.todos', 'Todos'),
    retro: t('topbar.retro', 'Retrospective'),
    notes: t('topbar.notes', 'Notes'),
    decisions: t('topbar.workstreams', 'Workstreams'),
    team: t('topbar.team', 'Team'),
    prefs: t('topbar.prefsTitle', 'Preferences'),
    'daily-review': t('topbar.dailyReview', 'Daily Review'),
  }[activeTab as string] || 'Secretary';

  return (
    <div
      ref={setRow}
      className="topbar-row topbar-main-row"
      id="topbar-main-row"
      onDoubleClick={handleRowDoubleClick}
    >
      <h1 className="phone-screen-title">{screenTitle}</h1>
      <div
        className="topbar-title-wrap"
        data-react-topbar="true"
        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
      >
        <span
          ref={getTutorialTargetRefRegistrar('.topbar-title')}
          className="topbar-title"
          onClick={() => window.OmnibarController?.open()}
          style={{ cursor: 'pointer' }}
          title={t('omnibar.inputPlaceholder', 'What do you want to do?')}
        >
          <img className="topbar-logo" src="icon.svg" alt="" />
          <SearchIcon size={20} className="topbar-title-search" />
          <span className="topbar-title-text">Secretary</span>
        </span>
        <button
          ref={registerTopbarAiButton}
          type="button"
          id="btn-topbar-ai"
          className={`topbar-ai-btn${isFloatingChatOpen ? ' active' : ''}`}
          onClick={() => window.toggleFloatingChat?.()}
          title={t('editor.aiFloatingBtnTooltip', 'Open Secretary AI floating assistant')}
        >
          AI
        </button>
      </div>

      <div className="topbar-tabs">
        <button
          ref={getTutorialTargetRefRegistrar('#tab-planner')}
          type="button"
          className={`tab-btn${activeTab === 'planner' ? ' active' : ''}`}
          id="tab-planner"
          onClick={() => navigateTab('planner')}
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
          ref={getTutorialTargetRefRegistrar('#tab-todos-mode')}
          type="button"
          className={`tab-btn${activeTab === 'todos' ? ' active' : ''}`}
          id="tab-todos-mode"
          onClick={() => navigateTab('todos')}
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
            ref={(el) => {
              registerRetroTabButton(el);
              registerTutorialTargetElement('#tab-retro', el);
            }}
            type="button"
            className={`tab-btn${activeTab === 'retro' ? ' active' : ''}${retroFlashActive ? ' retro-flash-active' : ''}`}
            id="tab-retro"
            onClick={() => navigateTab('retro')}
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
          <RetroHoverCard />
        </div>

        <button
          ref={getTutorialTargetRefRegistrar('#tab-notes')}
          type="button"
          className={`tab-btn${activeTab === 'notes' ? ' active' : ''}`}
          id="tab-notes"
          onClick={() => navigateTab('notes')}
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
          ref={getTutorialTargetRefRegistrar('#tab-decisions')}
          type="button"
          className={`tab-btn${activeTab === 'decisions' ? ' active' : ''}`}
          id="tab-decisions"
          onClick={() => navigateTab('decisions')}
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
          ref={getTutorialTargetRefRegistrar('#tab-team')}
          type="button"
          className={`tab-btn${activeTab === 'team' ? ' active' : ''}`}
          id="tab-team"
          onClick={() => navigateTab('team')}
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
          style={{ display: 'none' }}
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
      </div>

      <span className="spacer" />

      <button
        type="button"
        className={`topbar-icon-btn${tutorial.isActive ? ' active' : ''}`}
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
        style={{ display: pwaInstallable ? 'inline-flex' : 'none' }}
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
        style={cloudVisual.topbarColor ? { color: cloudVisual.topbarColor } : undefined}
        onClick={() => window.openCloudSyncModalOrPrefs?.()}
        title={cloudVisual.tooltip}
        aria-label={cloudVisual.tooltip}
      >
        <span id="cloud-sync-icon-wrap" style={{ display: 'inline-flex', alignItems: 'center' }}>
          {cloudVisual.renderStatusIcon(15)}
        </span>
      </button>

      <button
        type="button"
        className={`topbar-icon-btn${activeTab === 'prefs' ? ' active' : ''}`}
        id="btn-prefs-icon"
        onClick={() => navigateTab('prefs')}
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

      <MoreMenu
        id="btn-topbar-more"
        items={[
          { id: 'prefs', label: t('topbar.prefsTitle', 'Preferences'), icon: <SettingsIcon size={18} />, closeBeforeSelect: true, onSelect: () => navigateTab('prefs') },
          { id: 'tutorial', label: t('prefs.interactiveTutorial', 'Interactive Tutorial'), icon: <HelpCircleIcon size={18} />, closeBeforeSelect: true, onSelect: () => void window.startTutorial?.() },
          ...(pwaInstallable
            ? [{ id: 'install', label: t('pwa.installApp', 'Install App'), icon: <DownloadIcon size={18} />, closeBeforeSelect: true, onSelect: () => void window.PwaManager?.promptInstall() }]
            : []),
          { kind: 'separator', id: 'sep' },
          { id: 'logoff', label: t('sync.logOffBtn', 'Log Off'), icon: <LogOutIcon size={18} />, closeBeforeSelect: true, onSelect: () => void window.handleLogOffUI?.() },
        ]}
      />
    </div>
  );
}
