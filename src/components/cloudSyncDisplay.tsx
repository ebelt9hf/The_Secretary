import React from 'react';
import type { CloudSyncUiSnapshot } from '../types/secretary';
import {
  AlertCircleIcon,
  CloudCheckIcon,
  CloudIcon,
  CloudOffIcon,
  FolderIcon,
  LockIcon,
  RefreshIcon,
  SlashCircleIcon,
} from './ui/Icons';

export interface CloudSyncVisualDescriptor {
  isFirebase: boolean;
  label: string;
  textColor: string;
  topbarColor: string;
  tooltip: string;
  renderStatusIcon: (size: number, useMutedFallback?: boolean) => React.ReactNode;
}

/**
 * Computes consistent label, icon, color, and tooltip for cloud/local storage state
 * shared across TopbarNav and PrefsSystemSection.
 */
export function buildCloudSyncVisual(
  snapshot: CloudSyncUiSnapshot | null,
  t: (key: string, fallback?: string, params?: Record<string, string | number>) => string,
): CloudSyncVisualDescriptor {
  const isFirebase = snapshot?.engine === 'firebase';
  const status = snapshot?.status || 'disconnected';
  const folderName = snapshot?.folderName || t('sync.localFolderStorage', 'Local Folder');

  if (status === 'error' || snapshot?.error) {
    const errInfo = snapshot?.error || { type: 'disk', message: t('sync.statusError', 'Storage Error') };
    const label =
      errInfo.type === 'permission'
        ? t('sync.statusPermissionDenied', 'Permission Denied')
        : errInfo.type === 'auth'
          ? t('sync.statusAuthError', 'Authentication Error')
          : errInfo.type === 'quota'
            ? t('sync.statusQuotaExceeded', 'Storage Full')
            : t('sync.statusError', 'Storage Error');

    const tooltip =
      errInfo.type === 'permission'
        ? t(
            'sync.statusPermissionTooltip',
            'Folder permission was denied or expired. Click to re-grant permission.',
          )
        : errInfo.type === 'auth'
          ? t(
              'sync.statusAuthTooltip',
              'Authentication expired or vault locked. Click to authenticate.',
            )
          : errInfo.type === 'quota'
            ? t(
                'sync.statusQuotaTooltip',
                'Storage is full. Please free up space on disk or cloud.',
              )
            : errInfo.message || t('sync.statusError', 'Storage Error');

    return {
      isFirebase,
      label,
      textColor: '#ef4444',
      topbarColor: '#ef4444',
      tooltip,
      renderStatusIcon: (size) => (
        <AlertCircleIcon size={size} style={{ color: '#ef4444' }} />
      ),
    };
  }

  if (snapshot && snapshot.engine === 'filesystem') {
    const tooltip = `${t('sync.storage', 'Storage')}: ${t('sync.localFolderStorage', 'Local Folder')} (${folderName})`;
    return {
      isFirebase: false,
      label: t('sync.statusLocalFolder', 'Local Folder Active'),
      textColor: '#10b981',
      topbarColor: '',
      tooltip,
      renderStatusIcon: (size) => (
        <FolderIcon size={size} style={{ color: '#10b981' }} />
      ),
    };
  }

  if (status === 'synced') {
    const tooltip = `${t('sync.storage', 'Storage')}: Firebase E2EE (synced)`;
    return {
      isFirebase,
      label: t('sync.statusSynced', 'Synced (Encrypted)'),
      textColor: 'var(--color-low, #10b981)',
      topbarColor: '',
      tooltip,
      renderStatusIcon: (size) => (
        <CloudCheckIcon size={size} style={{ color: '#10b981' }} />
      ),
    };
  }

  if (status === 'syncing') {
    const tooltip = `${t('sync.storage', 'Storage')}: Firebase E2EE (syncing)`;
    return {
      isFirebase,
      label: t('sync.statusSyncing', 'Syncing...'),
      textColor: 'var(--color-medium, #3b82f6)',
      topbarColor: '',
      tooltip,
      renderStatusIcon: (size) => (
        <RefreshIcon size={size} className="icon-spin" style={{ color: '#3b82f6' }} />
      ),
    };
  }

  if (status === 'declined') {
    const tooltip = t(
      'sync.statusDeclinedTooltip',
      'Cloud sync is disabled because your Secretary version is below the minimum supported version.',
    );
    return {
      isFirebase,
      label: t('sync.statusDeclined', 'Version Declined (Sync Disabled)'),
      textColor: '#ef4444',
      topbarColor: '#ef4444',
      tooltip,
      renderStatusIcon: (size) => (
        <SlashCircleIcon size={size} style={{ color: '#ef4444' }} />
      ),
    };
  }

  if (status === 'offline') {
    const tooltip = `${t('sync.storage', 'Storage')}: Firebase E2EE (offline)`;
    return {
      isFirebase,
      label: t('sync.statusOffline', 'Local Cache (Offline)'),
      textColor: '#f59e0b',
      topbarColor: '#f59e0b',
      tooltip,
      renderStatusIcon: (size) => (
        <CloudOffIcon size={size} style={{ color: '#f59e0b' }} />
      ),
    };
  }

  if (status === 'locked') {
    const tooltip = `${t('sync.storage', 'Storage')}: Firebase E2EE (locked)`;
    return {
      isFirebase,
      label: t('sync.statusLocked', 'Vault Locked'),
      textColor: '#ef4444',
      topbarColor: '#ef4444',
      tooltip,
      renderStatusIcon: (size) => (
        <LockIcon size={size} style={{ color: '#ef4444' }} />
      ),
    };
  }

  const defaultTooltip = snapshot
    ? isFirebase
      ? `${t('sync.storage', 'Storage')}: Firebase E2EE (${status})`
      : `${t('sync.storage', 'Storage')}: ${t('sync.localFolderStorage', 'Local Folder')} (${folderName})`
    : t('sync.statusTooltip', 'Cloud sync and storage status');

  return {
    isFirebase,
    label: t('sync.statusDisconnected', 'Disconnected'),
    textColor: 'var(--text-muted)',
    topbarColor: '',
    tooltip: defaultTooltip,
    renderStatusIcon: (size) => <CloudIcon size={size} />,
  };
}
