import { createContext, useContext, useEffect, useRef, type RefObject } from 'react';

export interface DialogWindowContextValue {
  /** What closes the dialog, see `useDialogClose`. */
  closeRef: RefObject<(() => unknown) | null>;
  /** Document of the window that shows the dialog. */
  getDocument: () => Document;
  /** Moves the dialog into its own window. Null if that is not possible or already done. */
  open: (() => boolean) | null;
}

/** Filled by `DialogHost`. */
export const DialogWindowContext = createContext<DialogWindowContextValue | null>(null);

/** What happens when the user closes the dialog's own window. By default the same as Escape. */
export function useDialogClose(onClose: () => unknown): void {
  const closeRef = useContext(DialogWindowContext)?.closeRef;
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (closeRef) closeRef.current = () => latest.current();
  }, [closeRef]);
}
