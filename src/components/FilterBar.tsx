import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import { initHiddenDisplay } from './ui/imperativeRefs';
import type { FilterBarSnapshot } from '../types/secretary';
import { useNotesToolbarState } from '../store/notesToolbarStore';

const EMPTY_SNAPSHOT: FilterBarSnapshot = {
  isNotes: true,
  workstreams: [],
  groups: [],
  majors: [],
  topics: [],
  activeFilter: null,
  activeGroup: 'All',
};

/**
 * React Notes Filter Bar portaled into #filter-bar-chips.
 */
export function FilterBar(): React.ReactElement {
  const { filterBarOpen, filterRefreshTick } = useNotesToolbarState();
  const { t } = useI18n();

  const snapshot: FilterBarSnapshot =
    typeof window !== 'undefined' && typeof window.getFilterBarSnapshot === 'function'
      ? window.getFilterBarSnapshot()
      : EMPTY_SNAPSHOT;

  // Keep filterRefreshTick referenced to ensure clean re-reads when filters change
  void filterRefreshTick;

  useEffect(() => {
    const bar = document.getElementById('filter-bar');
    if (!bar) return;
    if (!snapshot.isNotes) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = filterBarOpen ? 'block' : 'none';
  }, [filterBarOpen, snapshot.isNotes]);

  const isFiltered = Boolean(
    snapshot.activeFilter || (snapshot.activeGroup && snapshot.activeGroup !== 'All'),
  );

  const renderClearButton = () => {
    if (!isFiltered) return null;
    return (
      <button
        type="button"
        className="filter-bar-chip"
        style={{ background: '#fee2e2', color: '#b91c1c' }}
        onClick={() => void window.clearFilter?.()}
        title={t('board.clearFilterTooltip', 'Reset all active note search and category filters')}
      >
        {t('board.clearFilter', 'Clear')}
      </button>
    );
  };

  return (
    <div id="filter-bar" className="filter-bar" ref={initHiddenDisplay}>
      <div id="filter-bar-chips">
        <div data-react-filter-bar="true">
        {snapshot.workstreams.length > 0 && (
          <div className="filter-bar-row">
            <span className="filter-bar-section">
              {t('board.filterWorkstream', 'Workstream')}
            </span>
            {snapshot.workstreams.map((ws) => {
              const isActive =
                snapshot.activeFilter?.type === 'workstream' &&
                snapshot.activeFilter?.value === ws;
              return (
                <button
                  key={`ws-${ws}`}
                  type="button"
                  className={`filter-bar-chip fb-workstream${isActive ? ' active' : ''}`}
                  onClick={() => void window.setFilter?.('workstream', ws)}
                  title={t('board.filterLane', `Click to filter to ${ws}`, { value: ws })}
                >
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
                    style={{ verticalAlign: 'middle', marginRight: '4px' }}
                    aria-hidden="true"
                  >
                    <circle cx="18" cy="18" r="3" />
                    <circle cx="6" cy="6" r="3" />
                    <path d="M6 9v12" />
                    <path d="M18 9a9 9 0 0 0-9 9" />
                  </svg>
                  <span>{ws}</span>
                </button>
              );
            })}
          </div>
        )}

        {snapshot.groups.length > 0 && (
          <div className="filter-bar-row">
            <span className="filter-bar-section">{t('axis.groups', 'Groups')}</span>
            {snapshot.groups.map((g) => {
              const isActive =
                (snapshot.activeFilter?.type === 'group' && snapshot.activeFilter?.value === g) ||
                (snapshot.activeGroup === g && !snapshot.activeFilter);
              return (
                <button
                  key={`grp-${g}`}
                  type="button"
                  className={`filter-bar-chip fb-group${isActive ? ' active' : ''}`}
                  onClick={() => void window.setFilter?.('group', g)}
                  title={t('board.filterLane', `Click to filter to ${g}`, { value: g })}
                >
                  {g}
                </button>
              );
            })}
          </div>
        )}

        {snapshot.majors.length > 0 && (
          <div className="filter-bar-row">
            <span className="filter-bar-section">{t('week.major', 'Major')}</span>
            {snapshot.majors.map((m) => {
              const isActive =
                snapshot.activeFilter?.type === 'major' && snapshot.activeFilter?.value === m;
              return (
                <button
                  key={`maj-${m}`}
                  type="button"
                  className={`filter-bar-chip fb-major${isActive ? ' active' : ''}`}
                  onClick={() => void window.setFilter?.('major', m)}
                  title={t('board.filterLane', `Click to filter to ${m}`, { value: m })}
                >
                  {m}
                </button>
              );
            })}
          </div>
        )}

        {snapshot.topics.length > 0 ? (
          <div className="filter-bar-row">
            <span className="filter-bar-section">{t('week.topic', 'Topic')}</span>
            {snapshot.topics.map((tg) => {
              const isActive =
                snapshot.activeFilter?.type === 'topic' && snapshot.activeFilter?.value === tg;
              return (
                <button
                  key={`top-${tg}`}
                  type="button"
                  className={`filter-bar-chip fb-topic${isActive ? ' active' : ''}`}
                  onClick={() => void window.setFilter?.('topic', tg)}
                  title={t('board.filterLane', `Click to filter to ${tg}`, { value: tg })}
                >
                  {tg}
                </button>
              );
            })}
            {renderClearButton()}
          </div>
        ) : (
          isFiltered && <div className="filter-bar-row">{renderClearButton()}</div>
        )}
        </div>
      </div>
    </div>
  );
}
