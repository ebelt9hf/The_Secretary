import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  NotesBoardCardData,
  NotesBoardLanesCallbacks,
  NotesBoardViewState,
} from '../../types/secretary';
import {
  CalendarIcon,
  DownloadIcon,
  EditIcon,
  EyeIcon,
  LayersIcon,
  MinusIcon,
} from '../ui/Icons';

export interface NotesBoardViewProps {
  state: NotesBoardViewState;
}

function NoteCardView({
  card,
  callbacks,
}: {
  card: NotesBoardCardData;
  callbacks: NotesBoardLanesCallbacks;
}): React.ReactElement {
  const { t } = useI18n();

  const cardClasses = [
    'sl-card',
    'note-card',
    card.isSelected ? 'selected' : '',
    card.isPlannedNote ? 'planned-note-card' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const tintStyle: React.CSSProperties | undefined = card.tintColor
    ? {
        background: `color-mix(in srgb, ${card.tintColor} 6%, var(--card-bg))`,
        borderColor: `color-mix(in srgb, ${card.tintColor} 25%, var(--card-border))`,
      }
    : undefined;

  return (
    <div
      className={cardClasses}
      data-path={card.path}
      data-lane-val={card.laneVal ?? undefined}
      style={tintStyle}
      title={card.cardTitle}
      onClick={(e) => callbacks.onCardClick(e, card)}
      onAuxClick={(e) => {
        if (!card.isPlannedNote) callbacks.onCardAuxClick(e, card);
      }}
      onDoubleClick={(e) => callbacks.onCardDoubleClick(e, card)}
      onContextMenu={(e) => callbacks.onCardContextMenu(e, card)}
    >
      {card.showDragHandle ? (
        <span
          className="sl-card-drag-handle"
          draggable
          title={t('board.dragToMoveTooltip', 'Drag to move note between lanes')}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          ⋮⋮
        </span>
      ) : (
        <span
          className="sl-card-drag-handle"
          style={{ opacity: 0, pointerEvents: 'none', cursor: 'default' }}
          aria-hidden="true"
        >
          ⋮⋮
        </span>
      )}

      <div className="sl-card-content">
        <div className="sl-card-header">
          {card.workstreamName ? (
            <div
              className="sl-card-workstream-pill"
              title={t('topbar.workstreamsTooltip', 'Workstream')}
            >
              <LayersIcon size={12} />
              <span className="ws-name">{card.workstreamName}</span>
            </div>
          ) : card.tags.length > 0 ? (
            <div className="sl-card-tag-row sl-card-tags-top">
              {card.tags.map((tg, idx) => (
                <span
                  key={`${tg.kind}-${tg.label}-${idx}`}
                  className={
                    tg.kind === 'group'
                      ? 'tag group-tag'
                      : tg.kind === 'major'
                        ? 'tag major-tag'
                        : 'tag'
                  }
                  style={
                    tg.kind === 'topic' && tg.bg && tg.text
                      ? { background: tg.bg, color: tg.text }
                      : undefined
                  }
                >
                  {tg.label}
                </span>
              ))}
            </div>
          ) : null}

          <div className="sl-card-title">{card.title}</div>

          {card.showCardDate && card.date ? (
            <div
              className="sl-card-date"
              style={{
                color: 'var(--text-muted)',
                fontSize: '0.72rem',
                fontWeight: 500,
                marginTop: '2px',
              }}
            >
              {card.date}
            </div>
          ) : null}
        </div>

        <div className="sl-card-body">
          <div className="sl-card-preview-area" data-path={card.path}>
            {card.isPlannedNote ? (
              <div
                className="sl-card-preview-text"
                style={{
                  color: 'var(--text-muted)',
                  fontSize: '0.78rem',
                  lineHeight: 1.45,
                  fontStyle: 'italic',
                }}
              >
                {card.typeOhneNotizText}
              </div>
            ) : card.summaryHtml ? (
              <>
                <div className="sl-card-highlights-container" />
                <div
                  className="sl-card-preview-text"
                  style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.45 }}
                  dangerouslySetInnerHTML={{ __html: card.summaryHtml }}
                />
              </>
            ) : (
              <>
                <div
                  className="sl-card-highlights-container"
                  dangerouslySetInnerHTML={{ __html: card.highlightsHtml || '' }}
                />
                <div
                  className="sl-card-preview-text"
                  style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.45 }}
                  dangerouslySetInnerHTML={{ __html: card.cachedPreviewHtml || '' }}
                />
              </>
            )}
            <div className="sl-card-preview-fade" />
          </div>

          {card.plannerChips.length > 0 ? (
            <div
              className="sl-card-planner-blocks"
              onClick={(e) => {
                e.stopPropagation();
                callbacks.onCardPlannerClick(e, card);
              }}
            >
              {card.plannerChips.map((chip, cIdx) => (
                <span
                  key={`${chip.type}-${chip.label}-${cIdx}`}
                  className={`sl-card-planner-chip sl-card-planner-chip-${chip.type}`}
                  title={chip.title}
                >
                  <CalendarIcon size={11} />
                  <span>{chip.label}</span>
                </span>
              ))}
            </div>
          ) : null}

          <div className={`sl-card-badges${card.badges.length > 0 ? '' : ' empty'}`}>
            {card.badges.map((b, bIdx) => (
              <span key={`${b.kind}-${bIdx}`} className={`sl-badge sl-badge-${b.kind}`}>
                {b.badgeText}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * React Notes Board renderer inside #notes-board-slot (swimlanes, week lanes,
 * chronological map, visual tree, and integrated reader).
 */
export function NotesBoardView({ state }: NotesBoardViewProps): React.ReactElement {
  const { t } = useI18n();

  if (state.kind === 'empty') {
    return (
      <div
        data-react-notes-board="empty"
        style={{
          color: '#9ca3af',
          padding: state.padding || '2rem',
          textAlign: 'center',
          fontSize: state.fontSize,
          width: '100%',
        }}
      >
        {state.message}
      </div>
    );
  }

  if (state.kind === 'html') {
    return (
      <div
        key={`html-${state.viewKind}`}
        className="react-notes-board-html-host"
        data-react-notes-board="html"
        data-notes-view-kind={state.viewKind}
        style={{ width: '100%' }}
        dangerouslySetInnerHTML={{ __html: state.html }}
      />
    );
  }

  const { lanes, callbacks } = state;

  return (
    <>
      {lanes.map((lane) => {
        const laneStyle = {
          '--lane-color': lane.colorText,
          '--lane-surface': lane.laneSurface,
          '--lane-surface-hover': lane.laneSurfaceHover,
        } as React.CSSProperties;

        return (
          <div
            key={lane.laneKey}
            className={`sl-lane${lane.isMax ? ' maximized' : ''}${
              lane.isSelectedLane ? ' selected-lane' : ''
            }`}
            data-lane={lane.laneKey}
            style={laneStyle}
          >
            <div
              className="sl-lane-header"
              title={t('board.collapseHint', 'Click to collapse or expand lane')}
              onClick={() => callbacks.onToggleLane(lane.laneKey)}
              onContextMenu={(e) => {
                if (!lane.canEditLane) {
                  e.preventDefault();
                  return;
                }
                callbacks.onLabelContextMenu(e, lane.laneAxis, lane.laneKey);
              }}
            >
              <span className="sl-lane-swatch" style={{ background: lane.colorText }} />

              <span
                className="sl-lane-name"
                style={{
                  color: lane.colorText,
                  cursor: lane.canFilterLane ? 'pointer' : undefined,
                }}
                title={
                  lane.canFilterLane
                    ? t('board.filterLane', `Filter by ${lane.laneLabel}`, {
                        value: lane.laneLabel,
                      })
                    : lane.laneLabel
                }
                onClick={
                  lane.canFilterLane
                    ? (e) => {
                        e.stopPropagation();
                        callbacks.onFilterLane(
                          lane.laneAxis === 'group' ? 'group' : 'major',
                          lane.laneKey,
                        );
                      }
                    : undefined
                }
              >
                {lane.laneLabel}
              </span>

              {lane.showAddBtn ? (
                <button
                  type="button"
                  className="sl-lane-add"
                  title={t('board.createNote', 'Create a new note in this lane')}
                  onClick={(e) => {
                    e.stopPropagation();
                    callbacks.onNewNoteInLane(lane.laneKey);
                  }}
                >
                  + {t('board.newNoteShort', 'New')}
                </button>
              ) : null}

              <span className="sl-lane-count">({lane.totalCount})</span>

              <button
                type="button"
                className="sl-lane-focus-btn"
                title={t('board.openFocus', 'Open reading mode for this lane')}
                onClick={(e) => {
                  e.stopPropagation();
                  callbacks.onOpenLaneFocus(lane.laneKey);
                }}
              >
                <EyeIcon size={13} />
              </button>

              <div
                className="sl-lane-actions"
                onClick={(e) => e.stopPropagation()}
              >
                {lane.canEditLane ? (
                  <button
                    type="button"
                    className="sl-lane-action-btn sl-lane-edit-btn"
                    title={t('board.editLabel', 'Manage label')}
                    aria-label={t('board.editLabel', 'Manage label')}
                    onClick={(e) => {
                      e.stopPropagation();
                      callbacks.onOpenLabelManager(lane.laneAxis, lane.laneKey);
                    }}
                  >
                    <EditIcon size={12} />
                  </button>
                ) : null}

                <button
                  type="button"
                  className={`sl-lane-action-btn sl-lane-max-btn${lane.isMax ? ' active' : ''}`}
                  title={t('board.maximize', 'Maximize lane height')}
                  aria-label={t('board.maximize', 'Maximize lane height')}
                  onClick={(e) => {
                    e.stopPropagation();
                    callbacks.onToggleMaximize(lane.laneKey);
                  }}
                >
                  ▢
                </button>

                <button
                  type="button"
                  className={`sl-lane-action-btn sl-lane-min-btn${!lane.isMax ? ' active' : ''}`}
                  title={t('board.restore', 'Restore default lane height')}
                  aria-label={t('board.restore', 'Restore default lane height')}
                  onClick={(e) => {
                    e.stopPropagation();
                    callbacks.onRestoreHeight(lane.laneKey);
                  }}
                >
                  <MinusIcon size={11} />
                </button>
              </div>
            </div>

            {!lane.isCollapsed ? (
              <>
                {lane.subtabs.length > 0 ? (
                  <div className="sl-subtabs">
                    {lane.subtabs.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        className={`sl-subtab${st.active ? ' active' : ''}`}
                        title={st.title}
                        style={
                          st.value === 'All'
                            ? undefined
                            : st.active && st.colorText
                              ? {
                                  background: st.colorText,
                                  color: '#fff',
                                  borderColor: st.colorText,
                                }
                              : st.colorText
                                ? { color: st.colorText, borderColor: st.colorText }
                                : undefined
                        }
                        onClick={() => callbacks.onSetSubcol(lane.laneKey, st.value)}
                      >
                        {st.value}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="sl-cards" data-lane-val={lane.laneKey}>
                  {lane.groups.length === 0 && lane.remainingCount === 0 ? (
                    <span style={{ color: '#aaa', fontSize: '.78rem', padding: '.3rem' }}>
                      {t('board.noNotesInLane', 'No notes in this lane')}
                    </span>
                  ) : (
                    <>
                      {lane.groups.map((grp, gIdx) => (
                        <React.Fragment key={`${grp.key}-${gIdx}`}>
                          {gIdx > 0 ? <div className="sl-week-sep" /> : null}
                          <div className="sl-week-group">
                            <div className="sl-week-lbl">{grp.label}</div>
                            <div className="sl-week-cards">
                              {grp.cards.map((card) => (
                                <NoteCardView
                                  key={`${card.path}-${card.plannedEventId || ''}`}
                                  card={card}
                                  callbacks={callbacks}
                                />
                              ))}
                            </div>
                          </div>
                        </React.Fragment>
                      ))}

                      {lane.remainingCount > 0 ? (
                        <>
                          {lane.groups.length > 0 ? <div className="sl-week-sep" /> : null}
                          <div className="sl-week-group sl-load-more-group">
                            <div className="sl-week-lbl" style={{ visibility: 'hidden' }}>
                              &nbsp;
                            </div>
                            <div className="sl-week-cards">
                              <div
                                className="sl-card load-more-card sl-lane-loading-sentinel"
                                data-lane-load-sentinel={lane.laneKey}
                                title={t('board.loadMoreTooltip', 'Load more notes in this lane')}
                                onClick={() => callbacks.onLoadMore(lane.laneKey)}
                              >
                                <div className="load-more-content">
                                  <span className="load-more-icon">
                                    <DownloadIcon size={16} />
                                  </span>
                                  <span className="load-more-text">
                                    {t('board.loadMore', 'Load more')}
                                  </span>
                                  <span className="load-more-remaining">
                                    ({lane.remainingCount} {t('board.remaining', 'remaining')})
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : null}
                    </>
                  )}
                </div>
              </>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
