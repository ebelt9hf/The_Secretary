import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useCollabOverlaysState } from '../../store/collabOverlaysStore';
import { DocIcon, UserIcon } from '../ui/Icons';
import { DialogWindowButton } from '../ui/DialogHost';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import { SecondManagerField, SecondManagerPeople } from './SecondManager';

/**
 * Collaborator profile details view rendered inside #collab-details-modal-content
 * in WorkspaceModals.tsx. Synced via __secretaryCollabOverlaysBridge.syncCollabDetails.
 */
export function CollabDetailsContent(): React.ReactElement | null {
  const { collabDetails } = useCollabOverlaysState();
  const { t } = useI18n();
  const teamComboMountRef = useRef<HTMLDivElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tagsDraft, setTagsDraft] = useState('');

  useEffect(() => {
    setTagsDraft(collabDetails?.tagsValue ?? '');
    setMenuOpen(false);
  }, [collabDetails?.targetId, collabDetails?.cleanName, collabDetails?.tagsValue]);

  useEffect(() => {
    const el = teamComboMountRef.current;
    if (!collabDetails || !el) return;
    collabDetails.onMountTeamCombobox(el);
    return () => {
      el.innerHTML = '';
    };
  }, [collabDetails]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const doc = actionsMenuRef.current?.ownerDocument ?? document;
    doc.addEventListener('click', onDocClick);
    return () => {
      doc.removeEventListener('click', onDocClick);
    };
  }, [menuOpen]);
  useEscapeToClose(() => setMenuOpen(false), menuOpen);

  if (!collabDetails) {
    return null;
  }

  const meSuffix = t('team.meTab', 'Me');

  const linkButtonStyle: React.CSSProperties = {
    background: 'none',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    textDecoration: 'underline',
    color: 'var(--accent-text)',
    font: 'inherit',
    textAlign: 'left',
  };

  return (
    <div data-react-collab-details="true">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid var(--card-border)',
          paddingBottom: '1rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span
            className="swatch"
            style={{
              background: collabDetails.colorBg,
              color: collabDetails.colorText,
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 'var(--font-size-body)',
              marginRight: '0.8rem',
            }}
          >
            {collabDetails.initials}
          </span>
          <h2
            style={{
              margin: 0,
              fontSize: 'var(--font-size-2xl)',
              color: 'var(--text)',
              textTransform: 'capitalize',
            }}
          >
            {collabDetails.cleanName}
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {!collabDetails.hasUpcomingSync && (
            <button
              type="button"
              className="btn btn-primary"
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px 12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
              onClick={() => collabDetails.onCreateSyncNote()}
              title={t('team.createSyncNoteTooltip', 'Create a new sync note with this collaborator')}
            >
              <DocIcon size={13} />
              <span>{t('team.syncDefaultTitle', 'Sync')}</span>
            </button>
          )}

          <div
            ref={actionsMenuRef}
            style={{ position: 'relative' }}
            className="collab-action-menu-container"
          >
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: 'var(--font-size-body)', padding: '2px 8px' }}
              title={t('team.moreActions', 'More actions')}
              aria-label={t('team.moreActions', 'More actions')}
              aria-expanded={menuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
            >
              ⋮
            </button>

            {menuOpen && (
              <div
                className="collab-action-menu"
                role="menu"
                style={{
                  display: 'block',
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '4px',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-sm)',
                  zIndex: 1000,
                  boxShadow: 'var(--shadow-lg)',
                  minWidth: '170px',
                  textAlign: 'left',
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="ctx-btn"
                  style={{ width: '100%', textAlign: 'left', padding: '8px 12px', fontSize: 'var(--font-size-ui)' }}
                  title={t('team.renameCollaboratorPrompt', 'Rename collaborator', {
                    name: collabDetails.dbLabel,
                  })}
                  onClick={() => {
                    setMenuOpen(false);
                    collabDetails.onRename();
                  }}
                >
                  {t('team.renameCollaborator', 'Rename')}
                </button>
                {!collabDetails.isMe && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className="ctx-btn"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 12px',
                        fontSize: 'var(--font-size-ui)',
                      }}
                      title={t(
                        'team.mergeColleagueTooltip',
                        'Merge selected colleagues into this profile',
                      )}
                      onClick={() => {
                        setMenuOpen(false);
                        collabDetails.onMerge();
                      }}
                    >
                      {t('team.mergeColleague', 'Merge colleague...')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ctx-btn danger"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 12px',
                        fontSize: 'var(--font-size-ui)',
                        color: 'var(--danger, #ef4444)',
                      }}
                      title={t(
                        'team.confirmDeleteCollaboratorMentions',
                        'Remove this collaborator mentions from notes',
                        { name: collabDetails.dbLabel },
                      )}
                      onClick={() => {
                        setMenuOpen(false);
                        collabDetails.onDeleteMentions();
                      }}
                    >
                      {t('team.deleteCollaboratorMentions', 'Delete mentions')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="ctx-btn danger"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 12px',
                        fontSize: 'var(--font-size-ui)',
                        color: 'var(--danger, #ef4444)',
                      }}
                      title={t(
                        'team.deleteColleagueEntirelyConfirm',
                        'Permanently delete this colleague from workspace',
                        { name: collabDetails.dbLabel },
                      )}
                      onClick={() => {
                        setMenuOpen(false);
                        collabDetails.onDeleteEntirely();
                      }}
                    >
                      {t('team.deleteColleagueEntirely', 'Delete colleague entirely')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <DialogWindowButton />
        </div>
      </div>

      {/* Team & Role Settings */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1.2rem',
          marginBottom: '1rem',
          borderBottom: '1px solid var(--card-border)',
          paddingBottom: '1rem',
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
              marginBottom: '4px',
            }}
          >
            {t('team.teamFieldLabel', 'Team assignment')}
          </div>
          <div
            ref={teamComboMountRef}
            id="collab-details-team-combobox-mount"
            style={{ position: 'relative' }}
          />
        </div>
        <div>
          <div
            style={{
              fontSize: 'var(--font-size-caption)',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '4px',
            }}
          >
            {t('team.roleFieldLabel', 'Team role')}
          </div>
          <label
            id="collab-details-is-manager-label"
            htmlFor="collab-details-is-manager"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: collabDetails.isOtherBucket ? 'default' : 'pointer',
              marginTop: '8px',
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text)',
              opacity: collabDetails.isOtherBucket ? 0.5 : 1,
              pointerEvents: collabDetails.isOtherBucket ? 'none' : 'auto',
            }}
          >
            <input
              type="checkbox"
              id="collab-details-is-manager"
              name="collab-details-is-manager"
              checked={collabDetails.isManagerOfCurrentTeam}
              disabled={collabDetails.isOtherBucket}
              onChange={(e) => {
                collabDetails.onToggleManager(e.target.checked);
              }}
              title={t('team.roleFieldLabel', 'Team role')}
              style={{ width: '16px', height: '16px' }}
            />
            <span>{t('team.managerLabel', 'Manager')}</span>
          </label>
        </div>
        {collabDetails.secondManager && (
          <SecondManagerField id="collab-details-second-manager" state={collabDetails.secondManager} />
        )}
      </div>

      {/* Tags Editor */}
      <div
        style={{
          marginBottom: '1rem',
          borderBottom: '1px solid var(--card-border)',
          paddingBottom: '1rem',
        }}
      >
        <label
          htmlFor="collab-details-tags-input"
          style={{
            fontSize: 'var(--font-size-caption)',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
            display: 'block',
            marginBottom: '4px',
          }}
        >
          {t('team.collaboratorLabelsTitle', 'Labels')}
        </label>
        <input
          type="text"
          id="collab-details-tags-input"
          name="collab-details-tags-input"
          value={tagsDraft}
          onChange={(e) => setTagsDraft(e.target.value)}
          onBlur={() => {
            if (tagsDraft !== collabDetails.tagsValue) {
              collabDetails.onSaveTags(tagsDraft);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && tagsDraft !== collabDetails.tagsValue) {
              collabDetails.onSaveTags(tagsDraft);
            }
          }}
          placeholder={t('team.tagsFieldPlaceholder', 'Enter tags separated by commas...')}
          title={t('team.tagsFieldPlaceholder', 'Enter tags separated by commas...')}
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
        />
      </div>

      {/* Reporting Hierarchy */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gap: '1.2rem',
          marginBottom: '1rem',
          borderBottom: '1px solid var(--card-border)',
          paddingBottom: '1rem',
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
              marginBottom: '4px',
            }}
          >
            {t('team.reportsToLabel', 'Reports to')}
          </div>
          <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text)', marginTop: '4px' }}>
            {collabDetails.manager ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                <UserIcon size={12} />
                <button
                  type="button"
                  style={linkButtonStyle}
                  onClick={() => collabDetails.onOpenColleague(collabDetails.manager!.modalName)}
                  title={collabDetails.manager.label}
                >
                  {collabDetails.manager.isMe
                    ? `${collabDetails.manager.label} (${meSuffix})`
                    : collabDetails.manager.label}
                </button>
                {collabDetails.manager.badge ? (
                  <span
                    className="sl-badge sl-badge-high"
                    style={{ fontSize: 'var(--font-size-micro)', padding: '1px 3px', marginLeft: '2px' }}
                  >
                    {collabDetails.manager.badge}
                  </span>
                ) : null}
              </span>
            ) : (
              <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {t('team.noManagerDefined', 'None (Top level)')}
              </span>
            )}
          </div>
          {collabDetails.secondManager?.manager && (
            <SecondManagerPeople
              title={t('team.secondManagerLabel', 'Second manager')}
              people={[collabDetails.secondManager.manager]}
              onOpen={collabDetails.onOpenColleague}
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
              marginBottom: '4px',
            }}
          >
            {t('team.peersLabel', 'Peers')}
          </div>
          <div
            style={{
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text)',
              marginTop: '4px',
              maxHeight: '80px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            {collabDetails.peers.length > 0 ? (
              collabDetails.peers.map((p) => (
                <div
                  key={`peer-${p.id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <UserIcon size={12} />
                  <button
                    type="button"
                    style={linkButtonStyle}
                    onClick={() => collabDetails.onOpenColleague(p.modalName)}
                    title={p.label}
                  >
                    {p.isMe ? `${p.label} (${meSuffix})` : p.label}
                  </button>
                </div>
              ))
            ) : (
              <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {t('team.noPeersYet', 'No peers')}
              </span>
            )}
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
              marginBottom: '4px',
            }}
          >
            {t('team.directReportsLabel', 'Direct reports')}
          </div>
          <div
            style={{
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text)',
              marginTop: '4px',
              maxHeight: '80px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            {collabDetails.directs.length > 0 ? (
              collabDetails.directs.map((d) => (
                <div
                  key={`direct-${d.id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <UserIcon size={12} />
                  <button
                    type="button"
                    style={linkButtonStyle}
                    onClick={() => collabDetails.onOpenColleague(d.modalName)}
                    title={d.label}
                  >
                    {d.isMe ? `${d.label} (${meSuffix})` : d.label}
                  </button>
                </div>
              ))
            ) : (
              <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {t('team.noDirectsYet', 'No direct reports')}
              </span>
            )}
          </div>
          <SecondManagerPeople
            title={t('team.secondManagerOfLabel', 'Second manager of')}
            people={collabDetails.secondManager?.reports ?? []}
            onOpen={collabDetails.onOpenColleague}
          />
        </div>
      </div>

      {/* Delegated Tasks */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.45rem',
          borderTop: '1px solid var(--card-border)',
          paddingTop: '0.8rem',
        }}
      >
        <div
          style={{
            fontSize: 'var(--font-size-ui)',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
          }}
        >
          {t('team.delegatedTasks', 'Delegated Tasks')} ({collabDetails.pendingDelegationsCount})
        </div>
      </div>

      {collabDetails.delegations.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            maxHeight: '180px',
            overflowY: 'auto',
            marginBottom: '1rem',
          }}
        >
          {collabDetails.delegations.map((del) => (
            <div
              key={del.key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 'var(--font-size-small)',
                padding: '6px',
                background: 'var(--card-bg-alt)',
                borderRadius: 'var(--radius-xs)',
                border: '1px solid var(--card-border)',
                cursor: del.todoId ? 'pointer' : 'default',
              }}
              onClick={del.todoId ? () => collabDetails.onOpenTodo(del.todoId!) : undefined}
              title={del.todoId ? del.text : undefined}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1,
                  marginRight: '0.5rem',
                }}
              >
                {del.text}
              </span>
              <span
                className={`sl-badge sl-badge-${del.statusClass}`}
                style={{ fontSize: 'var(--font-size-micro)', padding: '1px 4px' }}
              >
                {del.status}
              </span>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary team-assign-task-btn"
        onClick={() => collabDetails.onAssignTask()}
        title={t('team.assignTaskTooltip', 'Create a new task assigned to this collaborator')}
      >
        {t('team.assignTask', 'Assign Task')}
      </button>

      {/* Next Sync Meetings */}
      <div
        style={{
          fontSize: 'var(--font-size-ui)',
          fontWeight: 700,
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
          marginBottom: '0.45rem',
          borderTop: '1px solid var(--card-border)',
          paddingTop: '0.8rem',
        }}
      >
        {t('team.nextSyncMeetings', 'Next Sync Meetings')} ({collabDetails.syncCount})
      </div>

      {collabDetails.syncGroups.length === 0 ? (
        <div
          style={{
            fontSize: 'var(--font-size-ui)',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            marginBottom: '1rem',
          }}
        >
          {t('team.noUpcomingSyncBlock', 'No upcoming sync block in planner.')}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            maxHeight: '260px',
            overflowY: 'auto',
            marginBottom: '1rem',
          }}
        >
          {collabDetails.syncGroups.map((group) => (
            <div
              key={group.key}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '8px',
                background: 'var(--card-bg-alt)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--text)' }}>{group.title}</div>
              {group.nextInstance && (
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginTop: '4px' }}>
                  <strong>{t('team.nextInstance', 'Next')}:</strong>{' '}
                  {group.nextInstance.linkedPath ? (
                    <button
                      type="button"
                      style={linkButtonStyle}
                      title={t('team.openSeriesInstanceTooltip', 'Open linked note')}
                      onClick={() => collabDetails.onOpenNote(group.nextInstance!.linkedPath!)}
                    >
                      {group.nextInstance.label}
                    </button>
                  ) : (
                    <span
                      title={t('team.noLinkedSeriesInstanceTooltip', 'No linked note yet')}
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {group.nextInstance.label}
                    </span>
                  )}
                </div>
              )}
              {group.isSeries && (
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginTop: '3px' }}>
                  {t('team.seriesLabel', 'Series')}
                  {group.cadence || ''}
                </div>
              )}
              {group.otherInstances.length > 0 && (
                <>
                  <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginTop: '5px' }}>
                    {t('team.otherInstances', 'Other upcoming instances')}:
                  </div>
                  {group.otherInstances.map((inst, idx) => (
                    <div key={`${group.key}-inst-${idx}`} style={{ fontSize: 'var(--font-size-caption)', marginTop: '2px' }}>
                      {idx + 1}){' '}
                      {inst.linkedPath ? (
                        <button
                          type="button"
                          style={linkButtonStyle}
                          title={t('team.openSeriesInstanceTooltip', 'Open linked note')}
                          onClick={() => collabDetails.onOpenNote(inst.linkedPath!)}
                        >
                          {inst.label}
                        </button>
                      ) : (
                        <span
                          title={t('team.noLinkedSeriesInstanceTooltip', 'No linked note yet')}
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {inst.label}
                        </span>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Other Upcoming Meetings */}
      <div
        style={{
          fontSize: 'var(--font-size-ui)',
          fontWeight: 700,
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
          marginBottom: '0.45rem',
          borderTop: '1px solid var(--card-border)',
          paddingTop: '0.8rem',
        }}
      >
        {t('team.otherUpcomingMeetings', 'Other Upcoming Meetings')} ({collabDetails.meetings.length})
      </div>

      {collabDetails.meetings.length === 0 ? (
        <div
          style={{
            fontSize: 'var(--font-size-ui)',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            marginBottom: '1rem',
          }}
        >
          {t('team.noUpcomingMeetings', 'No upcoming meetings found.')}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            maxHeight: '260px',
            overflowY: 'auto',
            marginBottom: '1rem',
          }}
        >
          {collabDetails.meetings.map((m) => (
            <div
              key={m.key}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '8px',
                background: 'var(--card-bg-alt)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
              }}
            >
              {m.linkedPath ? (
                <button
                  type="button"
                  style={{ ...linkButtonStyle, fontWeight: 600 }}
                  title={t('team.openSeriesInstanceTooltip', 'Open linked note')}
                  onClick={() => collabDetails.onOpenNote(m.linkedPath!)}
                >
                  {m.title}
                </button>
              ) : (
                <strong>{m.title}</strong>
              )}
              <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginTop: '2px' }}>
                {m.when} · {m.typeLabel}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Past Related Notes */}
      <div
        style={{
          fontSize: 'var(--font-size-ui)',
          fontWeight: 700,
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
          marginBottom: '0.45rem',
          borderTop: '1px solid var(--card-border)',
          paddingTop: '0.8rem',
        }}
      >
        {t('team.pastRelatedNotes', 'Past Related Notes')} ({collabDetails.relatedNotes.length})
      </div>

      {collabDetails.relatedNotes.length === 0 ? (
        <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
          {t('team.noRelatedNotesYet', 'No related notes yet.')}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            maxHeight: '220px',
            overflowY: 'auto',
          }}
        >
          {collabDetails.relatedNotes.map((n) => (
            <div
              key={n.path}
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px',
                background: 'var(--card-bg-alt)',
                borderRadius: 'var(--radius-xs)',
                border: '1px solid var(--card-border)',
              }}
            >
              <button
                type="button"
                style={{ ...linkButtonStyle, fontWeight: 600 }}
                title={t('team.openSeriesInstanceTooltip', 'Open linked note')}
                onClick={() => collabDetails.onOpenNote(n.path)}
              >
                {n.title}
              </button>
              {n.date && (
                <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginLeft: '6px' }}>
                  {n.date}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
