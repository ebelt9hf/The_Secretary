import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    window.__secretaryPlannerContextMenuBridge = {
      open: openPlannerContextMenuStore,
      close: closePlannerContextMenuStore,
    };

    return () => {
      delete window.__secretaryPlannerContextMenuBridge;
    };
  }, []);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || !menu || typeof window === 'undefined') return;

    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft || 0;
    const viewportTop = viewport?.offsetTop || 0;
    const viewportWidth = Math.max(
      0,
      viewport?.width || window.innerWidth || document.documentElement.clientWidth || 0,
    );
    const viewportHeight = Math.max(
      0,
      viewport?.height || window.innerHeight || document.documentElement.clientHeight || 0,
    );
    const margin = 8;

    el.style.position = 'fixed';
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.visibility = 'hidden';
    el.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
    el.style.maxHeight = `calc(100vh - ${margin * 2}px)`;
    el.style.overflowY = 'auto';

    const rect = el.getBoundingClientRect();
    const availableRight = viewportLeft + viewportWidth - margin;
    const availableBottom = viewportTop + viewportHeight - margin;

    let left = menu.anchorX + viewportLeft;
    let top = menu.anchorY + viewportTop;

    if (left + rect.width > availableRight) {
      left = Math.max(viewportLeft + margin, availableRight - rect.width);
    }
    if (top + rect.height > availableBottom) {
      top = Math.max(viewportTop + margin, menu.anchorY + viewportTop - rect.height);
    }

    left = Math.min(
      Math.max(left, viewportLeft + margin),
      Math.max(viewportLeft + margin, availableRight - rect.width),
    );
    top = Math.min(
      Math.max(top, viewportTop + margin),
      Math.max(viewportTop + margin, availableBottom - rect.height),
    );

    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.visibility = 'visible';
    el.style.transformOrigin = top > menu.anchorY + viewportTop ? 'bottom left' : 'top left';
  }, [menu, revision]);

  useEffect(() => {
    if (!menu || typeof document === 'undefined') return undefined;

    const el = menuRef.current;
    const ctxButtons = el
      ? Array.from(el.querySelectorAll<HTMLButtonElement>('.planner-ctx-btn, .planner-ctx-pill-btn'))
      : [];
    let activeIndex = 0;

    if (menu.enableArrowNav && ctxButtons[0]) {
      ctxButtons[0].focus();
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closePlannerContextMenuStore();
        return;
      }
      if (!menu.enableArrowNav || ctxButtons.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const focusedIdx = ctxButtons.indexOf(document.activeElement as HTMLButtonElement);
        activeIndex = focusedIdx >= 0 ? (focusedIdx + 1) % ctxButtons.length : (activeIndex + 1) % ctxButtons.length;
        ctxButtons[activeIndex]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const focusedIdx = ctxButtons.indexOf(document.activeElement as HTMLButtonElement);
        activeIndex =
          focusedIdx >= 0
            ? (focusedIdx - 1 + ctxButtons.length) % ctxButtons.length
            : (activeIndex - 1 + ctxButtons.length) % ctxButtons.length;
        ctxButtons[activeIndex]?.focus();
      }
    };

    const handleOutsideClick = (event: MouseEvent): void => {
      if (menuRef.current && event.target instanceof Node && !menuRef.current.contains(event.target)) {
        closePlannerContextMenuStore();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const clickTimer = window.setTimeout(() => {
      document.addEventListener('click', handleOutsideClick);
    }, 0);

    return () => {
      window.clearTimeout(clickTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('click', handleOutsideClick);
    };
  }, [menu, revision]);

  if (!menu || typeof document === 'undefined' || !document.body) {
    return null;
  }

  const renderItem = (item: PlannerContextMenuItem): React.ReactNode => {
    if (item.kind === 'separator') {
      return (
        <div
          key={item.id}
          role="separator"
          style={{
            height: '1px',
            background: 'var(--card-border)',
            margin: '2px 6px',
          }}
        />
      );
    }

    if (item.kind === 'duration-row') {
      return (
        <React.Fragment key={item.id}>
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
                    closePlannerContextMenuStore();
                  }}
                >
                  {mins}m
                </button>
              );
            })}
          </div>
        </React.Fragment>
      );
    }

    const extraCls =
      item.variant === 'danger'
        ? ' danger'
        : item.variant === 'video'
          ? ' planner-ctx-video-btn'
          : '';
    const iconEl = renderContextMenuIcon(item.icon);

    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        className={`planner-ctx-btn${extraCls}`}
        title={item.tooltip}
        onClick={async (event) => {
          event.stopPropagation();
          try {
            await item.onSelect();
          } catch (err) {
            console.warn(err);
          }
          closePlannerContextMenuStore();
        }}
      >
        {iconEl}
        <span className="planner-ctx-text">{item.label}</span>
        {item.shortcut ? <span className="planner-ctx-shortcut">{item.shortcut}</span> : null}
      </button>
    );
  };

  return createPortal(
    <div
      ref={menuRef}
      className="planner-ctx-menu"
      role="menu"
      data-react-planner-context-menu="true"
    >
      {menu.items.map(renderItem)}
    </div>,
    document.body,
  );
}
