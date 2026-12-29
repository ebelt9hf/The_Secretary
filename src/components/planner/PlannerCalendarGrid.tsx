import { installPlannerTouchMove } from '../../modules/planner/touchMove';
import { isPhone } from '../../services/touch';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import {
  clearPlannerSwipeAnimStore,
  registerPlannerEventCardElement,
  useDissolvingPlannerEventIds,
  usePlannerCreationPreview,
  usePlannerCurrentTime,
  usePlannerDropPreview,
  usePlannerFocusEventRequest,
  usePlannerScrollRequest,
  usePlannerSwipeAnim,
} from '../../store/plannerStore';
import {
  getTutorialTargetRefRegistrar,
  registerTutorialTargetElement,
  useTutorialCreateBlockTargetDate,
  useTutorialOpenBlockTargetActive,
} from '../../store/tutorialStore';
import type { PlannerGridDay, PlannerGridEventItem, PlannerGridState } from '../../types/secretary';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DocIcon,
  EditIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
  UsersIcon,
} from '../ui/Icons';

const PX_PER_MIN = 80 / 60;
const EMPTY_SLOT_DURATION_MINS = 30;
const EMPTY_SLOTS: Array<{ timeCursor: number; startTime: string; endTime: string; topPx: number; heightPx: number }> =
  [];

function formatMinutesClamped(mins: number): string {
  const clamped = Math.max(0, Math.min(1439, mins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

for (let timeCursor = 0; timeCursor < 1440; timeCursor += EMPTY_SLOT_DURATION_MINS) {
  EMPTY_SLOTS.push({
    timeCursor,
    startTime: formatMinutesClamped(timeCursor),
    endTime: formatMinutesClamped(timeCursor + EMPTY_SLOT_DURATION_MINS),
    topPx: timeCursor * PX_PER_MIN,
    heightPx: EMPTY_SLOT_DURATION_MINS * PX_PER_MIN,
  });
}

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);

export interface PlannerCalendarGridProps {
  grid: PlannerGridState;
}

/**
 * Interactive multi-day Planner calendar grid rendering column headers, hourly
 * time gutter, empty clickable/droppable 30m slots, off-hours and unplanned bands,
 * and regular/proposed/draft event cards with resize handles and quick actions.
 */
export function PlannerCalendarGrid({ grid }: PlannerCalendarGridProps): React.ReactElement {
  const { t } = useI18n();
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [resizingHoverKey, setResizingHoverKey] = useState<string | null>(null);
  const creationPreview = usePlannerCreationPreview();
  const dropPreview = usePlannerDropPreview();
  const currentTime = usePlannerCurrentTime();
  const swipeAnim = usePlannerSwipeAnim();
  const scrollRequest = usePlannerScrollRequest();
  const focusEventRequest = usePlannerFocusEventRequest();
  const tutorialCreateBlockTargetDate = useTutorialCreateBlockTargetDate();
  const tutorialOpenBlockTargetActive = useTutorialOpenBlockTargetActive();
  const dissolvingEventIds = useDissolvingPlannerEventIds();

  const dayColRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const eventCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const tutorialTargetSlotRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => (gridRef.current ? installPlannerTouchMove(gridRef.current) : undefined), []);

  const days = grid.days || [];
  const tutorialTargetDayStr =
    tutorialCreateBlockTargetDate !== null
      ? (days.find((d) => d.dateStr === tutorialCreateBlockTargetDate)?.dateStr ??
        days.find((d) => d.isToday)?.dateStr ??
        days[0]?.dateStr ??
        null)
      : null;
  const hasIntroTutorialCard =
    tutorialOpenBlockTargetActive &&
    days.some((d) => d.events.some((ev) => !ev.isProposed && ev.id === 'evt-intro-tutorial'));
  const firstAnyRegularEventId =
    days.flatMap((d) => d.events).find((ev) => !ev.isProposed)?.id ?? null;
  const firstRegularEventId =
    tutorialOpenBlockTargetActive && !hasIntroTutorialCard ? firstAnyRegularEventId : null;

  useLayoutEffect(() => {
    registerTutorialTargetElement(
      '.planner-empty-slot.tutorial-target-slot',
      tutorialTargetDayStr ? tutorialTargetSlotRef.current : null,
    );
    registerTutorialTargetElement(
      '.planner-event-card',
      firstAnyRegularEventId ? (eventCardRefs.current[firstAnyRegularEventId] ?? null) : null,
    );
    return () => {
      registerTutorialTargetElement('.planner-empty-slot.tutorial-target-slot', null);
      registerTutorialTargetElement('.planner-event-card', null);
    };
  }, [tutorialTargetDayStr, firstAnyRegularEventId, days]);

  useEffect(() => {
    if (!scrollRequest?.focusDateStr) return;
    const frameId = requestAnimationFrame(() => {
      const col = dayColRefs.current[scrollRequest.focusDateStr];
      if (col && typeof col.scrollIntoView === 'function') {
        col.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [scrollRequest]);

  useEffect(() => {
    if (!focusEventRequest?.eventId) return;
    const frameId = requestAnimationFrame(() => {
      const card = eventCardRefs.current[focusEventRequest.eventId];
      if (card && typeof card.scrollIntoView === 'function') {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [focusEventRequest]);

  const handleOpenReview = (dateStr: string, isReviewed: boolean) => {
    window.startDailyReview?.(dateStr, isReviewed ? 5 : undefined);
  };

  const renderHeaderCell = (day: PlannerGridDay) => {
    const reviewTooltip = day.isReviewed
      ? t('planner.openDailyReviewNoteTooltip', 'Open daily review note')
      : t('retro.reviewDayTooltip', 'Review this day');
    const oooReviewedTooltip = t('planner.oooDayAutoReviewedTooltip', 'Out of Office (automatically reviewed)');
    const isReviewable = !day.isFuture && !day.isCoveredByOoo;

    const headerCls = [
      'planner-header-cell',
      day.hasGapBefore ? 'planner-day-gap' : '',
      day.isToday ? 'today' : '',
      day.isReviewed ? 'reviewed' : '',
      isReviewable ? 'reviewable' : '',
      day.isCoveredByOoo ? 'is-ooo' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const headerTitle = day.isCoveredByOoo ? oooReviewedTooltip : !day.isFuture ? reviewTooltip : undefined;

    return (
      <div
        key={`hdr-${day.dateStr}`}
        className={headerCls}
        data-has-day-gap={day.hasGapBefore ? 'true' : undefined}
        style={{
          backgroundImage: `linear-gradient(to top, hsla(${day.hue}, 75%, 45%, 0.22) ${day.percentage}%, transparent ${day.percentage}%)`,
        }}
        onClick={isReviewable ? () => handleOpenReview(day.dateStr, day.isReviewed) : undefined}
        title={headerTitle}
      >
        {day.isCoveredByOoo ? (
          <button
            type="button"
            className="planner-header-reviewed ooo-reviewed"
            onClick={(e) => e.stopPropagation()}
            title={oooReviewedTooltip}
            aria-label={oooReviewedTooltip}
          >
            <CheckIcon size={10} strokeWidth={3} />
          </button>
        ) : day.isReviewed || !day.isFuture ? (
          <button
            type="button"
            className={`planner-header-reviewed${day.isReviewed ? '' : ' unreviewed'}`}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenReview(day.dateStr, day.isReviewed);
            }}
            title={reviewTooltip}
            aria-label={reviewTooltip}
          >
            <CheckIcon size={10} strokeWidth={3} />
          </button>
        ) : null}

        <span className="planner-header-day">
          {isPhone() && grid.days.length > 2 ? day.dayName.slice(0, 3) : day.dayName}
        </span>
        <span className="planner-header-date">{day.dateNum}</span>

        {day.oooHeaders.map((ooo) => (
          <div
            key={`ooo-${day.dateStr}-${ooo.id}`}
            className="planner-ooo-allday-banner"
            title={ooo.title || t('planner.oooFullDayBanner', 'Out of Office')}
            onClick={(e) => {
              e.stopPropagation();
              if (isPhone()) window.openPlanEventModalById?.(ooo.id);
              else window.selectPlannerEvent?.(ooo.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              window.openPlanEventModalById?.(ooo.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                window.selectPlannerEvent?.(ooo.id);
              }
            }}
            role="button"
            tabIndex={0}
          >
            <span className="ooo-banner-icon" aria-hidden="true">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h11z" />
                <path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-11" />
                <path d="M5.8 15.5c1.5 1.5 3.7 2.5 6.2 2.5s4.7-1 6.2-2.5" />
                <path d="M12 10v12" />
              </svg>
            </span>{' '}
            <span className="ooo-banner-label">
              {t('planner.oooFullDayBanner', 'Out of Office')}: {ooo.title || t('planner.oooFullDayBanner', 'Out of Office')}
            </span>
          </div>
        ))}

        {day.oooHeaders.length === 0 && (
          <span
            className={`planner-header-capacity ${day.scoreCls}`}
            title={t('planner.capacityTooltip', '{planned}/{available}h', {
              planned: day.plannedH,
              available: day.availableH,
            })}
          >
            {day.plannedH}
            <span className="phc-sep">/</span>
            {day.availableH}h
          </span>
        )}
      </div>
    );
  };

  const renderProposedCard = (item: PlannerGridEventItem) => {
    const safeType = /^[a-z]+$/.test(item.type) ? item.type : 'work';
    const cardCls = [
      'planner-event-card',
      'proposed-event',
      item.isDraft ? 'event-draft' : '',
      `event-${safeType}`,
      item.isShort ? 'short-event' : '',
      item.isTimeInvalid ? 'invalid-time' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const editTooltip = item.isDraft
      ? t('planner.editDraftTooltip', 'Edit draft')
      : t('planner.acceptProposalTooltip', 'Review and accept proposal');

    return (
      <div
        key={item.key}
        ref={(el) => {
          if (el) eventCardRefs.current[item.id] = el;
          else if (eventCardRefs.current[item.id]) delete eventCardRefs.current[item.id];
        }}
        className={cardCls}
        style={{
          top: `${item.topPx}px`,
          height: `${item.heightPx}px`,
          left: item.leftVal,
          width: item.widthVal,
        }}
        data-event-id={item.id}
        data-is-proposed="true"
        data-is-draft={item.isDraft ? 'true' : undefined}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          window.openPlanEventModalFromProposal?.(item.id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            window.openPlanEventModalFromProposal?.(item.id);
          }
        }}
        title={
          item.isDraft
            ? editTooltip
            : t('planner.clickToReviewProposalTooltip', 'Click to review and accept proposal')
        }
        role="button"
        tabIndex={0}
        aria-label={item.ariaLabel}
      >
        <div className="planner-event-quick-actions" onClick={(e) => e.stopPropagation()}>
          {item.isDraft ? (
            <>
              <button
                type="button"
                className="planner-event-act-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  window.openPlanEventModalFromProposal?.(item.id);
                }}
                title={editTooltip}
              >
                <EditIcon size={12} />
              </button>
              <button
                type="button"
                className="planner-event-act-btn planner-event-act-btn--danger"
                onClick={(e) => {
                  e.stopPropagation();
                  window.dismissPlannerProposal?.(item.id);
                }}
                title={t('planner.discardDraftTooltip', 'Discard draft')}
              >
                <TrashIcon size={12} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="planner-event-act-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  window.openPlanEventModalFromProposal?.(item.id);
                }}
                title={editTooltip}
              >
                <EditIcon size={12} />
              </button>
              <button
                type="button"
                className="planner-event-act-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  window.quickAcceptPlannerProposal?.(item.id);
                }}
                title={t('planner.quickAcceptProposalTooltip', 'Quick accept proposal')}
              >
                <CheckIcon size={12} />
              </button>
              <button
                type="button"
                className="planner-event-act-btn planner-event-act-btn--danger"
                onClick={(e) => {
                  e.stopPropagation();
                  window.dismissPlannerProposal?.(item.id);
                }}
                title={t('planner.dismissProposalTooltip', 'Dismiss proposal')}
              >
                <CloseIcon size={12} />
              </button>
            </>
          )}
        </div>

        <div className="planner-event-main-col">
          <div className="planner-event-title">
            {item.title || t('planner.blockLabel', 'Event')}
          </div>
          {item.isDraft ? (
            <div className="planner-proposal-badge planner-draft-badge">
              <EditIcon size={11} className="app-icon" />
              <span>{t('planner.draftBadge', 'Draft')}</span>
            </div>
          ) : (
            <div className="planner-proposal-badge">
              <SparklesIcon size={11} className="app-icon" />
              <span>{item.source || t('planner.proposedBadge', 'Proposed')}</span>
            </div>
          )}
        </div>

        <div className="planner-event-time-col">
          <span className="planner-event-time-pill">{item.timeLabel}</span>
        </div>
      </div>
    );
  };

  const renderRegularCard = (item: PlannerGridEventItem) => {
    const safeType = /^[a-z]+$/.test(item.type) ? item.type : 'work';
    const cardCls = [
      'planner-event-card',
      `event-${safeType}`,
      item.isAllDayOoo ? 'event-allday-ooo' : '',
      item.isSelected ? 'selected' : '',
      item.isHighlighted ? 'highlighted' : '',
      item.isDimmed ? 'dimmed' : '',
      item.isFilteredOut ? 'event-dimmed-by-filter' : '',
      item.autoPlaced ? 'auto-placed' : '',
      item.isShort ? 'short-event' : '',
      item.isTimeInvalid ? 'invalid-time' : '',
      dissolvingEventIds.has(item.id) ? 'dissolving' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        key={item.key}
        ref={(el) => {
          if (el) eventCardRefs.current[item.id] = el;
          else if (eventCardRefs.current[item.id]) delete eventCardRefs.current[item.id];
          registerPlannerEventCardElement(item.id, el);
        }}
        className={cardCls}
        style={{
          top: `${item.topPx}px`,
          height: `${item.heightPx}px`,
          left: item.leftVal,
          width: item.widthVal,
          '--title-lines': Math.max(1, Math.floor((item.heightPx - 10) / 17) - (item.collaborators.length > 0 ? 1 : 0)),
        } as React.CSSProperties}
        draggable={resizingHoverKey !== item.key && !isPhone()}
        data-event-id={item.id}
        data-movable={item.isContinuationFromYesterday || item.isAllDayOoo ? undefined : ''}
        onDragStart={(e) => window.handlePlannerEventDragStart?.(e, item.id)}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (
            tutorialOpenBlockTargetActive &&
            (item.id === 'evt-intro-tutorial' || (!hasIntroTutorialCard && item.id === firstRegularEventId))
          ) {
            void window.TutorialController?.openIntroBlock?.();
            return;
          }
          if (isPhone()) window.openPlanEventModalById?.(item.id);
          else window.selectPlannerEvent?.(item.id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (
            tutorialOpenBlockTargetActive &&
            (item.id === 'evt-intro-tutorial' || (!hasIntroTutorialCard && item.id === firstRegularEventId))
          ) {
            void window.TutorialController?.openIntroBlock?.();
            return;
          }
          window.openPlanEventModalById?.(item.id);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          window.showPlannerEventContextMenu?.(e, item.id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            window.selectPlannerEvent?.(item.id);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={item.ariaLabel}
      >
        <div className="planner-event-quick-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="planner-event-act-btn"
            onClick={(e) => {
              e.stopPropagation();
              window.openPlanEventModalById?.(item.id);
            }}
            title={t('planner.editBlockTooltip', t('planner.quickEdit', 'Edit'))}
          >
            <EditIcon size={12} />
          </button>
          {item.recurrenceId ? (
            <button
              type="button"
              className="planner-event-act-btn"
              onClick={(e) => {
                e.stopPropagation();
                window.openPlannerSeriesModal?.(item.recurrenceId!, item.id);
              }}
              title={t('planner.editSeriesTooltip', 'Edit entire recurring series')}
            >
              <RefreshIcon size={12} />
            </button>
          ) : null}
          <button
            type="button"
            className="planner-event-act-btn"
            onClick={(e) => {
              e.stopPropagation();
              window.duplicatePlannerEventById?.(item.id);
            }}
            title={t('planner.quickDuplicate', 'Duplicate')}
          >
            <CopyIcon size={12} />
          </button>
          {item.noteId ? (
            <button
              type="button"
              className="planner-event-act-btn"
              onClick={(e) => {
                e.stopPropagation();
                window.openPlannerLinkedNote?.(item.noteId!);
              }}
              title={t('planner.quickOpenNote', 'Open Note')}
            >
              <DocIcon size={12} />
            </button>
          ) : null}
          <button
            type="button"
            className="planner-event-act-btn planner-event-act-btn--danger"
            onClick={(e) => {
              e.stopPropagation();
              window.deletePlannerEventWithDissolve?.(item.id);
            }}
            title={t('planner.quickDelete', 'Delete')}
          >
            <TrashIcon size={12} />
          </button>
        </div>

        <div className="planner-event-main-col">
          <div className="planner-event-title">
            {item.title || t('planner.oooFullDayBanner', 'Out of Office')}
          </div>
          {item.isContinuationFromYesterday && (
            <span className="planner-continuation-badge">
              {t('planner.continuedFromYesterday', 'cont. from yesterday')}
            </span>
          )}
          {!item.isShort && item.collaborators.length > 0 && (
            <span
              className="planner-event-collabs"
              style={{
                fontSize: 'var(--font-size-caption)',
                opacity: 0.85,
                display: 'block',
                marginTop: '2px',
              }}
            >
              <UsersIcon size={11} className="app-icon" style={{ verticalAlign: '-1px' }} />{' '}
              <span>{item.collaborators.join(', ')}</span>
            </span>
          )}
        </div>

        <div className="planner-event-time-col">
          <span className="planner-event-time-pill">{item.timeLabel}</span>
        </div>

        <div
          className="planner-event-resize-handle top"
          data-resize-id={item.id}
          onMouseDown={(e) => window._startPlannerEventResize?.(e, item.id, 'top')}
          onMouseEnter={() => setResizingHoverKey(item.key)}
          onMouseLeave={() => setResizingHoverKey((prev) => (prev === item.key ? null : prev))}
        />
        <div
          className="planner-event-resize-handle bottom"
          data-resize-id={item.id}
          onMouseDown={(e) => window._startPlannerEventResize?.(e, item.id, 'bottom')}
          onMouseEnter={() => setResizingHoverKey(item.key)}
          onMouseLeave={() => setResizingHoverKey((prev) => (prev === item.key ? null : prev))}
        />
      </div>
    );
  };

  const hasCurrentTimeTodayMatch = Boolean(
    currentTime && days.some((d) => d.dateStr === currentTime.todayStr),
  );
  const hasCurrentTimeAnyToday = Boolean(
    currentTime &&
      (hasCurrentTimeTodayMatch || days.some((d) => d.isToday)),
  );
  const swipeAnimCls = swipeAnim
    ? swipeAnim.direction === 'next'
      ? ' planner-swipe-in-next'
      : ' planner-swipe-in-prev'
    : '';

  return (
    <div
      ref={(el) => {
        gridRef.current = el;
        getTutorialTargetRefRegistrar('#planner-grid-body')(el);
      }}
      className={`planner-calendar-grid${swipeAnimCls}`}
      id="planner-grid-body"
      onAnimationEnd={() => {
        if (swipeAnim) clearPlannerSwipeAnimStore();
      }}
      style={{
        gridTemplateColumns: `50px repeat(${days.length}, minmax(0, 1fr))`,
        minWidth: '0px',
      }}
    >
      <div className="planner-header-cell-spacer" />
      {days.map(renderHeaderCell)}

      <div className="planner-time-col">
        {HOURS.map((hourStr) => (
          <div key={hourStr} className="planner-time-cell">
            {hourStr}
          </div>
        ))}
        {currentTime && hasCurrentTimeAnyToday && currentTime.minutes >= 0 && currentTime.minutes <= 1440 ? (
          <div
            className="planner-current-time-gutter-badge"
            style={{ top: `${currentTime.minutes * PX_PER_MIN}px` }}
          >
            {currentTime.timeStr}
          </div>
        ) : null}
      </div>

      {days.map((day) => {
        const colCls = [
          'planner-day-col',
          day.hasGapBefore ? 'planner-day-gap' : '',
          day.isToday ? 'today' : '',
          dragOverDate === day.dateStr ? 'drag-over' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const showCurrentTimeInCol = Boolean(
          currentTime &&
            currentTime.minutes >= 0 &&
            currentTime.minutes <= 1440 &&
            (day.dateStr === currentTime.todayStr || (!hasCurrentTimeTodayMatch && day.isToday)),
        );

        const showCreationPreviewInCol = Boolean(
          creationPreview &&
            creationPreview.dateStr === day.dateStr &&
            !Number.isNaN(creationPreview.startMins) &&
            !Number.isNaN(creationPreview.endMins) &&
            creationPreview.endMins > creationPreview.startMins,
        );

        const showDropPreviewInCol = Boolean(dropPreview && dropPreview.dateStr === day.dateStr);

        const cpSafeType =
          creationPreview && /^[a-z]+$/.test(creationPreview.type) ? creationPreview.type : 'call';
        const cpIsShort = creationPreview
          ? creationPreview.endMins - creationPreview.startMins <= 15
          : false;
        const cpStartTime = creationPreview ? formatMinutesClamped(creationPreview.startMins) : '';
        const cpEndTime = creationPreview ? formatMinutesClamped(creationPreview.endMins) : '';
        const cpDisplayTitle = creationPreview?.title
          ? creationPreview.title
          : `+ ${t('planner.newEvent', 'New Event')}`;

        return (
          <div
            key={`col-${day.dateStr}`}
            ref={(el) => {
              if (el) dayColRefs.current[day.dateStr] = el;
              else delete dayColRefs.current[day.dateStr];
            }}
            className={colCls}
            data-date={day.dateStr}
            data-has-day-gap={day.hasGapBefore ? 'true' : undefined}
            onDragOver={(e) => window.handlePlannerDayColDragOver?.(e, day.dateStr)}
            onDrop={(e) => {
              setDragOverDate(null);
              window.handlePlannerDayColDrop?.(e, day.dateStr);
            }}
            onDragEnter={() => setDragOverDate(day.dateStr)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragOverDate((prev) => (prev === day.dateStr ? null : prev));
              }
            }}
          >
            {EMPTY_SLOTS.map((slot) => {
              const isTutorialTargetSlot =
                tutorialTargetDayStr !== null &&
                day.dateStr === tutorialTargetDayStr &&
                slot.startTime === '09:00';
              return (
                <div
                  key={`slot-${day.dateStr}-${slot.timeCursor}`}
                  ref={isTutorialTargetSlot ? tutorialTargetSlotRef : undefined}
                  className={
                    isTutorialTargetSlot
                      ? 'planner-empty-slot tutorial-target-slot'
                      : 'planner-empty-slot'
                  }
                  style={{ top: `${slot.topPx}px`, height: `${slot.heightPx}px` }}
                  onMouseDown={(e) => {
                    if (isTutorialTargetSlot) return;
                    window.handlePlannerEmptyMouseDown?.(e, day.dateStr, slot.timeCursor);
                  }}
                  onClick={
                    isTutorialTargetSlot
                      ? (e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          void window.TutorialController?.scheduleIntroBlock?.();
                        }
                      : undefined
                  }
                  onContextMenu={(e) => {
                    e.preventDefault();
                    window.showPlannerEmptyContextMenu?.(e, day.dateStr, slot.startTime, slot.endTime);
                  }}
                  title={t('planner.planTimeSlot', 'Schedule at {time}', { time: slot.startTime })}
                />
              );
            })}

            {day.offHoursZones.map((zone, idx) => (
              <div
                key={`off-${day.dateStr}-${idx}`}
                className="planner-off-hours"
                style={{ top: `${zone.topPx}px`, height: `${zone.heightPx}px` }}
              />
            ))}

            {day.unplannedSlots.map((slot, idx) => (
              <div
                key={`unp-${day.dateStr}-${idx}`}
                className="planner-unplanned-slot"
                style={{
                  pointerEvents: 'none',
                  top: `${slot.topPx}px`,
                  height: `${slot.heightPx}px`,
                }}
                title={t('planner.unplannedSlotTooltip', 'Unplanned: {start} - {end}', {
                  start: slot.startTime,
                  end: slot.endTime,
                })}
              />
            ))}

            {day.events.map((item) =>
              item.isProposed ? renderProposedCard(item) : renderRegularCard(item),
            )}

            {showCurrentTimeInCol && currentTime ? (
              <div
                className="planner-current-time-indicator"
                style={{ top: `${currentTime.minutes * PX_PER_MIN}px` }}
              >
                <span className="planner-current-time-badge">{currentTime.timeStr}</span>
              </div>
            ) : null}

            {showCreationPreviewInCol && creationPreview ? (
              <div
                className={`planner-event-card planner-create-preview event-${cpSafeType}${
                  cpIsShort ? ' short-event' : ''
                }`}
                style={{
                  top: `${creationPreview.startMins * PX_PER_MIN}px`,
                  height: `${Math.max(15, creationPreview.endMins - creationPreview.startMins) * PX_PER_MIN}px`,
                  left: '4px',
                  width: 'calc(100% - 28px)',
                  pointerEvents: 'none',
                  zIndex: 100,
                  boxSizing: 'border-box',
                }}
              >
                <div className="planner-event-main-col">
                  <div className="planner-event-title">{cpDisplayTitle}</div>
                </div>
                <div className="planner-event-time-col">
                  <span className="planner-event-time-pill">
                    {cpStartTime}–{cpEndTime}
                  </span>
                </div>
              </div>
            ) : null}

            {showDropPreviewInCol && dropPreview ? (
              <>
                <div
                  className="planner-drop-preview"
                  style={{
                    top: `${dropPreview.topPx}px`,
                    height: `${dropPreview.heightPx}px`,
                  }}
                />
                <div
                  className="planner-drag-row-highlight"
                  style={{
                    top: `${dropPreview.topPx}px`,
                    height: `${dropPreview.heightPx}px`,
                  }}
                />
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
