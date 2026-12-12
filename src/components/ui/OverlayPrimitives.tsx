import React from 'react';
import { PortalSlot } from '../PortalSlot';
import { CloseIcon } from './Icons';

export interface OverlayPanelProps {
  /** When set, the panel is portaled into the static host element with this id. */
  slotId?: string;
  className?: string;
  style?: React.CSSProperties;
  dataAttrs?: Record<`data-${string}`, string>;
  children: React.ReactNode;
}

/**
 * Shared full-window overlay panel (`.overlay-panel`): used by the note editor and the todo overlays.
 * Clicks inside never bubble to the host backdrop.
 */
export function OverlayPanel({
  slotId,
  className,
  style,
  dataAttrs,
  children,
}: OverlayPanelProps): React.ReactElement {
  const panel = (
    <div
      className={className ? `overlay-panel ${className}` : 'overlay-panel'}
      style={style}
      onClick={(e) => e.stopPropagation()}
      {...dataAttrs}
    >
      {children}
    </div>
  );
  return slotId ? (
    <PortalSlot targetId={slotId} clearOnMount>
      {panel}
    </PortalSlot>
  ) : (
    panel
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
