// What all files of the note editor need: the window as it sees it, and the state that the React components show.
import { noteEditorStoreBridge } from '../../store/noteEditorHostStore';
import { newNoteDraftRepository } from '../../store/ui/newNoteDraftRepository';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import { refactorRepository } from '../../store/ui/refactorRepository';
import { shareExportRepository } from '../../store/ui/shareExportRepository';
import { templatePickerRepository } from '../../store/ui/templatePickerRepository';
import type { UiValues } from '../../types/secretary';
import type {
  OverlayAppBridgeExtra, OverlayDailyReviewControllerExtra, OverlayFirebaseSyncServiceExtra, OverlayPwaManagerExtra,
} from './types';

declare const DailyReviewController: OverlayDailyReviewControllerExtra | undefined;

export const overlayWin = (): Record<string, any> => window as unknown as Record<string, any>;
export const overlayGlobal = (): Record<string, any> => globalThis as unknown as Record<string, any>;
export const appBridge = (): OverlayAppBridgeExtra | undefined => (typeof window !== 'undefined' ? (window.AppBridge as OverlayAppBridgeExtra | undefined) : undefined);
export const firebaseSyncService = (): OverlayFirebaseSyncServiceExtra | undefined => (typeof window !== 'undefined' ? (window.FirebaseSyncService as OverlayFirebaseSyncServiceExtra | undefined) : undefined);
export const pwaManager = (): OverlayPwaManagerExtra | undefined => (typeof window !== 'undefined' ? (window.PwaManager as OverlayPwaManagerExtra | undefined) : undefined);
export const dailyReviewCtrl = (): OverlayDailyReviewControllerExtra | undefined => (typeof DailyReviewController !== 'undefined' ? DailyReviewController : undefined);

const _UI_REPOSITORIES = {
  noteEditor: noteEditorRepository,
  overlays: overlaysRepository,
  shareExport: shareExportRepository,
  templatePicker: templatePickerRepository,
  newNoteDraft: newNoteDraftRepository,
  refactor: refactorRepository,
};

export function _uiRepo<R extends keyof typeof _UI_REPOSITORIES>(name: R): (typeof _UI_REPOSITORIES)[R] | null {
  return _UI_REPOSITORIES[name] || null;
}
export function setNoteEditorUI<K extends keyof UiValues['noteEditor']>(key: K, value: UiValues['noteEditor'][K]): void {
  const repo = _uiRepo('noteEditor');
  if (repo && repo.get(key) !== value) repo.set(key, value);
}
export function getNoteEditorUI<K extends keyof UiValues['noteEditor']>(key: K): UiValues['noteEditor'][K] | undefined {
  const repo = _uiRepo('noteEditor');
  return repo ? repo.get(key) : undefined;
}
export function setOverlaysUI<K extends keyof UiValues['overlays']>(key: K, value: UiValues['overlays'][K]): void {
  const repo = _uiRepo('overlays');
  if (repo && repo.get(key) !== value) {
    repo.set(key, value);
    _flushNoteEditorUI();
  }
}

/** Renders pending state now, for code that then focuses, measures or reads the editor's elements. */
export function _flushNoteEditorUI(): void {
  if (typeof window !== 'undefined') noteEditorStoreBridge?.flush?.();
}

/** Hides #note-edit-overlay (NoteEditorOverlay renders overlays.noteEdit and noteEditor.overlayZIndex). */
export function _hideNoteEditOverlay(): void {
  setOverlaysUI('noteEdit', false);
  setNoteEditorUI('overlayZIndex', '');
}
export function isNoteEditorViewMode(): boolean {
  return !!getNoteEditorUI('isViewMode');
}
export function isNoteEditOverlayOpen(): boolean {
  const repo = _uiRepo('overlays');
  return !!(repo && repo.get('noteEdit'));
}

/** Writes to another UI repository (shareExport, templatePicker, newNoteDraft). */
export function _setUI<R extends keyof typeof _UI_REPOSITORIES>(repoName: R, values: Partial<UiValues[R]>): void {
  const repo = _uiRepo(repoName) as { get: (k: string) => unknown; set: (k: string, v: unknown) => void } | null;
  if (!repo) return;
  Object.keys(values).forEach((key) => {
    const val = (values as Record<string, unknown>)[key];
    if (repo.get(key) !== val) repo.set(key, val);
  });
}

/** Title and date of the open note, as typed in the editor header. */
export function getNoteEditorTitle(): string {
  return String(getNoteEditorUI('title') || '');
}
export function getNoteEditorDate(): string {
  return String(getNoteEditorUI('date') || '');
}
if (typeof window !== 'undefined') {
  window.getNoteEditorTitle = getNoteEditorTitle;
  window.getNoteEditorDate = getNoteEditorDate;
  window.isNoteEditOverlayOpen = isNoteEditOverlayOpen;
}
