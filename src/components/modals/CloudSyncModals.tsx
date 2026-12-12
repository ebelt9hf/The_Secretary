import React from 'react';
import { CloudSyncSetupModal } from './cloud-sync/CloudSyncSetupModal';
import { SyncConflictResolutionModal } from './cloud-sync/SyncConflictResolutionModal';
import { CloudPasswordResetModal } from './cloud-sync/CloudPasswordResetModal';
import { CloudLinkEmailModal } from './cloud-sync/CloudLinkEmailModal';
import { CloudSyncUnlockModal } from './cloud-sync/CloudSyncUnlockModal';
import { RevertCleanupModal } from './cloud-sync/RevertCleanupModal';
import { CloudPasswordRotateModal } from './cloud-sync/CloudPasswordRotateModal';
import { SyncConflictModal } from './cloud-sync/SyncConflictModal';

/**
 * React portals for Cloud Sync, E2EE Auth, Conflict Resolution, Password Reset/Rotate,
 * Link Email, and Local Export Cleanup modals. Each modal lives in `./cloud-sync/`.
 */
export function CloudSyncModals(): React.ReactElement {
  return (
    <>
      <CloudSyncSetupModal />
      <SyncConflictResolutionModal />
      <CloudPasswordResetModal />
      <CloudLinkEmailModal />
      <CloudSyncUnlockModal />
      <RevertCleanupModal />
      <CloudPasswordRotateModal />
      <SyncConflictModal />
    </>
  );
}
