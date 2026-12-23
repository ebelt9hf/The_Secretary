import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const newTodoDraftRepository = createStateRepository<UiValues['newTodoDraft']>(
  {
    title: '',
    text: '',
    context: '',
    dueDate: '',
    priority: '',
    isPriorityPinned: false,
    schedule: '',
    owner: '',
    askedBy: '',
  },
  { withGlobals: false },
);
