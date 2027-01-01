import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { DialogWindowContext } from '../../hooks/useDialogWindow';
import { createPortal } from 'react-dom';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import { CheckIcon } from './Icons';

export type ContextMenuItem =
  | {
      kind?: 'action';
      id: string;
      label: React.ReactNode;
      tooltip?: string;
      icon?: React.ReactNode;
      shortcut?: string;
      variant?: 'default' | 'danger' | 'custom';
      className?: string;
      style?: React.CSSProperties;
      checked?: boolean;
      closeBeforeSelect?: boolean;
      onSelect: () => void | Promise<void>;
    }
  | {
      kind: 'separator';
      id: string;
      style?: React.CSSProperties;
    }
  | {
      kind: 'label';
      id: string;
      text: React.ReactNode;
      className?: string;
      style?: React.CSSProperties;
    }
  | {
      kind: 'custom';
      id: string;
      render: (close: () => void) => React.ReactNode;
    };

export interface ContextMenuProps {
  isOpen?: boolean;
  onClose: () => void;
  anchorX: number;
  anchorY: number;
  positioning?: 'fixed' | 'absolute';
  portal?: boolean;
  margin?: number;
  flipY?: boolean;
  zIndex?: number;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  dataAttrs?: Record<`data-${string}`, string>;
  revision?: number;
  items: ContextMenuItem[];
  itemClassName?: string;
  shortcutClassName?: string;
  enableArrowNav?: boolean;
  autoFocusFirst?: boolean;
  focusableSelector?: string;
  separatorStyle?: React.CSSProperties;
  labelStyle?: React.CSSProperties;
  useVisualViewport?: boolean;
}

const DEFAULT_SEPARATOR_STYLE: React.CSSProperties = {
  height: '1px',
  background: 'var(--card-border)',
  margin: '4px 0',
};

const DEFAULT_LABEL_STYLE: React.CSSProperties = {
  fontSize: 'var(--font-size-micro)',
  color: 'var(--text-muted)',
  padding: '3px 8px',
  textTransform: 'uppercase',
  letterSpacing: '.05em',
};

/**
 * Shared viewport-clamped context menu with keyboard navigation (ArrowUp/ArrowDown/Escape),
 * deferred outside-click dismissal, icon/separator/label/danger/custom item variants.
 */
export function ContextMenu({
  isOpen = true,
  onClose,
  anchorX,
  anchorY,
  positioning = 'fixed',
  portal = true,
  margin = 8,
  flipY = false,
  zIndex,
  id,
  className = 'note-card-context-menu',
  style,
  dataAttrs,
  revision = 0,
  items,
  itemClassName = 'ctx-btn',
  shortcutClassName = 'ctx-shortcut',
  enableArrowNav = true,
  autoFocusFirst = false,
  focusableSelector = '[role="menuitem"], button:not(:disabled)',
  separatorStyle,
  labelStyle,
  useVisualViewport = true,
}: ContextMenuProps): React.ReactElement | null {
  // The menu of a note or dialog in its own window opens there
  const getOwnDocument = useContext(DialogWindowContext)?.getDocument;
  const doc = getOwnDocument?.() ?? document;
  const win = doc.defaultView ?? window;
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!isOpen || !el || typeof window === 'undefined') return;

    if (positioning === 'absolute') {
      const rect = el.getBoundingClientRect();
      const vw = win.innerWidth || doc.documentElement.clientWidth || 1024;
      const vh = win.innerHeight || doc.documentElement.clientHeight || 768;
      const clampedX = Math.max(
        margin,
        Math.min(anchorX, vw + win.scrollX - rect.width - margin),
      );
      const clampedY = Math.max(
        margin,
        Math.min(anchorY, vh + win.scrollY - rect.height - margin),
      );
      el.style.position = 'absolute';
      el.style.left = `${clampedX}px`;
      el.style.top = `${clampedY}px`;
      if (zIndex !== undefined) el.style.zIndex = String(zIndex);
      return;
    }

    const viewport = useVisualViewport ? win.visualViewport : undefined;
    const viewportLeft = viewport?.offsetLeft || 0;
    const viewportTop = viewport?.offsetTop || 0;
    const viewportWidth = Math.max(
      0,
      viewport?.width || win.innerWidth || doc.documentElement.clientWidth || 0,
    );
    const viewportHeight = Math.max(
      0,
      viewport?.height || win.innerHeight || doc.documentElement.clientHeight || 0,
    );

    el.style.position = 'fixed';
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.visibility = 'hidden';
    el.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
    el.style.maxHeight = `calc(100vh - ${margin * 2}px)`;
    el.style.overflowY = 'auto';
    if (zIndex !== undefined) el.style.zIndex = String(zIndex);

    const rect = el.getBoundingClientRect();
    const menuWidth = rect.width || el.offsetWidth || 200;
    const menuHeight = rect.height || el.offsetHeight || 220;
    const availableRight = viewportLeft + viewportWidth - margin;
    const availableBottom = viewportTop + viewportHeight - margin;

    let left = anchorX + viewportLeft;
    let top = anchorY + viewportTop;

    if (left + menuWidth > availableRight) {
      left = Math.max(viewportLeft + margin, availableRight - menuWidth);
    }
    if (flipY && top + menuHeight > availableBottom) {
      top = Math.max(viewportTop + margin, anchorY + viewportTop - menuHeight);
    }

    left = Math.min(
      Math.max(left, viewportLeft + margin),
      Math.max(viewportLeft + margin, availableRight - menuWidth),
    );
    top = Math.min(
      Math.max(top, viewportTop + margin),
      Math.max(viewportTop + margin, availableBottom - menuHeight),
    );

    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.visibility = 'visible';
    if (flipY) {
      el.style.transformOrigin = top > anchorY + viewportTop ? 'bottom left' : 'top left';
    }
  }, [isOpen, anchorX, anchorY, positioning, margin, flipY, zIndex, useVisualViewport, items.length, revision]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    const el = menuRef.current;
    const focusables = el
      ? Array.from(el.querySelectorAll<HTMLButtonElement>(focusableSelector))
      : [];
    let activeIndex = 0;

    if (autoFocusFirst && enableArrowNav && focusables[0]) {
      focusables[0].focus();
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!enableArrowNav || focusables.length === 0) return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const focusedIdx = focusables.indexOf(doc.activeElement as HTMLButtonElement);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        activeIndex =
          focusedIdx >= 0
            ? (focusedIdx + delta + focusables.length) % focusables.length
            : delta > 0
              ? (activeIndex + 1) % focusables.length === 0 && !autoFocusFirst
                ? 0
                : (activeIndex + 1) % focusables.length
              : (activeIndex - 1 + focusables.length) % focusables.length;
        if (focusedIdx < 0 && !autoFocusFirst) {
          activeIndex = delta > 0 ? 0 : focusables.length - 1;
        }
        focusables[activeIndex]?.focus();
      }
    };

    const handleOutsideClick = (event: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node | null)) {
        onClose();
      }
    };

    win.addEventListener('keydown', handleKeyDown);
    const clickTimer = window.setTimeout(() => {
      doc.addEventListener('click', handleOutsideClick);
    }, 0);

    return () => {
      window.clearTimeout(clickTimer);
      win.removeEventListener('keydown', handleKeyDown);
      doc.removeEventListener('click', handleOutsideClick);
    };
  }, [isOpen, onClose, enableArrowNav, autoFocusFirst, focusableSelector, items.length, revision]);
  useEscapeToClose(onClose, isOpen);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const menuEl = (
    <div
      ref={menuRef}
      id={id}
      className={className}
      role="menu"
      data-context-menu=""
      style={{
        position: positioning,
        left: `${Math.round(anchorX)}px`,
        top: `${Math.round(anchorY)}px`,
        ...(zIndex !== undefined ? { zIndex } : {}),
        ...style,
      }}
      {...dataAttrs}
    >
      {items.map((item) => {
        if (item.kind === 'separator') {
          return (
            <div
              key={item.id}
              role="separator"
              style={{ ...DEFAULT_SEPARATOR_STYLE, ...separatorStyle, ...item.style }}
            />
          );
        }

        if (item.kind === 'label') {
          return (
            <div
              key={item.id}
              className={item.className}
              style={{ ...DEFAULT_LABEL_STYLE, ...labelStyle, ...item.style }}
            >
              {item.text}
            </div>
          );
        }

        if (item.kind === 'custom') {
          return <React.Fragment key={item.id}>{item.render(onClose)}</React.Fragment>;
        }

        const btnClass = [
          itemClassName,
          item.variant === 'danger' ? 'danger' : '',
          item.className || '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className={btnClass}
            title={item.tooltip}
            style={item.style}
            onClick={async (event) => {
              event.stopPropagation();
              if (item.closeBeforeSelect) {
                onClose();
                try {
                  await item.onSelect();
                } catch (err) {
                  console.warn(err);
                }
                return;
              }
              try {
                await item.onSelect();
              } catch (err) {
                console.warn(err);
              }
              onClose();
            }}
          >
            {item.icon}
            {item.checked ? (
              <>
                <CheckIcon size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                {item.label}
              </>
            ) : (
              item.label
            )}
            {item.shortcut ? (
              <span className={shortcutClassName}>{item.shortcut}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  if (portal && doc.body) {
    return createPortal(menuEl, doc.body);
  }
  return menuEl;
}
