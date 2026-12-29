// The header of the editor: title, date and tags, and folding it up.
import {
  getContainerElement, getDateInputElement, getMainEditorElement, getTitleInputElement,
} from '../../store/noteEditorHostStore';
import { syncImageStrip } from './imageStrip';
import { getNoteEditorUI, isNoteEditorViewMode, setNoteEditorUI } from './shared';
import { editorState } from './state';
import { readTagEditor } from './tagEditor';
import type { OverlayNoteRecord } from './types';
import { syncPreview } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare let metadataCollapsed: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function getNoteWorkstreamName(note: OverlayNoteRecord | null | undefined): string;
declare function updateMetadataSummaryProposalUI(note?: OverlayNoteRecord | null): void;

export function scheduleEditorInputRefresh(): void {
  if (editorState._editorInputRefreshTimer) return;
  editorState._editorInputRefreshTimer = setTimeout(() => {
    editorState._editorInputRefreshTimer = null;
    syncPreview();
    syncImageStrip();
  }, 250);
}

// The title rename hint (#title-rename-hint) stays hidden: the file path no longer follows the title.
export function updateTitleRenameHint(): void {
  _updateMetaTitlePreview();
}

/**
 * Publishes the header fields to `noteEditorRepository`. The title, date and tag editors are still
 * written by other scripts through the DOM (js/app-init.js, js/app-board.js, js/app-utils.js), so
 * the DOM stays their source until wave 2 and the repository mirrors it.
 */
export function _syncNoteEditorFieldsUI(): void {
  _syncNoteEditorTagsUI();
}

export const _NOTE_EDITOR_TAG_KEYS: Record<string, 'groupTags' | 'majorTags' | 'topicTags' | 'extraTags'> = {
  'editor-group': 'groupTags',
  'editor-major': 'majorTags',
  'editor-topic': 'topicTags',
  'editor-extra': 'extraTags',
};
export function _syncNoteEditorTagsUI(): void {
  Object.keys(_NOTE_EDITOR_TAG_KEYS).forEach((id) => {
    if (!getContainerElement(id)) return;
    const next = readTagEditor(id);
    const uiKey = _NOTE_EDITOR_TAG_KEYS[id];
    const prev = getNoteEditorUI(uiKey);
    const same = Array.isArray(prev) && prev.length === next.length && prev.every((v, i) => v === next[i]);
    if (!same) setNoteEditorUI(uiKey, next);
  });
}

// Update the metadata-collapsed header's title preview text
export function _updateMetaTitlePreview(): void {
  _syncNoteEditorFieldsUI();
  const titleEl = getTitleInputElement();
  const dateEl = getDateInputElement();
  const title = (titleEl ? titleEl.value : String(getNoteEditorUI('title') || '')).trim();
  const dateVal = dateEl ? dateEl.value : String(getNoteEditorUI('date') || '');
  const groupTags = readTagEditor('editor-group');
  const wsName = (typeof getNoteWorkstreamName === 'function')
    ? (getNoteWorkstreamName(currentNote) || currentNote?.workstream || '')
    : (currentNote?.workstream || '');

  const parts = [title || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note')];
  if (dateVal) parts.push(dateVal);
  if (wsName) {
    // When a workstream is present, show workstream and do not show group tags
    parts.push(wsName);
  } else if (groupTags && groupTags.length) {
    // When no workstream is present, show group tags
    parts.push(groupTags.join(', '));
  }
  setNoteEditorUI('metaTitlePreview', parts.join(' · '));
}

// Publish the metadataCollapsed state (js/app-state.js); NoteEditorHeader and NoteEditorMetadata render it.
export function _applyMetadataCollapseState(): void {
  setNoteEditorUI('isMetaCollapsed', !!metadataCollapsed);
  if (typeof updateMetadataSummaryProposalUI === 'function') {
    updateMetadataSummaryProposalUI(currentNote);
  }
}

// Toggle metadata collapse
export function toggleMetadataCollapse(): void {
  if (isNoteEditorViewMode()) return;
  metadataCollapsed = !metadataCollapsed;
  try { localStorage.setItem('secretaryMetaCollapsed', metadataCollapsed ? '1' : '0'); } catch(e) {}
  _applyMetadataCollapseState();
  if (metadataCollapsed) {
    const ta = getMainEditorElement();
    if (ta) ta.focus();
  }
}
