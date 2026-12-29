// What the editor tells about the note that was just opened: pictures that are only linked, and blocked code.
import { getMainEditorElement, getSummaryEditorElement } from '../../store/noteEditorHostStore';
import { containsCode } from '../../services/htmlSanitizer';
import { countRemoteImages, keepRemoteImages } from '../../services/remoteImages';
import { setNoteEditorUI } from './shared';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;

// Until the app is closed, a note does not ask or warn again after the user answered.
const answeredPictures = new Set<string>();
const answeredCode = new Set<string>();

const noteKey = (): string => currentNote?.id || currentNote?.path || '';

export function showNoteNotices(): void {
  const linked = countRemoteImages(getMainEditorElement()) + countRemoteImages(getSummaryEditorElement());
  setNoteEditorUI('linkedImageCount', answeredPictures.has(noteKey()) ? 0 : linked);
  setNoteEditorUI('isCodeBlocked', !answeredCode.has(noteKey()) && containsCode(currentNote?.originalHTML));
}

export function dismissLinkedImages(): void {
  answeredPictures.add(noteKey());
  setNoteEditorUI('linkedImageCount', 0);
}

export function dismissCodeNotice(): void {
  answeredCode.add(noteKey());
  setNoteEditorUI('isCodeBlocked', false);
}

export async function downloadLinkedImages(): Promise<void> {
  dismissLinkedImages();
  const missing = await Promise.all([keepRemoteImages(getSummaryEditorElement()), keepRemoteImages(getMainEditorElement())]);
  if (missing.some(Boolean)) toast(t('editor.imageOnlyLinked'), true);
  else toast(t('editor.linkedImagesSaved'));
}
