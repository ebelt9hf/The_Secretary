# Known bugs

Shared list for everyone working on the React migration.

- **Add every bug you notice** but do not fix: one line, with the file, what goes wrong, and whether you saw it or only read it.
- **If the bug is in a file you own for your task, fix it** (with a test) and remove its line here.
- Remove a line when its bug is fixed elsewhere too.

## Cloud vault (`js/app-firebase-sync.js`, `js/app-storage.js`, `js/app-init.js`)
- The same note text edited while locked and on another device: the last write wins. (read)
- Older app versions can still damage a vault by changing the passphrase. Raise `app_info.minVersion` on the server with the release. (not code)

## Calendar scripts
- PowerShell 7.0 to 7.4 has no `-DateKind`, so date strings in unknown fields of `planner-proposals.json` may be rewritten in ISO form. (read)
