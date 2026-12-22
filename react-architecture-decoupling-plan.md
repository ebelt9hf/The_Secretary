# React Consolidation, Plain-HTML Removal & Backend/UI Decoupling Plan

Goal: complete Secretary's transition to a **100% React UI** built on **reusable shared primitives**, eliminate all remaining plain-HTML rendering/templates/fallbacks, and establish a **strict separation between backend/domain logic and UI logic** so business services have zero DOM/UI dependencies and the codebase becomes significantly smaller and simpler.

> **Agent instructions:** after finishing any task, tick its checkbox (`[x]`), add the date and a one-line
> note under "Progress log". Never tick a box before `python3 development/check_translations.py`,
> `npm test`, and `npm run build` pass (plus `npm run test:e2e` for UI changes).
> Work **one vertical slice per change**. When refactoring a feature, extract pure domain logic out of DOM
> code *before* rewriting or simplifying its React view, and prefer reusing/extending shared primitives in
> `src/components/ui/` over introducing new one-off markup.

---

## Target Architecture

```mermaid
flowchart TB
    subgraph UI ["Presentation Layer (React — src/components/)"]
        Primitives["Shared UI Primitives\nModal, FormModal, ConfirmModal, ContextMenu,\nProgressModal, SearchableCombobox, TabBar,\nEmptyState, StatusBanner, TagChip"]
        Screens["Thin Declarative Screens & Overlays\nControlled forms, zero innerHTML, zero imperativeRefs"]
        EditorAdapter["Isolated Rich-Text Adapter\n(contenteditable DOM boundary only)"]
    end

    subgraph State ["Reactive State & Hooks (src/store/, src/hooks/)"]
        DomainStores["Domain Stores\n(notes, todos, planner, collab, settings, sync)"]
        UIStores["UI-Only State\n(activeTab, filters, open modals, selection)"]
        EventBus["Typed Domain Event Bus\n(notes:changed, sync:status, notify:toast)"]
    end

    subgraph Services ["Backend / Domain Services (Zero DOM, Zero UI calls)"]
        Domain["Domain Services\nnotesService, todosService, plannerService,\ncollabService, workstreamService, retroService,\nllmService, calendarSyncService, accountService"]
        Core["Core Persistence & Crypto\nStorageAPI, IDB, FS, SyncPipeline, SyncWorker,\nFirebaseSync, WebCrypto E2EE, TopicMemory"]
    end

    Screens --> Primitives
    Screens --> DomainStores
    Screens --> UIStores
    Screens -->|typed payloads| Domain
    Domain --> Core
    Domain -->|emit events| EventBus
    Core -->|emit events| EventBus
    EventBus --> DomainStores
    EventBus --> UIStores
```

**Architectural invariants (definition of done):**
1. **Zero structural plain HTML**: no `innerHTML`, `insertAdjacentHTML`, `document.createElement`, or `dangerouslySetInnerHTML` for UI layout/controls (strict allowlist for sanitized user rich-text/Markdown bodies only).
2. **Zero legacy HTML templates**: `app.html`, `note-window.html`, and `secretary-window.html` are minimal root shells mounting React; `templates/*.html` and the custom Vite `<include>` plugin are removed.
3. **Zero imperative DOM-mutated React shells**: `src/components/ui/imperativeRefs.ts` (`initHiddenDisplay`, `initTextOnce`) is deleted; all React forms/panels are controlled by React state/props.
4. **Strict backend/UI boundary**: domain, storage, sync, calendar, and LLM services never touch `document.*`, `window.toast`, `openModal`, or `render*()`. UI components never call `StorageAPI`, `FirebaseSyncService`, or Electron IPC directly.
5. **No bridge layer**: `window.__secretary*Bridge` objects (34) and legacy `window.*` UI hooks are replaced by ES module imports, hooks, and stores.
6. **Maximum reuse**: shared UI patterns (modals, context menus, progress overlays, searchable pickers, tabs, banners, empty states) live once in `src/components/ui/`.

---

## Baseline (2026-12-14 audit)

| Metric | Current Value | Target |
|---|---:|---:|
| `js/app-*.js` lines (excl. vendor/translations/firebase-bundle) | 120,125 | Minimize; pure ES services only |
| `src/` React/TS lines (137 files) | 46,881 | Simplified via shared primitives |
| Static HTML files + `templates/*.html` lines | 715 (12 files) | Minimal 3 entry shells (~60 lines total) |
| `.innerHTML` / `insertAdjacentHTML` in `js/app-*.js` | 790 | 0 (except isolated `contenteditable` adapter) |
| `document.createElement` in `js/app-*.js` | 957 | 0 (except download/canvas/editor helpers) |
| DOM queries (`getElementById` / `querySelector`) in `js/app-*.js` | 2,255 | 0 in domain/service layer |
| `dangerouslySetInnerHTML` in `src/` | 13 | Rich-text content allowlist only |
| `.innerHTML` writes inside `src/` | 21 | 0 (except `contenteditable` adapter) |
| `imperativeRefs` (`initHiddenDisplay` / `initTextOnce`) usages in `src/` | 184 (across 25 files) | 0 (`imperativeRefs.ts` deleted) |
| `window.__secretary*Bridge` objects | 34 | 0 |
| `window.*` calls inside `src/` | 937 | Platform/env globals only |

---

## Phase 0 – Shared Reusable UI Primitives (Foundation for Code Reduction)

Build/extend composable primitives in `src/components/ui/` first so Steps 1–3 delete duplicated code instead of creating new copies.

- [x] 0.1 **`ContextMenu` primitive (`src/components/ui/ContextMenu.tsx`)**: viewport-clamped positioning, keyboard navigation (Arrow/Escape), outside-click dismissal, icon + separator + danger item variants. Adopt across `PlannerContextMenu`, `BoardOverlaysHost`, `TodosOverlaysHost`, and `CollabOverlaysHost`.
- [x] 0.2 **`ProgressModal` primitive (`src/components/ui/ProgressModal.tsx`)**: spinner, determinate/indeterminate progress bar, percentage, status message, optional cancel action. Consolidate `MigrationProgressModal`, `PlannerDialogsHost` progress overlays, `CollabOverlaysHost` batch progress, and `NoteEditorOverlaysHost` deletion/close progress dialogs.
- [x] 0.3 **`SearchableCombobox` / `PickerList` primitive (`src/components/ui/SearchableCombobox.tsx`)**: debounced filter input, keyboard selection, empty state, multi-select chips, and virtualized/scrollable list. Reuse across `LinkNotePicker`, `AttachContextModal`, `AssociateNoteModal`, `CollabDetailsContent`, Planner event pickers, and Workstream modals.
- [x] 0.4 **`TabBar` / `SegmentedControl`, `EmptyState`, `StatusBanner`, and `TagChip` primitives (`src/components/ui/`)**: consolidate repeated tab bars (12 files), inline empty states, alert/version/sync banners, and tag/priority pills so Views in Steps 1–2 compose them cleanly.

---

## Step 1 – Eliminate Remaining Live Plain-HTML & Vanilla-DOM Surfaces

Convert every view, modal, and widget that still injects HTML strings or creates DOM nodes at runtime into declarative React components built from Phase 0 primitives.

- [x] 1.1 **Todos Board (`TodosBoardView` + `app-todos-board.js`)**
  - [x] 1.1a Extract pure todo filtering, Eisenhower quadrant grouping, Kanban bucketing, and Gantt timeline math into typed selectors/helpers (zero HTML strings).
  - [x] 1.1b Replace the 21-line `dangerouslySetInnerHTML` wrapper in `src/components/board/TodosBoardView.tsx` with reusable React subcomponents (`TodoCard`, `EisenhowerMatrixView`, `TodosKanbanView`, `TodosListView`, `DelegatedGanttView`).
  - [x] 1.1c Replace `dangerouslySetInnerHTML={{ __html: overlay.cardsHtml }}` in `src/components/board/TodosOverlaysHost.tsx` by reusing `TodoCard`.
- [x] 1.2 **Notes Board Remaining HTML Views (`NotesBoardView` + `app-board.js`)**
  - [x] 1.2a Migrate Chronological Map view (`kind: 'html'`, `viewKind: 'map'`) to declarative JSX reusing shared `NoteCard` / date-group primitives.
  - [x] 1.2b Migrate Visual Tree view (`viewKind: 'tree'`) and Integrated Reader view (`viewKind: 'reader'`) to declarative JSX; remove the `state.kind === 'html'` branch from `src/components/board/NotesBoardView.tsx`.
- [x] 1.3 **Expanded Focus Lane View & Celebration Burst (`app-focus.js`)**
  - [x] 1.3a Build `src/components/board/FocusLaneView.tsx` (reusing `TabBar`, `TagChip`, and note preview cards) to replace `renderExpandedLaneView()`'s `board.innerHTML = ...` in `js/app-focus.js`.
  - [x] 1.3b Move `_triggerFocusCelebration()` celebration burst into React state inside `src/components/FocusPipHud.tsx`; remove raw `document.createElement('div')` DOM injection.
- [x] 1.4 **Interactive Tutorial (`app-tutorial.js`)**
  - [x] 1.4a Separate tutorial step definitions and workspace fixture preparation (`ensureIntroBlockAndNote`, etc.) from DOM rendering in `js/app-tutorial.js`.
  - [x] 1.4b Build `src/components/TutorialOverlay.tsx` + `src/store/tutorialStore.ts` (spotlight focus ring, step popover, testing badge, completion modal using `Modal`) and remove all `createElement`/`innerHTML` from `js/app-tutorial.js`.
- [x] 1.5 **Planner Event Editor & Recurrence Modal (`PlannerDynamicModal` + `app-planner.js`)**
  - [x] 1.5a Replace `openPlanEventModal` + `#pe-recurrence-overlay` HTML string generation with controlled React `PlannerEventModal.tsx` and `PlannerRecurrencePopover.tsx` (reusing `Modal`, `SegmentedControl`, `SearchableCombobox`).
  - [x] 1.5b Delete `src/components/planner/PlannerDynamicModal.tsx` (`titleRef.innerHTML` / `bodyRef.innerHTML`) and legacy `openPlannerModal` from `js/app-planner.js`.
- [x] 1.6 **Workstream Dynamic Modals (`CollabDynamicModal` + `app-collab.js`)**
  - [x] 1.6a Migrate the 6 HTML-injected modals (`openCreateWorkstreamModal`, `openWorkstreamSynthesisModal`, `openAssignTagModal`, `openMeetingPrepBriefingModal`, `openScheduleMeetingModal`, `openPostMeetingSyncModal`) to controlled React components reusing `Modal`, `FormModal`, and `SearchableCombobox`.
  - [x] 1.6b Delete `CollabDynamicModal` (`el.innerHTML = modal.innerHtml`) from `src/components/collab/CollabModals.tsx` and `_openCollabDynamicBackdropModal` from `js/app-collab.js`.
  - [x] 1.6c Convert the remaining HTML-injected workstream views (header, Overview, Meetings, AI copilot) to `WorkstreamHeader`, `WorkstreamOverview`, `WorkstreamMeetings` and `WorkstreamChat`, and delete their `render*` functions and the mount slots in `CollabRegisterView`.
- [x] 1.7 **`app-init.js` Live `innerHTML` Islands Inside React Panels**
  - [x] 1.7a Build `AppVersionBanner.tsx` (reusing `StatusBanner`) to replace `renderAppVersionBanner()` (`#app-version-banner` / `#landing-version-banner`).
  - [x] 1.7b Render AI provider selection cards declaratively inside `PrefsAISection.tsx`; remove `renderPrefsAiProviderCards` HTML builder from `js/app-init.js`.
  - [x] 1.7c Render Calendar Feeds list & Outlook/Google/Apple setup guide tabs declaratively inside `PrefsScheduleSection.tsx` (reusing `TabBar`); remove `renderCalendarSyncPrefs` / `switchPrefsCalendarGuide` `innerHTML` writers from `js/app-init.js`.
  - [x] 1.7d Render Cloud Sync status indicator, topbar icon, and storage banner declaratively in `TopbarNav.tsx` and `PrefsSystemSection.tsx` from reactive sync status; remove `updateCloudSyncUI` `.innerHTML` mutations.
  - [x] 1.7e Render the unsupported-browser compatibility card declaratively inside `ConnectScreen.tsx`; remove `renderBrowserCompatibilityOptions` `createElement`/`innerHTML` from `js/app-init.js`.
- [x] 1.8 **Omnibar Full React Takeover (`templates/omnibar.html` + `app-omnibar.js`)**
  - [x] 1.8a Expand `src/components/OmnibarUI.tsx` into a complete `OmnibarModal` owning the backdrop, dialog, type selector button, input, ghost layer, segmented pills bar, parameter indicator, results, and structured preview cards (removing `dangerouslySetInnerHTML` preview injection and all `innerHTML` in `js/app-omnibar.js`).
  - [x] 1.8b Keep `js/app-omnibar.js` (or `src/services/omnibarEngine.ts`) purely for command parsing, search scoring, and action execution.
- [x] 1.9 **Remove Dead Non-React DOM Fallbacks in `js/app-*.js`**
  - [x] 1.9a Audit and update unit tests that still rely on legacy non-React DOM fallback paths (`if (!window.__secretary*Bridge) { ... }`) to test either pure domain functions or React components via Testing Library.
  - [x] 1.9b Delete all obsolete DOM-building fallback branches from `js/app-board.js`, `js/app-todos-board.js`, `js/app-planner.js`, `js/app-planner-autobalance.js`, `js/app-collab.js`, `js/app-collab-links.js`, `js/app-dailyreview.js`, `js/app-chat.js`, `js/app-overlay.js`, `js/app-overlay-media.js`, `js/app-overlay-modals.js`, `js/app-notes.js`, `js/app-llm.js`, `js/app-llm-refactor.js`, `js/app-retro.js`, `js/app-utils.js`, `js/app-i18n.js`, and `js/app-init.js`.

---

## Step 2 – Strip Static HTML Shells, Templates & Inline Scripts

Reduce the three HTML entrypoints (`app.html`, `note-window.html`, `secretary-window.html`) to clean minimal React mount shells with zero inline handlers or stale markup.

- [x] 2.1 **Window Controls to React (`templates/win-controls.html`)**: create `src/components/WindowControls.tsx` driven by `useWindowManager` (removing imperative `document.getElementById('win-min'|'win-max'|'win-close')` lookups) and delete `templates/win-controls.html`.
- [x] 2.2 **Floating Chat Shell to React (`templates/floating-chat.html`)**: create `src/components/FloatingChatWindow.tsx` wrapping `FloatingChatHeader` + `AIChatPanel`, owning drag/resize handles and double-click maximize in React (no inline `ondblclick`), and delete `templates/floating-chat.html`.
- [x] 2.3 **Eliminate Inline Event Handlers on Portal Hosts**: move `overlayBackdropClick`, `todoOverlayBackdropClick`, `todoMatrixPickerBackdropClick`, and `#notes-scroll-hud` `onclick="scrollToTodayNotes()"` into React component event handlers; delete `templates/note-editor-overlay.html` and `templates/todo-edit-overlay.html`.
- [x] 2.4 **Eliminate Static Modal/Panel Portal Anchors (`templates/modals.html` & `app.html`)**: render the entire main layout, panels, and modals directly in the React tree (using `createPortal(..., document.body)` inside `Modal` / `OverlayPanel` where stacking requires it) instead of relying on 29 pre-declared `<div class="modal-overlay" id="...">` elements and `PortalSlot` IDs. Delete `templates/modals.html`, `templates/omnibar.html`, and `src/components/PortalSlot.tsx`.
- [x] 2.5 **Clean Entry HTML Files & Inline `<script>` Blocks**:
  - [x] 2.5a Remove the ~70 lines of overwritten legacy topbar/subrow HTML (`#topbar-main-row`, `#topbar-sub-row`, hidden `#axis-pills`, etc.) and the 85-line global stub `<script>` from `app.html`.
  - [x] 2.5b Deduplicate early theme/Electron boot script into a tiny shared pre-paint helper; replace standalone window bootstrap `<script>` mutations in `note-window.html` and `secretary-window.html` with explicit React root props/mode (`appMode="main" | "note-window" | "secretary-window"`).
  - [x] 2.5c Move `marked` + `turndownService` configuration out of `templates/vendor-scripts.html` inline `<script>` into an ES module (`src/services/markdownService.ts`).
- [x] 2.6 **Remove `templates/` & Custom Partial Plugin**: once all partials are retired, delete `templates/` and remove `htmlPartialsPlugin` from `vite.config.js` (also updating `development/bump_version.py` and `sw.js` if they reference `templates/`).

---

## Step 3 – Decouple Backend / Business Logic from UI Logic

Establish a clean one-way architecture: **React UI -> Typed Services -> Storage/Sync/AI -> Domain Event Bus -> React Stores -> React UI**.

- [x] 3.1 **Domain Event Bus & Notification Channel (`src/services/eventBus.ts`)**
  - [x] 3.1a Define typed domain events (`notes:changed`, `todos:changed`, `planner:changed`, `collab:changed`, `settings:changed`, `sync:status`, `sync:conflict`, `app:toast`, `app:confirm-request`).
  - [x] 3.1b Subscribe React stores (`toastStore`, `modalStore`, domain stores) to the bus so backend/domain services never invoke `toast()`, `openModal()`, `renderBoard()`, or `renderPlanner()` directly.
- [x] 3.2 **Clean Remaining UI Leaks in Core Persistence & Sync Services**
  - [x] 3.2a `js/app-storage.js`: replace `window.toast(...)` and `#screen-main`/`#screen-connect` DOM checks with `eventBus.emit(...)` and an injected app-lifecycle state check.
  - [x] 3.2b `js/app-firebase-sync.js`: replace `window.renderBoard()` and `#connect-version-hint` DOM reads with `eventBus.emit('notes:changed')` and version config parameter.
  - [x] 3.2c `js/app-planner-proposals.js`: replace direct `renderPlanner()` and `toast()` calls with domain events.
  - [x] 3.2d `js/app-i18n.js`: remove all DOM-rewriting helpers (`applyTranslations` DOM mutation loops, `<select>` population) once React owns all strings via `useI18n()`.
- [x] 3.3 **Separate Domain State from UI State (`js/app-state.js`)**
  - [x] 3.3a Split `js/app-state.js` into typed domain repositories/stores (`notesStore`, `todosStore`, `plannerStore`, `collabStore`, `settingsStore`) vs ephemeral UI stores (`navigationStore`, `filterStore`, `selectionStore`).
  - [x] 3.3b Eliminate direct mutation of global `window.manifest` / `window.todosManifest` / `window.plannerEvents` from UI components.
- [x] 3.4 **Eliminate All Imperative React Shells (`src/components/ui/imperativeRefs.ts`)**
  - [x] 3.4a Convert `CloudSyncSetupModal` (28 refs), `SyncConflictResolutionModal` (8 refs), `RevertCleanupModal`, `CloudSyncUnlockModal`, `CloudPasswordRotateModal`, `CloudPasswordResetModal`, and `AccountModals` to controlled React state + typed service calls.
  - [x] 3.4b Convert `PrefsScheduleSection` (18), `PrefsSystemSection` (17), `PrefsGeneralSection` (15), and `PrefsAISection` (5) to controlled React forms bound to `settingsStore`.
  - [x] 3.4c Convert `DailyReviewOverlay` (22), `TodoEditOverlay` (12), `TodoMatrixPickerModal`, `RefactorModals` (10), `ConnectScreen` (8), `WorkspaceModals` (7), `NotesSubRow`, and `NoteEditor*` components to controlled React state.
  - [x] 3.4d Delete `src/components/ui/imperativeRefs.ts`.
- [x] 3.5 **Decompose `js/app-init.js` God-Orchestrator (7,223 lines)**
  - [x] 3.5a Extract `bootstrapService` (workspace open/demo/hydration lifecycle), `cloudAccountService` (Firebase E2EE setup, unlock, password rotation, migration, logoff, account deletion), `settingsService`, and `versionCheckService` — all accepting plain JS/TS arguments instead of reading `#sync-*` / `#prefs-*` DOM inputs.
  - [x] 3.5b Retire `js/app-init.js` once app startup runs from `src/main.tsx` + `bootstrapService`.
- [x] 3.6 **Extract Pure Domain Services from Feature Monoliths**
  - [x] 3.6a **Notes & Todos (`app-notes.js`, `app-todos-board.js`)**: extract pure `notesService` (CRUD, parsing, recovery, markdown export) and `todosService` (CRUD, recurrence, checklists, Eisenhower scoring) taking explicit data payloads (e.g., `createTodo(dto)` instead of reading `#nt-*`).
  - [x] 3.6b **Calendar Sync & Planner (`app-calendar-sync.js`, `app-planner.js`, `app-planner-autobalance.js`)**: decouple `CalendarSyncService` from the ~25 `#prefs-*`/`#wizard-*` DOM IDs; extract pure `plannerService` (event CRUD, recurrence/series rules, collision/capacity math, autobalance solver).
  - [x] 3.6c **Collab, Workstreams & Decisions (`app-collab.js`, `app-collab-links.js`)**: extract pure `collabService`, `workstreamService`, and `decisionService` (org hierarchy, merge, synthesis, meeting prep/sync logic) with zero DOM references.
  - [x] 3.6d **AI / LLM & Chat Agent (`app-llm.js`, `app-llm-refactor.js`, `app-chat.js`)**: split into pure `llmClient`, `noteAnalysisService`, `refactorService`, and `chatAgentService` (tool calling, RAG context assembly, streaming callbacks) decoupled from UI controls and modals.
  - [x] 3.6e **Daily Review, Retro, Board & Omnibar Engines (`app-dailyreview.js`, `app-retro.js`, `app-board.js`, `app-omnibar.js`)**: extract pure workflow/query/analytics services; deduplicate the ISO week & time-allocation logic currently duplicated between `js/app-retro.js` and `src/components/RetroPanel.tsx`.
  - [x] 3.6f **Note Editor Boundary (`app-overlay.js`, `app-overlay-media.js`, `app-overlay-modals.js`)**: isolate `contenteditable` DOM manipulation (selection, inline diff spans, table/image resize, autocomplete range) inside a dedicated React hook/adapter (`src/components/note-editor/useRichTextEditor.ts`), keeping autosave, version history, image storage, and metadata sync in pure `noteEditorService`.
- [x] 3.7 **Remove Direct Persistence/IPC Calls from React Components**
  - [x] 3.7a Route `TrashBinModal` (`StorageAPI.listTrash`), `FocusPipHud` (`AppBridge`), `AccountModals`, and `RetroPanel` through typed service hooks instead of direct `window.StorageAPI` / `window.FirebaseSyncService` / `window.AppBridge` calls.
- [x] 3.8 **Retire All `window.__secretary*Bridge` Objects & Consolidate Stores**
  - [x] 3.8a **Test Harness Dual-Mode (`tests/helpers/load-globals.js`)**: support importing ES-migrated modules alongside remaining classic VM scripts so each slice below can be converted and verified independently.
  - [x] 3.8b **Standalone Leaf Utilities & Widgets**: migrate `app-pwa.js`, `app-icons.js`, `app-popover-manager.js`, `app-retro.js`, `app-tutorial.js`, and `app-graph-view.js` to ES modules imported by `src/`, retiring `__secretaryRetroBridge`, `__secretaryRetroHoverBridge`, `__secretaryTutorialBridge`, and `__secretaryKnowledgeGraphBridge`.
  - [x] 3.8c **Core Platform, Crypto, Storage & Sync**: migrate `app-state.js`, `app-utils.js`, `app-i18n.js`, `app-platform.js`, `app-fs.js`, `app-crypto.js`, `app-image-optimizer.js`, `app-idb.js`, `app-firebase-sync.js`, `app-sync-pipeline.js`, `app-storage.js`, and `storage-migration.js` to ES modules, retiring `__secretaryDialogBridge` (`__secretaryMigrationProgressBridge` retires with `app-cloud-account.js` in 3.8d; `__secretaryToastBridge` retires in 3.8h with `react-phase1.spec.js`).
  - [x] 3.8d **Shell, Workspace, Settings, Prefs & Cloud Account**: migrate `app-settings.js`, `app-shell.js`, `app-prefs.js`, `app-cloud-setup.js`, `app-cloud-account.js`, `app-window-sync.js`, `app-workspace.js`, `app-demo-workspace.js`, `app-exit.js`, and `app-calendar-sync.js` to ES modules, retiring `__secretaryMigrationProgressBridge`, `__secretaryPrefsBridge`, and `__secretaryPrefsScheduleBridge` (`__secretaryAppChromeBridge` and `__secretaryPrefsAiBridge` retire in 3.8g with `app-chat.js` / `app-llm.js`).
  - [x] 3.8e **Notes, Todos, Board, Focus & Omnibar**: migrate `app-notes.js`, `app-todos-board.js`, `app-board.js`, `app-focus.js`, `app-stash-service.js`, and `app-omnibar.js` to ES modules, retiring `__secretaryWorkspaceBoardBridge`, `__secretaryBoardOverlaysBridge`, `__secretaryTodosOverlaysBridge`, `__secretaryNotesChromeBridge`, `__secretaryNotesToolbarBridge`, `__secretaryFocusPipBridge`, `__secretaryQuickStashBridge`, `__secretaryTrashBinBridge`, and `__secretaryOmnibarBridge`.
  - [x] 3.8f **Planner & Collab**: migrate `app-planner.js`, `app-planner-autobalance.js`, `app-planner-proposals.js`, `app-collab.js`, and `app-collab-links.js` to ES modules, retiring `__secretaryPlannerBridge`, `__secretaryPlannerContextMenuBridge`, `__secretaryPlannerDialogsBridge`, `__secretaryCollabBridge`, `__secretaryCollabDialogsBridge`, and `__secretaryCollabOverlaysBridge` (`__secretaryAttachContextBridge` retires in 3.8g with `app-chat.js`).
  - [x] 3.8g **Note Editor, AI/LLM, Daily Review & Chat**: migrate `app-overlay.js`, `app-overlay-media.js`, `app-overlay-modals.js`, `app-topic-memory.js`, `app-prompts.js`, `app-llm.js`, `app-llm-refactor.js`, `app-dailyreview.js`, and `app-chat.js` to ES modules, retiring `__secretaryNoteEditorBridge`, `__secretaryNoteEditorModalsBridge`, `__secretaryNoteEditorOverlaysBridge`, `__secretaryNoteInspectorBridge`, `__secretaryLinkNotePickerBridge`, `__secretaryInlineCorrectionMenuBridge`, `__secretaryUncertaintyPopoverBridge`, `__secretaryRefactorModalBridge`, `__secretaryDailyReviewBridge`, `__secretaryChatPanelBridge`, `__secretaryAttachContextBridge`, `__secretaryAppChromeBridge`, and `__secretaryPrefsAiBridge`.
  - [x] 3.8h **Consolidate Stores & Remove Classic Script Tags**: replace micro-bridge stores in `src/store/` with cohesive domain + UI stores, remove all `<script src="js/app-*.js">` tags from `app.html` / `note-window.html` / `secretary-window.html` and all `__secretary*Bridge` types from `src/types/secretary.d.ts`, and enable the zero-`__secretary*Bridge` check in `3.9b`.
- [x] 3.9 **Add Automated Architecture Guardrail Tests (`tests/unit/architecture-boundaries.test.js`)**
  - [x] 3.9a Assert zero `document.` / `.innerHTML` / `toast(` / `openModal(` / `renderBoard(` references inside `src/services/` and pure core modules.
  - [x] 3.9b Assert zero `dangerouslySetInnerHTML` outside an explicit sanitized-rich-content allowlist, zero `imperativeRefs` imports, and zero `window.__secretary*Bridge` references.
  - [x] 3.9c Assert `app.html`, `note-window.html`, and `secretary-window.html` contain zero inline `onclick=`/`onchange=`/`oninput=`/`ondblclick=` attributes.

---

## Progress log

- 2026-12-14: Plan created from post-migration plain-HTML and business/UI coupling audit. Baseline recorded; implementation not yet started.
- 2026-12-15: [0.1] Built shared `ContextMenu` primitive in `src/components/ui/ContextMenu.tsx` and adopted across `PlannerContextMenu`, `BoardOverlaysHost`, `TodosOverlaysHost`, and `CollabOverlaysHost`.
- 2026-12-15: [0.2] Built shared `ProgressModal` primitive in `src/components/ui/ProgressModal.tsx` and consolidated `MigrationProgressModal`, `PlannerDialogsHost`, `CollabOverlaysHost`, and `NoteEditorOverlaysHost`.
- 2026-12-15: [0.3] Built shared `SearchableCombobox` and `PickerList` primitives in `src/components/ui/SearchableCombobox.tsx` and adopted across `LinkNotePicker`, `AttachContextModal`, `AssociateNoteModal`, and `TodoLinkPickerPopup`.
- 2026-12-15: [0.4] Built `TabBar`, `SegmentedControl`, `EmptyState`, `StatusBanner`, and `TagChip` in `src/components/ui/`; Phase 0 verified with 201 unit test files, Vite build, and 24/24 Playwright E2E tests.
- 2026-12-15: [1.1] Extracted pure `todosBoardSelectors.ts`, replaced `dangerouslySetInnerHTML` in `TodosBoardView` and `TodosOverlaysHost` with `TodoCard`, `EisenhowerMatrixView`, `TodosKanbanView`, `TodosListView`, and `DelegatedGanttView` (202 unit tests + Playwright E2E passing).
- 2026-12-15: [1.2] Migrated Notes Board Map, Tree, and Reader views to declarative JSX in `NotesBoardView.tsx` and removed `state.kind === 'html'` (202 unit tests + 5/5 Notes E2E passing).
- 2026-12-15: [1.3] Built declarative `FocusLaneView.tsx` (`TabBar`, `TagChip`, `EmptyState`), moved `_triggerFocusCelebration()` burst state into `FocusPipHud.tsx`/`focusPipStore.ts` (203 unit tests, Vite build, and 3/3 Playwright notes+smoke tests passing).
- 2026-12-15: [1.4] Separated logic from rendering in `js/app-tutorial.js`, built `tutorialStore.ts`, `TutorialOverlay.tsx`, and `SetupWizardModal.tsx` (204 unit tests, Vite build, and 4/4 Playwright smoke+modals tests passing).
- 2026-12-15: [1.5] Built controlled `PlannerEventModal.tsx` and `PlannerRecurrencePopover.tsx`, deleted `PlannerDynamicModal.tsx` and `openPlannerModal`, refactored `openPlanEventModal` and planner tests (204 unit tests, Vite build, and Playwright planner E2E passing).
- 2026-12-15: [1.6] Replaced the 6 HTML-injected workstream modals with typed React components (`CreateWorkstreamModal`, `AssignTagGroupModal`, `WorkstreamSynthesisModal`, `MeetingPrepBriefingModal`, `ScheduleMeetingModal`, `PostMeetingSyncModal`); deleted `CollabDynamicModal` and `_openCollabDynamicBackdropModal` (typecheck clean, 204 unit test files / 1937 tests, Vite build, and 5/5 Playwright team-panel+modals+smoke passing).
- 2026-12-15: [1.7] Migrated `app-init.js` live `innerHTML` islands into declarative React components (`AppVersionBanner.tsx`, `PrefsAISection.tsx`, `PrefsScheduleSection.tsx`, `cloudSyncDisplay.tsx` + `TopbarNav`/`PrefsGeneralSection`/`PrefsSystemSection`, and `ConnectScreen.tsx`) backed by `appChromeStore.ts` and `prefsStore.ts`; removed all 5 HTML builders from `js/app-init.js` (typecheck clean, 205 unit test files / 1941 tests, Vite build, and 5/5 Playwright specs passing).
- 2026-12-15: [1.8] Expanded `src/components/OmnibarUI.tsx` into full `OmnibarModal` owning `#omnibar-overlay`, dialog container, type selector, input, ghost completion layer, segmented bar + declarative datetime popover, parameter badges, categorized results, and structured `OmnibarPreviewCardView`; reduced `templates/omnibar.html` to `#omnibar-mount-root`, removed `dangerouslySetInnerHTML` and all `innerHTML`/HTML builders from `js/app-omnibar.js`, and added `tests/helpers/mount-omnibar.tsx` (typecheck clean, 205 unit test files / 1945 tests, Vite build, and 3/3 Playwright Omnibar+smoke specs passing).
- 2026-12-16: [1.9] Removed remaining non-React DOM fallbacks & orphaned renderers across `js/app-collab.js` (-3,676 lines), `js/app-dailyreview.js` (-1,393 lines), `js/app-board.js`, `js/app-planner.js`, `js/app-overlay.js`, and `js/app-overlay-modals.js`, added `tests/helpers/mount-dailyreview.tsx`, and migrated Daily Review/Collab/Overlay unit tests to real React components (typecheck clean, 205/205 unit test files / 1945 tests, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-16: [2.1] Created declarative `WindowControls.tsx` (portaled to `document.body`), refactored `useWindowManager.ts` to expose reactive `{ isMaximized, surfaceTone, minimize, toggleMaximize, close }` + `#todo-edit-overlay` observation, removed `#win-*` title writes from `js/app-i18n.js`, and deleted `templates/win-controls.html` (typecheck clean, 205/205 unit tests, Vite build, and 8/8 targeted Playwright E2E passing).
- 2026-12-16: [2.2] Created `FloatingChatWindow.tsx` owning `#floating-secretary-chat`, `#floating-chat-header` (React `onDoubleClick` guarding `chat-window-mode`), `#floating-chat-body`, and 8 resize handles wrapping inline `FloatingChatHeader` + `AIChatPanel`, deleted `templates/floating-chat.html`, and updated chat/topbar tests (typecheck clean, 206/206 unit tests, Vite build, and 3/3 Playwright chat E2E passing).
- 2026-12-16: [2.3] Added `OverlayBackdrop` in `OverlayPrimitives.tsx` (portaled to `document.body`, preserving imperative classes/styles and drag-out backdrop guards), moved backdrop click handlers & `#notes-scroll-hud` click into `NoteEditorOverlay.tsx`, `TodoEditOverlay.tsx`, `TodoMatrixPickerModal.tsx`, and `NotesChrome.tsx`, and deleted `templates/note-editor-overlay.html` and `templates/todo-edit-overlay.html` (typecheck clean, 206/206 unit tests, Vite build, and 8/8 Playwright overlay/review/notes/smoke specs passing).
- 2026-12-16: [2.4] Removed `templates/modals.html`, `templates/omnibar.html`, and `src/components/PortalSlot.tsx`; rendered the full `#screen-connect` / `#screen-main` / panel / modal shell directly in `App.tsx` with `Modal` / `ConfirmModal` / `OmnibarModal` / `KnowledgeGraphModal` / `#note-image-lightbox` portaled to `document.body`; added sync `flushSync` + `__onSecretaryReactMounted` mount coordination and `_hasActiveOrMountingWorkspace()` startup race guard in `js/app-init.js` (typecheck clean, 206/206 unit tests / 1949 tests, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-16: [2.5] Removed remaining stub/inline `<script>` blocks and inline `onload` from `app.html`, `note-window.html`, `secretary-window.html`, and `templates/vendor-scripts.html`; extracted `js/prepaint-boot.js` (with `sw.js` precache), `data-app-mode` / `AppMode` React prop, and `src/services/markdownService.ts` + `markdown-service.test.ts` (typecheck clean, 207/207 unit tests / 1953 tests, Vite build, and 11/11 Playwright specs passing).
- 2026-12-16: [2.6] Inlined remaining stylesheet and vendor/app script tags into `app.html`, `note-window.html`, and `secretary-window.html`; removed `htmlPartialsPlugin` from `vite.config.js`, deleted `templates/` directory, and cleaned `templates/` handling from `bump_version.py`, `check_form_fields.py`, and `tests/helpers/load-html.js` (typecheck clean, 207/207 unit tests / 1953 tests, Vite build with `dist/app.html` at 4.99 kB, and 24/24 Playwright E2E passing).
- 2026-12-16: [3.1] Built typed `src/services/eventBus.ts` + `src/services/eventBusSubscriptions.ts` (wired in `src/main.tsx` and `window.__secretaryEventBus`) with `tests/unit/event-bus.test.ts` (11/11 tests, typecheck clean).
- 2026-12-19: [3.2a-c] Verified in code: `app-storage.js`, `app-firebase-sync.js`, and `app-planner-proposals.js` notify the UI only through the event bus (one `alert()` fallback remains in storage for when the bus is unavailable) and the version comes from `window.__SECRETARY_APP_VERSION__` (typecheck clean, 208/208 unit test files / 1972 tests, Vite build, and 24/24 Playwright E2E passing). 3.2d stays open: the DOM loops are gone from `app-i18n.js`, but `applyLocalizedUI()` still calls `DailyReviewController.localizeUI()`, `updateLLMToolbarVisibility()`, and `updateLocalStorageCardState()`, which write to the DOM.
- 2026-12-19: [3.2d, 3.2 complete] `app-i18n.js` now only sets `<html lang>` and emits events. `ConnectScreen` owns the Local Folder card, `DailyReviewOverlay` owns the review date and Step 5 wording (via `syncReviewContext`), and the AI toolbar refreshes from `settings:changed`; removed `updateLocalStorageCardState()` and `DailyReviewController.localizeUI()`. Also added the missing `secretary-version` tag to `note-window.html` and `secretary-window.html`, enforced by `bump_version.py --check` (typecheck clean, 208/208 unit test files / 1978 tests, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-19: [1.6c] Converted the four workstream views that 1.6 and 1.9 had missed. `js/app-collab.js` (net -1,258 lines) now only supplies data and callbacks to the new components; the AI setup guide (`ChatOnboarding`) is shared with `AIChatPanel`, and React uses the app's `sanitizeHTML` through `src/services/richText.ts`. Fixed along the way: unsanitized scope/scratchpad/AI HTML, a leaked synthesis listener, lost or stale scope text, lost meeting suggestions, hidden late chat replies, and a portfolio copilot that was never told the workstream names (typecheck clean, 212/212 unit test files / 2001 tests, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-20: [3.3] `js/app-state.js` now holds the shared values in repositories: `window.SecretaryState` (notes, todos, planner, collab, settings) and `window.SecretaryUI` (navigation, filter, selection), with typed hooks in `src/store/domain/`, `navigationStore`, `filterStore`, and `selectionStore`. Lists are replaced instead of changed in place, which `tests/unit/domain-lists-not-mutated.test.js` enforces; edits to single entries are announced when their save is requested. Also blocked saves of emptied or half-loaded lists on wipe, sign-out, and folder switch. Not tested in a real Electron window or with a real cloud account (typecheck clean, 220/220 unit test files / 2111 tests, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-20: [3.3 follow-up] Fixed data-safety issues found while reviewing 3.3. Lists are no longer saved from late or outdated loads, and unreadable files are no longer treated as empty. Switching between folder and cloud now reopens the workspace and asks before a folder is moved to the vault. An existing vault's key is never replaced. Changing the passphrase now replaces a wrapped data key instead of re-encrypting the data. Each account has its own IndexedDB data. Other Electron windows save and close before the workspace changes or the app quits. `planner-proposals.json` is only merged into, never cleared, by the app and by the calendar scripts. Escape closes only the topmost overlay. Cloud data and account deletion report success only once the cloud confirms it. Also fixed: workstream, meeting-prep, primary-event and local-date bugs. Checks: typecheck clean, 238/238 unit test files / 2408 tests, Vite build, translations, and 24/24 Playwright E2E passing. Not tested against a real Firebase project.
- 2026-12-21: [3.4 wave 1] Daily review, todo editor, matrix picker, refactor modals, note editor (header, toolbar, overlay, dialogs), and the note, todo, decision, share and template dialogs now render from state. Seven new `SecretaryUI` repositories carry the values that several files share. Fixed along the way: a new task inherited the previous task's subtasks and recurrence, label changes skipped tasks in several workstreams, routed stash items were never deleted, `_assets/` images were missing in AI proposals, Ctrl+Enter submitted clarifications twice, and changing only a note's date was not autosaved. 3.4 stays open: wave 2 (cloud sync, account, preferences, start screen, and the elements listed in `development/migration/3.4-contract.md`) follows after 3.5 (typecheck clean, 244/244 unit test files / 2476 tests, Vite build, and 24/24 Playwright E2E passing)
- 2026-12-21: [3.4a, 3.4b, 3.5a] `js/app-init.js` is split into ten files by area, and their functions take plain arguments instead of reading `#sync-*` / `#prefs-*` fields. The cloud and account dialogs, the preferences, the start screen, the notes toolbars and the top bar render from state. The services of 3.5a are these classic scripts for now; they become typed modules in 3.8. Passphrases typed into a dialog stay in its own React state and are cleared when it closes. Preferences save only fields that have received the stored settings. Fixed along the way: closing the unlock or conflict dialog left the sign-in waiting, the setup dialog opened from preferences showed no step, data deleted from the cloud was uploaded again by other devices, signing in again with an open vault failed, and weeks in the delegated timeline were wrong. 3.4 stays open for the elements listed in `development/migration/3.4-contract.md`, then 3.4d. Not tested with a real Firebase project or in a real Electron window (typecheck clean, 245/245 unit test files / 2548 tests, Vite build, and 24/24 Playwright E2E passing)
- 2026-12-22: [3.4c, 3.4d, 3.4 complete] Converted the remaining 3.4c surfaces to React state: `#screen-connect` / `#screen-main` (`SecretaryUI.navigation.screen`), `switchTab` panel visibility & `#app-main` overflow (`useActiveTab`), PWA install/standalone buttons, floating AI & retro flash topbar indicators (`appChromeStore`), Daily Review integrated tags banner & lock/button states, Note Editor `#edit-title` / `#edit-date` / `#metadata-summary-proposal` / `#note-edit` lock class / `#overlay-validate-note-btn`, `WorkspaceModals` `<datalist>` options & `#nt-priority-pin`, and `createNoteFromBacklink`; removed `reportLegacyValueWrites` and deleted `src/components/ui/imperativeRefs.ts` and `src/components/note-editor/noteEditorCallbacks.ts`. Tag/collaborator pickers (`populateTagEditor`, `populateCollaboratorPicker`) and `lm-*` label manager remain in their childless host/controller boundaries for 3.6. (typecheck clean, translations/version/form-fields clean, 245/245 unit test files / 2547 tests, Vite build, and 24/24 Playwright E2E passing)
- 2026-12-22: [3.5b, 3.5 complete] Extracted startup orchestration into `src/services/bootstrapService.ts`, called `startSecretaryApp()` from `src/main.tsx`, removed `js/app-init.js` from `app.html`, `note-window.html`, and `secretary-window.html`, and deleted `js/app-init.js` (`bootstrap-service.test.ts`, `app-scripts-scope.test.js`, and `app-landing-onboarding-flow.test.js` passing).
- 2026-12-22: [3.6a] Extracted pure `src/services/notesService.ts` and `src/services/todosService.ts` with zero DOM dependencies and DTO-based `createTodoEntry` (`notes-todos-services.test.ts` passing).
- 2026-12-22: [3.8f] Migrated `app-planner.js`, `app-planner-autobalance.js`, `app-planner-proposals.js`, `app-collab.js`, and `app-collab-links.js` to `src/modules/` and retired `__secretaryPlannerBridge`, `__secretaryPlannerContextMenuBridge`, `__secretaryPlannerDialogsBridge`, `__secretaryCollabBridge`, `__secretaryCollabDialogsBridge`, and `__secretaryCollabOverlaysBridge`; also fixed `detectWorkstreamDetailsForNote` in `js/app-overlay.js` passing manual `workstream` into `doesItemMatchWorkstream` (typecheck clean, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-22: [3.8g] Migrated `app-topic-memory.js`, `app-prompts.js`, `app-llm.js`, `app-llm-refactor.js`, `app-dailyreview.js`, `app-overlay-media.js`, `app-overlay-modals.js`, `app-overlay.js`, and `app-chat.js` to `src/modules/` and retired `__secretaryNoteEditorBridge`, `__secretaryNoteEditorModalsBridge`, `__secretaryNoteEditorOverlaysBridge`, `__secretaryNoteInspectorBridge`, `__secretaryLinkNotePickerBridge`, `__secretaryInlineCorrectionMenuBridge`, `__secretaryUncertaintyPopoverBridge`, `__secretaryRefactorModalBridge`, `__secretaryDailyReviewBridge`, `__secretaryChatPanelBridge`, `__secretaryAttachContextBridge`, `__secretaryAppChromeBridge`, and `__secretaryPrefsAiBridge` (typecheck clean, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-22: [3.8h, 3.9b, 3.8 & 3.9 complete] Retired the final `__secretaryToastBridge` and `__secretaryKnowledgeGraphBridge` window bridges, removed all `__secretary*Bridge` declarations from `Window` in `src/types/secretary.d.ts`, verified zero `<script src="js/app-*.js">` tags in `app.html` / `note-window.html` / `secretary-window.html`, and enabled automated `window.__secretary*Bridge` and `js/app-*.js` boundary checks in `tests/unit/architecture-boundaries.test.js` (typecheck clean, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing).
- 2026-12-22: [3.6b] Verified `js/app-calendar-sync.js` has no `#prefs-*`/`#wizard-*` DOM reads and extracted pure `src/services/plannerService.ts` (`planner-service.test.ts` passing).
- 2026-12-22: [3.6c] Extracted pure `src/services/collabService.ts` (colleagues, org hierarchy, workstreams, and decisions filtering) (`collab-service.test.ts` passing).
- 2026-12-22: [3.6d] Extracted pure `src/services/llmService.ts` (JSON extraction, refactor metrics, and endpoint URL normalization) (`llm-service.test.ts` passing).
- 2026-12-22: [3.6e] Extracted pure `src/services/retroService.ts` and deduplicated ISO week & time-allocation logic between `RetroPanel.tsx` and `js/app-retro.js` (`retro-service.test.ts` and `react-retro-panel.test.tsx` passing).
- 2026-12-22: [3.6f, 3.6 complete] Isolated `contenteditable` DOM boundary in `src/components/note-editor/useRichTextEditor.ts` (adopted in `NoteEditorBody.tsx`) and extracted pure `src/services/noteEditorService.ts` (`note-editor-service.test.ts` passing).
- 2026-12-22: [3.7a, 3.7 complete] Added `src/services/platformGateway.ts` and routed `TrashBinModal`, `FocusPipHud`, `RetroPanel`, `TopbarNav`, `NoteEditorHeader`, `CloudSyncSetupModal`, and `passphraseStrength` through it with zero direct `StorageAPI` / `FirebaseSyncService` / `AppBridge` calls in React components.
- 2026-12-22: [3.9a, 3.9c, partial 3.9b] Added `tests/unit/architecture-boundaries.test.js` enforcing zero DOM/UI calls in pure `src/services/`, zero `imperativeRefs` imports, zero direct `StorageAPI`/`FirebaseSyncService`/`AppBridge` references in `src/components/`, allowlisted `dangerouslySetInnerHTML`, and zero inline HTML handlers in entry shells. Step 3.8 (migrating the 47 classic `js/app-*.js` scripts to ES modules and retiring the 39 `window.__secretary*Bridge` definitions) and the final `window.__secretary*Bridge` check in 3.9b remain open.
- 2026-12-22: [3.8a] Added `registerEsModuleShim` dual-mode support to `tests/helpers/load-globals.js` (`load-globals-dual-mode.test.ts` passing).
- 2026-12-22: [3.8b] Migrated `app-popover-manager.js` (`src/modules/popoverManager.ts`), `app-pwa.js` (`src/modules/pwaManager.ts`), `app-icons.js` (`src/modules/appIcons.ts`), `app-graph-view.js` (`src/modules/knowledgeGraph.ts`), `app-retro.js` (`src/modules/retro.ts`), and `app-tutorial.js` (`src/modules/tutorial.ts`) to ES modules, retired `__secretaryRetroBridge`, `__secretaryRetroHoverBridge`, `__secretaryRetroService`, and `__secretaryTutorialBridge`, and verified typecheck, translations/version/form-fields, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing.
- 2026-12-22: [3.8c] Migrated `app-i18n.js` (`src/modules/i18n.ts`), `app-crypto.js` (`src/modules/cryptoEngine.ts`), `app-image-optimizer.js` (`src/modules/imageOptimizer.ts`), `app-sync-pipeline.js` (`src/modules/syncPipeline.ts`), `app-idb.js` (`src/modules/vaultIdb.ts`), `app-fs.js` (`src/modules/fs.ts`), `app-platform.js` (`src/modules/platform.ts`), `app-state.js` (`src/modules/appState.ts`), `storage-migration.js` (`src/modules/storageMigration.ts`), `app-utils.js` (`src/modules/utils.ts`), `app-storage.js` (`src/modules/storageApi.ts`), and `app-firebase-sync.js` (`src/modules/firebaseSync.ts`) to ES modules, retired `__secretaryDialogBridge`, moved `__onSecretaryReactMounted` into `js/prepaint-boot.js`, and verified typecheck, translations/version/form-fields, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing.
- 2026-12-22: [3.8d] Migrated `app-settings.js`, `app-shell.js`, `app-window-sync.js`, `app-demo-workspace.js`, `app-exit.js`, `app-workspace.js`, `app-cloud-setup.js`, `app-cloud-account.js`, `app-prefs.js`, and `app-calendar-sync.js` to ES modules under `src/modules/`, retired `__secretaryMigrationProgressBridge`, `__secretaryPrefsBridge`, and `__secretaryPrefsScheduleBridge`, and verified typecheck, translations/version/form-fields, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing.
- 2026-12-22: [3.8e] Migrated `app-stash-service.js` (`src/modules/stashService.ts`), `app-focus.js` (`src/modules/focus.ts`), `app-omnibar.js` (`src/modules/omnibar.ts`), `app-notes.js` (`src/modules/notes.ts`), `app-todos-board.js` (`src/modules/todosBoard.ts`), and `app-board.js` (`src/modules/board.ts`) to ES modules, retired `__secretaryWorkspaceBoardBridge`, `__secretaryBoardOverlaysBridge`, `__secretaryTodosOverlaysBridge`, `__secretaryNotesChromeBridge`, `__secretaryNotesToolbarBridge`, `__secretaryFocusPipBridge`, `__secretaryQuickStashBridge`, `__secretaryTrashBinBridge`, and `__secretaryOmnibarBridge`, and verified typecheck, translations/version/form-fields, 254/254 unit test files, Vite build, and 24/24 Playwright E2E passing.
