import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { FocusLaneViewState } from '../../types/secretary';
import {
  registerFocusContainerElement,
  registerFocusNoteCardElement,
  registerFocusNotePreviewElement,
  registerFocusRightScrollElement,
} from '../../store/workspaceBoardStore';
import { EmptyState } from '../ui/EmptyState';
import { CalendarIcon, CloseIcon, DocIcon, ExternalLinkIcon, FolderIcon, TagIcon } from '../ui/Icons';
import { TabBar } from '../ui/TabBar';
import { TagChip } from '../ui/TagChip';

export interface FocusLaneViewProps {
  state: FocusLaneViewState;
}

/**
 * Declarative Expanded Focus Lane View replacing `board.innerHTML = ...` in `js/app-focus.js`.
 * Composes `TabBar`, `TagChip`, `EmptyState`, and note preview cards.
 */
export function FocusLaneView({ state }: FocusLaneViewProps): React.ReactElement {
  const { t } = useI18n();
  const { callbacks } = state;

  const containerClass = [
    'fl-container',
    state.isFullScreen ? 'fl-fullscreen' : '',
    state.sidePaneMode ? 'pane-open' : '',
    state.sidePaneMode === 'tags' ? 'tags-open' : '',
    state.sidePaneMode === 'notes' ? 'notes-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderTagBankSection = (
    label: string,
    tags: string[],
    type: 'group' | 'major' | 'topic',
  ): React.ReactNode => {
    if (tags.length === 0) return null;
    return (
      <div className="fl-tagbank-section" key={type}>
        <div className="fl-tagbank-label">{label}</div>
        <div className="fl-tagbank-chips">
          {tags.map((tagVal) => (
            <span
              key={`${type}-${tagVal}`}
              className={`fl-tagbank-chip fl-tagbank-${type}`}
              draggable
              data-tag={tagVal}
              data-tag-type={type}
            >
              {tagVal}
            </span>
          ))}
        </div>
      </div>
    );
  };

  const hasTagBankTags =
    state.tagBank.groups.length > 0 ||
    state.tagBank.majors.length > 0 ||
    state.tagBank.topics.length > 0;

  return (
    <div
      className={containerClass}
      ref={registerFocusContainerElement}
      data-react-focus-lane="true"
      data-lane-val={state.laneVal}
    >
      <div className="fl-topbar">
        <button
          type="button"
          className="fl-topbar-btn"
          title={t('focus.backToBoard', 'Back to board')}
          onClick={callbacks.onBackToBoard}
        >
          {t('focus.backToBoard', 'Back to board')}
        </button>

        <span className="fl-lane-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <DocIcon size={14} />
          <span>{state.laneTitle}</span>
        </span>

        <span className="fl-note-count-badge">
          {`${state.totalNotesCount} note${state.totalNotesCount !== 1 ? 's' : ''}`}
        </span>

        <span style={{ flex: 1 }} />

        <button
          type="button"
          className="fl-topbar-btn"
          data-target="notes"
          title={t('focus.notes', 'Notes')}
          onClick={callbacks.onToggleNotesList}
        >
          <FolderIcon size={13} /> <span>{t('focus.notes', 'Notes')}</span>
        </button>

        <button
          type="button"
          className="fl-topbar-btn"
          data-target="tags"
          title={t('focus.tagBank', 'Tag Bank')}
          onClick={callbacks.onToggleTagsDrawer}
        >
          <TagIcon size={13} /> <span>{t('focus.tagBank', 'Tag Bank')}</span>
        </button>

        <button
          type="button"
          className="fl-topbar-btn fl-pip-btn"
          title={t('focus.popoutTooltip', 'Open mini focus timer HUD')}
          onClick={callbacks.onOpenPip}
        >
          <ExternalLinkIcon size={13} /> <span>{t('focus.miniHud', 'Mini HUD')}</span>
        </button>

        <button
          type="button"
          className="fl-topbar-btn fl-fs-btn"
          data-fs="1"
          title={
            state.isFullScreen
              ? t('focus.exitFullScreen', 'Exit full screen')
              : t('focus.fullScreen', 'Full screen')
          }
          onClick={callbacks.onToggleFullScreen}
        >
          {state.isFullScreen ? '⤫' : '⤢'}
        </button>
      </div>

      <div className="fl-body">
        <div className="fl-right-main">
          <div className="fl-right" ref={registerFocusRightScrollElement}>
            {state.visibleCards.length === 0 ? (
              <EmptyState
                title={t('focus.noNotesSelected', 'No notes selected')}
                style={{ color: '#9ca3af', padding: '2rem', fontSize: 'var(--font-size-ui)' }}
              />
            ) : (
              state.visibleCards.map((card) => (
                <div
                  key={card.path}
                  ref={(el) => registerFocusNoteCardElement(card.path, el)}
                  className="fl-note-card"
                  data-path={card.path}
                  onContextMenu={(e) => callbacks.onCardContextMenu(e, card.path)}
                >
                  <div
                    className="fl-note-header"
                    title={t('focus.clickToCollapseOrEdit', 'Click to collapse or double-click to edit')}
                    onClick={(e) => callbacks.onToggleCardCollapse(e, card.path)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      callbacks.onEditNote(card.path);
                    }}
                  >
                    <div className="fl-note-header-left">
                      <div className="fl-note-title">{card.title}</div>
                      <div className="fl-note-date">{card.date}</div>
                      {card.plannerBlocks.length > 0 ? (
                        <div
                          className="fl-note-planner-blocks"
                          onClick={(e) => {
                            e.stopPropagation();
                            callbacks.onOpenNoteFromBloc(card.path);
                          }}
                        >
                          {card.plannerBlocks.map((ev, bIdx) => (
                            <span
                              key={`${card.path}-bloc-${bIdx}`}
                              className={`sl-card-planner-chip sl-card-planner-chip-${ev.type}`}
                              title={`${ev.date} ${ev.startTime}–${ev.endTime}`}
                            >
                              <CalendarIcon size={11} />{' '}
                              <span>
                                {`${ev.date} ${ev.startTime}${ev.isPrep ? ' (prep)' : ''}${
                                  ev.isSeries ? ' (part of series)' : ''
                                }`}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {card.tags.length > 0 ? (
                      <div
                        className="fl-note-tags-display fl-note-tags-area"
                        data-path={card.path}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {card.tags.map((tg, tIdx) => (
                          <TagChip
                            key={`${tg.kind}-${tg.label}-${tIdx}`}
                            className={
                              tg.kind === 'group'
                                ? 'fl-note-tag fl-nt-group'
                                : tg.kind === 'major'
                                  ? 'fl-note-tag fl-nt-major'
                                  : 'fl-note-tag'
                            }
                            bg={tg.kind === 'topic' ? tg.bg : undefined}
                            color={tg.kind === 'topic' ? tg.text : undefined}
                            label={tg.label}
                          />
                        ))}
                      </div>
                    ) : null}

                    <button
                      type="button"
                      className="fl-topbar-btn fl-note-open-btn"
                      title={t('focus.openInEditor', 'Open note in editor')}
                      onClick={(e) => {
                        e.stopPropagation();
                        callbacks.onEditNote(card.path);
                      }}
                    >
                      {t('editor.editNote', 'Edit')}
                    </button>
                    <span className={`fl-note-toggle-icon${card.isCollapsed ? ' collapsed' : ''}`} />
                  </div>

                  <div
                    className="fl-note-card-body"
                    style={card.isCollapsed ? { display: 'none' } : undefined}
                    title={t('focus.doubleClickToEdit', 'Double-click to edit')}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      callbacks.onEditNote(card.path);
                    }}
                  >
                    <div
                      className="fl-note-preview"
                      id={card.previewDomId}
                      data-path={card.path}
                      ref={(el) => registerFocusNotePreviewElement(card.path, el)}
                    >
                      <em style={{ color: '#aaa', fontSize: 'var(--font-size-small)' }}>
                        {t('focus.loading', 'Loading...')}
                      </em>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {state.sidePaneMode ? (
          <aside className="fl-sidepane">
            <div className="fl-sidepane-header">
              <TabBar<'notes' | 'tags'>
                className="fl-sidepane-tabs"
                tabClassName="fl-sidepane-tab"
                style={{}}
                ariaLabel={t('focus.sidePane', 'Side pane')}
                activeTab={state.sidePaneMode}
                onSelect={callbacks.onOpenSidePane}
                tabs={[
                  {
                    id: 'notes',
                    label: t('focus.notes', 'Notes'),
                    tooltip: t('focus.notes', 'Notes'),
                    icon: <FolderIcon size={13} />,
                    badge: <span className="fl-notes-toggle-count">{state.totalNotesCount}</span>,
                  },
                  {
                    id: 'tags',
                    label: t('focus.tagBank', 'Tag Bank'),
                    tooltip: t('focus.tagBank', 'Tag Bank'),
                    icon: <TagIcon size={13} />,
                  },
                ]}
              />
              <button
                type="button"
                className="fl-toolbar-btn fl-pane-close"
                aria-label={t('common.close', 'Close')}
                title={t('common.close', 'Close')}
                onClick={callbacks.onCloseSidePane}
              >
                <CloseIcon size={13} />
              </button>
            </div>

            <div className={`fl-sidepane-body mode-${state.sidePaneMode}`}>
              {state.sidePaneMode === 'notes' ? (
                <div className="fl-note-list-shell">
                  <div className="fl-note-list">
                    {state.notesTreeEnabled ? (
                      state.treeGroups.length === 0 ? (
                        <span style={{ color: '#aaa', fontSize: 'var(--font-size-small)', padding: '.3rem .4rem' }}>
                          {t('focus.noNotesInLane', 'No notes in this lane')}
                        </span>
                      ) : (
                        <div className="fl-tree-root">
                          {state.treeGroups.map((grp) => (
                            <div
                              key={grp.name}
                              className="fl-tree-node fl-tree-node-group"
                              data-type="group"
                              data-value={grp.name}
                            >
                              <div
                                className="fl-tree-header"
                                data-type="group"
                                data-value={grp.name}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  callbacks.onLabelContextMenu(e, 'group', grp.name);
                                }}
                              >
                                <button
                                  type="button"
                                  className="fl-tree-toggle"
                                  aria-expanded={grp.isOpen}
                                  title={t('focus.toggleSection', 'Toggle section')}
                                >
                                  ▸
                                </button>
                                <span
                                  className="fl-tree-label"
                                  draggable
                                  data-type="group"
                                  data-value={grp.name}
                                >
                                  {grp.name}
                                </span>
                                <button
                                  type="button"
                                  className="fl-tree-check"
                                  title={t('focus.toggleAllNotesNode', 'Toggle all notes in node')}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    callbacks.onToggleTreeNode('group', grp.name);
                                  }}
                                >
                                  ☑
                                </button>
                                <span className="fl-tree-count">{grp.notesCount}</span>
                              </div>

                              <div className={`fl-tree-children${grp.isOpen ? '' : ' collapsed'}`}>
                                {grp.majors.map((maj) => (
                                  <div
                                    key={`${grp.name}-${maj.name}`}
                                    className="fl-tree-node fl-tree-node-major"
                                    data-type="major"
                                    data-value={maj.name}
                                  >
                                    <div
                                      className="fl-tree-header"
                                      data-type="major"
                                      data-value={maj.name}
                                      onContextMenu={(e) => {
                                        e.preventDefault();
                                        callbacks.onLabelContextMenu(e, 'major', maj.name);
                                      }}
                                    >
                                      <button
                                        type="button"
                                        className="fl-tree-toggle"
                                        aria-expanded={maj.isOpen}
                                        title={t('focus.toggleSection', 'Toggle section')}
                                      >
                                        ▸
                                      </button>
                                      <span
                                        className="fl-tree-label"
                                        draggable
                                        data-type="major"
                                        data-value={maj.name}
                                      >
                                        {maj.name}
                                      </span>
                                      <button
                                        type="button"
                                        className="fl-tree-check"
                                        title={t(
                                          'focus.toggleAllNotesNode',
                                          'Toggle all notes in node',
                                        )}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          callbacks.onToggleTreeNode('major', maj.name);
                                        }}
                                      >
                                        ☑
                                      </button>
                                      <span className="fl-tree-count">{maj.notesCount}</span>
                                    </div>

                                    <div
                                      className={`fl-tree-children${maj.isOpen ? '' : ' collapsed'}`}
                                    >
                                      {maj.topics.map((top) => (
                                        <div
                                          key={`${grp.name}-${maj.name}-${top.name}`}
                                          className="fl-tree-node fl-tree-node-topic"
                                          data-type="topic"
                                          data-value={top.name}
                                        >
                                          <div
                                            className="fl-tree-header"
                                            data-type="topic"
                                            data-value={top.name}
                                            onContextMenu={(e) => {
                                              e.preventDefault();
                                              callbacks.onLabelContextMenu(e, 'topic', top.name);
                                            }}
                                          >
                                            <button
                                              type="button"
                                              className="fl-tree-toggle"
                                              aria-expanded={top.isOpen}
                                              title={t('focus.toggleSection', 'Toggle section')}
                                            >
                                              ▸
                                            </button>
                                            <span
                                              className="fl-tree-label"
                                              draggable
                                              data-type="topic"
                                              data-value={top.name}
                                            >
                                              {top.name}
                                            </span>
                                            <button
                                              type="button"
                                              className="fl-tree-check"
                                              title={t(
                                                'focus.toggleAllNotesNode',
                                                'Toggle all notes in node',
                                              )}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                callbacks.onToggleTreeNode('topic', top.name);
                                              }}
                                            >
                                              ☑
                                            </button>
                                            <span className="fl-tree-count">{top.notes.length}</span>
                                          </div>

                                          <div
                                            className={`fl-tree-children${top.isOpen ? '' : ' collapsed'}`}
                                          >
                                            {top.notes.map((n) => (
                                              <div
                                                key={n.path}
                                                className={`fl-tree-leaf${n.checked ? ' checked' : ''}`}
                                                data-path={n.path}
                                                onClick={() => callbacks.onToggleNoteSelection(n.path)}
                                                onContextMenu={(e) =>
                                                  callbacks.onCardContextMenu(e, n.path)
                                                }
                                              >
                                                <span className="fl-note-item-title">{n.title}</span>
                                                <span className="fl-note-item-date">{n.date}</span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : state.flatNotes.length === 0 ? (
                      <span style={{ color: '#aaa', fontSize: 'var(--font-size-small)', padding: '.3rem .4rem' }}>
                        {t('focus.noNotesInLane', 'No notes in this lane')}
                      </span>
                    ) : (
                      state.flatNotes.map((n) => (
                        <div
                          key={n.path}
                          className={`fl-note-item${n.checked ? ' checked' : ''}`}
                          title={t('focus.expandNotes', 'Toggle note visibility')}
                          onClick={() => callbacks.onToggleNoteSelection(n.path)}
                        >
                          <span className="fl-check">{n.checked ? '☑' : '☐'}</span>
                          <span className="fl-note-item-title">{n.title}</span>
                          <span className="fl-note-item-date">{n.date}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="fl-tagbank">
                  {hasTagBankTags ? (
                    <>
                      {renderTagBankSection(t('week.group', 'Group'), state.tagBank.groups, 'group')}
                      {renderTagBankSection(t('week.major', 'Major'), state.tagBank.majors, 'major')}
                      {renderTagBankSection(t('week.topic', 'Topic'), state.tagBank.topics, 'topic')}
                    </>
                  ) : (
                    <span style={{ color: '#aaa', fontSize: 'var(--font-size-small)' }}>
                      {t('board.noTagsYet', 'No tags yet')}
                    </span>
                  )}
                </div>
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
