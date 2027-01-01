# Secretary

**Secretary** keeps your notes, tasks, calendar and team decisions in one private app. It runs on macOS and Windows, and in Chromium browsers such as Chrome, Edge and Brave.

Your data stays in a folder on your computer, in files you can read. To use several computers, you can turn on cloud sync instead: your data is encrypted before it leaves your device.

[Download](#download) · [Get started](#get-started) · [Features](#features) · [Privacy](#storage-and-privacy) · [Development](#development) · [Troubleshooting](#troubleshooting)

---

## Download

| Platform | Download |
|---|---|
| **macOS** (Apple Silicon) | [**Secretary-5.2.4-arm64.dmg**](https://github.com/ebelt9hf/The_Secretary/releases/download/v5.2.4/Secretary-5.2.4-arm64.dmg) · [.zip](https://github.com/ebelt9hf/The_Secretary/releases/download/v5.2.4/Secretary-5.2.4-arm64-mac.zip) |
| **Windows** (x64) | [**Secretary-5.2.4-win.zip**](https://github.com/ebelt9hf/The_Secretary/releases/download/v5.2.4/Secretary-5.2.4-win.zip) |
| **Browser** | [Open the web app](https://ebelt9hf.github.io/The_Secretary/app.html) |

- **macOS**: Open the `.dmg` and drag **Secretary.app** to Applications. The app is not notarized by Apple, so macOS blocks the first launch. Allow it under **System Settings → Privacy & Security → Open Anyway**.
- **Windows**: Extract the `.zip` and run `Secretary.exe`. There is nothing to install.
- **Updates**: The desktop app asks GitHub once a day whether there is a new version. On macOS, one click installs it. On Windows, the app downloads and checks the new `.zip` for you.

Older versions are on the [releases page](https://github.com/ebelt9hf/The_Secretary/releases).

## Get started

1. Open Secretary.
2. Choose where to keep your data:
   - **A local folder**: pick any folder, and Secretary saves its files there. No account needed.
   - **The cloud vault**: sign in and choose a passphrase. Use this to sync several computers.
3. Write your first note, or plan your week.

If you choose the cloud vault, save your passphrase in a password manager. Nobody can recover it for you.

## Features

- **Notes**: A rich text editor with Markdown shortcuts, checklists, images and LaTeX formulas.
- **Several windows**: On a computer, notes and most dialogs can open in windows of their own. They all belong to the main window: closing it saves and closes the open notes.
- **Tasks**: A Kanban board with delegation, and an Eisenhower matrix to sort tasks by urgency and importance.
- **Planner**: A weekly calendar for time blocking, with recurring events and `.ics` import and export.
- **Team and decisions**: Colleague profiles, an org chart, 1:1 notes and a history of decisions.
- **Daily review**: A guided end to the day that sorts quick notes, action items and tomorrow's priorities.
- **Weekly retrospective**: A summary of finished goals, highlights and leftover work, ready to export.
- **AI assistant** (optional): Chat about your notes and get suggested edits. Works with local models (Ollama, LM Studio) or cloud providers such as OpenAI and Anthropic.
- **15 languages**: English, Czech, Dutch, French, German, Hungarian, Italian, Polish, Portuguese, Romanian, Russian, Spanish, Swedish, Turkish and Ukrainian.

## Storage and privacy

| | Local folder | Cloud vault |
|---|---|---|
| **Where your data is** | In a folder you choose | On your device, with an encrypted copy in Firebase |
| **Account** | None | Required |
| **Sync between computers** | No | Yes |
| **Works offline** | Yes | Yes, and syncs later |

### Local folder

```text
my-workspace/
├── notes/                    # One .html file per note
│   └── manifest.json         # Index of all notes
├── todos/
│   └── manifest.json         # Tasks
├── stash/                    # Quick notes to sort later
├── planner.json              # Calendar events
├── planner-proposals.json    # Events suggested by AI agents
├── colleagues.json           # Team members
└── secretary-settings.json   # Settings, including AI API keys
```

`secretary-settings.json` can contain your AI API keys, so take care when you share or back up this folder.

### Cloud vault

You can use the managed vault, or connect your own Firebase project. The managed vault asks for an invite code once, when you create your account.

You log in with your email address, with Google, or without either: then your invite code and your passphrase are your login. In your own Firebase project, the app gives you a vault ID instead of the invite code.

- **What the cloud sees**: Only encrypted content. Titles, text, tags, tasks and attachments are encrypted on your device with AES-256-GCM.
- **Your passphrase**: It never leaves your device. On desktop, you can save it in the macOS Keychain or with Windows data protection (DPAPI). You can change it at any time.
- **On your device**: The working copy is **not** encrypted, which keeps search and editing fast. On a shared computer, choose **Close & Delete Local Copies** when you quit.
- **What is never synced**: AI API keys and window positions.
- **Leaving the cloud**: You can export the whole vault to a local folder as normal files.

```mermaid
flowchart LR
    App["Secretary"] <--> Local[("Working copy<br/>on your device")]
    Local <--> Crypto["Encrypt / decrypt<br/>on your device"]
    Crypto <-->|"Encrypted data only"| Cloud[("Firebase")]
```

<details>
<summary><strong>Encryption details</strong></summary>

- **Keys**: A random 256-bit key encrypts your data. That key is itself encrypted with one derived from your passphrase, using PBKDF2-HMAC-SHA-256 with 600,000 iterations and a random 128-bit salt.
- **Protection against tampering**: Each record is bound to its kind, id and version, so the cloud cannot pass one off as another. Your device warns you if the cloud returns an older version than it has seen.
- **Older vaults**: Vaults created with version 5.0 or earlier get these protections once you change the passphrase with a new key.
- **Changing the passphrase**: You can replace only the key data, or encrypt everything again with a new key. An interrupted change loses no data and continues later.
- **Images**: Images are compressed to WebP by default. Encrypted files of 500 KB or more are stored separately from the note.

The full design is in [firebase-sync-architecture-v4.md](firebase-sync-architecture-v4.md).

</details>

### AI and your data

With a local model, your notes stay on your computer. With a cloud provider, the text you send, and any notes used as context, go to that provider.

## Suggest events from an AI agent

Other AI agents can suggest calendar events by adding them to `planner-proposals.json` in your workspace folder. They appear in the planner, where you accept or dismiss each one. See [CLAUDE.md](CLAUDE.md) for the format and [planner-proposals.template.json](planner-proposals.template.json) for an example.

## Development

You need [Node.js](https://nodejs.org/) 24 and Python 3.

```bash
npm install
npm run dev        # Start the desktop app with live reload
```

To run it in the browser instead:

```bash
npm run build
npm run preview    # Then open http://localhost:4173/app.html
```

| Command | What it does |
|---|---|
| `npm test` | Checks types, translations, version and form fields, then runs the unit tests |
| `npm run test:e2e` | Runs the browser tests (Playwright) |
| `npm run build` | Builds the web app into `dist/` |
| `npm run package:mac` / `package:win` | Builds the unpacked app, for a quick check |
| `npm run dist:mac` | Builds the macOS `.dmg` and `.zip` |
| `npm run dist:win` | Builds the Windows `.zip` |

More documentation:

- [Features and architecture](secretary-documentation.md)
- [Development guideline](development/DEVELOPMENT_GUIDELINE.md)
- [Versioning](development/VERSIONING.md)

## Troubleshooting

- **"API access blocked" or "Browser Not Supported"**: Safari and Firefox cannot open local folders. Use Chrome, Edge, Brave or the desktop app, or choose the cloud vault.
- **The folder is no longer open after a restart**: Browsers ask for permission again. Click **Resume last folder** on the start screen.
- **macOS asks for your password ("Secretary Safe Storage")**: Secretary wants to read its saved keys from the Keychain. Enter your Mac password and choose **Always Allow**. macOS asks again after an update, because the app is not notarized.
- **Forgotten cloud passphrase**: It cannot be recovered or reset, because nobody else has it.

## License

[MIT](LICENSE)
