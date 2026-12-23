import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const cloudSyncRepository = createStateRepository<UiValues['cloudSync']>(
  {
    isRememberPassphraseVisible: false,
    isPassphraseRemembered: false,
    isReconcileVisible: false,
    reconcileProgress: '',
    setupEmail: '',
    customConfigJson: '',
    isCustomConfigOpen: false,
  },
  { withGlobals: false },
);
