// The old menu of the editor. A right click opens the menu of the system.
import { editorDocument } from '../../services/noteSessions';

let _editorContextMenu: HTMLElement | null = null;

export function closeEditorContextMenu(): void {
  if (_editorContextMenu) {
    _editorContextMenu.remove();
    _editorContextMenu = null;
  }
  editorDocument().removeEventListener('click', _dismissEditorContextMenu);
  editorDocument().removeEventListener('mousedown', _dismissEditorContextMenu);
  editorDocument().removeEventListener('keydown', _escEditorContextMenu);
}

export function _dismissEditorContextMenu(e: MouseEvent): void {
  if (_editorContextMenu && !_editorContextMenu.contains(e.target as Node | null)) {
    closeEditorContextMenu();
  }
}

export function _escEditorContextMenu(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    closeEditorContextMenu();
  }
}

// Custom editor context menu removed to allow native browser context menu (Copy/Paste/Cut).
// Formatting is available via the floating toolbar when text is selected.
export function showEditorContextMenu(_event?: Event): void {
  closeEditorContextMenu();
}

if (typeof window !== 'undefined') {
  window.showEditorContextMenu = showEditorContextMenu;
  window.closeEditorContextMenu = closeEditorContextMenu;
}
