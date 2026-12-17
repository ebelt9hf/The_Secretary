import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  openMigrationProgress,
  useMigrationProgressState,
} from '../store/migrationProgressStore';
import { ProgressModal } from './ui/ProgressModal';

/**
 * React Migration Progress Modal (`#migration-progress-overlay`).
 * Registers `window.__secretaryMigrationProgressBridge` so `showMigrationProgressDialog()`
 * drives the progress UI through React when mounted.
 */
export function MigrationProgressModal(): React.ReactElement | null {
  const state = useMigrationProgressState();
  const { t } = useI18n();

  useEffect(() => {
    window.__secretaryMigrationProgressBridge = {
      open: openMigrationProgress,
    };

    return () => {
      delete window.__secretaryMigrationProgressBridge;
    };
  }, []);

  if (!state.visible) return null;

  const resolvedTitle =
    state.title || t('sync.migrationProgressTitle', 'Migrating to Cloud Vault…');
  const resolvedMessage =
    state.message ||
    t('sync.migrationProgressCollecting', 'Collecting local notes and documents…');

  return (
    <ProgressModal
      isOpen={state.visible}
      title={resolvedTitle}
      message={resolvedMessage}
      percent={state.pct}
      showSpinner
      showPercent
      zIndex={99999}
      overlayId="migration-progress-overlay"
      overlayClassName="modal-overlay planner-progress-overlay"
      overlayStyle={{ display: 'flex' }}
      dataAttrs={{ 'data-react-migration-progress': 'true' }}
      dialogClassName="modal-card planner-progress-dialog"
      dialogStyle={{
        padding: '1.5rem',
        borderRadius: '12px',
        background: 'var(--card-bg, #1e1e2d)',
        boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
        minWidth: '320px',
        maxWidth: '440px',
      }}
      spinnerStyle={{ marginBottom: '0.5rem' }}
      titleId="migration-progress-title"
      titleStyle={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}
      messageId="migration-progress-message"
      messageStyle={{ marginBottom: '1rem' }}
      barContainerClassName="progress-container"
      barContainerStyle={{ width: '100%', marginBottom: '0.5rem' }}
      barTrackClassName="progress-track"
      barTrackStyle={{
        height: '8px',
        background: 'rgba(255,255,255,0.1)',
        borderRadius: '4px',
        overflow: 'hidden',
      }}
      barFillId="migration-progress-fill"
      barFillClassName="progress-fill"
      barFillStyle={{
        height: '100%',
        background: 'var(--accent, #6366f1)',
        transition: 'width 0.2s ease',
      }}
      percentId="migration-progress-pct"
      percentClassName="progress-pct"
      percentStyle={{
        fontSize: '0.85rem',
        fontWeight: 600,
        color: 'var(--text-muted, #94a3b8)',
      }}
    />
  );
}
