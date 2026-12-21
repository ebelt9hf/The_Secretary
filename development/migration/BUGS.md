# Known bugs

Shared list for everyone working on the React migration.

- **Add every bug you notice** but do not fix: one line, with the file, what goes wrong, and whether you saw it or only read it.
- **If the bug is in a file you own for your task, fix it** (with a test) and remove its line here.
- Remove a line when its bug is fixed elsewhere too.

## Quitting and windows (`js/app-init.js`, `electron/main.js`)
- Quitting can still hang: `saveManifest`, `saveTodosManifest`, `savePlanner`, `flushQueue` and `purgeLocalSessionAndQuit` have no time limit while the app closes. (read)
- Browser: after "Stay" at the leave-page prompt, the closing progress dialog still shows and `window.close()` runs about 150 ms later. (read)
- The start-screen folder pickers switch to folder storage before the desktop app has accepted the folder. (read)

## Cloud vault (`js/app-firebase-sync.js`, `js/app-storage.js`, `js/app-init.js`)
- Settings are not read again after unlocking; the cloud copy can hold another computer's folder path. (read)
- Two devices creating a vault at the same moment: the last one wins (needs a Firebase transaction in the bridge). (read)
- After the cloud data is deleted, a device that still has the vault open may upload its data again; the dialog does not mention other devices. (read)
- Proposals added to the folder's `planner-proposals.json` while a vault is in use reach other devices only with the app's next proposals write. (read)
- If `planner-proposals.json` stays unreadable for three attempts, the app's own change is dropped after an error notice. (read)
- The same note text edited while locked and on another device: the last write wins. (read)
- Unused vault code in `js/app-sync-worker.js` still has the unsafe passphrase rotation. Delete it or keep it unused. (read)
- Older app versions can still damage a vault by changing the passphrase. Raise `app_info.minVersion` on the server with the release. (not code)

## Planner (`js/app-planner.js`)
- Escape on an edited existing event closes it without asking. (read)

## Dates (several files)
- Doubtful UTC dates left as they are: `modified` day stamps compared between devices; fallback dates in `app-firebase-sync.js` (~4273, ~4470), `app-sync-worker.js` (~332), `storage-migration.js`; `_extractRecoveredDate` in `app-notes.js` (~2305). (read)

## Calendar scripts
- PowerShell 7.0 to 7.4 has no `-DateKind`, so date strings in unknown fields of `planner-proposals.json` may be rewritten in ISO form. (read)

## Found by agent A
- `js/app-dailyreview.js`: progress details of the daily summary ("Analyzing and updating scratchpad...") exist only in German, English and French, some error toasts only in French, and the proposal metrics ("words", "min read") only in English. Needs new translation keys. (read)

## Found by agent E
- New todo dialog (`modal-new-todo`): nothing calls `populateCollaboratorPicker` for `nt-owner-picker` and `nt-asked-by-picker`, so Owner and Requested by are empty boxes. (read)
- `js/app-chat.js` (~2098): accepting a todo suggestion writes the `nt-*` fields, but `openNewTodoDialog` opens the todo editor (`todo-edit-*`), so the suggested title, context and due date do not show there. (read)

## Found by agent C
- `js/app-llm.js` (`syncAiEditorButtonState`): hides `btn-note-editor-ai-cancel` whenever the LLM is enabled, also while it refactors, so the note editor's progress banner has no Cancel button. (read)

## Found by agent B
- `refreshTodoViews()` (`js/app-utils.js`) reopens the open task, so a refresh from elsewhere (chat, planner, another view) discards unsaved edits of the title, description, due date and other fields. The half-typed subtask and update are kept. (read)

## Found while merging wave 1
- `js/app-planner.js` (~3919): a stash item sent to the planner is not forgotten when that dialog is cancelled, so the next event created during the daily review deletes it. (read)

## Found by agent D
- `js/app-overlay.js`: `updateToolbarActiveStates` also runs for the refactor preview, workstream summary and scratchpad editors, but shows the result only on the note editor's toolbar; their own `FormatToolbar` never shows active formats. (read)
- `js/app-overlay.js`: changing only the date in the note editor schedules no autosave and does not update the collapsed title preview; the date is saved on the next edit or on close. (read)
