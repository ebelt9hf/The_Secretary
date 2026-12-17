import React, { useLayoutEffect, useMemo } from 'react';
import { useI18n } from '../bridge/useI18n';
import type {
  PlannerContextMenuIcon,
  PlannerContextMenuItem,
} from '../types/secretary';
import {
  closePlannerContextMenuStore,
  openPlannerContextMenuStore,
  usePlannerContextMenuState,
} from '../store/plannerContextMenuStore';
import { ContextMenu, type ContextMenuItem } from './ui/ContextMenu';
import {
  ChecklistIcon,
  ClockIcon,
  CopyIcon,
  DocIcon,
  EditIcon,
  MonitorIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  SparklesIcon,
  TrashIcon,
} from './ui/Icons';

function VideoCameraIcon(): React.ReactElement {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="23 7 16 12 23 17 23 7" />
      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    </svg>
  );
}

function PhoneCallIcon(): React.ReactElement {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function SunOffIcon(): React.ReactElement {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2v2" />
      <path d="M12 12v8" />
      <path d="M22 12a10 10 0 0 0-20 0Z" />
      <path d="M12 20h4" />
    </svg>
  );
}

function renderContextMenuIcon(icon?: PlannerContextMenuIcon): React.ReactElement | null {
  switch (icon) {
    case 'video':
      return <VideoCameraIcon />;
    case 'note':
      return <DocIcon size={14} />;
    case 'sparkle':
      return <SparklesIcon size={14} />;
    case 'todo':
      return <ChecklistIcon size={14} />;
    case 'clock':
      return <ClockIcon size={14} />;
    case 'trash':
      return <TrashIcon size={14} />;
    case 'plus':
      return <PlusIcon size={14} />;
    case 'copy':
      return <CopyIcon size={14} />;
    case 'repeat':
      return <RefreshIcon size={14} />;
    case 'edit':
      return <EditIcon size={14} />;
    case 'call':
      return <PhoneCallIcon />;
    case 'work':
      return <MonitorIcon size={14} />;
    case 'ooo':
      return <SunOffIcon />;
    case 'custom':
      return <SettingsIcon size={14} />;
    case 'none':
    default:
      return null;
  }
}

/**
 * Portal-rendered right-click context menu for Planner events and empty slots.
 * Registers `window.__secretaryPlannerContextMenuBridge` for `js/app-planner.js`.
 */
export function PlannerContextMenu(): React.ReactElement | null {
  const { menu, revision } = usePlannerContextMenuState();
  const { t } = useI18n();

  useLayoutEffect(() => {
    window.__secretaryPlannerContextMenuBridge = {
      open: openPlannerContextMenuStore,
      close: closePlannerContextMenuStore,
    };

    return () => {
      delete window.__secretaryPlannerContextMenuBridge;
    };
  }, []);

  const contextItems = useMemo<ContextMenuItem[]>(() => {
    if (!menu) return [];
    return menu.items.map((item: PlannerContextMenuItem): ContextMenuItem => {
      if (item.kind === 'separator') {
        return {
          kind: 'separator',
          id: item.id,
          style: {
            height: '1px',
            background: 'var(--card-border)',
            margin: '2px 6px',
          },
        };
      }
      if (item.kind === 'duration-row') {
        return {
          kind: 'custom',
          id: item.id,
          render: (close) => (
            <>
              <div className="planner-ctx-group-title">{item.title}</div>
              <div className="planner-ctx-pill-row">
                {item.durations.map((mins) => {
                  const tooltip = item.tooltipTemplate
                    ? item.tooltipTemplate.replace('{minutes}', String(mins))
                    : t(
                        'planner.setDurationMinutesTooltip',
                        'Set block duration to {minutes} minutes',
                        { minutes: mins },
                      );
                  return (
                    <button
                      key={`${item.id}-${mins}`}
                      type="button"
                      className="planner-ctx-pill-btn"
                      title={tooltip}
                      onClick={(event) => {
                        event.stopPropagation();
                        try {
                          item.onSelectDuration(mins);
                        } catch (err) {
                          console.warn(err);
                        }
                        close();
                      }}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            </>
          ),
        };
      }
      return {
        kind: 'action',
        id: item.id,
        label: <span className="planner-ctx-text">{item.label}</span>,
        tooltip: item.tooltip,
        icon: renderContextMenuIcon(item.icon),
        shortcut: item.shortcut,
        variant: item.variant === 'danger' ? 'danger' : 'default',
        className: item.variant === 'video' ? 'planner-ctx-video-btn' : undefined,
        onSelect: item.onSelect,
      };
    });
  }, [menu, t]);

  if (!menu) {
    return null;
  }

  return (
    <ContextMenu
      isOpen={Boolean(menu)}
      onClose={closePlannerContextMenuStore}
      anchorX={menu.anchorX}
      anchorY={menu.anchorY}
      positioning="fixed"
      portal
      flipY
      margin={8}
      className="planner-ctx-menu"
      itemClassName="planner-ctx-btn"
      shortcutClassName="planner-ctx-shortcut"
      enableArrowNav={Boolean(menu.enableArrowNav)}
      autoFocusFirst={Boolean(menu.enableArrowNav)}
      focusableSelector=".planner-ctx-btn, .planner-ctx-pill-btn"
      revision={revision}
      dataAttrs={{ 'data-react-planner-context-menu': 'true' }}
      items={contextItems}
    />
  );
}
