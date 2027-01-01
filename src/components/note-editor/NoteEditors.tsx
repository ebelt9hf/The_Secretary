import React, { useInsertionEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { DialogWindowContext, type DialogWindowContextValue } from '../../hooks/useDialogWindow';
import { NoteSessionProvider, useNoteSessions, type NoteSession } from '../../services/noteSessions';
import { getNoteHost } from '../../services/noteWindows';
import { ErrorBoundary } from '../ErrorBoundary';
import { NoteEditorOverlay } from './NoteEditorOverlay';
import { NoteEditorOverlaysHost } from './NoteEditorOverlaysHost';

function NoteEditor({ session }: { session: NoteSession }): React.ReactElement {
  const host = getNoteHost(session);
  // Before the layout effects of the editor, which use its elements
  useInsertionEffect(() => {
    if (!host.parentNode) session.doc.body.appendChild(host);
    return () => host.remove();
  }, [host, session]);
  const context = useMemo<DialogWindowContextValue>(
    () => ({ closeRef: { current: null }, getDocument: () => session.doc, open: null }),
    [session],
  );
  return (
    <NoteSessionProvider value={session}>
      <DialogWindowContext.Provider value={context}>
        <ErrorBoundary name="NoteEditorOverlay">
          <NoteEditorOverlay hostElement={host} />
        </ErrorBoundary>
        {createPortal(<NoteEditorOverlaysHost />, host)}
      </DialogWindowContext.Provider>
    </NoteSessionProvider>
  );
}

/** One editor for the main window and one for each note window. */
export function NoteEditors(): React.ReactElement {
  return <>{useNoteSessions().map((session) => <NoteEditor key={session.id} session={session} />)}</>;
}
