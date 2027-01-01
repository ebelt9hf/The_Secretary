// The size of the text in the editor.
import { editorDocument } from '../../services/noteSessions';
import { getEditorPageElement, getLeftPaneElement, getMainEditorElement } from '../../store/noteEditorHostStore';
import { setNoteEditorUI } from './shared';

/* ── Editor Zoom Levels & Controls ── */
export const ZOOM_LEVELS = [0.5, 0.75, 0.9, 1.0, 1.1, 1.25, 1.5, 2.0];
let currentZoomIndex = 3; // 1.0 default

export function initEditorZoom(): void {
  const savedZoom = localStorage.getItem('secretaryEditorZoom');
  if (savedZoom) {
    const parsed = parseFloat(savedZoom);
    const idx = ZOOM_LEVELS.indexOf(parsed);
    if (idx >= 0) {
      currentZoomIndex = idx;
    }
  }
  applyEditorZoom();
}

export function applyEditorZoom(): void {
  const zoom = ZOOM_LEVELS[currentZoomIndex];
  
  // Set inline on documentElement, pane, textarea, and page wrapper to ensure inheritance
  const zoomStr = String(zoom);
  [
    editorDocument().documentElement,
    getLeftPaneElement(),
    getMainEditorElement(),
    getEditorPageElement()
  ].forEach(el => {
    if (typeof el?.style?.setProperty === 'function') {
      el.style.setProperty('--editor-zoom', zoomStr);
    }
  });

  setNoteEditorUI('zoomLabel', Math.round(zoom * 100) + '%');
}

export function zoomEditor(direction: number): void {
  if (direction === 0) {
    currentZoomIndex = ZOOM_LEVELS.indexOf(1.0);
  } else {
    currentZoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, currentZoomIndex + direction));
  }
  const zoom = ZOOM_LEVELS[currentZoomIndex];
  localStorage.setItem('secretaryEditorZoom', String(zoom));
  applyEditorZoom();
}

// Initialize zoom on load
initEditorZoom();
