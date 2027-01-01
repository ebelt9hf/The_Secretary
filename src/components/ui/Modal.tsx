import React, { useCallback, useEffect, useState } from 'react';
import { useOverlayLifecycle } from '../../hooks/useOverlayLifecycle';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { getRegisteredModalElement, registerModalElement, requestCloseModalOverlay } from '../../store/modalStore';
import { canOpenDialogWindows } from '../../services/dialogWindows';
import { DialogHost, DialogWindowButton } from './DialogHost';

export type ModalSize = 'sm' | 'md' | 'lg';

const SIZE_MAX_WIDTH: Record<ModalSize, string> = {
  sm: '420px',
  md: '520px',
  lg: '650px',
};

export interface ModalProps {
  /** Id of the `.modal-overlay` host element portaled directly into `document.body`. */
  slotId: string;
  /** When defined, React drives open/close (backdrop click, Escape). Leave undefined for legacy-driven overlays. */
  isOpen?: boolean;
  onClose?: () => void;
  size?: ModalSize;
  className?: string;
  style?: React.CSSProperties;
  /** Extra attributes such as `data-react-modal`. */
  dataAttrs?: Record<`data-${string}`, string>;
  ariaLabelledBy?: string;
  /** Initial inline styles applied once to the `.modal-overlay` host (e.g. zIndex) without clobbering runtime `display`. */
  overlayStyle?: Partial<CSSStyleDeclaration>;
  /** Optional ref attached to the `.modal-overlay` host element. */
  overlayRef?: React.Ref<HTMLDivElement>;
  overlayRole?: string;
  overlayAriaModal?: boolean;
  overlayAriaLabelledBy?: string;
  /**
   * Offers "Open in new window": `header` in the `ModalHeader` (or where the dialog puts its
   * `DialogWindowButton`), `corner` for a dialog without one.
   * Leave it out for questions and for sign-in and sync dialogs, which belong to what is behind them.
   */
  windowButton?: 'header' | 'corner';
  children: React.ReactNode;
}

const NOOP = (): void => {};

/** Dialogs without `isOpen` are opened by a class on their overlay (modalStore.ts). */
function useIsShown(slotId: string, isOpen: boolean | undefined): boolean {
  const [hasActiveClass, setHasActiveClass] = useState(false);
  useEffect(() => {
    const overlay = getRegisteredModalElement(slotId);
    if (isOpen !== undefined || !overlay || !canOpenDialogWindows()) return;
    const update = (): void => setHasActiveClass(overlay.classList.contains('active'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [slotId, isOpen]);
  return isOpen ?? hasActiveClass;
}

/**
 * Shared modal shell: portals a `.modal-overlay` + `.modal` panel into `document.body`
 * and optionally owns its open/close lifecycle.
 * Compose with `ModalHeader`, `ModalBody` and `ModalFooter`.
 */
export function Modal({
  slotId,
  isOpen,
  onClose = NOOP,
  size,
  className,
  style,
  dataAttrs,
  ariaLabelledBy,
  overlayStyle,
  overlayRef,
  overlayRole,
  overlayAriaModal,
  overlayAriaLabelledBy,
  windowButton,
  children,
}: ModalProps): React.ReactElement | null {
  useOverlayLifecycle(slotId, isOpen, onClose);
  useFocusTrap(slotId, isOpen);
  const isShown = useIsShown(slotId, isOpen);

  const initOverlayHost = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el || el.dataset.reactModalOverlayInit) return;
      el.dataset.reactModalOverlayInit = '1';
      el.className = 'modal-overlay';
      if (overlayStyle) {
        Object.assign(el.style, overlayStyle);
      }
    },
    [overlayStyle],
  );

  const setOverlayRef = useCallback(
    (el: HTMLDivElement | null) => {
      registerModalElement(slotId, el);
      if (typeof overlayRef === 'function') {
        overlayRef(el);
      } else if (overlayRef && 'current' in overlayRef) {
        (overlayRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      }
      initOverlayHost(el);
    },
    [slotId, overlayRef, initOverlayHost],
  );

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  const sizeStyle: React.CSSProperties = size
    ? { maxWidth: SIZE_MAX_WIDTH[size], width: '90%' }
    : {};

  return (
    <DialogHost
      id={slotId}
      isOpen={isShown}
      canOpenWindow={Boolean(windowButton)}
      onRequestClose={isOpen === undefined ? () => requestCloseModalOverlay(getRegisteredModalElement(slotId)) : onClose}
    >
    <div
      id={slotId}
      ref={setOverlayRef}
      role={overlayRole}
      aria-modal={overlayAriaModal}
      aria-labelledby={overlayAriaLabelledBy}
    >
      <div
        className={className ? `modal ${className}` : 'modal'}
        style={{ ...sizeStyle, ...style }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        {...dataAttrs}
      >
        {windowButton === 'corner' && (
          <DialogWindowButton isInCorner />
        )}
        {children}
      </div>
    </div>
    </DialogHost>
  );
}

export interface ModalBodyProps {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/** Scrollable modal content area. */
export function ModalBody({ className, style, children }: ModalBodyProps): React.ReactElement {
  return (
    <div
      className={className ? `sc-modal-body ${className}` : 'sc-modal-body'}
      style={{ minHeight: 0, overflowY: 'auto', ...style }}
    >
      {children}
    </div>
  );
}

export interface ModalFooterProps {
  /** Right-align the actions (`sc-modal-actions-end`). */
  alignEnd?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/** Standardized action row (`modal-actions`). */
export function ModalFooter({ alignEnd = false, className, style, children }: ModalFooterProps): React.ReactElement {
  const classes = ['modal-actions', alignEnd ? 'sc-modal-actions-end' : '', className || '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes} style={style}>
      {children}
    </div>
  );
}
