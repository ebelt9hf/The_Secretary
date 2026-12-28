import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { isAppModalClosedOrClosing, openAppModal } from '../../store/modalStore';
import { newNoteDraftRepository } from '../../store/ui/newNoteDraftRepository';
import { newTodoDraftRepository } from '../../store/ui/newTodoDraftRepository';
import { definePart } from './controller';
import { drWin } from './shared';
import type { StashServiceShape } from './types';

declare const StashService: StashServiceShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function populateCollaboratorPicker(id: string, val: string, opts?: Record<string, unknown>): void;
declare function openPlanEventModal(opts?: Record<string, unknown>): void;

/** Step 1: sorting the stash into todos, notes and calendar blocks. */
export const stashStepPart = definePart({
  /**
   * Hook global save handlers to auto-delete routed stash items on success
   */
  hookInterceptors(): void {
    if (this.interceptorsHooked) return;
    const w = drWin();

    if (w.createNewTodo) {
      const origTodo = w.createNewTodo;
      this.originalCreateNewTodo = origTodo;
      w.createNewTodo = (...args: unknown[]) =>
        this._createFromDialog(origTodo, args, 'modal-new-todo');
    }
    if (w.createNewNote) {
      const origNote = w.createNewNote;
      this.originalCreateNewNote = origNote;
      w.createNewNote = (...args: unknown[]) =>
        this._createFromDialog(origNote, args, 'modal-new-note');
    }

    this.interceptorsHooked = true;
  },

  /** Runs a dialog's create function, then deletes the stash item that was sent to that dialog. */
  async _createFromDialog(
    create: (...args: unknown[]) => unknown,
    args: unknown[],
    modalId: string,
  ): Promise<unknown> {
    // Read first: closing the dialog forgets the item (forgetRoutedStash).
    const stashId = this.activeRoutingModalId === modalId ? this.activeRoutingStashId : null;
    const res = await create.apply(window, args);
    // The dialog stays open when nothing was created, for example without a title.
    const isClosed = isAppModalClosedOrClosing(modalId);
    if (stashId && isClosed) await this.onRoutingSuccess(stashId);
    return res;
  },

  /** The dialog closed: a later task or note no longer belongs to the stash item sent to it. */
  forgetRoutedStash(modalId: string): void {
    if (this.activeRoutingModalId !== modalId) return;
    this.activeRoutingStashId = null;
    this.activeRoutingModalId = null;
  },

  unhookInterceptors(): void {
    if (!this.interceptorsHooked) return;
    const w = drWin();
    if (this.originalCreateNewTodo) w.createNewTodo = this.originalCreateNewTodo;
    if (this.originalCreateNewNote) w.createNewNote = this.originalCreateNewNote;
    this.interceptorsHooked = false;
  },

  /**
   * Action trigger when routing successfully completes
   */
  async onRoutingSuccess(stashId: string): Promise<void> {
    if (!stashId) return;
    await StashService.delete(stashId);
    if (this.activeRoutingStashId === stashId) {
      this.activeRoutingStashId = null;
      this.activeRoutingModalId = null;
    }
    toast(t('common.saved') || 'Saved');
    await this.loadStep(2);
  },

  /**
   * Render Step 2: Stash routing list (Inbox)
   */
  async renderStep1(): Promise<void> {
    const bridge = dailyReviewStoreBridge;

    this.stashItems = await StashService.list();

    if (this.stashItems.length === 0) {
      bridge?.syncStep1StashItems?.([]);
      await this.loadStep(3);
      return;
    }

    bridge?.syncStep1StashItems?.(
      this.stashItems.map((item) => ({
        id: item.id,
        text: item.text || '',
      })),
    );
  },

  /**
   * Actions for Step 1
   */
  async discardStashItem(id: string): Promise<void> {
    if (!this._pendingStashDeletes) this._pendingStashDeletes = new Set();
    if (this._pendingStashDeletes.has(id)) return;
    this._pendingStashDeletes.add(id);

    try {
      const confirmed = await showConfirmDialog(t('dailyreview.deleteItemConfirm'), { isDanger: true });
      if (confirmed) {
        await StashService.delete(id);
        await this.renderStep1();
      }
    } finally {
      this._pendingStashDeletes.delete(id);
    }
  },

  routeStashToTodo(id: string, text: string): void {
    this.activeRoutingStashId = id;
    this.activeRoutingModalId = 'modal-new-todo';
    
    // Prefill dialog fields
    newTodoDraftRepository.set('text', text);
    newTodoDraftRepository.set('title', '');

    if (typeof populateCollaboratorPicker === 'function') {
      populateCollaboratorPicker('nt-owner-picker', 'me', { allowEmpty: false });
      populateCollaboratorPicker('nt-asked-by-picker', '', { allowEmpty: true });
    }
    openAppModal('modal-new-todo');
  },

  routeStashToNote(id: string, text: string): void {
    this.activeRoutingStashId = id;
    this.activeRoutingModalId = 'modal-new-note';

    newNoteDraftRepository.set('content', text);
    newNoteDraftRepository.set('date', this.getReviewDateValue());
    newNoteDraftRepository.set('title', '');

    openAppModal('modal-new-note');
  },

  routeStashToBloc(id: string, text: string): void {
    // The planner dialog holds the id itself, so that no other event can delete the item.
    this.activeRoutingStashId = null;
    this.activeRoutingModalId = null;
    if (typeof openPlanEventModal === 'function') {
      openPlanEventModal({ title: text, _stashId: id });
    }
  },
});
