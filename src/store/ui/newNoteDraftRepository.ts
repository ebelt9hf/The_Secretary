import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const newNoteDraftRepository = createStateRepository<UiValues['newNoteDraft']>(
  {
    title: '',
    date: '',
    content: '',
    group: '',
    major: '',
    topic: '',
  },
  { withGlobals: false },
);
