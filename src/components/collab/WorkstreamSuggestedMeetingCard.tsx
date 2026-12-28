import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { WorkstreamSuggestedMeeting } from '../../types/secretary';
import { CalendarIcon, ClockIcon, UserIcon } from '../ui/Icons';

/** A meeting proposed by the AI; `children` holds the actions available for it. */
export function WorkstreamSuggestedMeetingCard({
  suggestion,
  style,
  children,
}: {
  suggestion: WorkstreamSuggestedMeeting;
  style?: React.CSSProperties;
  children: React.ReactNode;
}): React.ReactElement {
  const { t } = useI18n();
  const isEnrich = suggestion.proposalType === 'enrich_existing';
  const participants = suggestion.targetParticipants ?? [];
  const agenda = Array.isArray(suggestion.agenda) ? suggestion.agenda : [];
  const fallbackTitle = isEnrich
    ? t('workstream.proposedContext', 'Proposed context')
    : t('workstream.suggestedMeetingsTitle', 'Strategic Meetings Suggested by AI');

  return (
    <div className="workstream-suggested-card" style={style}>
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
            color: 'var(--accent-text)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <CalendarIcon size={13} /> {suggestion.title || fallbackTitle}
        </span>
        {isEnrich ? (
          <span
            className="badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '2px 6px',
              background: 'rgba(99,102,241,0.15)',
              color: 'var(--accent-text)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <CalendarIcon size={11} /> {t('workstream.existingUpcomingMeeting', 'Upcoming meeting')}
          </span>
        ) : (
          <span
            className="badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <ClockIcon size={11} /> {suggestion.durationMinutes || 30} min
          </span>
        )}
      </div>
      {isEnrich && (suggestion.existingMeetingTitle || suggestion.existingMeetingDate) && (
        <div
          style={{
            fontSize: 'var(--font-size-small)',
            fontWeight: 600,
            color: 'var(--accent-text)',
            background: 'rgba(99,102,241,0.08)',
            padding: '3px 8px',
            borderRadius: 'var(--radius-xs)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            width: 'fit-content',
          }}
        >
          <CalendarIcon size={14} />{' '}
          <span>
            {t('workstream.upcomingMeetingDetected', 'Upcoming meeting covers this')}:{' '}
            <em>
              {suggestion.existingMeetingTitle}{' '}
              {suggestion.existingMeetingDate && `(${suggestion.existingMeetingDate})`}
            </em>
          </span>
        </div>
      )}
      <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>{suggestion.reason}</div>
      {suggestion.proposedContext && (
        <div
          style={{
            fontSize: 'var(--font-size-small)',
            background: 'rgba(99,102,241,0.05)',
            borderLeft: '3px solid var(--accent)',
            padding: '5px 8px',
            borderRadius: 'var(--radius-xs)',
            color: 'var(--text)',
          }}
        >
          <strong style={{ fontSize: 'var(--font-size-caption)', color: 'var(--accent-text)' }}>
            {t('workstream.proposedContext', 'Proposed context')}:
          </strong>{' '}
          {suggestion.proposedContext}
        </div>
      )}
      {participants.length > 0 && (
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '2px' }}>
          {participants.map((name, idx) => (
            <span
              key={idx}
              className="badge"
              style={{
                fontSize: 'var(--font-size-micro)',
                padding: '1px 6px',
                background: 'rgba(99,102,241,0.12)',
                color: 'var(--accent-text)',
              }}
            >
              <UserIcon size={11} /> {name}
            </span>
          ))}
        </div>
      )}
      {agenda.length > 0 && (
        <ul
          style={{
            margin: '4px 0 6px 16px',
            padding: 0,
            fontSize: 'var(--font-size-small)',
            color: 'var(--text)',
          }}
        >
          {agenda.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}
