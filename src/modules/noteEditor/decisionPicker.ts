// Links a decision from the panel beside the note.
import { getDecisionPickerElement, getMainEditorElement } from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { updateDecisionStatusInFile } from './decisions';
import { renderInspectorPanel } from './inspector';
import { editorState } from './state';
import { syncPreview } from './viewMode';

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function insertAtCursor(textOrEditor: HTMLElement | string | Node, text?: string): void;

export function _dismissDecisionPicker(e: MouseEvent): void {
  const pickerEl = getDecisionPickerElement();
  if (!pickerEl) {
    document.removeEventListener('click', _dismissDecisionPicker);
    return;
  }
  const target = e.target as Element | null;
  const linkBtn = target && typeof target.closest === 'function' ? target.closest('button') : null;
  const isLinkBtn = Boolean(linkBtn && (linkBtn.title === t('editor.linkDecisionTooltip') || (linkBtn.textContent || '').includes('Lier Décision')));
  if (target && !pickerEl.contains(target) && !isLinkBtn) {
    editorState.showDecisionPicker = false;
    editorState.decisionPickerQuery = '';
    document.removeEventListener('click', _dismissDecisionPicker);
    renderInspectorPanel();
  }
}

window.toggleDecisionPicker = function(): void {
  editorState.showDecisionPicker = !editorState.showDecisionPicker;
  if (editorState.showDecisionPicker) {
    setTimeout(() => document.addEventListener('click', _dismissDecisionPicker), 0);
  } else {
    document.removeEventListener('click', _dismissDecisionPicker);
  }
  renderInspectorPanel();
};

window.updateDecisionPickerQuery = function(q: string): void {
  editorState.decisionPickerQuery = q;
  renderInspectorPanel();
};
window.linkDecisionAction = async function(notePath: string, decisionText: string, actionType: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;

  if (actionType === 'replace') {
    await updateDecisionStatusInFile(notePath, decisionText, 'superseded');
    const template = t('editor.supersedesText') || '(remplace: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  } else if (actionType === 'reference') {
    const template = t('editor.referencesText') || '(référence: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  }

  editorState.showDecisionPicker = false;
  editorState.decisionPickerQuery = '';

  syncPreview();
  scheduleAutoSave();
  await renderInspectorPanel();
};
