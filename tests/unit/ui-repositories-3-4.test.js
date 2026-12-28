import { describe, expect, it, vi } from 'vitest';
import { cloudSyncRepository } from '../../src/store/ui/cloudSyncRepository';
import { newNoteDraftRepository } from '../../src/store/ui/newNoteDraftRepository';
import { newTodoDraftRepository } from '../../src/store/ui/newTodoDraftRepository';
import { noteEditorRepository } from '../../src/store/ui/noteEditorRepository';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import { refactorRepository } from '../../src/store/ui/refactorRepository';
import { shareExportRepository } from '../../src/store/ui/shareExportRepository';
import { startScreenRepository } from '../../src/store/ui/startScreenRepository';
import { templatePickerRepository } from '../../src/store/ui/templatePickerRepository';

const UI_REPOSITORIES = {
  overlays: overlaysRepository,
  noteEditor: noteEditorRepository,
  newNoteDraft: newNoteDraftRepository,
  newTodoDraft: newTodoDraftRepository,
  shareExport: shareExportRepository,
  templatePicker: templatePickerRepository,
  refactor: refactorRepository,
  cloudSync: cloudSyncRepository,
  startScreen: startScreenRepository,
};

const REPOSITORIES = {
  overlays: ['noteEdit', 'nestedNote', 'todoEdit', 'todoMatrixPicker', 'dailyReview'],
  noteEditor: ['title', 'date', 'groupTags', 'majorTags', 'topicTags', 'extraTags', 'isMetaCollapsed',
    'hasMetaProposal', 'isReloadBannerVisible', 'isConflictBannerVisible', 'isValidateVisible'],
  newNoteDraft: ['title', 'date', 'content', 'group', 'major', 'topic'],
  newTodoDraft: ['title', 'text', 'context', 'dueDate', 'priority', 'isPriorityPinned', 'schedule', 'owner', 'askedBy'],
  shareExport: ['text', 'emailPreview', 'isCopied', 'isHistoryEmpty'],
  templatePicker: ['lang', 'isMerge', 'isMergeVisible'],
  refactor: ['isPreviewVisible'],
  cloudSync: ['isRememberPassphraseVisible', 'isPassphraseRemembered', 'isReconcileVisible', 'setupEmail',
    'customConfigJson', 'isCustomConfigOpen'],
  startScreen: ['resumeFolderName'],
};

describe('UI state repositories (src/store/ui/*)', () => {
  it.each(Object.entries(REPOSITORIES))('%s has the agreed keys and no globals', (name, keys) => {
    const repository = UI_REPOSITORIES[name];
    for (const key of keys) {
      expect(repository.get(key)).not.toBeUndefined();
      expect(Object.getOwnPropertyDescriptor(globalThis, key)?.get).toBeUndefined();
    }
  });

  it('set notifies only the repository that changed', () => {
    const own = vi.fn();
    const other = vi.fn();
    const stopOwn = newNoteDraftRepository.subscribe(own);
    const stopOther = newTodoDraftRepository.subscribe(other);
    newNoteDraftRepository.set('title', 'Plan');
    expect(newNoteDraftRepository.get('title')).toBe('Plan');
    expect(newTodoDraftRepository.get('title')).toBe('');
    expect(own).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    stopOwn();
    stopOther();
  });
});
