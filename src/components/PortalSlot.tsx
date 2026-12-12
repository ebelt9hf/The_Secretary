import React, { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface PortalSlotProps {
  targetId: string;
  clearOnMount?: boolean;
  children: React.ReactNode;
}

/**
 * Mounts React UI into an existing host DOM container by ID via React portals,
 * optionally clearing static HTML placeholder children once before mounting.
 */
export function PortalSlot({ targetId, clearOnMount = false, children }: PortalSlotProps): React.ReactPortal | null {
  const [container, setContainer] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) {
      setContainer(null);
      return;
    }
    if (clearOnMount && !el.dataset.reactSlotCleared) {
      el.innerHTML = '';
      el.dataset.reactSlotCleared = 'true';
    }
    setContainer(el);
  }, [targetId, clearOnMount]);

  if (!container || container.id !== targetId) return null;
  return createPortal(children, container);
}
