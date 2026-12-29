import React, { memo, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  registerMapScrollSentinelElement,
  registerReaderNoteElement,
  useReaderActiveIdx,
  useReaderContentByIdx,
} from '../../store/workspaceBoardStore';
import { useSelectedNoteCardPath } from '../../store/noteEditorHostStore';
import type {
  NotesBoardCardData,
  NotesBoardLanesCallbacks,
  NotesBoardMapCallbacks,
  NotesBoardMapMilestoneData,
  NotesBoardReaderNoteItem,
  NotesBoardViewState,
} from '../../types/secretary';
import {
  CalendarIcon,
  DownloadIcon,
  EditIcon,
  EyeIcon,
  FolderIcon,
  LayersIcon,
  MinusIcon,
} from '../ui/Icons';
import { EmptyState } from '../ui/EmptyState';
import { TagChip } from '../ui/TagChip';
import { FocusLaneView } from './FocusLaneView';

export interface NotesBoardViewProps {
  state: NotesBoardViewState;
}

function NoteCardView({
  card,
  callbacks,
  isDragging = false,
  onDragHandleStart,
  onDragHandleEnd,
}: {
  card: NotesBoardCardData;
  callbacks: NotesBoardLanesCallbacks;
  isDragging?: boolean;
  onDragHandleStart?: (e: React.DragEvent, card: NotesBoardCardData) => void;
  onDragHandleEnd?: (e: React.DragEvent, card: NotesBoardCardData) => void;
}): React.ReactElement {
  const { t } = useI18n();
  const selectedNoteCardPath = useSelectedNoteCardPath();
  const isCardSelected =
    selectedNoteCardPath !== undefined
      ? !card.isPlannedNote && card.path === selectedNoteCardPath
      : card.isSelected;

  const cardClasses = [
    'sl-card',
    'note-card',
    isCardSelected ? 'selected' : '',
    card.isPlannedNote ? 'planned-note-card' : '',
    isDragging ? 'note-dragging' : '',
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
          onDragStart={(e) => onDragHandleStart?.(e, card)}
          onDragEnd={(e) => onDragHandleEnd?.(e, card)}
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
            <TagChip
              variant="workstream"
              icon={<LayersIcon size={12} />}
              label={<span className="ws-name">{card.workstreamName}</span>}
              tooltip={t('topbar.workstreamsTooltip', 'Workstream')}
            />
          ) : card.tags.length > 0 ? (
            <div className="sl-card-tag-row sl-card-tags-top">
              {card.tags.map((tg, idx) => (
                <TagChip
                  key={`${tg.kind}-${tg.label}-${idx}`}
                  variant={tg.kind === 'group' ? 'group' : tg.kind === 'major' ? 'major' : 'topic'}
                  bg={tg.kind === 'topic' ? tg.bg : undefined}
                  color={tg.kind === 'topic' ? tg.text : undefined}
                  label={tg.label}
                />
              ))}
            </div>
          ) : null}

          <div className="sl-card-title">{card.title}</div>

          {card.showCardDate && card.date ? (
            <div
              className="sl-card-date"
              style={{
                color: 'var(--text-muted)',
                fontSize: 'var(--font-size-caption)',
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
                  fontSize: 'var(--font-size-small)',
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
                  style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', lineHeight: 1.45 }}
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
                  style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', lineHeight: 1.45 }}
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
function BookOpenIcon(): React.ReactElement {
  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function MoonIcon({ size = 12 }: { size?: number }): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ verticalAlign: 'middle' }}
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function MapMilestoneSection({
  milestone,
  callbacks,
}: {
  milestone: NotesBoardMapMilestoneData;
  callbacks: NotesBoardMapCallbacks;
}): React.ReactElement {
  const { t } = useI18n();
  const dotColor = milestone.isFuture ? '#8b5cf6' : 'var(--accent)';
  const headerStyle: React.CSSProperties | undefined = milestone.isFuture
    ? {
        background: `color-mix(in srgb, #8b5cf6 ${milestone.futureIntensity}%, var(--card-bg))`,
        borderColor: 'color-mix(in srgb, #8b5cf6 40%, var(--card-border))',
        borderBottom: '3px solid #8b5cf6',
      }
    : undefined;

  return (
    <div
      className="map-milestone"
      data-milestone={milestone.key}
      style={{ position: 'relative', zIndex: 1, paddingLeft: '50px' }}
    >
      <div className="map-milestone-header" style={headerStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            className="map-node-dot"
            style={{
              position: 'absolute',
              left: '-30px',
              width: '16px',
              height: '16px',
              borderRadius: '50%',
              background: dotColor,
              border: '3px solid var(--bg)',
              boxShadow: `0 0 0 2px ${dotColor}`,
            }}
          />
          <span
            style={{
              fontSize: 'var(--font-size-body)',
              fontWeight: 800,
              letterSpacing: '-0.01em',
              color: milestone.isFuture ? '#8b5cf6' : 'var(--text)',
            }}
          >
            {milestone.label}
          </span>
          <span
            className="sl-lane-count"
            style={{
              fontSize: 'var(--font-size-small)',
              background: 'var(--card-bg-alt)',
              padding: '2px 8px',
              borderRadius: 'var(--radius-lg)',
              color: 'var(--text-muted)',
              fontWeight: 600,
            }}
          >
            {`(${milestone.notesCount})`}
          </span>
        </div>
        <button
          type="button"
          className="notes-action-btn"
          title={t('notes.reviewBranchTooltip', 'Open in reader view')}
          onClick={(e) => {
            e.stopPropagation();
            callbacks.onReviewNode('milestone', milestone.key);
          }}
        >
          <BookOpenIcon /> <span>{t('notes.readerView', 'Reader')}</span>
        </button>
      </div>

      <div className="map-milestone-content" style={{ padding: '0.25rem 0' }}>
        {milestone.days.map((day) => {
          const dayDotColor = day.isFuture ? '#8b5cf6' : 'var(--accent)';
          const daySectionStyle: React.CSSProperties = day.isFuture
            ? {
                position: 'relative',
                marginBottom: '1.1rem',
                background: `color-mix(in srgb, #8b5cf6 ${day.futureIntensity}%, var(--card-bg))`,
                borderRadius: 'var(--radius-md)',
                padding: '0.65rem 0.85rem',
                border: '1px dashed color-mix(in srgb, #8b5cf6 30%, transparent)',
              }
            : day.isToday
              ? {
                  position: 'relative',
                  marginBottom: '1.1rem',
                  background: 'color-mix(in srgb, var(--accent) 8%, var(--card-bg))',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.65rem 0.85rem',
                  border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
                }
              : {
                  position: 'relative',
                  marginBottom: '1.1rem',
                  padding: '0.4rem 0.2rem',
                };

          const dayHeaderStyle: React.CSSProperties = {
            fontSize: 'var(--font-size-small)',
            marginBottom: '0.5rem',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
            color: day.isFuture ? '#8b5cf6' : day.isToday ? 'var(--accent)' : 'var(--text-muted)',
            fontWeight: day.isFuture || day.isToday ? 800 : 700,
          };

          return (
            <div
              key={day.dateStr}
              className="map-day-section"
              data-date={day.dateStr}
              data-is-today={day.isToday ? 'true' : undefined}
              style={daySectionStyle}
            >
              <div
                className="map-day-dot"
                style={{
                  position: 'absolute',
                  left: '-27px',
                  top: '6px',
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: dayDotColor,
                  border: '2px solid var(--bg)',
                  boxShadow: `0 0 0 2px ${dayDotColor}`,
                }}
              />
              <div className="map-day-header" style={dayHeaderStyle}>
                <span>{day.label}</span>
                {day.isToday ? (
                  <span
                    style={{
                      fontSize: 'var(--font-size-micro)',
                      background: 'var(--accent)',
                      color: 'var(--text-on-accent)',
                      padding: '1px 6px',
                      borderRadius: 'var(--radius-md)',
                      fontWeight: 700,
                    }}
                  >
                    {t('planner.today', 'Today')}
                  </span>
                ) : null}
                <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {`(${day.notesCount})`}
                </span>
                {day.dailySummaryPath ? (
                  <>
                    <span className="map-day-sep" style={{ opacity: 0.4, fontWeight: 400 }}>
                      -
                    </span>
                    <button
                      type="button"
                      className="map-day-daily-summary-badge"
                      title={t(
                        'notes.openDailySummaryTooltip',
                        'Open daily summary for this day',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        callbacks.onOpenDailySummary(day.dailySummaryPath!);
                      }}
                    >
                      <MoonIcon size={12} />
                      <span>{t('notes.dailySummary', 'Daily Summary')}</span>
                    </button>
                  </>
                ) : null}
              </div>

              {day.cards.length > 0 ? (
                <div
                  className="sl-week-cards"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.85rem',
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  {day.cards.map((entry) => (
                    <div
                      key={`${entry.card.path}-${entry.card.plannedEventId || ''}`}
                      className="map-timeline-card-col"
                    >
                      <div className="map-time-stem-header">
                        <div className="map-time-label">{entry.timeLabel || '—'}</div>
                        <div className="map-time-bar-stem" />
                      </div>
                      <NoteCardView card={entry.card} callbacks={callbacks} />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Only drawn again when its own text arrives, not with each of the notes around it. */
const ReaderNoteCard = memo(function ReaderNoteCard({
  note: n,
  idx,
  loadedHtml,
  onEditNote,
}: {
  note: NotesBoardReaderNoteItem;
  idx: number;
  loadedHtml: string | undefined;
  onEditNote: (path: string) => void;
}): React.ReactElement {
  const { t } = useI18n();
  return (
    <div
      id={`reader-note-${idx}`}
      ref={(el) => registerReaderNoteElement(idx, el)}
      data-reader-idx={idx}
      className={`reader-note-card${n.isDaily ? ' reader-note-daily-summary' : ''}`}
      style={{
        background: 'var(--card-bg)',
        border: '1px solid var(--card-border)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-sm)',
        marginBottom: '1.5rem',
        position: 'relative',
      }}
    >
      <div className="reader-note-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
          <span
            style={{
              fontSize: 'var(--font-size-caption)',
              fontWeight: 800,
              background: 'var(--accent)',
              color: '#ffffff',
              padding: '2px 8px',
              borderRadius: 'var(--radius-lg)',
              flexShrink: 0,
            }}
          >
            {String(idx + 1).padStart(2, '0')}
          </span>
          {n.isDaily ? (
            <span className="reader-daily-summary-pill">
              <MoonIcon size={11} />{' '}
              <span>{t('notes.dailySummary', 'Daily Summary')}</span>
            </span>
          ) : null}
          <span
            style={{
              fontWeight: 800,
              fontSize: 'var(--font-size-lg)',
              color: 'var(--text)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {n.title || t('common.untitledNote', 'Untitled')}
          </span>
          {n.date ? (
            <span
              style={{
                fontSize: 'var(--font-size-caption)',
                color: 'var(--text-muted)',
                background: 'var(--card-bg-alt)',
                padding: '2px 8px',
                borderRadius: 'var(--radius-md)',
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              {n.date.slice(0, 10)}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="notes-action-btn"
          title={t('notes.editNoteTooltip', 'Edit note')}
          onClick={() => onEditNote(n.path)}
        >
          <EditIcon size={13} /> <span>{t('editor.editNote', 'Edit')}</span>
        </button>
      </div>
      {loadedHtml !== undefined ? (
        <div
          id={`reader-content-${idx}`}
          className="reader-note-body"
          data-loaded="true"
          style={{
            padding: '1.4rem',
            fontSize: 'var(--font-size-ui)',
            lineHeight: 1.65,
            color: 'var(--text)',
          }}
          dangerouslySetInnerHTML={{ __html: loadedHtml }}
        />
      ) : (
        <div
          id={`reader-content-${idx}`}
          className="reader-note-body"
          style={{
            padding: '1.4rem',
            fontSize: 'var(--font-size-ui)',
            lineHeight: 1.65,
            color: 'var(--text)',
          }}
        >
          <em style={{ color: 'var(--text-muted)' }}>{t('common.loading', 'Loading...')}</em>
        </div>
      )}
    </div>
  );
});

/** Asks for more as soon as it comes close to the screen. */
function ShowMoreNotes({ remainingCount, onShowMore }: { remainingCount: number; onShowMore: () => void }): React.ReactElement {
  const { t } = useI18n();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!buttonRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onShowMore();
    }, { rootMargin: '1200px 0px' });
    observer.observe(buttonRef.current);
    return () => observer.disconnect();
  }, [remainingCount, onShowMore]);
  return (
    <button ref={buttonRef} type="button" className="notes-action-btn" title={t('board.loadMore', 'Load more')} onClick={onShowMore}>
      <DownloadIcon size={13} /> <span>{`${t('board.loadMore', 'Load more')} (${remainingCount} ${t('board.remaining', 'remaining')})`}</span>
    </button>
  );
}

function ReaderBoardView({
  state,
}: {
  state: Extract<NotesBoardViewState, { kind: 'reader' }>;
}): React.ReactElement {
  const { t } = useI18n();
  const activeReaderIdx = useReaderActiveIdx();
  const readerContentByIdx = useReaderContentByIdx();
  const tocSidebarRef = useRef<HTMLDivElement | null>(null);
  const tocItemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  useEffect(() => {
    const sidebar = tocSidebarRef.current;
    const activeItem = tocItemRefs.current.get(activeReaderIdx);
    if (!sidebar || !activeItem) return;
    const itemTop = activeItem.offsetTop - sidebar.offsetTop;
    const itemBottom = itemTop + activeItem.offsetHeight;
    if (itemTop < sidebar.scrollTop) {
      sidebar.scrollTop = Math.max(0, itemTop - 10);
    } else if (itemBottom > sidebar.scrollTop + sidebar.clientHeight) {
      sidebar.scrollTop = itemBottom - sidebar.clientHeight + 10;
    }
  }, [activeReaderIdx, state.notes.length]);

  const totalCount = state.totalCount ?? state.notes.length;
  const remainingCount = totalCount - state.notes.length;
  const showMore = remainingCount > 0 && state.onShowMore
    ? <ShowMoreNotes remainingCount={remainingCount} onShowMore={state.onShowMore} />
    : null;

  if (state.notes.length === 0) {
    return (
      <div data-react-notes-board="reader" style={{ width: '100%' }}>
        <EmptyState
          title={t('notes.noNotesInNode', 'No notes in this selection')}
          actionLabel={state.hasFilterTarget ? t('notes.showAllNotes', 'Show all notes') : undefined}
          actionTooltip={state.hasFilterTarget ? t('notes.clearFilter', 'Clear filter') : undefined}
          actionClassName="notes-action-btn"
          onAction={state.hasFilterTarget ? state.onClearFilter : undefined}
          style={{ padding: '3rem' }}
        />
      </div>
    );
  }

  return (
    <div
      className="notes-reader-container"
      data-react-notes-board="reader"
      style={{
        display: 'flex',
        gap: '1.5rem',
        width: '100%',
        position: 'relative',
        alignItems: 'flex-start',
      }}
    >
      <div ref={tocSidebarRef} className="reader-toc-sidebar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.75rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid var(--card-border)',
          }}
        >
          <span
            style={{
              fontSize: 'var(--font-size-small)',
              fontWeight: 700,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {t('notes.readerToc', 'Contents')}
          </span>
          <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontWeight: 600 }}>
            {`(${totalCount})`}
          </span>
        </div>
        <div className="reader-toc-list">
          {state.notes.map((n, idx) => {
            const num = String(idx + 1).padStart(2, '0');
            return (
              <button
                key={`${n.path}-${idx}`}
                id={`reader-toc-item-${idx}`}
                ref={(el) => {
                  if (el) tocItemRefs.current.set(idx, el);
                  else tocItemRefs.current.delete(idx);
                }}
                type="button"
                className={`reader-toc-item${idx === activeReaderIdx ? ' active' : ''}${
                  n.isDaily ? ' reader-toc-daily-summary' : ''
                }`}
                title={n.title || t('common.untitledNote', 'Untitled')}
                onClick={() => state.onScrollToNote(idx)}
              >
                <span className="reader-toc-num">{num}</span>
                <span className="reader-toc-title">
                  {n.isDaily ? <MoonIcon size={11} /> : null}{' '}
                  {n.title || t('common.untitledNote', 'Untitled')}
                </span>
              </button>
            );
          })}
          {showMore}
        </div>
        {state.hasFilterTarget ? (
          <button
            type="button"
            className="notes-action-btn"
            title={t('notes.clearFilter', 'Clear filter')}
            style={{
              marginTop: '0.75rem',
              width: '100%',
              justifyContent: 'center',
              fontSize: 'var(--font-size-small)',
            }}
            onClick={state.onClearFilter}
          >
            {`✕ ${t('notes.clearFilter', 'Clear filter')}`}
          </button>
        ) : null}
      </div>

      <div className="notes-reader-stream" style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.2rem',
          }}
        >
          <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 800, color: 'var(--text)', margin: 0 }}>
            {state.targetTitle}
          </h3>
        </div>
        {state.notes.map((n, idx) => (
          <ReaderNoteCard key={`${n.path}-${idx}`} note={n} idx={idx} loadedHtml={readerContentByIdx[idx]} onEditNote={state.onEditNote} />
        ))}
        {showMore}
      </div>
    </div>
  );
}

/**
 * React Notes Board renderer: renders Empty, Lanes, Chronological Map, Visual Tree, and Integrated Reader views.
 */
export function NotesBoardView({ state }: NotesBoardViewProps): React.ReactElement {
  const { t } = useI18n();
  const draggingFromLaneRef = useRef<string | null>(null);
  const [draggingCardKey, setDraggingCardKey] = useState<string | null>(null);
  const [dragOverLaneKey, setDragOverLaneKey] = useState<string | null>(null);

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

  if (state.kind === 'map') {
    const { milestones, remainingMilestones, olderMilestone, hasFutureNotes, callbacks } = state;
    return (
      <div
        className="notes-map-view"
        data-react-notes-board="map"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
          position: 'relative',
          padding: '0.5rem 0',
          width: '100%',
        }}
      >
        <div
          className={`map-timeline-spine${hasFutureNotes ? ' map-timeline-spine-future' : ''}`}
        />
        {milestones.map((m) => (
          <MapMilestoneSection key={m.key} milestone={m} callbacks={callbacks} />
        ))}
        {remainingMilestones > 0 ? (
          <div
            id="map-scroll-sentinel"
            ref={registerMapScrollSentinelElement}
            className="map-scroll-sentinel"
            role="button"
            tabIndex={0}
            title={t('board.loadMoreTooltip', 'Load more milestones')}
            onClick={callbacks.onLoadMoreMilestones}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                callbacks.onLoadMoreMilestones();
              }
            }}
          >
            <DownloadIcon size={14} />{' '}
            <span>{`${t('board.loadMore', 'Load more')} (${remainingMilestones} ${t('board.remaining', 'remaining')})`}</span>
          </div>
        ) : olderMilestone ? (
          <MapMilestoneSection milestone={olderMilestone} callbacks={callbacks} />
        ) : null}
      </div>
    );
  }

  if (state.kind === 'tree') {
    const { groups, callbacks } = state;
    return (
      <div
        className="notes-tree-view"
        data-react-notes-board="tree"
        style={{ padding: '0.5rem 0', width: '100%' }}
      >
        <div
          className="notes-tree-canvas"
          style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}
        >
          {groups.map((grp) => (
            <div
              key={grp.groupName}
              className="tree-group-section"
              style={{
                background: 'var(--card-bg)',
                border: '1px solid var(--card-border)',
                borderLeft: `5px solid ${grp.colorText}`,
                borderRadius: 'var(--radius-md)',
                padding: '1rem 1.2rem',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div
                className="tree-group-header"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  position: 'sticky',
                  top: 0,
                  zIndex: 10,
                  background: 'color-mix(in srgb, var(--card-bg) 95%, transparent)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  padding: '0.6rem 0.85rem',
                  margin: '-0.5rem -0.75rem 0.85rem -0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  borderBottom: `2px solid ${grp.headerBorderAlphaColor}`,
                  boxShadow: '0 4px 14px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      background: grp.colorText,
                      display: 'inline-block',
                    }}
                  />
                  <span style={{ fontSize: 'var(--font-size-body)', fontWeight: 800, color: grp.colorText }}>
                    {grp.groupName}
                  </span>
                  <span
                    style={{
                      fontSize: 'var(--font-size-small)',
                      background: 'var(--card-bg-alt)',
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-lg)',
                      color: 'var(--text-muted)',
                      fontWeight: 600,
                    }}
                  >
                    {`(${grp.notesCount})`}
                  </span>
                </div>
                <button
                  type="button"
                  className="notes-action-btn"
                  title={t('notes.reviewBranchTooltip', 'Open in reader view')}
                  onClick={(e) => {
                    e.stopPropagation();
                    callbacks.onReviewNode('group', grp.groupName);
                  }}
                >
                  <BookOpenIcon /> <span>{t('notes.readerView', 'Reader')}</span>
                </button>
              </div>

              <div className="tree-group-content">
                {grp.majors.map((maj) => (
                  <div
                    key={`${grp.groupName}-${maj.majorName}`}
                    className="tree-major-section"
                    style={{ marginBottom: '1.2rem' }}
                  >
                    {!maj.isUntagged ? (
                      <div
                        className="tree-major-header"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '0.6rem',
                          paddingBottom: '0.3rem',
                          borderBottom: `1px solid ${grp.borderAlphaColor}`,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              fontSize: 'var(--font-size-ui)',
                              fontWeight: 700,
                              color: grp.colorText,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <FolderIcon size={13} />
                            <span>{maj.majorName}</span>
                          </span>
                          <span
                            style={{
                              fontSize: 'var(--font-size-caption)',
                              color: 'var(--text-muted)',
                              background: 'var(--card-bg-alt)',
                              padding: '1px 7px',
                              borderRadius: 'var(--radius-md)',
                              fontWeight: 600,
                            }}
                          >
                            {`(${maj.notesCount})`}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="notes-action-btn"
                          title={t('notes.reviewBranchTooltip', 'Open in reader view')}
                          onClick={(e) => {
                            e.stopPropagation();
                            callbacks.onReviewNode('major', maj.majorName);
                          }}
                        >
                          <BookOpenIcon /> <span>{t('notes.readerView', 'Reader')}</span>
                        </button>
                      </div>
                    ) : null}

                    {maj.topics.map((top) => (
                      <div
                        key={`${grp.groupName}-${maj.majorName}-${top.topicName}`}
                        className="tree-topic-section"
                        style={{ marginBottom: '1rem' }}
                      >
                        {!top.isUntagged ? (
                          <div
                            className="tree-topic-header"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: '0.5rem',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                style={{
                                  fontSize: 'var(--font-size-small)',
                                  fontWeight: 700,
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {`# ${top.topicName}`}
                              </span>
                              <span
                                style={{
                                  fontSize: 'var(--font-size-caption)',
                                  color: 'var(--text-muted)',
                                  background: 'var(--card-bg-alt)',
                                  padding: '1px 7px',
                                  borderRadius: 'var(--radius-md)',
                                  fontWeight: 600,
                                }}
                              >
                                {`(${top.notesCount})`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="notes-action-btn"
                              title={t('notes.reviewBranchTooltip', 'Open in reader view')}
                              onClick={(e) => {
                                e.stopPropagation();
                                callbacks.onReviewNode('topic', top.topicName);
                              }}
                            >
                              <BookOpenIcon /> <span>{t('notes.readerView', 'Reader')}</span>
                            </button>
                          </div>
                        ) : null}
                        <div
                          className="sl-week-cards"
                          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}
                        >
                          {top.cards.map((card) => (
                            <NoteCardView
                              key={`${card.path}-${card.plannedEventId || ''}`}
                              card={card}
                              callbacks={callbacks}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (state.kind === 'focus') {
    return <FocusLaneView state={state} />;
  }

  if (state.kind === 'reader') {
    return <ReaderBoardView state={state} />;
  }

  const { lanes, callbacks } = state;

  const handleDragStart = (e: React.DragEvent, card: NotesBoardCardData) => {
    draggingFromLaneRef.current = card.laneVal;
    setDraggingCardKey(`${card.path}::${card.laneVal ?? ''}`);
    e.dataTransfer.setData(
      'text/plain',
      JSON.stringify({
        path: card.path,
        laneVal: card.laneVal,
      }),
    );
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragEnd = () => {
    draggingFromLaneRef.current = null;
    setDraggingCardKey(null);
    setDragOverLaneKey(null);
  };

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

                <div
                  className={`sl-cards${dragOverLaneKey === lane.laneKey ? ' note-drag-over' : ''}`}
                  data-lane-val={lane.laneKey}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes('text/plain')) return;
                    if (lane.laneKey === draggingFromLaneRef.current) return;
                    e.preventDefault();
                    setDragOverLaneKey(lane.laneKey);
                    e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move';
                  }}
                  onDragLeave={(e) => {
                    const related = e.relatedTarget as Node | null;
                    if (related && e.currentTarget.contains(related)) return;
                    setDragOverLaneKey((prev) => (prev === lane.laneKey ? null : prev));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverLaneKey(null);
                    setDraggingCardKey(null);
                    draggingFromLaneRef.current = null;
                    try {
                      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                      const { path, laneVal: fromVal } = data;
                      if (!lane.laneKey || lane.laneKey === fromVal) return;
                      callbacks.onDropNoteToLane?.(
                        path,
                        fromVal,
                        lane.laneKey,
                        Boolean(e.ctrlKey),
                      );
                    } catch (err) {
                      console.warn('Note drop error', err);
                    }
                  }}
                >
                  {lane.groups.length === 0 && lane.remainingCount === 0 ? (
                    <span style={{ color: '#aaa', fontSize: 'var(--font-size-small)', padding: '.3rem' }}>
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
                                  isDragging={
                                    draggingCardKey === `${card.path}::${card.laneVal ?? ''}`
                                  }
                                  onDragHandleStart={handleDragStart}
                                  onDragHandleEnd={handleDragEnd}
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
