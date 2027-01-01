import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const overlaysRepository = createStateRepository<UiValues['overlays']>(
  {
    noteEdit: false,
    nestedNote: false,
    todoEdit: false,
    todoMatrixPicker: false,
    dailyReview: false,
  },
  { withGlobals: false, perNoteKeys: ['noteEdit', 'nestedNote'] },
);
