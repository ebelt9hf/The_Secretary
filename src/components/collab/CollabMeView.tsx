import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { CollabMePersonRef, CollabMeViewState } from '../../types/secretary';
import { UserIcon } from '../ui/Icons';
import { SecondManagerField, SecondManagerPeople } from './SecondManager';

export interface CollabMeViewProps {
  state: CollabMeViewState;
}

function PersonHierarchyLinks({
  people,
  emptyText,
  meTabLabel,
  onOpenCollaborator,
  getTitle,
}: {
  people: CollabMePersonRef[];
  emptyText: string;
  meTabLabel: string;
  onOpenCollaborator: (modalName: string) => void;
  getTitle: (label: string) => string;
}): React.ReactElement {
  if (people.length === 0) {
    return (
      <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
        {emptyText}
      </span>
    );
  }

  return (
    <>
      {people.map((person) => {
        const displayLabel = person.isMe ? `${person.label} (${meTabLabel})` : person.label;
        return (
          <div
            key={`${person.id}-${person.modalName}`}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}
          >
            <UserIcon size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
            <button
              type="button"
              className="collab-me-person-link"
              title={getTitle(person.label)}
              onClick={() => onOpenCollaborator(person.modalName)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                textDecoration: 'underline',
                color: 'var(--accent-text)',
                fontSize: 'inherit',
                fontFamily: 'inherit',
                textAlign: 'left',
              }}
            >
              {displayLabel}
            </button>
          </div>
        );
      })}
    </>
  );
}

/**
 * React implementation of the "Me" profile & reporting hierarchy view
 * inside TeamPanel (#collab-team-layout-host).
 */
export function CollabMeView({ state }: CollabMeViewProps): React.ReactElement {
  const { t } = useI18n();
  const comboMountRef = useRef<HTMLDivElement | null>(null);
  const [tagsDraft, setTagsDraft] = useState(state.tagsValue);

  useEffect(() => {
    setTagsDraft(state.tagsValue);
  }, [state.tagsValue, state.cleanName]);

  useEffect(() => {
    const mountEl = comboMountRef.current;
    if (!mountEl) return;
    mountEl.innerHTML = '';
    state.mountTeamCombobox(mountEl);
    return () => {
      mountEl.innerHTML = '';
    };
  }, [state]);

  const meTabLabel = t('team.meTab', 'Me');
  const openTooltip = (name: string) =>
    t('team.openCollaboratorDetailsTooltip', `Open details for ${name}`, { name });

  const commitTagsIfChanged = () => {
    if (tagsDraft !== state.tagsValue) {
      void state.onTagsChange(tagsDraft);
    }
  };

  return (
    <div
      className="collab-me-view"
      data-react-collab-me="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        padding: '20px',
        boxSizing: 'border-box',
        gap: '1.5rem',
      }}
    >
      <div
        style={{
          maxWidth: '800px',
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '1rem',
          }}
        >
          <span
            className="swatch"
            style={{
              background: state.avatarBg,
              color: state.avatarText,
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 'var(--font-size-xl)',
              marginRight: '1rem',
              flexShrink: 0,
            }}
          >
            {state.cleanName.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: 'var(--font-size-2xl)', color: 'var(--text)' }}>
              {state.cleanName}{' '}
              <span
                style={{
                  fontSize: 'var(--font-size-lg)',
                  color: 'var(--text-muted)',
                  fontWeight: 'normal',
                }}
              >
                ({meTabLabel})
              </span>
            </h2>
          </div>
        </div>

        {/* Team & Role Settings */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '1.5rem',
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '1.5rem',
          }}
        >
          <div>
            <div
              style={{
                fontSize: 'var(--font-size-caption)',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              {t('team.teamRole', 'Team assignment')}
            </div>
            <div id="me-team-combobox-mount" ref={comboMountRef} style={{ position: 'relative' }} />
          </div>

          <div>
            <div
              style={{
                fontSize: 'var(--font-size-caption)',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              {t('team.roleFieldLabel', 'Team role')}
            </div>
            <label
              id="me-is-manager-label"
              htmlFor="me-is-manager"
              title={t('team.authorityManagerTooltip', 'Toggle manager authority for this team')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: state.isOtherBucket ? 'default' : 'pointer',
                marginTop: '10px',
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
                opacity: state.isOtherBucket ? 0.5 : 1,
                pointerEvents: state.isOtherBucket ? 'none' : 'auto',
              }}
            >
              <input
                type="checkbox"
                id="me-is-manager"
                name="me-is-manager"
                checked={state.isManagerOfCurrentTeam}
                disabled={state.isOtherBucket}
                title={t('team.authorityManagerTooltip', 'Toggle manager authority for this team')}
                style={{ width: '18px', height: '18px' }}
                onChange={(e) => {
                  void state.onToggleManager(e.target.checked);
                }}
              />
              <span>{t('team.managerLabel', 'Manager')}</span>
            </label>
          </div>
          {state.secondManager && (
            <SecondManagerField id="me-second-manager" state={state.secondManager} />
          )}
        </div>

        {/* Tags Editor */}
        <div
          style={{
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '1.5rem',
          }}
        >
          <label
            htmlFor="me-tags-input"
            style={{
              fontSize: 'var(--font-size-caption)',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '6px',
            }}
          >
            {t('team.meTagsLabel', 'Personal tags')}
          </label>
          <input
            type="text"
            id="me-tags-input"
            name="me-tags-input"
            value={tagsDraft}
            placeholder={t('team.tagsFieldPlaceholder', 'Enter tags separated by commas...')}
            title={t('team.meTagsTooltip', 'Edit comma-separated tags for your profile')}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-xs)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              fontSize: 'var(--font-size-ui)',
            }}
            onChange={(e) => {
              setTagsDraft(e.target.value);
            }}
            onBlur={commitTagsIfChanged}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitTagsIfChanged();
              }
            }}
          />
        </div>

        {/* Reporting Hierarchy */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: '1.5rem',
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '1.5rem',
          }}
        >
          <div>
            <div
              style={{
                fontSize: 'var(--font-size-caption)',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              {t('team.reportsToLabel', 'Reports to')}
            </div>
            <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text)', marginTop: '6px' }}>
              <PersonHierarchyLinks
                people={state.manager ? [state.manager] : []}
                emptyText={t('team.noManagerDefined', 'None (Top level)')}
                meTabLabel={meTabLabel}
                onOpenCollaborator={state.onOpenCollaborator}
                getTitle={openTooltip}
              />
            </div>
            {state.secondManager?.manager && (
              <SecondManagerPeople
                title={t('team.secondManagerLabel', 'Second manager')}
                people={[state.secondManager.manager]}
                onOpen={state.onOpenCollaborator}
              />
            )}
          </div>

          <div>
            <div
              style={{
                fontSize: 'var(--font-size-caption)',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              {t('team.peersLabel', 'Peers')}
            </div>
            <div
              style={{
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
                marginTop: '6px',
                maxHeight: '120px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <PersonHierarchyLinks
                people={state.peers}
                emptyText={t('team.noPeersYet', 'No peers')}
                meTabLabel={meTabLabel}
                onOpenCollaborator={state.onOpenCollaborator}
                getTitle={openTooltip}
              />
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: 'var(--font-size-caption)',
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              {t('team.directReportsLabel', 'Direct reports')}
            </div>
            <div
              style={{
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
                marginTop: '6px',
                maxHeight: '120px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <PersonHierarchyLinks
                people={state.directs}
                emptyText={t('team.noDirectsYet', 'No direct reports')}
                meTabLabel={meTabLabel}
                onOpenCollaborator={state.onOpenCollaborator}
                getTitle={openTooltip}
              />
            </div>
            <SecondManagerPeople
              title={t('team.secondManagerOfLabel', 'Second manager of')}
              people={state.secondManager?.reports ?? []}
              onOpen={state.onOpenCollaborator}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
