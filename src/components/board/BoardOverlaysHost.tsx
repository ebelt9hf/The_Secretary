import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type {
  BoardContextMenuIcon,
  BoardContextMenuState,
  BreadcrumbDropdownIcon,
  BreadcrumbDropdownState,
  LabelManagerState,
} from '../../types/secretary';
import {
  closeBoardContextMenuStore,
  closeBreadcrumbDropdownStore,
  getOpenBreadcrumbLevelSnapshot,
  openBoardContextMenuStore,
  openBreadcrumbDropdownStore,
  syncLabelManagerStore,
  useBoardOverlaysState,
} from '../../store/boardOverlaysStore';
import {
  CalendarIcon,
  CopyIcon,
  DocIcon,
  EditIcon,
  ExternalLinkIcon,
  FolderIcon,
  MapPinIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
} from '../ui/Icons';

function clearBreadcrumbTriggerAttrs(): void {
  document.querySelectorAll('[data-dropdown-open="true"]').forEach((el) => {
    el.removeAttribute('data-dropdown-open');
  });
}

function syncLabelManagerWithFlush(state: LabelManagerState | null): void {
  try {
    flushSync(() => {
      syncLabelManagerStore(state);
    });
  } catch {
    syncLabelManagerStore(state);
  }
}

function renderContextIcon(icon: BoardContextMenuIcon): React.ReactElement {
  switch (icon) {
    case 'edit':
      return <EditIcon size={13} />;
    case 'doc':
      return <DocIcon size={13} />;
    case 'newWindow':
      return <ExternalLinkIcon size={13} />;
    case 'plus':
      return <PlusIcon size={13} />;
    case 'copy':
      return <CopyIcon size={13} />;
    case 'trash':
      return <TrashIcon size={13} />;
  }
}

function renderBreadcrumbIcon(icon: BreadcrumbDropdownIcon): React.ReactElement {
  switch (icon) {
    case 'folder':
      return <FolderIcon size={13} />;
    case 'tag':
      return <TagIcon size={13} />;
    case 'calendar':
      return <CalendarIcon size={13} />;
    case 'pin':
      return <MapPinIcon size={13} />;
    case 'hash':
      return (
        <span style={{ fontWeight: 700, width: '13px', textAlign: 'center' }} aria-hidden="true">
          #
        </span>
      );
  }
}

function BoardContextMenuPopup({
  menu,
}: {
  menu: BoardContextMenuState;
}): React.ReactElement {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: menu.pageX, top: menu.pageY });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) {
      setCoords({ left: menu.pageX, top: menu.pageY });
      return;
    }
    const rect = el.getBoundingClientRect();
    const clampedX = Math.max(
      12,
      Math.min(menu.pageX, window.innerWidth + window.scrollX - rect.width - 12),
    );
    const clampedY = Math.max(
      12,
      Math.min(menu.pageY, window.innerHeight + window.scrollY - rect.height - 12),
    );
    setCoords({ left: clampedX, top: clampedY });
  }, [menu]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeBoardContextMenuStore();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    let clickCloser: ((ev: MouseEvent) => void) | null = null;
    const timer = window.setTimeout(() => {
      clickCloser = (ev: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
          closeBoardContextMenuStore();
        }
      };
      document.addEventListener('click', clickCloser);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (clickCloser) document.removeEventListener('click', clickCloser);
    };
  }, [menu]);

  return (
    <div
      ref={menuRef}
      id={menu.id}
      className={menu.className}
      data-react-board-context-menu="true"
      style={{
        position: 'absolute',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: menu.zIndex ?? 4000,
      }}
    >
      {menu.items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="ctx-btn"
          title={item.title}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            color: item.danger ? 'var(--color-danger, #ef4444)' : undefined,
          }}
          onClick={async (ev) => {
            ev.stopPropagation();
            try {
              await item.onClick();
            } catch (err) {
              console.warn(err);
            }
            closeBoardContextMenuStore();
          }}
        >
          {renderContextIcon(item.icon)}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

function BreadcrumbDropdownPopover({
  dropdown,
}: {
  dropdown: BreadcrumbDropdownState;
}): React.ReactElement {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const closeAll = () => {
      clearBreadcrumbTriggerAttrs();
      closeBreadcrumbDropdownStore();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAll();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    let clickHandler: ((e: MouseEvent) => void) | null = null;
    const timer = window.setTimeout(() => {
      clickHandler = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (popoverRef.current && popoverRef.current.contains(target)) return;
        if (target?.closest('[data-dropdown-open="true"]')) return;
        closeAll();
      };
      window.addEventListener('click', clickHandler);
    }, 5);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (clickHandler) window.removeEventListener('click', clickHandler);
    };
  }, [dropdown]);

  return (
    <div
      ref={popoverRef}
      id="breadcrumb-dropdown-popover"
      className="breadcrumb-dropdown-popover"
      data-react-breadcrumb-dropdown="true"
      style={{
        position: 'fixed',
        top: `${Math.round(dropdown.top)}px`,
        left: `${Math.round(dropdown.left)}px`,
        zIndex: 9999,
        minWidth: '180px',
        maxWidth: '260px',
        maxHeight: '280px',
        overflowY: 'auto',
        background: 'var(--card-bg)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-md, 8px)',
        boxShadow: 'var(--shadow-lg, 0 10px 25px rgba(0,0,0,0.2))',
        padding: '6px',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
      }}
    >
      {dropdown.options.map((opt) => (
        <button
          key={`${opt.value}-${opt.label}`}
          type="button"
          className="breadcrumb-dropdown-item"
          title={opt.label}
          style={{
            padding: '6px 10px',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: 'var(--text)',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'background 0.15s ease',
            background: 'transparent',
            border: 'none',
            width: '100%',
            textAlign: 'left',
            fontFamily: 'inherit',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--card-bg-alt)';
            e.currentTarget.style.color = 'var(--accent)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = 'var(--text)';
          }}
          onClick={() => {
            clearBreadcrumbTriggerAttrs();
            closeBreadcrumbDropdownStore();
            dropdown.onSelect(dropdown.levelType, opt.value);
          }}
        >
          {renderBreadcrumbIcon(opt.icon)}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Global host for Notes Board overlays (card context menu, nav label context menu,
 * breadcrumb filter dropdown) and bridge registration for Label Manager state.
 */
export function BoardOverlaysHost(): React.ReactElement {
  const { contextMenu, breadcrumbDropdown } = useBoardOverlaysState();

  useLayoutEffect(() => {
    window.__secretaryBoardOverlaysBridge = {
      openContextMenu: openBoardContextMenuStore,
      closeContextMenu: closeBoardContextMenuStore,
      openBreadcrumbDropdown: openBreadcrumbDropdownStore,
      closeBreadcrumbDropdown: () => {
        clearBreadcrumbTriggerAttrs();
        closeBreadcrumbDropdownStore();
      },
      getOpenBreadcrumbLevel: getOpenBreadcrumbLevelSnapshot,
      syncLabelManager: syncLabelManagerWithFlush,
    };

    return () => {
      delete window.__secretaryBoardOverlaysBridge;
    };
  }, []);

  return (
    <>
      {contextMenu ? <BoardContextMenuPopup menu={contextMenu} /> : null}
      {breadcrumbDropdown ? <BreadcrumbDropdownPopover dropdown={breadcrumbDropdown} /> : null}
    </>
  );
}
