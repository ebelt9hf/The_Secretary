import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { CollabMePersonRef, CollabSecondManagerState } from '../../types/secretary';
import { UserIcon } from '../ui/Icons';

const captionStyle: React.CSSProperties = {
  fontSize: 'var(--font-size-caption)',
  fontWeight: 700,
  textTransform: 'uppercase',
  color: 'var(--text-muted)',
  display: 'block',
  marginBottom: '4px',
};

/** Lets the user choose who else a person reports to, next to the manager of their team. */
export function SecondManagerField({
  id,
  state,
}: {
  id: string;
  state: CollabSecondManagerState;
}): React.ReactElement {
  const { t } = useI18n();
  const hint = t('team.secondManagerTooltip', 'Choose another person to report to');
  return (
    <div>
      <label htmlFor={id} style={captionStyle}>
        {t('team.secondManagerLabel', 'Second manager')}
      </label>
      <select
        id={id}
        name={id}
        className="dialog-input"
        value={state.managerId}
        title={hint}
        onChange={(e) => {
          void state.onChange(e.target.value);
        }}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '6px',
          border: '1px solid var(--card-border)',
          borderRadius: 'var(--radius-xs)',
          background: 'var(--card-bg)',
          color: 'var(--text)',
          fontSize: 'var(--font-size-ui)',
        }}
      >
        {state.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A titled list of people, shown under the main manager or the direct reports. Empty lists show nothing. */
export function SecondManagerPeople({
  title,
  people,
  onOpen,
}: {
  title: string;
  people: CollabMePersonRef[];
  onOpen: (modalName: string) => void;
}): React.ReactElement | null {
  const { t } = useI18n();
  if (people.length === 0) return null;
  return (
    <div data-second-manager-people="true" style={{ marginTop: '10px' }}>
      <div style={captionStyle}>{title}</div>
      {people.map((person) => (
        <div
          key={person.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            marginBottom: '4px',
            fontSize: 'var(--font-size-ui)',
          }}
        >
          <UserIcon size={12} />
          <button
            type="button"
            title={t('team.openCollaboratorDetailsTooltip', `Open details for ${person.label}`, {
              name: person.label,
            })}
            onClick={() => onOpen(person.modalName)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              textDecoration: 'underline',
              color: 'var(--accent-text)',
              font: 'inherit',
              textAlign: 'left',
            }}
          >
            {person.isMe ? `${person.label} (${t('team.meTab', 'Me')})` : person.label}
          </button>
        </div>
      ))}
    </div>
  );
}
