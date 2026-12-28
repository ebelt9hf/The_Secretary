import React, { useEffect, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useLoadedState } from '../../hooks/useLoadedState';
import type {
  CollabRegisterViewState,
  WorkstreamMeetingItem,
  WorkstreamMeetingsState,
  WorkstreamSuggestedMeeting,
} from '../../types/secretary';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  HistoryIcon,
  LightbulbIcon,
  LinkIcon,
  PlusIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
  UserIcon,
  WorkstreamIcon,
} from '../ui/Icons';
import { WorkstreamSuggestedMeetingCard } from './WorkstreamSuggestedMeetingCard';

const CLAMPED_TEXT: React.CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
};

const SUGGESTION_ACTION: React.CSSProperties = {
  fontSize: 'var(--font-size-caption)',
  padding: '4px 10px',
  fontWeight: 600,
};

const SECTION_TITLE: React.CSSProperties = {
  fontWeight: 700,
  fontSize: 'var(--font-size-ui)',
  color: 'var(--accent-text)',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
};

type SuggestionsView =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; suggestions: WorkstreamSuggestedMeeting[] };

function toSuggestionsView(suggestions: WorkstreamSuggestedMeeting[] | null): SuggestionsView {
  return suggestions ? { status: 'ready', suggestions } : { status: 'idle' };
}

function ReviewBanner({ onRequest }: { onRequest: () => void }): React.ReactElement {
  const { t } = useI18n();
  const label = t('workstream.requestAiMeetingReview', 'Request AI Meeting Review');

  return (
    <div className="workstream-ai-review-banner">
      <div className="workstream-ai-review-banner-header">
        <div style={{ ...SECTION_TITLE, fontSize: 'var(--font-size-ui)' }}>
          <SparklesIcon size={14} /> <span>{label}</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          id="btn-request-ai-meeting-review"
          onClick={onRequest}
          style={{ ...SUGGESTION_ACTION, padding: '4px 12px' }}
          title={t(
            'workstream.requestAiMeetingReviewTooltip',
            'Analyze workstream blockers, milestones, and upcoming calendar to suggest strategic meetings',
          )}
        >
          <SparklesIcon size={13} /> {label}
        </button>
      </div>
      <div className="workstream-ai-review-notice">
        <CalendarIcon size={14} />{' '}
        <span>
          {t(
            'workstream.calendarUpToDateNotice',
            'Please ensure your calendar is up to date before requesting an AI review so upcoming meetings are properly taken into account.',
          )}
        </span>
      </div>
    </div>
  );
}

function ReviewProgress(): React.ReactElement {
  const { t } = useI18n();
  return (
    <div className="workstream-ai-progressbar-container">
      <div className="workstream-ai-progressbar-text">
        <span>
          <WorkstreamIcon size={13} />
        </span>{' '}
        <span>
          {t(
            'workstream.aiReviewingProgress',
            'AI is analyzing workstream memory and upcoming calendar events...',
          )}
        </span>
      </div>
      <div className="workstream-ai-progressbar-track">
        <div className="workstream-ai-progressbar-fill" />
      </div>
    </div>
  );
}

function SuggestionList({
  suggestions,
  state,
  onRemove,
}: {
  suggestions: WorkstreamSuggestedMeeting[];
  state: WorkstreamMeetingsState;
  onRemove: (suggestion: WorkstreamSuggestedMeeting) => void;
}): React.ReactElement {
  const { t } = useI18n();

  return (
    <div className="workstream-suggested-section">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={SECTION_TITLE}>
          <LightbulbIcon size={14} />{' '}
          <span>
            {t('workstream.suggestedMeetingsTitle', 'Strategic Meetings Suggested by AI')}
          </span>
        </div>
      </div>
      {suggestions.length === 0 ? (
        <div
          style={{
            fontSize: 'var(--font-size-small)',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            padding: '4px 0',
          }}
        >
          {t(
            'workstream.noProposalsNeeded',
            'No additional strategic meetings required at this time. All topics are on track or covered.',
          )}
        </div>
      ) : (
        <div
          id="ws-suggested-cards-container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '10px',
          }}
        >
          {suggestions.map((suggestion, idx) => (
            <WorkstreamSuggestedMeetingCard
              key={`${idx}:${suggestion.title ?? ''}`}
              suggestion={suggestion}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginTop: '6px',
                  flexWrap: 'wrap',
                }}
              >
                {suggestion.proposalType === 'enrich_existing' ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-apply-context"
                    style={SUGGESTION_ACTION}
                    onClick={async () => {
                      if (await state.onApplyContext(suggestion)) onRemove(suggestion);
                    }}
                    title={t(
                      'workstream.applyContextToMeetingTooltip',
                      'Append this strategic context and agenda directly to the scheduled meeting',
                    )}
                  >
                    <CheckIcon size={12} />{' '}
                    {t('workstream.applyContextToMeeting', 'Add Context to Meeting')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-book-suggested"
                    style={SUGGESTION_ACTION}
                    onClick={() => state.onSchedule(suggestion)}
                    title={t('workstream.scheduleInPlanner', 'Schedule in Planner')}
                  >
                    <CalendarIcon size={13} />{' '}
                    {t('workstream.acceptProposal', 'Accept & Schedule')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-dismiss-proposal"
                  style={{ fontSize: 'var(--font-size-caption)', padding: '4px 8px', color: 'var(--text-muted)' }}
                  onClick={() => onRemove(suggestion)}
                  title={t('workstream.dismissProposalTooltip', 'Dismiss this meeting proposal')}
                >
                  <TrashIcon size={12} /> {t('workstream.dismissProposal', 'Dismiss')}
                </button>
              </div>
            </WorkstreamSuggestedMeetingCard>
          ))}
        </div>
      )}
    </div>
  );
}

function MeetingStatusBadge({
  status,
}: {
  status: WorkstreamMeetingItem['status'];
}): React.ReactElement {
  const { t } = useI18n();
  if (status === 'past') {
    return (
      <span
        className="badge"
        style={{
          fontSize: 'var(--font-size-micro)',
          padding: '1px 6px',
          background: 'rgba(255,255,255,0.06)',
          color: 'var(--text-muted)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
        }}
      >
        <HistoryIcon size={11} /> {t('workstream.pastMeetingsTitle', 'Past Meetings History')}
      </span>
    );
  }
  return status === 'prepReady' ? (
    <span className="badge workstream-prep-badge ready">
      <CheckIcon size={11} /> {t('workstream.prepReady', 'Prep ready')}
    </span>
  ) : (
    <span className="badge workstream-prep-badge missing">
      <ClockIcon size={11} /> {t('workstream.prepNeeded', 'Needs prep')}
    </span>
  );
}

function MeetingCard({
  meeting,
  state,
}: {
  meeting: WorkstreamMeetingItem;
  state: WorkstreamMeetingsState;
}): React.ReactElement {
  const { t } = useI18n();

  const openUnlessControl = (e: React.SyntheticEvent) => {
    if ((e.target as Element).closest('button, .linked-note-pill')) return;
    state.onOpenMeeting(meeting);
  };

  return (
    <div
      className="workstream-note-card workstream-meeting-card"
      role="article"
      tabIndex={0}
      title={t('workstream.clickToOpenBlockModal', 'Click to open this block in the Planner')}
      onClick={openUnlessControl}
      onKeyDown={(e) => {
        if (e.key === 'Enter') openUnlessControl(e);
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '8px',
          }}
        >
          <span
            style={{
              fontWeight: 700,
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text)',
              lineHeight: 1.3,
              ...CLAMPED_TEXT,
            }}
          >
            <CalendarIcon size={14} /> {meeting.title || t('team.meetingLabel', 'Meeting')}
          </span>
          <div style={{ flexShrink: 0 }}>
            <MeetingStatusBadge status={meeting.status} />
          </div>
        </div>
        <div
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          <span>
            <CalendarIcon size={11} /> <strong>{meeting.date}</strong>
          </span>
          {meeting.startTime && (
            <>
              <span>·</span>{' '}
              <span>
                {meeting.startTime}
                {meeting.endTime && ` - ${meeting.endTime}`}
              </span>
            </>
          )}
        </div>
      </div>

      {meeting.summary && (
        <div
          className="workstream-note-summary"
          style={{
            fontSize: 'var(--font-size-small)',
            color: 'var(--text-muted)',
            lineHeight: 1.35,
            maxHeight: '48px',
            ...CLAMPED_TEXT,
          }}
        >
          {meeting.summary}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'auto' }}>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
          {meeting.collaborators.map((name) => (
            <span
              key={name}
              className="tag-pill group-tag"
              style={{ fontSize: 'var(--font-size-micro)', padding: '1px 6px' }}
            >
              <UserIcon size={11} /> {name}
            </span>
          ))}
          {meeting.linkedNotes.map((note) => (
            <span
              key={note.path}
              className="manual-assoc-badge linked-note-pill"
              data-path={note.path}
              onClick={() => state.onOpenNote(note.path)}
              title={t('editor.openNoteTitleTooltip', 'Open note', { title: note.title })}
            >
              <span>
                <LinkIcon size={11} /> {note.title}
              </span>
            </span>
          ))}
        </div>

        <div className="workstream-meeting-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sync-meeting"
            onClick={() => state.onSyncMeeting(meeting)}
            title={t('workstream.syncMeetingNotesTooltip', 'Sync meeting notes')}
          >
            <DownloadIcon size={12} /> {t('workstream.syncMeetingBtn', 'Sync Notes')}
          </button>
          {meeting.status !== 'past' && (
            <button
              type="button"
              className="btn btn-secondary btn-prep-meeting"
              style={{ color: 'var(--accent-text)' }}
              onClick={() => state.onPrepareMeeting(meeting)}
              title={t('workstream.prepareMeetingTooltip', 'Prepare meeting')}
            >
              <SparklesIcon size={12} /> {t('workstream.prepareMeetingBtn', 'Prep (AI)')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-jump-planner"
            style={{ padding: '3px 7px' }}
            onClick={state.onOpenPlanner}
            title={t('editor.jumpToPlannerTooltip', 'Open in Planner')}
          >
            <ExternalLinkIcon size={11} /> {t('topbar.planner', 'Planner')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Meetings tab of a workstream: AI suggestions, then its planner meetings by week. */
export function WorkstreamMeetings({
  load,
}: {
  load: CollabRegisterViewState['loadWorkstreamMeetings'];
}): React.ReactElement | null {
  const state = useLoadedState(load);
  return state ? <WorkstreamMeetingsContent state={state} /> : null;
}

function WorkstreamMeetingsContent({
  state,
}: {
  state: WorkstreamMeetingsState;
}): React.ReactElement {
  const { t } = useI18n();
  const [view, setView] = useState<SuggestionsView>(() => toSuggestionsView(state.suggestions));

  useEffect(() => {
    setView((current) => {
      if (current.status === 'loading') return current;
      // Once reviewed, show "none needed" rather than asking for a review again
      const wasReviewed = !state.suggestions && current.status === 'ready';
      return toSuggestionsView(wasReviewed ? [] : state.suggestions);
    });
  }, [state.suggestions]);

  const requestReview = async () => {
    if (view.status === 'loading') return;
    setView({ status: 'loading' });
    try {
      setView({ status: 'ready', suggestions: await state.requestSuggestions() });
    } catch (err) {
      setView({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const removeSuggestion = (suggestion: WorkstreamSuggestedMeeting) => {
    setView((current) =>
      current.status === 'ready'
        ? { ...current, suggestions: current.suggestions.filter((item) => item !== suggestion) }
        : current,
    );
    void state.onRemoveSuggestion(suggestion);
  };

  return (
    <div
      className="workstream-meetings-container"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        width: '100%',
        minHeight: '540px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '4px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ ...SECTION_TITLE, color: 'var(--text)' }}>
          <CalendarIcon size={16} /> {t('workstream.subtabMeetings', 'Meetings')} (
          {state.meetingCount})
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-refresh-meeting-sug"
            onClick={() => void requestReview()}
            style={{ fontSize: 'var(--font-size-caption)', padding: '3px 8px', color: 'var(--text-muted)' }}
            title={t(
              'workstream.refreshSuggestionsTooltip',
              'Re-analyze workstream and refresh suggested meetings',
            )}
          >
            <RefreshIcon size={13} /> {t('common.refresh', 'Refresh')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-new-ws-meeting"
            onClick={() =>
              state.onSchedule({
                title: `${t('team.meetingLabel', 'Meeting')}: ${state.topicName}`,
                targetParticipants: state.participants,
                durationMinutes: 30,
              })
            }
            style={{ ...SUGGESTION_ACTION, padding: '3px 10px' }}
            title={t('workstream.scheduleNewMeeting', '+ Schedule a meeting')}
          >
            <PlusIcon size={13} /> {t('workstream.scheduleNewMeetingShort', 'Schedule')}
          </button>
        </div>
      </div>

      <div
        id="ws-suggested-meetings-wrapper"
        style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
      >
        {view.status === 'idle' && <ReviewBanner onRequest={() => void requestReview()} />}
        {view.status === 'loading' && <ReviewProgress />}
        {view.status === 'error' && (
          <div className="workstream-suggested-section">
            <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--color-danger-text)' }}>
              {t('common.error', 'Error')}: {view.message}
            </div>
          </div>
        )}
        {view.status === 'ready' && (
          <SuggestionList
            suggestions={view.suggestions}
            state={state}
            onRemove={removeSuggestion}
          />
        )}
      </div>

      {state.weekGroups.length === 0 ? (
        <div
          style={{
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            fontSize: 'var(--font-size-ui)',
            padding: '3rem 1rem',
            textAlign: 'center',
            background: 'rgba(255,255,255,0.02)',
            borderRadius: 'var(--radius-md)',
            border: '1px dashed var(--card-border)',
            minHeight: '460px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {t('workstream.noMeetings', 'No meetings found for this workstream.')}
        </div>
      ) : (
        state.weekGroups.map((week) => (
          <div key={week.key} className="workstream-week-section">
            <div className="workstream-week-header">
              <div className="workstream-week-title">
                <span>
                  <CalendarIcon size={14} />
                </span>{' '}
                <span>{week.label}</span>
              </div>
              <span className="workstream-week-badge">{week.meetings.length}</span>
              <div className="workstream-week-divider" />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '12px',
                width: '100%',
              }}
            >
              {week.meetings.map((meeting) => (
                <MeetingCard key={meeting.key} meeting={meeting} state={state} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
