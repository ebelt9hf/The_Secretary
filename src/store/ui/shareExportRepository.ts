import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const shareExportRepository = createStateRepository<UiValues['shareExport']>(
  {
    text: '',
    emailPreview: '',
    isCopied: false,
    isHistoryEmpty: false,
  },
  { withGlobals: false },
);
