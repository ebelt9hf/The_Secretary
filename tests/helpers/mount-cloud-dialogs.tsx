import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountModals } from '../../src/components/modals/AccountModals';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { resetCloudSyncDialogsStore } from '../../src/store/cloudSyncDialogsStore';
import { cloudSyncRepository } from '../../src/store/ui/cloudSyncRepository';
import './load-app-state.js';

/** Renders the cloud and account dialogs with their initial state. Returns a function that removes them. */
export function mountCloudDialogsForTest(): () => void {
  resetCloudSyncDialogsStore();
  cloudSyncRepository.set('setupEmail', '');
  cloudSyncRepository.set('customConfigJson', '');
  cloudSyncRepository.set('isCustomConfigOpen', false);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <>
        <CloudSyncModals />
        <AccountModals />
      </>,
    );
  });
  return () => {
    act(() => root.unmount());
    host.remove();
  };
}
