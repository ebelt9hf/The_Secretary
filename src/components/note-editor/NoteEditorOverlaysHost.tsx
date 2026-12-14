import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import {
  closeTodoLinkPickerStore,
  hideEditorImageOverlayStore,
  hideEditorTableToolbarStore,
  hideNoteEditorProgressStore,
  isTodoLinkPickerOpenSnapshot,
  openTodoLinkPickerStore,
  showEditorImageOverlayStore,
  showEditorTableToolbarStore,
  showNoteEditorProgressStore,
  syncNotePlannerBlocksStore,
  syncNoteWorkstreamEditorStore,
  updateEditorImageOverlayStore,
  updateNoteEditorProgressStore,
  useNoteEditorOverlaysState,
} from '../../store/noteEditorOverlaysStore';
import type {
  EditorImageOverlayState,
  EditorTableToolbarState,
  NoteEditorOverlaysBridge,
  NoteEditorProgressState,
  NotePlannerBlocksState,
  NoteWorkstreamEditorState,
  TodoLinkPickerState,
} from '../../types/secretary';
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
  PlusIcon,
  TrashIcon,
} from '../ui/Icons';

function flushSyncCall(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

/**
 * React body for `#workstream-chip-selector` inside `NoteEditorMetadata`.
 */
export function NoteWorkstreamSelectorContent(): React.ReactElement | null {
  const { workstreamEditor } = useNoteEditorOverlaysState();
  const { t } = useI18n();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDropdownOpen(false);
  }, [workstreamEditor]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    const timer = window.setTimeout(() => {
      document.addEventListener('click', onDocClick);
    }, 10);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dropdownOpen]);

  if (!workstreamEditor) return null;

  const {
    chips,
    allWorkstreams,
    onRemoveWorkstream,
    onAssignWorkstream,
    onClearAll,
    onCreateWorkstream,
    onAutoMatchedBlockedToast,
  } = workstreamEditor;
  const activeNamesLower = new Set(chips.map((c) => c.name.toLowerCase()));
  const chipByNameLower = new Map(chips.map((c) => [c.name.toLowerCase(), c]));
  const isNone = chips.length === 0;

  return (
    <div
      ref={wrapRef}
      className="workstream-chip-wrap"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        flexWrap: 'wrap',
        position: 'relative',
      }}
    >
      {chips.length > 0 ? (
        <>
          {chips.map((ws) => (
            <span
              key={ws.name}
              className={`workstream-chip active-workstream-chip ${
                ws.isAuto ? 'workstream-chip-auto' : 'workstream-chip-manual'
              }`}
              title={ws.tooltip}
              onClick={(e) => {
                e.stopPropagation();
                setDropdownOpen((prev) => !prev);
              }}
            >
              <span>{ws.name}</span>
              {!ws.isAuto ? (
                <button
                  type="button"
                  className="workstream-chip-clear-btn"
                  title={t('editor.clearWorkstreamTooltip', `Remove ${ws.name} from note`)}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onRemoveWorkstream(ws.name);
                  }}
                >
                  <CloseIcon size={10} />
                </button>
              ) : null}
            </span>
          ))}
          <button
            type="button"
            className="workstream-add-btn"
            title={t('editor.addWorkstreamTooltip', 'Add or select workstreams')}
            onClick={(e) => {
              e.stopPropagation();
              setDropdownOpen((prev) => !prev);
            }}
          >
            <PlusIcon size={12} />
            <span style={{ opacity: 0.65, display: 'inline-flex', alignItems: 'center' }}>
              <ChevronDownIcon size={11} />
            </span>
          </button>
        </>
      ) : (
        <span
          className="workstream-chip workstream-chip-empty"
          title={t('editor.addWorkstreamTooltip', 'Assign this note to a workstream')}
          onClick={(e) => {
            e.stopPropagation();
            setDropdownOpen((prev) => !prev);
          }}
        >
          <span>{t('editor.noWorkstream', 'None')}</span>
          <span style={{ opacity: 0.65, display: 'inline-flex', alignItems: 'center' }}>
            <ChevronDownIcon size={11} />
          </span>
        </span>
      )}

      {dropdownOpen ? (
        <div className="workstream-dropdown-menu">
          <button
            type="button"
            className={`workstream-dropdown-item${isNone ? ' active' : ''}`}
            title={t('editor.clearWorkstreamTooltip', 'Remove all workstreams from note')}
            onClick={(e) => {
              e.stopPropagation();
              setDropdownOpen(false);
              if (chips.some((c) => c.isAuto)) {
                onAutoMatchedBlockedToast();
              }
              void onClearAll();
            }}
          >
            <span>{t('editor.noWorkstream', 'None')}</span>
            {isNone ? <CheckIcon size={12} /> : null}
          </button>

          {allWorkstreams.length > 0 ? (
            allWorkstreams.map((ws) => {
              const lower = ws.toLowerCase();
              const isActive = activeNamesLower.has(lower);
              const chipDetail = chipByNameLower.get(lower);
              return (
                <button
                  key={ws}
                  type="button"
                  className={`workstream-dropdown-item${isActive ? ' active' : ''}`}
                  title={
                    isActive
                      ? t('editor.clearWorkstreamTooltip', `Remove ${ws}`)
                      : t('editor.addWorkstreamTooltip', `Add ${ws}`)
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setDropdownOpen(false);
                    if (isActive) {
                      if (chipDetail?.isAuto) {
                        onAutoMatchedBlockedToast();
                      } else {
                        void onRemoveWorkstream(ws);
                      }
                    } else {
                      void onAssignWorkstream(ws);
                    }
                  }}
                >
                  <span>{ws}</span>
                  {isActive ? <CheckIcon size={12} /> : null}
                </button>
              );
            })
          ) : (
            <div
              className="workstream-dropdown-empty"
              style={{
                padding: '6px 10px',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                fontStyle: 'italic',
              }}
            >
              {t('editor.noKnownWorkstreams', 'No workstreams defined yet')}
            </div>
          )}

          <div className="workstream-dropdown-divider" />

          <button
            type="button"
            className="workstream-dropdown-item workstream-dropdown-create-btn"
            title={t('workstream.createTooltip', 'Create new workstream memory dossier')}
            onClick={(e) => {
              e.stopPropagation();
              setDropdownOpen(false);
              onCreateWorkstream();
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <PlusIcon size={12} />
              {t('editor.createWorkstreamAction', 'Create new workstream...')}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * React body for `#editor-main-block-container` inside `NoteEditorMetadata`.
 */
export function NoteMainBlockContent(): React.ReactElement | null {
  const { plannerBlocks } = useNoteEditorOverlaysState();
  const { t } = useI18n();

  if (!plannerBlocks) return null;

  if (!plannerBlocks.ready) {
    return (
      <span className="opb-loading">
        {t('editor.loadingPlannedBlocks', 'Loading planned blocks...')}
        <span className="opb-loading-dots" aria-hidden="true" />
      </span>
    );
  }

  if (!plannerBlocks.mainBlock) {
    return (
      <span className="main-block-none">
        {t('editor.noMainBlock', 'No main block')}
      </span>
    );
  }

  const { mainBlock, onOpenMainBlock } = plannerBlocks;
  const blockTitle = mainBlock.title.trim() ? ` ${mainBlock.title}` : '';

  return (
    <span
      className="main-block-chip"
      role="button"
      tabIndex={0}
      title={t('editor.editPlannedBlockTooltip', 'Edit planned block')}
      onClick={() => onOpenMainBlock(mainBlock.id, mainBlock.isSeries)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenMainBlock(mainBlock.id, mainBlock.isSeries);
        }
      }}
    >
      <span>{`${mainBlock.startTime || ''}–${mainBlock.endTime || ''}${blockTitle}`}</span>
      {mainBlock.isSeries ? (
        <span className="main-block-series-badge">
          {t('editor.seriesBadge', 'Series')}
        </span>
      ) : null}
    </span>
  );
}

/**
 * React body for `#overlay-planner-blocks` inside `NoteEditorMetadata`.
 */
export function NoteAssociatedBlocksContent(): React.ReactElement | null {
  const { plannerBlocks } = useNoteEditorOverlaysState();
  const { t } = useI18n();

  if (!plannerBlocks) return null;

  if (!plannerBlocks.ready) {
    return (
      <div className="opb-chips">
        <span className="opb-loading">
          {t('editor.loadingPlannedBlocks', 'Loading planned blocks...')}
          <span className="opb-loading-dots" aria-hidden="true" />
        </span>
      </div>
    );
  }

  if (plannerBlocks.associatedBlocks.length === 0) return null;

  const seriesShort = t('planner.seriesInstanceShort', 'series instance');
  const seriesLabel = t('planner.seriesInstanceLabel', 'Instance of series');
  const seriesTooltip = t(
    'planner.seriesInstanceTooltip',
    'This block is one instance in a recurring series',
  );

  return (
    <>
      <div
        className="opb-chips"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}
      >
        {plannerBlocks.associatedBlocks.map((ev) => (
          <span
            key={ev.id}
            className={`opb-chip opb-chip-${ev.type}${ev.isSeries ? ' opb-chip-series' : ''}`}
            title={ev.isSeries ? seriesTooltip : undefined}
          >
            <span>
              {`${ev.date} ${ev.startTime}–${ev.endTime}${
                ev.isSeries ? ` (${seriesShort})` : ''
              }`}
            </span>
            {ev.type === 'prep' ? <em className="opb-chip-note"> (prep)</em> : null}
            {ev.isSeries ? <em className="opb-series-badge">{seriesLabel}</em> : null}
            <button
              type="button"
              className="opb-chip-btn"
              title={t('editor.editPlannedBlockTooltip', 'Edit planned block')}
              onClick={(e) => {
                e.stopPropagation();
                plannerBlocks.onEditBlock(ev.id);
              }}
            >
              <EditIcon size={11} />
            </button>
            <button
              type="button"
              className="opb-chip-btn"
              title={t('editor.jumpToPlannerTooltip', 'Jump to planner')}
              onClick={(e) => {
                e.stopPropagation();
                plannerBlocks.onJumpToPlanner();
              }}
            >
              <ExternalLinkIcon size={11} />
            </button>
            <button
              type="button"
              className="opb-chip-btn unlink"
              title={t('editor.unlinkBlockTooltip', 'Unlink block from note')}
              onClick={(e) => {
                e.stopPropagation();
                plannerBlocks.onUnlinkBlock(ev.id);
              }}
            >
              <CloseIcon size={11} />
            </button>
          </span>
        ))}
      </div>
      <button
        type="button"
        className="opb-add-btn"
        title={t('editor.scheduleBlockTooltip', 'Schedule block for this note')}
        onClick={(e) => {
          e.stopPropagation();
          plannerBlocks.onScheduleBlock();
        }}
      >
        {t('editor.scheduleBlockLabel', '+ Schedule Block')}
      </button>
    </>
  );
}

function TodoLinkPickerPopup({
  picker,
}: {
  picker: TodoLinkPickerState;
}): React.ReactElement {
  const { t } = useI18n();
  const [filterText, setFilterText] = useState('');
  const [includeDone, setIncludeDone] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFilterText('');
    setIncludeDone(false);
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('#todo-link-btn')) return;
      if (pickerRef.current && target && !pickerRef.current.contains(target)) {
        picker.onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        picker.onClose();
      }
    };
    const timer = window.setTimeout(() => {
      document.addEventListener('click', onDocClick);
    }, 0);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [picker]);

  const query = filterText.trim().toLowerCase();
  const prioOrder: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
  const filteredTodos = picker.todos
    .filter((item) => includeDone || !item.isDone)
    .filter((item) => !query || item.title.toLowerCase().includes(query))
    .slice()
    .sort((a, b) => {
      const aWip = a.isWip ? 0 : 1;
      const bWip = b.isWip ? 0 : 1;
      if (aWip !== bWip) return aWip - bWip;
      return (prioOrder[a.priority] ?? 99) - (prioOrder[b.priority] ?? 99);
    });

  return (
    <div
      ref={pickerRef}
      className="todo-link-picker"
      style={{ top: `${picker.top}px`, left: `${picker.left}px` }}
    >
      <div className="todo-link-picker-filter">
        <input
          ref={searchInputRef}
          id="todo-link-picker-search"
          name="todo-link-picker-search"
          type="search"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder={t('common.searchTodosPlaceholder', 'Search tasks...')}
          title={t('common.filterTodoList', 'Filter todo list')}
        />
        <label
          className="todo-link-picker-include"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          title={t('todo.includeDone', 'Include completed tasks')}
        >
          <input
            type="checkbox"
            id="todo-link-include-done"
            name="todo-link-include-done"
            checked={includeDone}
            onChange={(e) => setIncludeDone(e.target.checked)}
            title={t('todo.includeDone', 'Include completed tasks')}
          />
          <span>{t('todo.includeDone', 'Include Done')}</span>
        </label>
      </div>
      <div className="todo-link-picker-list">
        {filteredTodos.length === 0 ? (
          <div className="todo-link-picker-empty">
            {query
              ? t('common.noMatchingTodos', 'No matching todos')
              : t('common.noActiveTodosYet', 'No active todos yet')}
          </div>
        ) : (
          filteredTodos.map((todo) => {
            const displayTitle = (todo.title || t('common.untitled', 'Untitled')).slice(0, 90);
            const badgeClass = `note-todo-badge p-${(todo.isWip ? 'wip' : todo.priority || 'medium').toLowerCase()}`;
            return (
              <div
                key={todo.id}
                role="button"
                tabIndex={0}
                className="todo-link-picker-item"
                title={t('common.clickToLinkTodo', `Link todo: ${todo.title || 'Untitled'}`, {
                  title: todo.title || t('common.untitled', 'Untitled'),
                })}
                onMouseDown={(e) => {
                  e.preventDefault();
                  picker.onSelectTodo(todo.rawTodo);
                  picker.onClose();
                }}
              >
                <span className={badgeClass}>
                  {todo.isWip ? t('todo.wip', 'WIP') : todo.quadrant}
                </span>
                <span className="todo-link-picker-item-text">{displayTitle}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function TableContextToolbarPopup({
  toolbar,
}: {
  toolbar: EditorTableToolbarState;
}): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      id="editor-table-toolbar"
      className="table-context-toolbar"
      contentEditable={false}
      style={{
        position: 'fixed',
        top: `${toolbar.top}px`,
        left: `${toolbar.left}px`,
        zIndex: 10020,
        margin: 0,
      }}
      onMouseDown={(e) => {
        // Prevent losing editor cell focus when clicking toolbar chrome
        e.preventDefault();
      }}
    >
      <button
        type="button"
        title={t('editor.addRowAboveTooltip', 'Insert a new table row above the active row')}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onAddRowAbove();
        }}
      >
        <PlusIcon size={12} /> <span>{t('editor.addRowAbove', 'Add Row Above')}</span>
      </button>
      <button
        type="button"
        title={t('editor.addRowBelowTooltip', 'Insert a new table row below the active row')}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onAddRowBelow();
        }}
      >
        <PlusIcon size={12} /> <span>{t('editor.addRowBelow', 'Add Row Below')}</span>
      </button>
      <button
        type="button"
        title={t('editor.deleteRowTooltip', 'Delete the active table row')}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onDeleteRow();
        }}
      >
        <CloseIcon size={12} /> <span>{t('editor.deleteRow', 'Delete Row')}</span>
      </button>
      <div className="toolbar-sep" />
      <button
        type="button"
        title={t(
          'editor.addColumnLeftTooltip',
          'Insert a new table column to the left of the active cell',
        )}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onAddColLeft();
        }}
      >
        <PlusIcon size={12} /> <span>{t('editor.addColumnLeft', 'Add Col Left')}</span>
      </button>
      <button
        type="button"
        title={t(
          'editor.addColumnRightTooltip',
          'Insert a new table column to the right of the active cell',
        )}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onAddColRight();
        }}
      >
        <PlusIcon size={12} /> <span>{t('editor.addColumnRight', 'Add Col Right')}</span>
      </button>
      <button
        type="button"
        title={t('editor.deleteColumnTooltip', 'Delete the active table column')}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toolbar.onDeleteCol();
        }}
      >
        <CloseIcon size={12} /> <span>{t('editor.deleteColumn', 'Delete Col')}</span>
      </button>
      <div className="toolbar-sep" />
      <button
        type="button"
        className="btn-danger"
        title={t('editor.deleteTableTooltip', 'Delete the entire table')}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void toolbar.onDeleteTable();
        }}
      >
        <TrashIcon size={12} /> <span>{t('editor.deleteTable', 'Delete Table')}</span>
      </button>
    </div>
  );
}

function ImageActiveOverlayPopup({
  imageOverlay,
}: {
  imageOverlay: EditorImageOverlayState;
}): React.ReactElement | null {
  const { t } = useI18n();
  const [draggingCorner, setDraggingCorner] = useState<string | null>(null);

  useEffect(() => {
    if (!draggingCorner) return;
    const clearDrag = () => setDraggingCorner(null);
    window.addEventListener('mouseup', clearDrag, { once: true });
    return () => window.removeEventListener('mouseup', clearDrag);
  }, [draggingCorner]);

  if (!imageOverlay.visible) return null;

  const widthLabel = t('common.width', 'Width');
  const removeImgTooltip = t('editor.removeImage', 'Remove image');
  const corners: Array<'nw' | 'ne' | 'sw' | 'se'> = ['nw', 'ne', 'sw', 'se'];
  const presets = [25, 50, 75, 100];

  return (
    <>
      <div
        className="editor-img-active-overlay"
        style={{
          display: 'block',
          top: `${imageOverlay.overlayTop}px`,
          left: `${imageOverlay.overlayLeft}px`,
          width: `${imageOverlay.overlayWidth}px`,
          height: `${imageOverlay.overlayHeight}px`,
        }}
      >
        <button
          type="button"
          className="editor-img-delete-btn"
          title={removeImgTooltip}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            imageOverlay.onDelete();
          }}
        >
          <CloseIcon size={14} strokeWidth={2.5} />
        </button>
        {corners.map((pos) => (
          <div
            key={pos}
            className={`editor-img-handle ${pos}${draggingCorner === pos ? ' dragging' : ''}`}
            data-corner={pos}
            title={t(
              'editor.dragResizeTooltip',
              'Drag corner to resize (maintains aspect ratio)',
            )}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDraggingCorner(pos);
              imageOverlay.onCornerMouseDown(pos, e.clientX, e.clientY);
            }}
          />
        ))}
      </div>

      <div
        className="img-resize-toolbar"
        style={{
          display: 'inline-flex',
          position: 'absolute',
          top: `${imageOverlay.toolbarTop}px`,
          left: `${imageOverlay.toolbarLeft}px`,
        }}
      >
        <span style={{ fontWeight: 500 }}>{widthLabel}</span>
        <input
          type="range"
          id="img-width-range"
          name="img-width-range"
          min={80}
          max={1200}
          step={10}
          value={imageOverlay.widthPx}
          title={widthLabel}
          onChange={(e) => imageOverlay.onApplyWidth(parseInt(e.target.value, 10) || 600)}
        />
        <input
          type="number"
          id="img-width-number"
          name="img-width-number"
          min={80}
          max={1200}
          value={imageOverlay.widthPx}
          title={widthLabel}
          onChange={(e) => imageOverlay.onApplyWidth(parseInt(e.target.value, 10) || 600)}
        />
        {' px'}
        {presets.map((pct) => (
          <button
            key={pct}
            type="button"
            className="img-preset-btn"
            data-preset={String(pct)}
            title={`${widthLabel}: ${pct}%`}
            onClick={(e) => {
              e.preventDefault();
              imageOverlay.onPresetPercent(pct);
            }}
          >
            {`${pct}%`}
          </button>
        ))}
        <button
          type="button"
          className={`img-caption-btn${imageOverlay.hasCaption ? ' active' : ''}`}
          title={t('editor.imageCaptionTooltip', 'Add or edit image caption')}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            imageOverlay.onToggleCaption();
          }}
        >
          <MessageSquareIcon size={12} /> <span>{t('editor.imageCaption', 'Caption')}</span>
        </button>
        <span style={{ fontWeight: 500, marginLeft: '6px' }}>
          {`${t('editor.imageQuality', 'Quality')}:`}
        </span>
        <button
          type="button"
          className={`img-quality-btn${imageOverlay.quality === 'standard' ? ' active' : ''}`}
          data-quality="standard"
          title={t(
            'editor.imageQualityStandardTooltip',
            'Compress to standard 1080p WebP (85% quality)',
          )}
          onClick={(e) => {
            e.preventDefault();
            void imageOverlay.onChangeQuality('standard');
          }}
        >
          {t('editor.qualityStandard', 'Standard')}
        </button>
        <button
          type="button"
          className={`img-quality-btn${imageOverlay.quality === 'high' ? ' active' : ''}`}
          data-quality="high"
          title={t(
            'editor.imageQualityHighTooltip',
            'Compress to high quality 4K WebP (95% quality)',
          )}
          onClick={(e) => {
            e.preventDefault();
            void imageOverlay.onChangeQuality('high');
          }}
        >
          {t('editor.qualityHigh', 'High (4K)')}
        </button>
        <button
          type="button"
          className={`img-quality-btn${imageOverlay.quality === 'original' ? ' active' : ''}`}
          data-quality="original"
          title={t('editor.imageQualityOriginalTooltip', 'Keep uncompressed original image')}
          onClick={(e) => {
            e.preventDefault();
            void imageOverlay.onChangeQuality('original');
          }}
        >
          {t('editor.qualityOriginal', 'Original')}
        </button>
        <button
          type="button"
          className="img-delete-toolbar-btn"
          title={removeImgTooltip}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            imageOverlay.onDelete();
          }}
        >
          <CloseIcon size={12} /> <span>{t('common.delete', 'Delete')}</span>
        </button>
      </div>
    </>
  );
}

/**
 * React host for floating Note Editor overlays, progress dialogs, todo link picker,
 * floating table toolbar, and image resize overlay/toolbar.
 */
export function NoteEditorOverlaysHost(): React.ReactElement {
  const { progress, todoLinkPicker, tableToolbar, imageOverlay } =
    useNoteEditorOverlaysState();

  useEffect(() => {
    const api: NoteEditorOverlaysBridge = {
      showProgress: (next: NoteEditorProgressState) =>
        flushSyncCall(() => showNoteEditorProgressStore(next)),
      updateProgress: (message, percent) =>
        flushSyncCall(() => updateNoteEditorProgressStore(message, percent)),
      hideProgress: (id) => flushSyncCall(() => hideNoteEditorProgressStore(id)),
      syncWorkstreamEditor: (next: NoteWorkstreamEditorState | null) =>
        flushSyncCall(() => syncNoteWorkstreamEditorStore(next)),
      syncPlannerBlocks: (next: NotePlannerBlocksState | null) =>
        flushSyncCall(() => syncNotePlannerBlocksStore(next)),
      openTodoLinkPicker: (next: TodoLinkPickerState) =>
        flushSyncCall(() => openTodoLinkPickerStore(next)),
      closeTodoLinkPicker: () => flushSyncCall(() => closeTodoLinkPickerStore()),
      isTodoLinkPickerOpen: () => isTodoLinkPickerOpenSnapshot(),
      showTableToolbar: (next: EditorTableToolbarState) =>
        flushSyncCall(() => showEditorTableToolbarStore(next)),
      hideTableToolbar: () => flushSyncCall(() => hideEditorTableToolbarStore()),
      showImageOverlay: (next: EditorImageOverlayState) =>
        flushSyncCall(() => showEditorImageOverlayStore(next)),
      updateImageOverlay: (patch) =>
        flushSyncCall(() => updateEditorImageOverlayStore(patch)),
      hideImageOverlay: () => flushSyncCall(() => hideEditorImageOverlayStore()),
    };
    window.__secretaryNoteEditorOverlaysBridge = api;
    return () => {
      if (window.__secretaryNoteEditorOverlaysBridge === api) {
        delete window.__secretaryNoteEditorOverlaysBridge;
      }
    };
  }, []);

  return (
    <>
      {progress ? (
        <div
          id={progress.id || undefined}
          className={progress.className}
          style={{ zIndex: progress.zIndex }}
        >
          <div className="dialog-box planner-progress-dialog">
            <div className="planner-progress-spinner" aria-hidden="true" />
            <div className="planner-progress-title">{progress.title}</div>
            {progress.message ? (
              <div className="planner-progress-message">{progress.message}</div>
            ) : null}
            <div className="planner-progress-bar-container">
              <div
                className="planner-progress-bar-fill"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {todoLinkPicker ? <TodoLinkPickerPopup picker={todoLinkPicker} /> : null}
      {tableToolbar ? <TableContextToolbarPopup toolbar={tableToolbar} /> : null}
      {imageOverlay ? <ImageActiveOverlayPopup imageOverlay={imageOverlay} /> : null}
    </>
  );
}
