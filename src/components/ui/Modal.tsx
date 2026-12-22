import React, { useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayLifecycle } from '../../hooks/useOverlayLifecycle';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { registerModalElement } from '../../store/modalStore';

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
  children: React.ReactNode;
}

const NOOP = (): void => {};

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
  children,
}: ModalProps): React.ReactPortal | null {
  useOverlayLifecycle(slotId, isOpen, onClose);
  useFocusTrap(slotId, isOpen);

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

  return createPortal(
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
        {children}
      </div>
    </div>,
    document.body,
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
