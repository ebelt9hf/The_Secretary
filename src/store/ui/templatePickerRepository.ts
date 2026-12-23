import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const templatePickerRepository = createStateRepository<UiValues['templatePicker']>(
  {
    lang: '',
    isMerge: false,
    isMergeVisible: false,
  },
  { withGlobals: false },
);
