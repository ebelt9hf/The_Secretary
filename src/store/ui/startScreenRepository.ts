import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const startScreenRepository = createStateRepository<UiValues['startScreen']>(
  {
    resumeFolderName: null,
    step: 'welcome',
    isBusy: true,
    statusText: '',
    isProgressVisible: false,
    progressPercent: 0,
    progressText: '',
    isUrlCopied: false,
    workspaceLabel: '',
  },
  { withGlobals: false },
);
