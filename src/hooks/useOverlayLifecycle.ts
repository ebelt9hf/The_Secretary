import { useEffect } from 'react';
import { getRegisteredModalElement } from '../store/modalStore';
import { useEscapeToClose } from './useEscapeToClose';

/**
 * Drives a static host overlay element (e.g. `#modal-trash-bin`, class `modal-overlay`) from React state:
 * - open: `display:flex`, removes `closing`, adds `active`
 * - closed: removes `active`/`closing`, resets inline display
 * - while open: closes on backdrop click (click target is the overlay itself) and on Escape.
 *
 * Passing `isOpen = undefined` disables the hook entirely (the overlay is driven by legacy code).
 */
export function useOverlayLifecycle(
  slotId: string,
  isOpen: boolean | undefined,
  onClose: () => void,
): void {
  useEffect(() => {
    if (isOpen === undefined) return;
    const overlay = getRegisteredModalElement(slotId);
    if (!overlay) return;

    if (!isOpen) {
      overlay.classList.remove('active', 'closing');
      overlay.style.display = '';
      return;
    }

    overlay.style.display = 'flex';
    overlay.classList.remove('closing');
    overlay.classList.add('active');

    const onOverlayClick = (e: MouseEvent) => {
      if (e.target === overlay) onClose();
    };

    overlay.addEventListener('click', onOverlayClick);
    return () => {
      overlay.removeEventListener('click', onOverlayClick);
    };
  }, [slotId, isOpen, onClose]);
  useEscapeToClose(
    () => {
      if (getRegisteredModalElement(slotId)) onClose();
    },
    Boolean(isOpen),
    () => getRegisteredModalElement(slotId)?.ownerDocument ?? document,
  );
}
