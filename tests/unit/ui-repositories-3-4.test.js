import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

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

describe('Step 3.4 and 3.5 UI repositories (js/app-state.js)', () => {
  beforeAll(() => loadScriptsIntoGlobal(['js/app-state.js']));

  it.each(Object.entries(REPOSITORIES))('%s has the agreed keys and no globals', (name, keys) => {
    const repository = window.SecretaryUI[name];
    for (const key of keys) {
      expect(repository.get(key)).not.toBeUndefined();
      expect(Object.getOwnPropertyDescriptor(globalThis, key)?.get).toBeUndefined();
    }
  });

  it('set notifies only the repository that changed', () => {
    const own = vi.fn();
    const other = vi.fn();
    const stopOwn = window.SecretaryUI.newNoteDraft.subscribe(own);
    const stopOther = window.SecretaryUI.newTodoDraft.subscribe(other);
    window.SecretaryUI.newNoteDraft.set('title', 'Plan');
    expect(window.SecretaryUI.newNoteDraft.get('title')).toBe('Plan');
    expect(window.SecretaryUI.newTodoDraft.get('title')).toBe('');
    expect(own).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    stopOwn();
    stopOther();
  });
});
