import React, { useContext, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import {
  addDialogHost,
  canOpenDialogWindows,
  closeWindowOf,
  isInOwnWindow,
  openDialogWindow,
  placeDialogHost,
  setDialogWindowTitle,
  type DialogHostEntry,
} from '../../services/dialogWindows';
import { notifyToast } from '../../hooks/useAppUI';
import { DialogWindowContext, type DialogWindowContextValue } from '../../hooks/useDialogWindow';
import { ExternalLinkIcon } from './Icons';

export interface DialogHostProps {
  /** Names the dialog's window. Dialogs that replace each other share it. */
  id: string;
  isOpen?: boolean;
  /** Offers the button. Without it, the dialog only follows the window it was opened from. */
  canOpenWindow?: boolean;
  /** Title of the window, by default the dialog's heading. */
  title?: string;
  /** What Escape or closing the window does, by default the dialog's `useEscapeToClose`. */
  onRequestClose?: () => unknown;
  children: React.ReactNode;
}

function readHeading(host: HTMLElement): string {
  return host.querySelector('h1, h2, h3')?.textContent?.trim() || 'Secretary';
}

/** Draws a dialog into `document.body`, and can move it into a window of its own (see dialogWindows.ts). */
export function DialogHost({
  id,
  isOpen = true,
  canOpenWindow = true,
  title,
  onRequestClose,
  children,
}: DialogHostProps): React.ReactPortal | null {
  const [host] = useState<HTMLElement | null>(() => {
    if (typeof document === 'undefined' || !document.body || !canOpenDialogWindows()) return null;
    const el = document.createElement('div');
    el.className = 'dialog-host';
    return el;
  });
  const [isInWindow, setIsInWindow] = useState(false);
  const latest = useRef({ isOpen, onRequestClose });
  latest.current = { isOpen, onRequestClose };
  const closeRef = useRef<(() => unknown) | null>(null);

  const entry = useMemo<DialogHostEntry | null>(
    () =>
      host && {
        host,
        isOpen: () => latest.current.isOpen && host.isConnected,
        requestClose: () => (latest.current.onRequestClose || closeRef.current)?.(),
        onMoved: () => setIsInWindow(isInOwnWindow(host)),
      },
    [host],
  );

  // Before the layout effects of the dialog, which already focus its fields
  useInsertionEffect(() => {
    if (host) document.body.appendChild(host);
  }, [host]);
  useLayoutEffect(() => (entry ? addDialogHost(entry) : undefined), [entry]);
  useLayoutEffect(() => {
    if (!entry) return;
    if (isOpen) placeDialogHost(entry);
    else closeWindowOf(entry);
  }, [entry, isOpen]);
  useEffect(() => {
    if (isInWindow && title) setDialogWindowTitle(id, title);
  }, [id, isInWindow, title]);

  const context = useMemo<DialogWindowContextValue>(
    () => ({
      closeRef,
      getDocument: () => host?.ownerDocument ?? document,
      open:
        entry && host && canOpenWindow && !isInWindow
          ? () => openDialogWindow(id, entry, title || readHeading(host))
          : null,
    }),
    [entry, host, canOpenWindow, isInWindow, id, title],
  );

  if (typeof document === 'undefined' || !document.body) return null;
  return createPortal(
    <DialogWindowContext.Provider value={context}>{children}</DialogWindowContext.Provider>,
    host ?? document.body,
  );
}

/** "Open in new window", next to the close button of a dialog. Hidden where that is not possible. */
export function DialogWindowButton({
  isInCorner = false,
  disabled,
  iconSize = 14,
}: {
  /** For a dialog without a header row. */
  isInCorner?: boolean;
  disabled?: boolean;
  iconSize?: number;
}): React.ReactElement | null {
  const { t } = useI18n();
  const open = useContext(DialogWindowContext)?.open;
  if (!open) return null;
  const label = t('board.openInNewWindow', 'Open in New Window');
  return (
    <button
      type="button"
      className={isInCorner ? 'dialog-window-btn dialog-window-btn--corner' : 'dialog-window-btn'}
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={() => {
        if (!open()) notifyToast(t('common.windowBlocked', 'The browser blocked the new window. Allow pop-ups for Secretary.'), true);
      }}
    >
      <ExternalLinkIcon size={iconSize} />
    </button>
  );
}
