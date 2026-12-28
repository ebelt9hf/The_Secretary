import React, { useRef } from 'react';
import { createPortal } from 'react-dom';

export interface TodoOverlayHostProps {
  id: string;
  hostRef?: React.Ref<HTMLDivElement>;
  className?: string;
  style: React.CSSProperties;
  ariaLabelledBy: string;
  onBackdropClick: () => void;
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
  children,
}: TodoOverlayHostProps): React.ReactPortal | null {
  const panelMouseDownRef = useRef(false);
  if (typeof document === 'undefined' || !document.body) return null;

  return createPortal(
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
    </div>,
    document.body,
  );
}
