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
            fontSize: '0.88rem',
            color: 'var(--accent)',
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
              fontSize: '0.68rem',
              padding: '2px 6px',
              background: 'rgba(99,102,241,0.15)',
              color: 'var(--accent)',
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
              fontSize: '0.68rem',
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
            fontSize: '0.78rem',
            fontWeight: 600,
            color: 'var(--accent)',
            background: 'rgba(99,102,241,0.08)',
            padding: '3px 8px',
            borderRadius: '4px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            width: 'fit-content',
          }}
        >
          <span aria-hidden="true">📅</span>{' '}
          <span>
            {t('workstream.upcomingMeetingDetected', 'Upcoming meeting covers this')}:{' '}
            <em>
              {suggestion.existingMeetingTitle}{' '}
              {suggestion.existingMeetingDate && `(${suggestion.existingMeetingDate})`}
            </em>
          </span>
        </div>
      )}
      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{suggestion.reason}</div>
      {suggestion.proposedContext && (
        <div
          style={{
            fontSize: '0.8rem',
            background: 'rgba(99,102,241,0.05)',
            borderLeft: '3px solid var(--accent)',
            padding: '5px 8px',
            borderRadius: '4px',
            color: 'var(--text)',
          }}
        >
          <strong style={{ fontSize: '0.75rem', color: 'var(--accent)' }}>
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
                fontSize: '0.68rem',
                padding: '1px 6px',
                background: 'rgba(99,102,241,0.12)',
                color: 'var(--accent)',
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
            fontSize: '0.8rem',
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
