import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

export const refactorRepository = createStateRepository<UiValues['refactor']>(
  {
    isPreviewVisible: false,
    isClarificationsOpen: false,
    clarificationAnswers: {},
    isProposalsOpen: false,
    activeTab: null,
    isOptionCAvailable: false,
    tabMetrics: null,
    isTabEdited: false,
    isFeedbackDrawerOpen: false,
    feedbackText: '',
    busyAction: null,
    actionsReview: null,
    progress: null,
  },
  { withGlobals: false },
);
