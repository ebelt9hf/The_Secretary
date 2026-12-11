import React, { useEffect, useLayoutEffect } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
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
 * React Notes chrome UI portaling into #notes-workstream-bar-inner,
 * #notes-breadcrumb-bar, and #notes-scroll-hud.
 */
export function NotesChrome(): React.ReactElement {
  const { workstreamBar, breadcrumbBar, scrollHud } = useNotesChromeState();
  const { t } = useI18n();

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

  const breadcrumbTooltip = t('notes.breadcrumbTooltip', 'Select group or section');
  const isAllWsActive = !workstreamBar.activeWorkstream;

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
      <PortalSlot targetId="notes-workstream-bar-inner" clearOnMount>
        <>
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
        </>
      </PortalSlot>

      <PortalSlot targetId="notes-breadcrumb-bar" clearOnMount>
        <>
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
        </>
      </PortalSlot>

      <PortalSlot targetId="notes-scroll-hud" clearOnMount>
        <>
          <span
            className="notes-scroll-hud-label"
            id="notes-scroll-hud-label"
            data-react-notes-scroll-hud="true"
          >
            {scrollHud.label}
          </span>
          <span
            className="notes-scroll-hud-today"
            id="notes-scroll-hud-today"
            style={{ display: scrollHud.isToday ? 'inline-flex' : 'none' }}
          >
            {t('planner.today', 'Today')}
          </span>
        </>
      </PortalSlot>
    </>
  );
}
