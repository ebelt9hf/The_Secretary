import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  CollabOrgNodeCardData,
  CollabOrgTreeNode,
  CollabOrgViewState,
} from '../../types/secretary';
import {
  CrownIcon,
  HelpCircleIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  UsersIcon,
} from '../ui/Icons';

export interface CollabOrgViewProps {
  state: CollabOrgViewState;
}

function OrgNodeCard({
  card,
  normalizedQuery,
  hasDirects,
  isCollapsed,
  meTabLabel,
  onToggleCollapse,
  onOpenTeamSettings,
  onOpenCollaborator,
  onContextMenu,
  t,
}: {
  card: CollabOrgNodeCardData;
  normalizedQuery: string;
  hasDirects?: boolean;
  isCollapsed?: boolean;
  meTabLabel: string;
  onToggleCollapse?: (nodeId: string) => void;
  onOpenTeamSettings: (teamId: string) => void;
  onOpenCollaborator: (modalName: string) => void;
  onContextMenu: (e: React.MouseEvent, label: string) => void;
  t: (key: string, fallback?: string, params?: Record<string, string | number>) => string;
}): React.ReactElement {
  if (card.isVirtualManager) {
    const teamId = card.virtualTeamId || '';
    const teamName = card.virtualTeamName || '';
    return (
      <div
        className="org-node org-node-virtual-manager"
        title={t('team.openTeamSettingsTooltip', `Open team settings for ${teamName}`, {
          teamName,
        })}
        onClick={() => onOpenTeamSettings(teamId)}
        style={{
          border: '2px dashed var(--card-border)',
          cursor: 'pointer',
          minWidth: '180px',
          padding: '10px',
          borderRadius: 'var(--radius-md)',
          background: 'var(--card-bg-alt)',
          position: 'relative',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          boxSizing: 'border-box',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
        }}
      >
        <div
          className="org-node-avatar"
          style={{
            background: 'var(--card-border)',
            color: 'var(--text-muted)',
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            marginBottom: '6px',
          }}
        >
          <CrownIcon size={15} />
        </div>
        <div
          className="org-node-name"
          style={{ fontWeight: 700, fontSize: 'var(--font-size-ui)', color: 'var(--text)' }}
        >
          {t('team.virtualManagerTitle', `Manager (${teamName})`, { teamName })}
        </div>
        <div
          className="org-node-title"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--accent-text)',
            fontWeight: 'bold',
            marginTop: '2px',
          }}
        >
          {t('team.notDefined', 'Not set')}
        </div>

        {hasDirects && onToggleCollapse ? (
          <button
            type="button"
            className="org-node-expand-btn"
            title={isCollapsed ? t('common.expand', 'Expand') : t('common.collapse', 'Collapse')}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(card.id);
            }}
            style={{
              position: 'absolute',
              bottom: '-12px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              border: '1px solid var(--card-border)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 'var(--font-size-small)',
              fontWeight: 'bold',
              cursor: 'pointer',
              lineHeight: 1,
              padding: 0,
              zIndex: 10,
            }}
          >
            {isCollapsed ? '+' : '−'}
          </button>
        ) : null}
      </div>
    );
  }

  const isMatch =
    Boolean(normalizedQuery) &&
    (card.label.toLowerCase().includes(normalizedQuery) ||
      card.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery)));

  const nodeClasses = [
    'org-node',
    card.isMe ? 'org-node-me' : '',
    isMatch ? 'org-node-match' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={nodeClasses}
      data-colleague-id={card.id}
      data-colleague-label={card.label}
      data-tags={card.tags.join(',')}
      title={t('team.openCollaboratorDetailsTooltip', `Open details for ${card.label}`, {
        name: card.label,
      })}
      onClick={() => onOpenCollaborator(card.isMe ? 'me' : card.label)}
      onContextMenu={(e) => {
        if (card.isMe) return;
        e.preventDefault();
        onContextMenu(e, card.label);
      }}
      style={{
        border: '1px solid var(--card-border)',
        borderColor: isMatch ? 'var(--accent)' : 'var(--card-border)',
        transform: isMatch ? 'scale(1.05)' : 'none',
        cursor: 'pointer',
        minWidth: '180px',
        padding: '10px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--card-bg)',
        position: 'relative',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        boxSizing: 'border-box',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
    >
      <div
        className="org-node-avatar"
        style={{
          background: card.avatarBg,
          color: card.avatarText,
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          marginBottom: '6px',
        }}
      >
        {card.label.slice(0, 2).toUpperCase()}
      </div>

      <div
        className="org-node-name"
        style={{ fontWeight: 700, fontSize: 'var(--font-size-ui)', color: 'var(--text)' }}
      >
        {card.label}
        {card.isMe ? ` (${meTabLabel})` : ''}
      </div>

      {card.badgeKind === 'topBoss' ? (
        <div
          className="org-node-title org-node-top-boss"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--accent, #3b82f6)',
            fontWeight: 800,
            marginTop: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <CrownIcon size={12} />
          <span>{t('team.topBossBadge', 'Top Leader')}</span>
        </div>
      ) : card.badgeKind === 'manager' ? (
        <div
          className="org-node-title"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--accent-text)',
            fontWeight: 'bold',
            marginTop: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <StarIcon size={12} />
          <span>{t('team.managerBadge', 'Manager')}</span>
        </div>
      ) : card.badgeKind === 'director' ? (
        <div
          className="org-node-title"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--accent-text)',
            fontWeight: 'bold',
            marginTop: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <StarIcon size={12} />
          <span>
            {t('team.directorBadge', `Director (${card.directorLevel || 2}x)`, {
              level: card.directorLevel || 2,
            })}
          </span>
        </div>
      ) : card.badgeKind === 'otherManager' ? (
        <div
          className="org-node-title"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
            fontWeight: 600,
            marginTop: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <StarIcon size={12} />
          <span>{t('team.managerBadge', 'Manager')}</span>
        </div>
      ) : null}

      {card.displayTeamName ? (
        <div
          className="org-node-team"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            marginTop: '4px',
          }}
        >
          {card.displayTeamName}
        </div>
      ) : null}

      {card.secondManagerLabel ? (
        <div
          className="org-node-second-manager"
          style={{
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
            borderTop: '1px dashed var(--card-border)',
            marginTop: '6px',
            paddingTop: '4px',
          }}
        >
          {t('team.secondManagerLabel', 'Second manager')}: {card.secondManagerLabel}
        </div>
      ) : null}

      {hasDirects && onToggleCollapse ? (
        <button
          type="button"
          className="org-node-expand-btn"
          title={isCollapsed ? t('common.expand', 'Expand') : t('common.collapse', 'Collapse')}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(card.id);
          }}
          style={{
            position: 'absolute',
            bottom: '-12px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            border: '1px solid var(--card-border)',
            background: 'var(--card-bg)',
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'var(--font-size-small)',
            fontWeight: 'bold',
            cursor: 'pointer',
            lineHeight: 1,
            padding: 0,
            zIndex: 10,
          }}
        >
          {isCollapsed ? '+' : '−'}
        </button>
      ) : null}
    </div>
  );
}

function OrgTreeBranchContent({
  node,
  normalizedQuery,
  meTabLabel,
  onToggleCollapse,
  onOpenTeamSettings,
  onOpenCollaborator,
  onContextMenu,
  t,
}: {
  node: CollabOrgTreeNode;
  normalizedQuery: string;
  meTabLabel: string;
  onToggleCollapse: (nodeId: string) => void;
  onOpenTeamSettings: (teamId: string) => void;
  onOpenCollaborator: (modalName: string) => void;
  onContextMenu: (e: React.MouseEvent, label: string) => void;
  t: (key: string, fallback?: string, params?: Record<string, string | number>) => string;
}): React.ReactElement {
  const cols = Math.min(5, Math.max(1, node.children.length));

  const innerContent = (
    <>
      <div
        className="org-node-wrapper"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
        }}
      >
        <OrgNodeCard
          card={node.card}
          normalizedQuery={normalizedQuery}
          hasDirects={node.hasDirects}
          isCollapsed={node.isCollapsed}
          meTabLabel={meTabLabel}
          onToggleCollapse={onToggleCollapse}
          onOpenTeamSettings={onOpenTeamSettings}
          onOpenCollaborator={onOpenCollaborator}
          onContextMenu={onContextMenu}
          t={t}
        />
      </div>

      {!node.isCollapsed && node.children.length > 0 ? (
        <div
          className="org-children"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, auto)`,
            gap: '40px',
            marginTop: '20px',
            position: 'relative',
            justifyContent: 'center',
            alignItems: 'start',
          }}
        >
          {node.children.map((child) => (
            <div
              key={child.nodeId}
              className="org-node-wrapper"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                position: 'relative',
              }}
            >
              <OrgTreeBranchContent
                node={child}
                normalizedQuery={normalizedQuery}
                meTabLabel={meTabLabel}
                onToggleCollapse={onToggleCollapse}
                onOpenTeamSettings={onOpenTeamSettings}
                onOpenCollaborator={onOpenCollaborator}
                onContextMenu={onContextMenu}
                t={t}
              />
            </div>
          ))}
        </div>
      ) : null}
    </>
  );

  if (node.managedTeam) {
    const team = node.managedTeam;
    const leaderSuffix = team.leaderLabel
      ? ` (${t('team.leaderLabel', 'Leader')}: ${team.leaderLabel})`
      : '';
    return (
      <div
        className="org-team-box"
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (!target) return;
          if (
            target === e.currentTarget ||
            (target.closest('.org-team-box') === e.currentTarget &&
              !target.closest('.org-node') &&
              !target.closest('button'))
          ) {
            onOpenTeamSettings(team.id);
          }
        }}
        style={{
          border: '2px dashed var(--card-border)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          background: 'var(--card-bg-alt)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px',
          position: 'relative',
          margin: '15px',
          transition: 'border-color 0.2s',
        }}
      >
        <div
          className="org-team-box-label"
          title={`${team.displayName}${leaderSuffix}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenTeamSettings(team.id);
          }}
          style={{
            position: 'absolute',
            top: '-10px',
            left: '20px',
            background: 'var(--bg)',
            padding: '2px 8px',
            fontSize: 'var(--font-size-caption)',
            fontWeight: 'bold',
            color: 'var(--text-muted)',
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-xs)',
            cursor: 'pointer',
            userSelect: 'none',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <UsersIcon size={12} />
            <span>{team.displayName}</span>
          </span>
          {team.leaderLabel ? (
            <span
              style={{
                fontSize: 'var(--font-size-micro)',
                fontWeight: 'normal',
                opacity: 0.85,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              <span>·</span>
              <CrownIcon size={11} />
              <span>{team.leaderLabel}</span>
            </span>
          ) : null}
        </div>
        {innerContent}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {innerContent}
    </div>
  );
}

/**
 * React implementation of the interactive Organization Chart view
 * inside TeamPanel (#collab-team-layout-host).
 */
export function CollabOrgView({ state }: CollabOrgViewProps): React.ReactElement {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState(state.searchQuery);
  const [zoomLevel, setZoomLevel] = useState(state.zoomLevel);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentWrapperRef = useRef<HTMLDivElement | null>(null);
  const isRestoringScrollRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const zoomRef = useRef(state.zoomLevel);

  useEffect(() => {
    setSearchQuery(state.searchQuery);
  }, [state.searchQuery]);

  useEffect(() => {
    setZoomLevel(state.zoomLevel);
    zoomRef.current = state.zoomLevel;
  }, [state.zoomLevel]);

  const centerOnMeNode = useCallback(() => {
    const vp = viewportRef.current;
    const wrapper = contentWrapperRef.current;
    if (!vp || !wrapper) return;
    const meNode = vp.querySelector('.org-node-me') as HTMLElement | null;
    if (!meNode) return;

    const vpRect = vp.getBoundingClientRect();
    const nodeRect = meNode.getBoundingClientRect();
    const wrapperRect = wrapper.getBoundingClientRect();
    const nodeWrapperLeft = nodeRect.left - wrapperRect.left;
    const nodeWrapperTop = nodeRect.top - wrapperRect.top;
    const scaledX = nodeWrapperLeft * zoomRef.current;
    const scaledY = nodeWrapperTop * zoomRef.current;

    if (typeof vp.scrollTo === 'function') {
      vp.scrollTo({
        left: scaledX - vpRect.width / 2 + nodeRect.width / 2,
        top: scaledY - vpRect.height / 2 + nodeRect.height / 2,
        behavior: 'smooth',
      });
    }
  }, []);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    if (state.hasStoredScrollPosition) {
      isRestoringScrollRef.current = true;
      vp.scrollLeft = state.scrollLeft;
      vp.scrollTop = state.scrollTop;
      const timer = window.setTimeout(() => {
        vp.scrollLeft = state.scrollLeft;
        vp.scrollTop = state.scrollTop;
        isRestoringScrollRef.current = false;
      }, 150);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      centerOnMeNode();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [state, centerOnMeNode]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const meTabLabel = t('team.meTab', 'Me');

  const updateZoom = (nextZoom: number) => {
    zoomRef.current = nextZoom;
    setZoomLevel(nextZoom);
    state.onZoomChange(nextZoom);
  };

  return (
    <div
      className="collab-org-view"
      data-react-collab-org="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Top Bar */}
      <div
        className="org-topbar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 16px',
          borderBottom: '1px solid var(--card-border)',
          background: 'var(--card-bg-alt)',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flex: 1,
            maxWidth: '400px',
            position: 'relative',
          }}
        >
          <SearchIcon
            size={14}
            style={{
              position: 'absolute',
              left: '10px',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            id="org-search-input"
            name="org-search-input"
            type="search"
            className="topbar-search"
            value={searchQuery}
            placeholder={t('team.searchPlaceholder', 'Search colleague or tag...')}
            title={t(
              'team.orgSearchTooltip',
              'Filter organization chart by colleague name or tag',
            )}
            onChange={(e) => {
              const raw = e.target.value;
              setSearchQuery(raw);
              state.onSearchChange(raw.trim().toLowerCase());
            }}
            style={{
              width: '100%',
              padding: '6px 12px 6px 30px',
              fontSize: 'var(--font-size-ui)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-xs)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            title={t('team.zoomInTooltip', 'Zoom in on organization chart')}
            onClick={() => updateZoom(Math.min(1.5, zoomLevel + 0.1))}
          >
            {t('team.zoomIn', 'Zoom +')}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            title={t('team.zoomOutTooltip', 'Zoom out on organization chart')}
            onClick={() => updateZoom(Math.max(0.4, zoomLevel - 0.1))}
          >
            {t('team.zoomOut', 'Zoom -')}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            title={t('team.zoomOutTrees', 'Zoom out to see all trees')}
            onClick={() => updateZoom(0.5)}
          >
            {t('team.fitAll', 'Fit All')}
          </button>

          <button
            type="button"
            className="btn"
            title={t('team.centerMyTeamTooltip', `Center view on ${state.cleanMeName}`, {
              name: state.cleanMeName,
            })}
            onClick={() => {
              updateZoom(1.0);
              window.setTimeout(() => centerOnMeNode(), 100);
            }}
          >
            {t('team.centerMyTeam', 'My Team')}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            title={t('team.addColleagueTooltip', 'Create a new colleague entry')}
            onClick={() => {
              void state.onAddColleague();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <PlusIcon size={14} />
            <span>{t('team.addColleague', 'Add Colleague')}</span>
          </button>
        </div>
      </div>

      {/* Pan Viewport */}
      <div
        ref={viewportRef}
        className="org-pan-viewport"
        style={{
          flex: 1,
          width: '100%',
          overflow: 'auto',
          position: 'relative',
          cursor: 'grab',
          background: 'var(--bg)',
          userSelect: 'none',
        }}
        onScroll={() => {
          const vp = viewportRef.current;
          if (!vp || isRestoringScrollRef.current) return;
          state.onScrollChange(vp.scrollLeft, vp.scrollTop);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return; // scrolls by itself
          const target = e.target as HTMLElement | null;
          if (target?.closest('.org-node') || target?.closest('button') || target?.closest('input')) {
            return;
          }
          const vp = viewportRef.current;
          if (!vp) return;
          isDraggingRef.current = true;
          vp.style.cursor = 'grabbing';
          dragStartRef.current = {
            startX: e.pageX - vp.offsetLeft,
            startY: e.pageY - vp.offsetTop,
            scrollLeft: vp.scrollLeft,
            scrollTop: vp.scrollTop,
          };
        }}
        onPointerLeave={() => {
          isDraggingRef.current = false;
          if (viewportRef.current) viewportRef.current.style.cursor = 'grab';
        }}
        onPointerUp={() => {
          isDraggingRef.current = false;
          if (viewportRef.current) viewportRef.current.style.cursor = 'grab';
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          const vp = viewportRef.current;
          if (!vp) return;
          e.preventDefault();
          const x = e.pageX - vp.offsetLeft;
          const y = e.pageY - vp.offsetTop;
          const walkX = (x - dragStartRef.current.startX) * 1.5;
          const walkY = (y - dragStartRef.current.startY) * 1.5;
          vp.scrollLeft = dragStartRef.current.scrollLeft - walkX;
          vp.scrollTop = dragStartRef.current.scrollTop - walkY;
        }}
      >
        <div
          ref={contentWrapperRef}
          className="org-zoom-content"
          style={{
            transformOrigin: '0 0',
            transform: `scale(${zoomLevel})`,
            display: 'inline-block',
            padding: '40px',
            minWidth: '100%',
            minHeight: '100%',
            boxSizing: 'border-box',
            transition: 'transform 0.15s ease-out',
          }}
        >
          <div
            className="org-trees-wrapper"
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: '80px',
              justifyContent: 'center',
            }}
          >
            {state.roots.map((rootNode) => (
              <div
                key={rootNode.nodeId}
                className="org-tree"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                }}
              >
                <OrgTreeBranchContent
                  node={rootNode}
                  normalizedQuery={normalizedQuery}
                  meTabLabel={meTabLabel}
                  onToggleCollapse={state.onToggleCollapse}
                  onOpenTeamSettings={state.onOpenTeamSettings}
                  onOpenCollaborator={state.onOpenCollaborator}
                  onContextMenu={state.onContextMenu}
                  t={t}
                />
              </div>
            ))}

            {state.unassigned ? (
              <div
                className="org-tree org-tree-unassigned"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                }}
              >
                <div
                  className="org-node-wrapper"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    position: 'relative',
                  }}
                >
                  <div
                    className="org-node org-node-virtual"
                    style={{
                      border: '2px dashed var(--card-border)',
                      cursor: 'pointer',
                      minWidth: '180px',
                      padding: '10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--card-bg-alt)',
                      position: 'relative',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      className="org-node-avatar"
                      style={{
                        background: 'var(--card-border)',
                        color: 'var(--text-muted)',
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        marginBottom: '6px',
                      }}
                    >
                      <HelpCircleIcon size={16} />
                    </div>
                    <div
                      className="org-node-name"
                      style={{ fontWeight: 700, fontSize: 'var(--font-size-ui)', color: 'var(--text)' }}
                    >
                      {t('team.otherColleagues', 'Other colleagues')}
                    </div>
                    <div
                      className="org-node-title"
                      style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', marginTop: '2px' }}
                    >
                      {state.unassigned.count === 1
                        ? t('team.colleagueCountSingle', '1 colleague')
                        : t('team.colleagueCount', `${state.unassigned.count} colleagues`, {
                            count: state.unassigned.count,
                          })}
                    </div>

                    <button
                      type="button"
                      className="org-node-expand-btn"
                      title={t(
                        'team.unassignedExpandTooltip',
                        'Toggle unassigned colleagues visibility',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        state.onToggleCollapse('__unassigned__');
                      }}
                      style={{
                        position: 'absolute',
                        bottom: '-12px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        border: '1px solid var(--card-border)',
                        background: 'var(--card-bg)',
                        color: 'var(--text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 'var(--font-size-small)',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        lineHeight: 1,
                        padding: 0,
                        zIndex: 10,
                      }}
                    >
                      {state.unassigned.isCollapsed ? '+' : '−'}
                    </button>
                  </div>

                  {!state.unassigned.isCollapsed ? (
                    <div
                      className="org-children"
                      style={{
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: '40px',
                        marginTop: '30px',
                        position: 'relative',
                      }}
                    >
                      {state.unassigned.colleagues.map((colleague) => (
                        <div
                          key={colleague.id}
                          className="org-node-wrapper"
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            position: 'relative',
                          }}
                        >
                          <div
                            className="org-node-line-down"
                            style={{
                              position: 'absolute',
                              top: '-30px',
                              left: '50%',
                              width: '2px',
                              height: '30px',
                              background: 'var(--card-border)',
                            }}
                          />
                          <OrgNodeCard
                            card={colleague}
                            normalizedQuery={normalizedQuery}
                            meTabLabel={meTabLabel}
                            onOpenTeamSettings={state.onOpenTeamSettings}
                            onOpenCollaborator={state.onOpenCollaborator}
                            onContextMenu={state.onContextMenu}
                            t={t}
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
