import React, { useRef } from 'react';
import { DialogHost } from '../ui/DialogHost';

export interface TodoOverlayHostProps {
  id: string;
  hostRef?: React.Ref<HTMLDivElement>;
  className?: string;
  style: React.CSSProperties;
  ariaLabelledBy: string;
  onBackdropClick: () => void;
  isOpen: boolean;
  /** Offers the button that moves the dialog into its own window. */
  canOpenWindow?: boolean;
  windowTitle?: string;
  /** Closing that window, by default the same as a click on the backdrop. */
  onRequestClose?: () => unknown;
  children: React.ReactNode;
}

/**
 * Full-screen backdrop of the todo overlays, portaled into `document.body`. Unlike `OverlayBackdrop`,
 * its class and style are rendered from state on every render. A click that starts inside the panel
 * and ends on the backdrop (dragging out of a field) does not close it.
 */
export function TodoOverlayHost({
  id,
  hostRef,
  className,
  style,
  ariaLabelledBy,
  onBackdropClick,
  isOpen,
  canOpenWindow = false,
  windowTitle,
  onRequestClose = onBackdropClick,
  children,
}: TodoOverlayHostProps): React.ReactElement | null {
  const panelMouseDownRef = useRef(false);
  if (typeof document === 'undefined' || !document.body) return null;

  return (
    <DialogHost id={id} isOpen={isOpen} canOpenWindow={canOpenWindow} title={windowTitle} onRequestClose={onRequestClose}>
    <div
      ref={hostRef}
      id={id}
      className={className}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onMouseDownCapture={(e) => {
        panelMouseDownRef.current = e.target !== e.currentTarget;
      }}
      onClick={(e) => {
        const startedInsidePanel = panelMouseDownRef.current;
        panelMouseDownRef.current = false;
        if (e.target === e.currentTarget && !startedInsidePanel) onBackdropClick();
      }}
    >
      {children}
    </div>
    </DialogHost>
  );
}
