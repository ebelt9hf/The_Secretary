import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import { openTrashBin } from '../hooks/useSecretaryUI';
import {
  setSearchQuery,
  useActiveFilter,
  useActiveGroup,
  useSearchCaseSensitive,
  useSearchInContent,
  useSearchQuery,
  useSearchRegex,
} from '../store/filterStore';
import { startScreenRepository } from '../store/ui/startScreenRepository';
import { useNotesViewMode } from '../store/navigationStore';
import {
  refreshFilterBarStore,
  setNotesToolbarState,
  toggleNotesFilterBarStore,
  useIsNotesBoard,
  useNotesToolbarState,
} from '../store/notesToolbarStore';

/** What the board is filtered by. A click removes the filter. */
function ActiveFilterChip(): React.ReactElement {
  const isNotesBoard = useIsNotesBoard();
  const activeFilter = useActiveFilter();
  const activeGroup = useActiveGroup();
  const { t } = useI18n();

  let value = '';
  let typeLabel = '';
  if (activeFilter) {
    value = activeFilter.value;
    if (activeFilter.type === 'group') typeLabel = t('axis.groups', 'Group');
    else if (activeFilter.type === 'major') typeLabel = t('week.major', 'Major');
    else if (activeFilter.type === 'workstream') typeLabel = t('board.filterWorkstream', 'Workstream');
    else typeLabel = t('week.topic', 'Topic');
  } else if (activeGroup && activeGroup !== 'All') {
    value = activeGroup;
    typeLabel = t('axis.groups', 'Group');
  }
  const isVisible = isNotesBoard && Boolean(typeLabel);

  return (
    <span id="active-filter-chip-container" style={isVisible ? undefined : { display: 'none' }}>
      {isVisible && (
        <button
          type="button"
          className="active-filter-chip"
          onClick={() => void window.clearFilter?.()}
          title={t('board.clearActiveFilterTooltip', 'Click to clear the active filter: {value}', {
            value: `${typeLabel}: ${value}`,
          })}
        >
          {value} ×
        </button>
      )}
    </span>
  );
}

/**
 * React Notes Sub-Row Toolbar portaled into #topbar-sub-row.
 * Registers `window.__secretaryNotesToolbarBridge` and coordinates with
 * `app-board.js` and `updateSubRowVisibility()`.
 */
export function NotesSubRow(): React.ReactElement {
  const viewMode = useNotesViewMode();
  const searchQuery = useSearchQuery();
  const searchInContent = useSearchInContent();
  const searchCaseSensitive = useSearchCaseSensitive();
  const searchRegex = useSearchRegex();
  const { filterBarOpen, searchMatchText, laneAxis, weekSubGrouping } = useNotesToolbarState();
  const isNotesBoard = useIsNotesBoard();
  const workspaceLabel = startScreenRepository.useValue('workspaceLabel');
  const { t } = useI18n();

  useEffect(() => {
    window.__secretaryNotesToolbarBridge = {
      toggleFilterBar: () => toggleNotesFilterBarStore(),
      refreshFilterBar: () => refreshFilterBarStore(),
      hideFilterBar: () => setNotesToolbarState({ filterBarOpen: false }),
      setSearchMatchText: (text) => setNotesToolbarState({ searchMatchText: text }),
      syncLaneAxis: (axis, subGrouping) =>
        setNotesToolbarState({ laneAxis: axis, weekSubGrouping: subGrouping }),
    };

    window.updateSubRowVisibility?.();

    return () => {
      delete window.__secretaryNotesToolbarBridge;
    };
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setTimeout(() => {
      void window.renderBoard?.();
    }, 0);
  };

  const axisPillClass = (axis: string) => `axis-pill${laneAxis === axis ? ' active' : ''}`;

  return (
    <div
      className="topbar-row topbar-sub-row"
      id="topbar-sub-row"
      style={isNotesBoard ? undefined : { display: 'none' }}
    >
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

      <div style={{ display: 'none' }} className="axis-pills" id="axis-pills">
        <button
          type="button"
          className={axisPillClass('group')}
          id="axis-pill-group"
          onClick={() => window.setLaneAxis?.('group')}
          title={t('axis.groups', 'Groups')}
        >
          {t('axis.groups', 'Groups')}
        </button>
        <button
          type="button"
          className={axisPillClass('major')}
          id="axis-pill-major"
          onClick={() => window.setLaneAxis?.('major')}
          title={t('week.major', 'Major')}
        >
          {t('week.major', 'Major')}
        </button>
        <button
          type="button"
          className={axisPillClass('week')}
          id="axis-pill-week"
          onClick={() => window.setLaneAxis?.('week')}
          title={t('retro.today', 'Weeks')}
        >
          {t('retro.today', 'Today')}
        </button>
      </div>

      <div style={{ display: 'none' }} className="week-subgroup-ctrl" id="week-subgroup-ctrl">
        <select
          id="week-subgroup-select"
          name="week-subgroup-select"
          value={weekSubGrouping}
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
        <span
          id="search-match-count"
          className="search-match-count"
          style={{ display: searchMatchText ? 'inline' : 'none' }}
        >
          {searchMatchText}
        </span>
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
        onClick={() => openTrashBin()}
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

      <ActiveFilterChip />
      <span style={{ display: 'none' }} id="lane-axis-label">
        {laneAxis === 'group' ? t('axis.groups') : laneAxis === 'major' ? t('axis.topics') : t('axis.weeks')}
      </span>
      <span className="topbar-folder" id="folder-name">
        {workspaceLabel}
      </span>
    </div>
  );
}
