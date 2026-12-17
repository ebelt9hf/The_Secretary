import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  closeLinkNotePickerStore,
  openLinkNotePickerStore,
  useLinkNotePickerState,
} from '../store/linkNotePickerStore';
import type { RetroNoteEntry } from '../types/secretary';
import { SearchableCombobox } from './ui/SearchableCombobox';

/**
 * React floating picker for linking notes (replacing imperative DOM construction in
 * `openLinkNotePicker()` / `closeLinkNotePicker()` in `js/app-overlay-modals.js`).
 * Registers `window.__secretaryLinkNotePickerBridge`.
 */
export function LinkNotePicker(): React.ReactElement | null {
  const state = useLinkNotePickerState();
  const { t } = useI18n();
  const [filterText, setFilterText] = useState('');
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.__secretaryLinkNotePickerBridge = {
      open: openLinkNotePickerStore,
      close: closeLinkNotePickerStore,
    };

    return () => {
      delete window.__secretaryLinkNotePickerBridge;
    };
  }, []);

  useEffect(() => {
    if (!state.isOpen) return;
    setFilterText('');

    const rafId = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    const onDocumentClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      const inPicker = !!(pickerRef.current && target && pickerRef.current.contains(target));
      const inAnchor = !!(
        state.anchorEl &&
        target &&
        (state.anchorEl === target || state.anchorEl.contains(target))
      );
      if (!inPicker && !inAnchor) {
        closeLinkNotePickerStore();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLinkNotePickerStore();
      }
    };

    const clickTimer = window.setTimeout(() => {
      document.addEventListener('click', onDocumentClick);
    }, 0);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(clickTimer);
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [state.isOpen, state.openSeq, state.anchorEl]);

  const filteredNotes = useMemo(() => {
    if (!state.isOpen) return [];
    const manifestList: RetroNoteEntry[] = Array.isArray(state.notes)
      ? state.notes
      : typeof window !== 'undefined' && Array.isArray(window.manifest)
        ? window.manifest
        : [];
    const excluded = new Set(state.excludeNoteIds);
    if (state.activeNoteId) excluded.add(state.activeNoteId);

    const query = filterText.trim().toLowerCase();
    return manifestList
      .filter((n) => !excluded.has(String(n.id || '').trim()))
      .filter((n) => !query || (n.title || '').toLowerCase().includes(query))
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [state.isOpen, state.notes, state.excludeNoteIds, state.activeNoteId, filterText]);

  if (!state.isOpen) return null;

  const placeholderText =
    state.placeholder || t('planner.searchNotePlaceholder', 'Search note...');
  const emptyText = state.emptyText || t('editor.noMatchingNotes', 'No matching note.');
  const untitledText = t('common.untitledNote', 'Untitled');

  const handleSelectNote = async (note: RetroNoteEntry) => {
    const onSelect = state.onSelect;
    if (onSelect) {
      await onSelect(note);
    } else if (typeof window !== 'undefined' && typeof window.insertLinkedNoteWikiLink === 'function') {
      window.insertLinkedNoteWikiLink(note);
    }
    closeLinkNotePickerStore();
  };

  return (
    <div
      ref={pickerRef}
      className="todo-link-picker"
      data-react-link-note-picker="true"
      style={{
        position: 'fixed',
        top: `${state.top}px`,
        left: `${state.left}px`,
        zIndex: 10050,
      }}
    >
      <SearchableCombobox
        items={filteredNotes}
        getItemKey={(note, idx) => note.id || note.path || `${idx}`}
        query={filterText}
        onQueryChange={setFilterText}
        inputId="link-note-picker-filter"
        inputName="link-note-picker-filter"
        inputType="text"
        inputClassName="todo-link-picker-input"
        inputRef={inputRef}
        placeholder={placeholderText}
        inputTitle={placeholderText}
        filterWrapClassName="todo-link-picker-filter"
        listClassName="todo-link-picker-list"
        emptyClassName="todo-link-picker-empty"
        emptyMessage={emptyText}
        onEscape={closeLinkNotePickerStore}
        onSelect={(note) => {
          void handleSelectNote(note);
        }}
        renderItem={(note, { isActive }) => {
          const noteTitle = note.title || untitledText;
          const tooltip = t('overlay.linkNoteTitleTooltip', 'Link note "{title}"', {
            title: noteTitle,
          });
          const displayTitle = `${note.title || 'Untitled'} (${note.date || ''})`.slice(0, 90);
          return (
            <div
              className={`todo-link-picker-item${isActive ? ' active' : ''}`}
              title={tooltip}
              onMouseDown={(e) => {
                e.preventDefault();
                void handleSelectNote(note);
              }}
            >
              <span
                className="note-todo-badge"
                style={{
                  background: 'var(--card-bg-alt)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--card-border)',
                }}
              >
                NOTE
              </span>
              <span className="todo-link-picker-item-text">{displayTitle}</span>
            </div>
          );
        }}
      />
    </div>
  );
}
