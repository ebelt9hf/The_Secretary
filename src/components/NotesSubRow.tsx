import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
import {
  refreshFilterBarStore,
  setNotesToolbarState,
  toggleNotesFilterBarStore,
  useNotesToolbarState,
} from '../store/notesToolbarStore';

interface InitialSubRowDomState {
  viewMode: 'map' | 'reader';
  searchQuery: string;
  searchInContent: boolean;
  searchCaseSensitive: boolean;
  searchRegex: boolean;
  folderName: string;
}

function readInitialSubRowDomState(): InitialSubRowDomState {
  if (typeof document === 'undefined') {
    return {
      viewMode: 'map',
      searchQuery: '',
      searchInContent: true,
      searchCaseSensitive: false,
      searchRegex: false,
      folderName: '',
    };
  }
  const subRow = document.getElementById('topbar-sub-row');
  if (!subRow || subRow.dataset.reactSlotCleared === 'true') {
    return {
      viewMode: 'map',
      searchQuery: '',
      searchInContent: true,
      searchCaseSensitive: false,
      searchRegex: false,
      folderName: '',
    };
  }
  const readerActive = document.getElementById('btn-notes-view-reader')?.classList.contains('active');
  const searchInput = document.getElementById('note-search') as HTMLInputElement | null;
  const contentOn = document.getElementById('search-content-toggle')?.classList.contains('on');
  const caseOn = document.getElementById('search-case-toggle')?.classList.contains('on');
  const regexOn = document.getElementById('search-regex-toggle')?.classList.contains('on');
  const folderName = document.getElementById('folder-name')?.textContent || '';
  return {
    viewMode: readerActive ? 'reader' : 'map',
    searchQuery: searchInput?.value || '',
    searchInContent: contentOn !== undefined ? contentOn : true,
    searchCaseSensitive: Boolean(caseOn),
    searchRegex: Boolean(regexOn),
    folderName,
  };
}

/**
 * React Notes Sub-Row Toolbar portaled into #topbar-sub-row.
 * Registers `window.__secretaryNotesToolbarBridge` and coordinates with
 * `app-board.js` and `updateSubRowVisibility()`.
 */
export function NotesSubRow(): React.ReactElement {
  const {
    viewMode,
    searchQuery,
    searchInContent,
    searchCaseSensitive,
    searchRegex,
    filterBarOpen,
  } = useNotesToolbarState();
  const { t } = useI18n();

  const initialRef = useRef<InitialSubRowDomState | null>(null);
  if (initialRef.current === null) {
    initialRef.current = readInitialSubRowDomState();
  }
  const syncedInitialRef = useRef(false);

  useLayoutEffect(() => {
    if (syncedInitialRef.current) return;
    syncedInitialRef.current = true;
    const init = initialRef.current;
    if (init) {
      setNotesToolbarState({
        viewMode: init.viewMode,
        searchQuery: init.searchQuery,
        searchInContent: init.searchInContent,
        searchCaseSensitive: init.searchCaseSensitive,
        searchRegex: init.searchRegex,
      });
    }
  }, []);

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const initFolderName = useCallback((el: HTMLSpanElement | null) => {
    if (el && !el.dataset.reactFolderInit) {
      el.dataset.reactFolderInit = '1';
      if (initialRef.current?.folderName) {
        el.textContent = initialRef.current.folderName;
      }
    }
  }, []);

  useEffect(() => {
    window.__secretaryNotesToolbarBridge = {
      syncViewMode: (mode: 'map' | 'reader') => setNotesToolbarState({ viewMode: mode }),
      syncSearchOptions: (opts) => setNotesToolbarState(opts),
      toggleFilterBar: () => toggleNotesFilterBarStore(),
      refreshFilterBar: () => refreshFilterBarStore(),
      hideFilterBar: () => setNotesToolbarState({ filterBarOpen: false }),
    };

    window.updateSubRowVisibility?.();
    window.updateActiveFilterChip?.();

    return () => {
      delete window.__secretaryNotesToolbarBridge;
    };
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNotesToolbarState({ searchQuery: val });
    setTimeout(() => {
      void window.filterNotes?.();
    }, 0);
  };

  return (
    <PortalSlot targetId="topbar-sub-row" clearOnMount>
      <div className="notes-view-tabs" id="notes-view-switcher" data-react-notes-toolbar="true">
        <button
          type="button"
          className={`notes-view-tab${viewMode === 'map' ? ' active' : ''}`}
          id="btn-notes-view-map"
          onClick={() => window.setNotesViewMode?.('map')}
          title={t('notes.mapViewTooltip', 'Switch to chronological map view')}
        >
          <svg
            className="app-icon"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
            <line x1="8" y1="2" x2="8" y2="18" />
            <line x1="16" y1="6" x2="16" y2="22" />
          </svg>{' '}
          <span>{t('notes.mapView', 'Map')}</span>
        </button>
        <button
          type="button"
          className={`notes-view-tab${viewMode === 'reader' ? ' active' : ''}`}
          id="btn-notes-view-reader"
          onClick={() => window.setNotesViewMode?.('reader')}
          title={t('notes.readerViewTooltip', 'Switch to integrated reader & review mode')}
        >
          <svg
            className="app-icon"
            width="13"
            height="13"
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
          </svg>{' '}
          <span>{t('notes.readerView', 'Reader')}</span>
        </button>
      </div>

      <button
        type="button"
        className="topbar-btn notes-today-btn"
        id="btn-notes-today"
        onClick={() => window.scrollToTodayNotes?.()}
        title={t('notes.todayBtnTooltip', 'Jump to today in notes timeline')}
      >
        <svg
          className="app-icon"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <circle cx="12" cy="15" r="1.5" fill="currentColor" />
        </svg>{' '}
        <span>{t('planner.today', 'Today')}</span>
      </button>

      <div ref={initHiddenDisplay} className="axis-pills" id="axis-pills">
        <button
          type="button"
          className="axis-pill active"
          id="axis-pill-group"
          onClick={() => window.setLaneAxis?.('group')}
          title={t('axis.groups', 'Groups')}
        >
          {t('axis.groups', 'Groups')}
        </button>
        <button
          type="button"
          className="axis-pill"
          id="axis-pill-major"
          onClick={() => window.setLaneAxis?.('major')}
          title={t('week.major', 'Major')}
        >
          {t('week.major', 'Major')}
        </button>
        <button
          type="button"
          className="axis-pill"
          id="axis-pill-week"
          onClick={() => window.setLaneAxis?.('week')}
          title={t('retro.today', 'Weeks')}
        >
          {t('retro.today', 'Today')}
        </button>
      </div>

      <div ref={initHiddenDisplay} className="week-subgroup-ctrl" id="week-subgroup-ctrl">
        <select
          id="week-subgroup-select"
          name="week-subgroup-select"
          defaultValue="day"
          onChange={(e) => window.setWeekSubGrouping?.(e.target.value)}
          title={t('subrow.filterTooltip', 'Toggle the search filter bar layout')}
        >
          <option value="day">{t('planner.today', 'Day')}</option>
          <option value="group">{t('axis.groups', 'Group')}</option>
          <option value="major">{t('week.major', 'Major Topic')}</option>
          <option value="topic">{t('week.topic', 'Topic')}</option>
        </select>
      </div>

      <span className="spacer" />

      <div className="topbar-search-group" id="notes-search-group">
        <span ref={initHiddenDisplay} id="search-match-count" className="search-match-count" />
        <input
          type="search"
          id="note-search"
          name="note-search"
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder={t('topbar.searchPlaceholder', 'Search…')}
          className="topbar-search"
          title={t('topbar.searchTitle', 'Search notes by title, tags, or content')}
        />
        <button
          type="button"
          className={`topbar-srch-btn${searchInContent ? ' on' : ''}`}
          id="search-content-toggle"
          title={t('topbar.searchContentTooltip', 'Search in content')}
          onClick={() => window.toggleSearchOption?.('content')}
        >
          C
        </button>
        <button
          type="button"
          className={`topbar-srch-btn${searchCaseSensitive ? ' on' : ''}`}
          id="search-case-toggle"
          title={t('topbar.searchCaseTooltip', 'Case sensitive')}
          onClick={() => window.toggleSearchOption?.('case')}
        >
          aa
        </button>
        <button
          type="button"
          className={`topbar-srch-btn${searchRegex ? ' on' : ''}`}
          id="search-regex-toggle"
          title={t('topbar.searchRegexTooltip', 'Regex')}
          onClick={() => window.toggleSearchOption?.('regex')}
        >
          .*
        </button>
      </div>

      <button
        type="button"
        className="topbar-btn"
        id="btn-filter-bar"
        onClick={() => window.toggleFilterBar?.()}
        title={
          filterBarOpen
            ? t('board.hideFilterBarTooltip', 'Hide the filter bar')
            : t('board.showFilterBarTooltip', 'Show the filter bar')
        }
      >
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
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>{' '}
        <span>{t('subrow.filter', 'Filter')}</span>
      </button>

      <button
        type="button"
        className="topbar-btn"
        id="btn-trash-bin"
        onClick={() => void window.openTrashBinModal?.()}
        title={t('trash.openTrashTooltip', 'View and restore trashed notes')}
      >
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
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>{' '}
        <span>{t('trash.title', 'Trash')}</span>
      </button>

      <button
        type="button"
        className="topbar-btn"
        id="btn-knowledge-graph"
        onClick={() => window.KnowledgeGraphViewer?.openGraphModal()}
        title={t('graph.openGraphTooltip', 'View interactive knowledge graph')}
      >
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
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>{' '}
        <span>{t('graph.title', 'Graph')}</span>
      </button>

      <span id="active-filter-chip-container" />
      <span ref={initHiddenDisplay} id="lane-axis-label">
        {t('axis.groups', 'Groups')}
      </span>
      <span ref={initFolderName} className="topbar-folder" id="folder-name" />
    </PortalSlot>
  );
}
