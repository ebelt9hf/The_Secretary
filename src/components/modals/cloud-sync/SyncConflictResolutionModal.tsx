import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  CloudIcon,
  GitBranchIcon,
  InfoCircleIcon,
  MonitorIcon,
} from '../../ui/Icons';
import { ModalHeader } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';
import {
  updateCloudSyncDialog,
  useCloudSyncDialog,
  type SyncConflictStrategy,
} from '../../../store/cloudSyncDialogsStore';

/** Cloud Sync Conflict & Smart Reconciliation Modal * */
export function SyncConflictResolutionModal(): React.ReactElement {
  const { t } = useI18n();
  const { info, strategy, priority, isSkippingDuplicates } = useCloudSyncDialog('conflict');
  const notes = t('sync.conflictBadgeNotes', 'Notes');
  const todos = t('sync.conflictBadgeTodos', 'Todos');
  const events = t('sync.conflictBadgeEvents', 'Events');
  const cardClass = (value: SyncConflictStrategy) =>
    strategy === value ? 'sync-conflict-option-card selected' : 'sync-conflict-option-card';

  return (
    <Modal
      slotId="modal-sync-conflict-resolution"
      className="sync-conflict-modal"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '600px',
          width: '94%',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
        }}
    >
      <ModalHeader
        alignCenter
        style={{ marginBottom: '12px' }}
        icon={<GitBranchIcon size={20} />}
        iconVariant="warn"
        iconStyle={{ width: '34px', height: '34px' }}
        title={t('sync.conflictModalTitle', 'Sync Conflict: Existing Cloud Vault')}
        titleI18n="sync.conflictModalTitle"
        onClose={() => window.cancelSyncConflictModalUI?.()}
        closeTitle={t('sync.cancelConflictTooltip', 'Cancel and keep local files')}
        closeI18nTitle="sync.cancelConflictTooltip"
      />

      <p
        style={{
          margin: '0.2rem 0 0.8rem 0',
          fontSize: 'var(--font-size-ui)',
          color: 'var(--text-muted)',
          lineHeight: 1.45,
        }}
        data-i18n="sync.conflictModalDesc"
      >
        {t(
          'sync.conflictModalDesc',
          'An existing Cloud Vault was found for your account, but your computer also contains local notes and data. Choose how you would like to synchronize:',
        )}
      </p>

      {/* Side-by-side stats comparison */}
      <div className="sync-conflict-stat-grid">
        <div className="sync-conflict-stat-card">
          <div className="sync-conflict-stat-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <MonitorIcon size={15} />
              <span data-i18n="sync.conflictLocalHeader">
                {t('sync.conflictLocalHeader', 'Local Workspace')}
              </span>
            </span>
            <span
              id="sync-conflict-local-notes-badge"
              className="sync-conflict-stat-badge"
            >
              {info?.local.noteCount ?? 0} {notes}
            </span>
          </div>
          <div className="sync-conflict-stat-badges">
            <span
              id="sync-conflict-local-todos-badge"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            >
              {info?.local.todoCount ?? 0} {todos}
            </span>
            <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>•</span>
            <span
              id="sync-conflict-local-planner-badge"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            >
              {info?.local.plannerCount ?? 0} {events}
            </span>
          </div>
        </div>

        <div className="sync-conflict-stat-card">
          <div className="sync-conflict-stat-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CloudIcon size={15} style={{ color: '#3b82f6' }} />
              <span data-i18n="sync.conflictRemoteHeader">
                {t('sync.conflictRemoteHeader', 'Cloud Vault')}
              </span>
            </span>
            <span
              id="sync-conflict-remote-notes-badge"
              className="sync-conflict-stat-badge"
            >
              {info?.remote.noteCount ?? 0} {notes}
            </span>
          </div>
          <div className="sync-conflict-stat-badges">
            <span
              id="sync-conflict-remote-todos-badge"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            >
              {info?.remote.todoCount ?? 0} {todos}
            </span>
            <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>•</span>
            <span
              id="sync-conflict-remote-planner-badge"
              style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}
            >
              {info?.remote.plannerCount ?? 0} {events}
            </span>
          </div>
        </div>
      </div>

      <div className="sync-conflict-summary-banner" id="sync-conflict-summary-banner">
        <InfoCircleIcon size={14} />
        <span id="sync-conflict-summary-text">
          {info
            ? `${info.sharedNotesCount || 0} ${t('sync.conflictSummaryShared', 'Shared Notes')} (${info.differingNotesCount || 0} ${t('sync.conflictSummaryDiffering', 'modified in both')}) • ${info.onlyLocalNotesCount || 0} ${t('sync.conflictSummaryOnlyLocal', 'Local only')} • ${info.onlyRemoteNotesCount || 0} ${t('sync.conflictSummaryOnlyRemote', 'Cloud only')}`
            : t('sync.analyzingDifferences', 'Comparing both versions...')}
        </span>
      </div>

      {/* Strategy Selection Cards */}
      <div
        className="sync-conflict-strategy-list"
        role="radiogroup"
        aria-label={t('sync.conflictStrategiesLabel', 'Ways to resolve the conflict')}
      >
        <label
          className={cardClass('merge')}
          id="card-strategy-merge"
          onClick={() => window.selectConflictStrategyUI?.('merge')}
          title={t('sync.strategyMergeTooltip', 'Select Smart Merge strategy')}
        >
          <input
            id="strategy-radio-merge"
            name="sync-conflict-strategy"
            type="radio"
            value="merge"
            checked={strategy === 'merge'}
            onChange={() => window.selectConflictStrategyUI?.('merge')}
            className="sync-conflict-radio"
            title={t('sync.strategyMergeTooltip', 'Select Smart Merge strategy')}
            data-i18n-title="sync.strategyMergeTooltip"
          />
          <div className="sync-conflict-option-content">
            <div className="sync-conflict-option-title-row">
              <span className="sync-conflict-option-title" data-i18n="sync.strategyMergeTitle">
                {t('sync.strategyMergeTitle', 'Smart Merge (Bi-directional)')}
              </span>
              <span className="sync-conflict-option-badge" data-i18n="sync.recommendedBadge">
                {t('sync.recommendedBadge', 'Recommended')}
              </span>
            </div>
            <div className="sync-conflict-option-desc" data-i18n="sync.strategyMergeDesc">
              {t(
                'sync.strategyMergeDesc',
                'Combines local notes and cloud vault data into one unified set. Nothing gets lost.',
              )}
            </div>
            <div className="sync-conflict-suboptions">
              <label
                className="sync-conflict-sub-pill"
                title={t(
                  'sync.priorityLocalTooltip',
                  'If the same note was edited in both places, use local version',
                )}
                data-i18n-title="sync.priorityLocalTooltip"
              >
                <input
                  id="priority-local"
                  name="sync-conflict-priority"
                  type="radio"
                  value="local"
                  checked={priority === 'local'}
                  onChange={() => updateCloudSyncDialog('conflict', { priority: 'local' })}
                  title={t(
                    'sync.priorityLocalTooltip',
                    'If the same note was edited in both places, use local version',
                  )}
                />
                <span data-i18n="sync.priorityLocalLabel">
                  {t('sync.priorityLocalLabel', 'Prioritize Local Changes')}
                </span>
              </label>
              <label
                className="sync-conflict-sub-pill"
                title={t(
                  'sync.priorityRemoteTooltip',
                  'If the same note was edited in both places, use cloud version',
                )}
                data-i18n-title="sync.priorityRemoteTooltip"
              >
                <input
                  id="priority-remote"
                  name="sync-conflict-priority"
                  type="radio"
                  value="remote"
                  checked={priority === 'remote'}
                  onChange={() => updateCloudSyncDialog('conflict', { priority: 'remote' })}
                  title={t(
                    'sync.priorityRemoteTooltip',
                    'If the same note was edited in both places, use cloud version',
                  )}
                />
                <span data-i18n="sync.priorityRemoteLabel">
                  {t('sync.priorityRemoteLabel', 'Prioritize Cloud Vault')}
                </span>
              </label>
              <label
                className="sync-conflict-sub-pill"
                title={t('sync.skipDuplicatesTooltip')}
                data-i18n-title="sync.skipDuplicatesTooltip"
              >
                <input
                  id="sync-conflict-skip-duplicates"
                  type="checkbox"
                  checked={isSkippingDuplicates}
                  onChange={(e) =>
                    updateCloudSyncDialog('conflict', { isSkippingDuplicates: e.target.checked })
                  }
                  title={t('sync.skipDuplicatesTooltip')}
                />
                <span data-i18n="sync.skipDuplicatesLabel">{t('sync.skipDuplicatesLabel')}</span>
              </label>
            </div>
          </div>
        </label>

        <label
          className={cardClass('overwrite_cloud')}
          id="card-strategy-overwrite-cloud"
          onClick={() => window.selectConflictStrategyUI?.('overwrite_cloud')}
          title={t('sync.strategyOverwriteCloudTooltip', 'Select Overwrite Cloud strategy')}
        >
          <input
            id="strategy-radio-overwrite-cloud"
            name="sync-conflict-strategy"
            type="radio"
            value="overwrite_cloud"
            checked={strategy === 'overwrite_cloud'}
            onChange={() => window.selectConflictStrategyUI?.('overwrite_cloud')}
            className="sync-conflict-radio"
            title={t('sync.strategyOverwriteCloudTooltip', 'Select Overwrite Cloud strategy')}
            data-i18n-title="sync.strategyOverwriteCloudTooltip"
          />
          <div className="sync-conflict-option-content">
            <div className="sync-conflict-option-title-row">
              <span
                className="sync-conflict-option-title"
                data-i18n="sync.strategyOverwriteCloudTitle"
              >
                {t('sync.strategyOverwriteCloudTitle', 'Overwrite Cloud Vault (Push Local)')}
              </span>
            </div>
            <div
              className="sync-conflict-option-desc"
              data-i18n="sync.strategyOverwriteCloudDesc"
            >
              {t(
                'sync.strategyOverwriteCloudDesc',
                "Replaces all cloud data with this computer's workspace. Use if this device holds your most up-to-date work.",
              )}
            </div>
          </div>
        </label>

        <label
          className={cardClass('overwrite_local')}
          id="card-strategy-overwrite-local"
          onClick={() => window.selectConflictStrategyUI?.('overwrite_local')}
          title={t('sync.strategyOverwriteLocalTooltip', 'Select Overwrite Local strategy')}
        >
          <input
            id="strategy-radio-overwrite-local"
            name="sync-conflict-strategy"
            type="radio"
            value="overwrite_local"
            checked={strategy === 'overwrite_local'}
            onChange={() => window.selectConflictStrategyUI?.('overwrite_local')}
            className="sync-conflict-radio"
            title={t('sync.strategyOverwriteLocalTooltip', 'Select Overwrite Local strategy')}
            data-i18n-title="sync.strategyOverwriteLocalTooltip"
          />
          <div className="sync-conflict-option-content">
            <div className="sync-conflict-option-title-row">
              <span
                className="sync-conflict-option-title"
                data-i18n="sync.strategyOverwriteLocalTitle"
              >
                {t('sync.strategyOverwriteLocalTitle', 'Overwrite Local Workspace (Use Cloud)')}
              </span>
            </div>
            <div
              className="sync-conflict-option-desc"
              data-i18n="sync.strategyOverwriteLocalDesc"
            >
              {t(
                'sync.strategyOverwriteLocalDesc',
                "Switches to the Cloud Vault. Your local files are safely backed up to '_migrated_to_cloud_backup'.",
              )}
            </div>
          </div>
        </label>
      </div>

      <div
        className="modal-actions"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => window.cancelSyncConflictModalUI?.()}
          data-i18n="common.cancel"
          data-i18n-title="sync.cancelConflictTooltip"
          title={t('sync.cancelConflictTooltip', 'Cancel and keep local files')}
        >
          {t('common.cancel', 'Cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          id="btn-submit-sync-conflict"
          onClick={() => window.applySyncConflictResolutionUI?.({ strategy, priority, skipDuplicates: isSkippingDuplicates })}
          data-i18n="sync.applyResolutionBtn"
          data-i18n-title="sync.applyResolutionBtnTooltip"
          title={t(
            'sync.applyResolutionBtnTooltip',
            'Apply the selected synchronization strategy',
          )}
        >
          {t('sync.applyResolutionBtn', 'Apply Strategy & Sync')}
        </button>
      </div>
    </Modal>
  );
}
