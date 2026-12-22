import React, { useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons';

export interface OverlayBackdropProps {
  id: string;
  initialClassName?: string;
  initialStyle?: Partial<CSSStyleDeclaration>;
  ariaLabelledBy?: string;
  onBackdropClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  children?: React.ReactNode;
}

/**
 * Shared full-screen overlay backdrop portaled directly into `document.body`.
 * Applies `initialClassName` and `initialStyle` once on mount so legacy JS
 * imperative mutations (`classList`, `style.display`, `style.zIndex`) survive
 * React re-renders.
 */
export function OverlayBackdrop({
  id,
  initialClassName,
  initialStyle,
  ariaLabelledBy,
  onBackdropClick,
  onClick,
  children,
}: OverlayBackdropProps): React.ReactPortal | null {
  const panelMouseDownRef = useRef(false);

  const initHost = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el || el.dataset.reactOverlayHostInit) return;
      el.dataset.reactOverlayHostInit = '1';
      if (initialClassName) {
        el.className = initialClassName;
      }
      if (initialStyle) {
        Object.assign(el.style, initialStyle);
      }
    },
    [initialClassName, initialStyle],
  );

  if (typeof document === 'undefined' || !document.body) return null;

  return createPortal(
    <div
      id={id}
      ref={initHost}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onMouseDownCapture={(e) => {
        panelMouseDownRef.current = e.target !== e.currentTarget;
      }}
      onClick={(e) => {
        const startedInsidePanel = panelMouseDownRef.current;
        panelMouseDownRef.current = false;
        if (onClick) {
          onClick(e);
          return;
        }
        if (onBackdropClick && e.target === e.currentTarget && !startedInsidePanel) {
          onBackdropClick(e);
        }
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface OverlayPanelProps {
  className?: string;
  style?: React.CSSProperties;
  panelRef?: React.Ref<HTMLDivElement>;
  dataAttrs?: Record<`data-${string}`, string>;
  children: React.ReactNode;
}

/**
 * Shared full-window overlay panel (`.overlay-panel`): used by the note editor and the todo overlays.
 * Clicks inside never bubble to the host backdrop.
 */
export function OverlayPanel({
  className,
  style,
  panelRef,
  dataAttrs,
  children,
}: OverlayPanelProps): React.ReactElement {
  return (
    <div
      ref={panelRef}
      className={className ? `overlay-panel ${className}` : 'overlay-panel'}
      style={style}
      onClick={(e) => e.stopPropagation()}
      {...dataAttrs}
    >
      {children}
    </div>
  );
}

export interface OverlayCloseButtonProps {
  onClick: () => void;
  title: string;
  i18nTitle?: string;
}

/** Standard close icon button for overlay headers. */
export function OverlayCloseButton({ onClick, title, i18nTitle }: OverlayCloseButtonProps): React.ReactElement {
  return (
    <button
      type="button"
      className="overlay-close-btn"
      onClick={onClick}
      data-i18n-title={i18nTitle}
      title={title}
    >
      <CloseIcon size={14} />
    </button>
  );
}

export interface OverlayIconButtonProps {
  id?: string;
  title: string;
  onClick: () => void;
  variant?: 'default' | 'danger' | 'close';
  buttonRef?: (el: HTMLButtonElement | null) => void;
  children: React.ReactNode;
}

/** Topbar-style icon button used in overlay header action rows. */
export function OverlayIconButton({
  id,
  title,
  onClick,
  variant = 'default',
  buttonRef,
  children,
}: OverlayIconButtonProps): React.ReactElement {
  const variantClass = variant === 'default' ? '' : ` overlay-icon-btn--${variant}`;
  return (
    <button
      ref={buttonRef}
      type="button"
      id={id}
      className={`topbar-icon-btn overlay-icon-btn${variantClass}`}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  );
}
