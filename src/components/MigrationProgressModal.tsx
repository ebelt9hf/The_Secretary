import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  openMigrationProgress,
  useMigrationProgressState,
} from '../store/migrationProgressStore';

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
    <div
      id="migration-progress-overlay"
      className="modal-overlay planner-progress-overlay"
      data-react-migration-progress="true"
      style={{ zIndex: 99999, display: 'flex' }}
    >
      <div
        className="modal-card planner-progress-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="migration-progress-title"
        style={{
          padding: '1.5rem',
          borderRadius: '12px',
          background: 'var(--card-bg, #1e1e2d)',
          boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
          minWidth: '320px',
          maxWidth: '440px',
        }}
      >
        <div className="planner-progress-spinner" style={{ marginBottom: '0.5rem' }} />
        <div
          id="migration-progress-title"
          className="planner-progress-title"
          style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}
        >
          {resolvedTitle}
        </div>
        <div
          id="migration-progress-message"
          className="planner-progress-message"
          style={{ marginBottom: '1rem' }}
        >
          {resolvedMessage}
        </div>
        <div className="progress-container" style={{ width: '100%', marginBottom: '0.5rem' }}>
          <div
            className="progress-track"
            style={{
              height: '8px',
              background: 'rgba(255,255,255,0.1)',
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            <div
              id="migration-progress-fill"
              className="progress-fill"
              style={{
                width: `${state.pct}%`,
                height: '100%',
                background: 'var(--accent, #6366f1)',
                transition: 'width 0.2s ease',
              }}
            />
          </div>
        </div>
        <div
          id="migration-progress-pct"
          className="progress-pct"
          style={{
            fontSize: '0.85rem',
            fontWeight: 600,
            color: 'var(--text-muted, #94a3b8)',
          }}
        >
          {`${state.pct}%`}
        </div>
      </div>
    </div>
  );
}
