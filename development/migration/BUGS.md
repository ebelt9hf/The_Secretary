# Known bugs

Shared list for everyone working on the React migration.

- **Add every bug you notice** but do not fix: one line, with the file, what goes wrong, and whether you saw it or only read it.
- **If the bug is in a file you own for your task, fix it** (with a test) and remove its line here.
- Remove a line when its bug is fixed elsewhere too.

## Cloud vault
- Older app versions can still damage a vault by changing the passphrase. Raise `app_info.minVersion` on the server with the release. (not code)
- The magic link flow keeps the typed passphrase base64-encoded, not encrypted, in `sessionStorage` (`secretary_magic_link_pending_pass`, `js/app-cloud-account.js`). Needs a decision: ask for it again after the link was opened. (read)

## Calendar scripts
- PowerShell 7.0 to 7.4 has no `-DateKind`, so date strings in unknown fields of `planner-proposals.json` may be rewritten in another ISO form of the same moment. A fix has to be tried with PowerShell 7.4 first. (read)

## Found by agent G
- `js/app-chat.js` replaces `runBulkAISummaries` and `cancelBulkAISummaries` of `js/app-llm.js`. The version that runs shows French texts in every language and does not ask for confirmation first. (read)
