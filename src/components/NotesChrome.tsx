import React, { useCallback, useEffect, useLayoutEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import { initHiddenDisplay } from './ui/imperativeRefs';
import {
  syncBreadcrumbBarStore,
  syncScrollHudStore,
  syncWorkstreamBarStore,
  useNotesChromeState,
} from '../store/notesChromeStore';

const WORKSTREAM_SVG = (
  <svg
    className="app-icon"
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ verticalAlign: 'middle' }}
    aria-hidden="true"
  >
    <circle cx="18" cy="18" r="3" />
    <circle cx="6" cy="6" r="3" />
    <path d="M6 9v12" />
    <path d="M18 9a9 9 0 0 0-9 9" />
  </svg>
);

const FOLDER_SVG = (
  <svg
    className="app-icon"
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
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const BOOK_OPEN_SVG = (
  <svg
    className="app-icon"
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
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const CHEVRON_DOWN_SVG = (
  <svg
    className="app-icon"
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
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

/**
 * Registers `window.__secretaryNotesChromeBridge` and runs initial hydration effects.
 */
export function NotesChromeBridgeHost(): null {
  const { scrollHud } = useNotesChromeState();

  useLayoutEffect(() => {
    window.__secretaryNotesChromeBridge = {
      syncWorkstreamBar: syncWorkstreamBarStore,
      syncBreadcrumbBar: syncBreadcrumbBarStore,
      syncScrollHud: syncScrollHudStore,
    };

    return () => {
      delete window.__secretaryNotesChromeBridge;
    };
  }, []);

  useEffect(() => {
    window.renderNotesWorkstreamBar?.();
    window.renderNotesBreadcrumbBar?.();
  }, []);

  useEffect(() => {
    const hud = document.getElementById('notes-scroll-hud');
    if (!hud) return;
    hud.style.display = scrollHud.active ? 'inline-flex' : 'none';
    if (scrollHud.topPos !== null) {
      hud.style.top = `${Math.round(scrollHud.topPos)}px`;
    }
    hud.classList.toggle('visible', scrollHud.visible);
  }, [scrollHud]);

  return null;
}

/**
 * Workstream Filter Bar rendered inside `.topbar` below `#topbar-sub-row`.
 */
export function NotesWorkstreamBar(): React.ReactElement {
  const { workstreamBar } = useNotesChromeState();
  const { t } = useI18n();
  const isAllWsActive = !workstreamBar.activeWorkstream;

  return (
    <div id="notes-workstream-bar" className="notes-workstream-bar" ref={initHiddenDisplay}>
      <div id="notes-workstream-bar-inner" className="notes-workstream-bar-inner">
        <span className="notes-ws-bar-label" data-react-notes-ws-bar="true">
          {WORKSTREAM_SVG} <span>{t('notes.workstreamsBarTitle', 'Workstreams')}:</span>
        </span>
        <button
          type="button"
          className={`notes-ws-chip${isAllWsActive ? ' active' : ''}`}
          onClick={() => void window.clearFilter?.()}
          title={t('notes.filterAllWorkstreams', 'All Workstreams')}
        >
          <span>{t('board.all', 'All')}</span>
        </button>
        {workstreamBar.workstreams.map((ws) => {
          const isActive = workstreamBar.activeWorkstream === ws;
          return (
            <button
              key={ws}
              type="button"
              className={`notes-ws-chip${isActive ? ' active' : ''}`}
              onClick={() => void window.setFilter?.('workstream', ws)}
              title={t('board.filterLane', 'Filter by {value}', { value: ws })}
            >
              {WORKSTREAM_SVG}
              <span>{ws}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Notes Breadcrumb Bar and Timeline Scroll HUD rendered inside `#app-main`.
 */
export function NotesMainChrome(): React.ReactElement {
  const { breadcrumbBar, scrollHud } = useNotesChromeState();
  const { t } = useI18n();

  const initBreadcrumbHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.reactBreadcrumbHostInit) return;
    el.dataset.reactBreadcrumbHostInit = '1';
    el.style.display = 'none';
    el.style.margin = '0.5rem 1rem 0.75rem';
    el.style.padding = '0.55rem 1rem';
    el.style.background = 'color-mix(in srgb, var(--card-bg) 96%, transparent)';
    el.style.backdropFilter = 'blur(12px)';
    (el.style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter = 'blur(12px)';
    el.style.border = '1px solid var(--border-color)';
    el.style.borderRadius = 'var(--radius-md, 8px)';
    el.style.boxShadow = 'var(--shadow-sm)';
    el.style.fontSize = '0.82rem';
    el.style.fontWeight = '600';
    el.style.color = 'var(--text-muted)';
  }, []);

  const initScrollHudHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.reactScrollHudHostInit) return;
    el.dataset.reactScrollHudHostInit = '1';
    el.className = 'notes-scroll-hud';
    el.style.display = 'none';
  }, []);

  const breadcrumbTooltip = t('notes.breadcrumbTooltip', 'Select group or section');

  const openDropdown = (
    e: React.MouseEvent<HTMLButtonElement>,
    levelType: 'group' | 'tag' | 'target',
  ) => {
    window.showBreadcrumbDropdown?.(
      {
        stopPropagation: () => e.stopPropagation(),
        currentTarget: e.currentTarget,
      },
      levelType,
    );
  };

  return (
    <>
      <div id="notes-breadcrumb-bar" className="notes-breadcrumb-bar" ref={initBreadcrumbHost}>
        <button
          type="button"
          className="breadcrumb-item"
          data-react-notes-breadcrumb="true"
          onClick={(e) => openDropdown(e, 'group')}
          title={breadcrumbTooltip}
        >
          {FOLDER_SVG} <span>{t('notes.allGroups', 'All Groups')}</span>{' '}
          <span style={{ fontSize: '0.7rem', opacity: 0.7, marginLeft: '2px' }}>
            {CHEVRON_DOWN_SVG}
          </span>
        </button>

        {breadcrumbBar.activeGroup && (
          <>
            <span className="breadcrumb-sep">›</span>
            <button
              type="button"
              className="breadcrumb-item active"
              style={{
                color: breadcrumbBar.groupColorText || undefined,
                cursor: 'pointer',
              }}
              onClick={(e) => openDropdown(e, 'group')}
              title={breadcrumbTooltip}
            >
              {breadcrumbBar.activeGroup}{' '}
              <span style={{ fontSize: '0.7rem', opacity: 0.7, marginLeft: '2px' }}>
                {CHEVRON_DOWN_SVG}
              </span>
            </button>
          </>
        )}

        {breadcrumbBar.activeFilterValue && (
          <>
            <span className="breadcrumb-sep">›</span>
            <button
              type="button"
              className="breadcrumb-item active"
              style={{ cursor: 'pointer' }}
              onClick={(e) => openDropdown(e, 'tag')}
              title={breadcrumbTooltip}
            >
              {breadcrumbBar.activeFilterValue}{' '}
              <span style={{ fontSize: '0.7rem', opacity: 0.7, marginLeft: '2px' }}>
                {CHEVRON_DOWN_SVG}
              </span>
            </button>
          </>
        )}

        {breadcrumbBar.readerTargetValue && (
          <>
            <span className="breadcrumb-sep">›</span>
            <button
              type="button"
              className="breadcrumb-item active"
              style={{ color: 'var(--accent)', cursor: 'pointer' }}
              onClick={(e) => openDropdown(e, 'target')}
              title={breadcrumbTooltip}
            >
              {BOOK_OPEN_SVG} <span>{breadcrumbBar.readerTargetValue}</span>{' '}
              <span style={{ fontSize: '0.7rem', opacity: 0.7, marginLeft: '2px' }}>
                {CHEVRON_DOWN_SVG}
              </span>
            </button>
          </>
        )}
      </div>

      <div id="notes-scroll-hud" ref={initScrollHudHost}>
        <button
          type="button"
          className="notes-scroll-hud-btn"
          data-react-notes-scroll-hud="true"
          onClick={() => window.scrollToTodayNotes?.()}
          title={t(
            'notes.scrollIndicatorTooltip',
            'Current timeline position. Click to jump to today.',
          )}
        >
          <span className="notes-scroll-hud-label" id="notes-scroll-hud-label">
            {scrollHud.label}
          </span>
          <span
            className="notes-scroll-hud-today"
            id="notes-scroll-hud-today"
            style={{ display: scrollHud.isToday ? 'inline-flex' : 'none' }}
          >
            {t('planner.today', 'Today')}
          </span>
        </button>
      </div>
    </>
  );
}

/**
 * Composite Notes chrome UI rendering Workstream Filter Bar, Breadcrumb Bar,
 * and Timeline Scroll HUD together (used in standalone unit tests).
 */
export function NotesChrome(): React.ReactElement {
  return (
    <>
      <NotesChromeBridgeHost />
      <NotesWorkstreamBar />
      <NotesMainChrome />
    </>
  );
}
