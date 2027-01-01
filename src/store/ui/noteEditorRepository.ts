import type { UiValues } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const initialValues: UiValues['noteEditor'] = {
  title: '',
  date: '',
  groupTags: [],
  majorTags: [],
  topicTags: [],
  extraTags: [],
  isMetaCollapsed: false,
  hasMetaProposal: false,
  summaryProposal: null,
  isReloadBannerVisible: false,
  isConflictBannerVisible: false,
  linkedImageCount: 0,
  isCodeBlocked: false,
  isValidateVisible: false,
  isViewMode: false,
  isExternalLocked: false,
  isRefactorLocked: false,
  isMetaNoAnim: false,
  isBusy: false,
  isPanelFaded: false,
  isBackVisible: false,
  isDeleteVisible: false,
  isNewWindowVisible: false,
  isCloseVisible: true,
  isNoteReviewed: false,
  metaTitlePreview: '',
  saveIndicator: { state: '', label: '', interval: '', tooltip: '' },
  overlayZIndex: '',
  zoomLabel: '100%',
  formatStates: {},
  hasTodoTag: false,
  isSummaryFocused: false,
  formatPopover: null,
  insertPopover: null,
};

/** What the editor shows. Each open note has its own. */
export const noteEditorRepository = createStateRepository<UiValues['noteEditor']>(initialValues, {
  withGlobals: false,
  perNoteKeys: Object.keys(initialValues) as Array<keyof UiValues['noteEditor']>,
});
