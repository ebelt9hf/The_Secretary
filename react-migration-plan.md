# React Migration & Component Reuse Plan

Goal: remove the legacy vanilla-JS UI building (`js/app-*.js` using `innerHTML` / `createElement` /
`getElementById`) in stages, and consolidate duplicated React UI into shared, composable components.

> **Agent instructions:** after finishing any task, tick its checkbox (`[x]`), add the date and a one-line
> note under "Progress log". Never tick a box before `python3 development/check_translations.py`,
> `npm test` and `npm run build` pass (plus `npm run test:e2e` for UI changes).
> Migrate **one screen per change**; move logic out of DOM code *before* rewriting rendering.

## Baseline (2026-12-12 scan)

| Metric | Value |
|---|---|
| Legacy `js/app-*.js` lines | ~114,000 |
| React lines in `src/` | ~20,000 |
| `<PortalSlot>` modals | 54 |
| Hand-written `.modal` shells | 28 |
| Hand-written `modal-actions` footers | 24 |
| Duplicated open/close effects (display, `active`, backdrop click, Escape) | 3 (`TrashBinModal`, `QuickStashModal`, `KnowledgeGraphModal`) |
| `<ModalHeader>` usages | 4 |

## Phase 1 – Shared modal infrastructure

- [x] 1.1 Write this plan
- [x] 1.2 `useOverlayLifecycle(slotId, isOpen, onClose)` hook (display/`active`/`closing`, backdrop click, Escape) + unit tests
- [x] 1.3 `<Modal>` shell component (`size` presets, `className`, `data-*`, `ariaLabelledBy`) + `ModalBody` / `ModalFooter` + unit tests
- [x] 1.4 Migrate `TrashBinModal` to hook + `Modal`
- [x] 1.5 Migrate `QuickStashModal` to hook + `Modal`
- [x] 1.6 Migrate `KnowledgeGraphModal` to hook (keeps its custom body)
- [x] 1.7 Migrate remaining `PortalSlot` modals' shells to `<Modal>` (24 shells in `WorkspaceModals`, `CloudSyncModals`, `RefactorModals`, `AccountModals`; intentionally left: empty imperative `modal-attach-context` and non-`.modal` `note-image-lightbox`)
- [x] 1.8 Use `ModalHeader` / `ModalCloseButton` for all remaining `<h2>` titles and `overlay-close-btn` copies
  - [x] 1.8a Hand-rolled close buttons in `TrashBinModal`, `QuickStashModal`, `KnowledgeGraphModal` -> `ModalCloseButton`
  - [x] 1.8b Remaining `<h2>` headers -> `ModalHeader` (extended `ModalHeader` with `plainIcon`, `iconStyle`, `titleStyle`; migrated all 8 `cloud-sync/` modals, `TrashBinModal`, `QuickStashModal`, and 4 close-button modals in `WorkspaceModals`)
  - [x] 1.8c `overlay-close-btn` copies (done with 1.11)
- [x] 1.9 Add `role="dialog"`, `aria-modal`, focus trap to `Modal` (`useFocusTrap`: initial focus, Tab wrap, focus restore)
- [x] 1.10 Variants: `ConfirmModal`, `FormModal`, `PasswordPromptModal`
  - [x] 1.10a `ConfirmModal` + `DialogButton` (`ui/ConfirmModal.tsx`), used by the 4 `AccountModals` dialogs
  - [x] 1.10b Apply `ConfirmModal`/`DialogButton` to confirm-style dialogs in `CloudSyncModals` / `WorkspaceModals` (`RevertCleanupModal`, `modal-delete-workstream`, and `DialogButton` actions across form modals)
  - [x] 1.10c `FormModal` (`ui/FormModal.tsx`), adopted by `CloudPasswordResetModal`, `CloudLinkEmailModal`, `CloudSyncUnlockModal`, and `CloudPasswordRotateModal` (all password prompts use `FormModal` + `PasswordField`, so no separate `PasswordPromptModal` wrapper needed)
- [x] 1.11 `OverlayPanel` / `OverlayCloseButton` / `OverlayIconButton` (`ui/OverlayPrimitives.tsx`) used by `TodoEditOverlay`, `TodoMatrixPickerModal`, `NoteEditorOverlay`; 5 of 7 `NoteEditorHeader` icon buttons migrated (share/history keep an inline style; migrate with a `style` prop later). `OverlayHeader` deliberately not extracted: the three headers differ too much
- [x] 1.12 Split `CloudSyncModals.tsx` (3.1k lines) into one file per modal (`modals/cloud-sync/*.tsx`, 8 files; `CloudSyncModals` is now a 28-line aggregator). Largest remaining: `CloudSyncSetupModal` (1.7k lines) -> split into wizard steps later

## Phase 2 – Legacy-built modals and dialogs to React

- [x] 2.1 Inventory legacy dialogs in `app-overlay-modals.js`, `app-utils.js`, `app-init.js` (`js/app-utils.js`: `showConfirmDialog`/`showPromptDialog`/`showAlertDialog`; `js/app-init.js`: `showMigrationProgressDialog` / `#migration-progress-overlay`; `js/app-overlay-modals.js`: `openModal`/`closeModal` helpers + note editor inspector pane & link-note picker)
- [x] 2.2 Migrate `app-overlay-modals.js` (3.5k lines, ~180 DOM-building calls)
  - [x] 2.2a `openLinkNotePicker` / `closeLinkNotePicker` migrated to `LinkNotePicker` + `linkNotePickerStore` + `__secretaryLinkNotePickerBridge`
  - [x] 2.2b-1 `#nested-note-overlay` and `#overlay-images-strip` (`js/app-overlay-modals.js` `openNestedNote`/`closeNestedNoteOverlay`/`syncImageStrip`) migrated to `NoteEditorOverlay` + `NoteEditorMetadata` + `noteEditorHostStore` (`__secretaryNoteEditorBridge`)
  - [x] 2.2b-2 `#overlay-right-panel` & `#overlay-inspector-resize-handle` (`js/app-overlay-modals.js` `renderInspectorPanel`) migrated to `NoteInspectorPanel` + `noteInspectorStore` (`__secretaryNoteInspectorBridge`)
- [x] 2.3 Migrate dialogs built in `app-utils.js` / `app-init.js` (`showConfirmDialog`/`showPromptDialog`/`showAlertDialog`/`showUnsavedChangesDialog` now React-driven via `SystemDialogHost` + `dialogStore` + `__secretaryDialogBridge`; `showMigrationProgressDialog` via `MigrationProgressModal` + `migrationProgressStore` + `__secretaryMigrationProgressBridge`, each keeping a DOM fallback for isolated non-React unit tests)
- [x] 2.4 Remove window.* open/close shims no longer used (removed dead `#decision-action-popover` & `openAiConversationInInspector`/`closeAiConversationLane` shims; `window.openModal`/`window.closeModal` remain in active use across modal controllers until Phase 5.1)

## Phase 3 – Panels with React shells

- [x] 3.1 Prefs sections (shared `PrefsSection` / `SettingRow`)
  - [x] 3.1a `PrefsSection` & `SettingRow` (`ui/PrefsPrimitives.tsx`) + adopted in `PrefsAppearanceSection` and `PrefsGeneralSection`
  - [x] 3.1b Adopt `PrefsSection` / `SettingRow` in `PrefsAISection`, `PrefsScheduleSection`, `PrefsSystemSection`
- [x] 3.2 Retro panel (`RetroPanel` + `RetroHoverCard` + `retroHoverStore` + `__secretaryRetroHoverBridge` in `TopbarNav`; only `notifyDailyReviewNoteChanged` live HTML refresh remains in `js/app-retro.js`, with DOM fallback retained for non-React unit tests)
- [x] 3.3 Daily review (`app-dailyreview.js`, ~166 DOM calls)
  - [x] 3.3a Daily Review guided tour modal (`#dr-guided-tour-modal`) migrated to `DailyReviewGuidedTourModal` + `dailyReviewStore` (`__secretaryDailyReviewBridge.openGuidedTour`/`closeGuidedTour`)
  - [x] 3.3b Step 5 Workstream Updates (`#dr-ai-workstream-updates-list`) & Meeting Summaries (`#dr-ai-meeting-summaries-list`) migrated to `DailyReviewOverlay` + `dailyReviewStore` (`__secretaryDailyReviewBridge.syncStep5WorkstreamUpdates`/`syncStep5MeetingSummaries`)
  - [x] 3.3c Step 1 Stash Routing Grid (`#stash-routing-grid`) & Step 5 AI Suggestions (`#dr-ai-suggestions-list`) migrated to `DailyReviewOverlay` / `DailyReviewStep5Suggestions` + `dailyReviewStore` (`__secretaryDailyReviewBridge.syncStep1StashItems`/`syncStep5Suggestions`)
  - [x] 3.3d Step 3 notes/unassociated blocks (`#dr-notes-to-review-list`) & integrated proposal subpanels (`#dr-integrated-questions-container`, `#dr-integrated-actions-container`) migrated to `DailyReviewStep3NotesList` / `DailyReviewOverlay` + `dailyReviewStore` (`#dr-planner-qa-content` reparents `#planner-panel`, tracked in Phase 4.1)
- [x] 3.4 Chat panel (`app-chat.js`)
  - [x] 3.4a Agent Guide card (`#agent-guided-tour-modal`) migrated to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.toggleAgentGuide`)
  - [x] 3.4b Chat history list (`#chat-history-list`) migrated to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncHistoryList`)
  - [x] 3.4c Chat attachments strip (`#chat-attachments-container`) migrated to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncAttachments`)
  - [x] 3.4d Attach Context modal (`#modal-attach-context`, `js/app-chat.js`) migrated to `AttachContextModal` + `attachContextStore` + `__secretaryAttachContextBridge`
  - [x] 3.4e Autocomplete (`#chat-autocomplete-popup`) and Clarifying Questions (`#chat-questions-popup`) popups migrated to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncAutocomplete` / `syncQuestionsPopup`)
  - [x] 3.4f Chat messages feed (`#chat-messages-container`, `js/app-chat.js` `renderMessages`/`copyMessageText`) migrated to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncMessages`)
  - [x] 3.4g Verified `#inspector-chat-*` / `mountAiConversationLaneInInspector` is dead superseded code (zero callers; overridden by empty no-op in `js/app-llm.js`)
- [x] 3.5 LLM UI (`app-llm.js`, `app-llm-refactor.js`)
  - [x] 3.5a Uncertainty hover card (`#uncertainty-hover-popover`, `js/app-llm-refactor.js` `setupUncertaintyHoverCards`) migrated to `UncertaintyHoverPopover` + `uncertaintyPopoverStore` (`__secretaryUncertaintyPopoverBridge`)
  - [x] 3.5b Refactor modals dynamic panels (`#refactor-questions-list`, `#refactor-topic-memory-badge`, `#refactor-topic-split-container`, `#refactor-tags-container`, `#refactor-scratchpad-content`) migrated to `RefactorModals` + `refactorModalStore` (`__secretaryRefactorModalBridge`)
  - [x] 3.5c `app-llm.js` note AI inspection/analysis UI & AI check controls
  - [x] 3.5d `app-llm.js` selection menu / inline diff actions (`#ai-ask-floating-menu`, inline diff controls)

## Phase 4 – Heavy surfaces

- [x] 4.1 Planner (`app-planner.js`, `app-planner-autobalance.js`, `app-planner-proposals.js`)
  - [x] 4.1a Planner dialogs, progress overlays, and shortcuts modal (`showPlannerNoteGenerationProgress`, `showPlannerBlocCreationProgress`, `showPlannerDeleteConfirmDialog`, `showScopePromptDialog`, `openPlannerShortcutsModal`) migrated to `PlannerDialogsHost` + `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`)
  - [x] 4.1b Planner context menus (`showPlannerEventContextMenu`, `showPlannerEmptyContextMenu`, `closePlannerContextMenu`) migrated to `PlannerContextMenu` + `plannerContextMenuStore` (`__secretaryPlannerContextMenuBridge`)
  - [x] 4.1c Planner side pane lists (`renderUnscheduledTodos`, `renderNotDoneTodos`) & right sidebar inspector (`renderPlannerInspector`) migrated to `PlannerSideTodoList` / `PlannerInspector` + `plannerStore` (`__secretaryPlannerBridge.syncUnassignedTodos`/`syncNotDoneTodos`/`syncInspector`)
  - [x] 4.1d Planner modals (`openPlannerModal`, `openPlanEventModal`, `openPlannerSeriesModal`, `openContinueWorkModal`, `openPlannerRecurrenceOverlay`, `openPlannerAutoBalanceModal`)
    - [x] 4.1d-1 `openPlannerAutoBalanceModal` & `togglePlannerMoreDropdown`/`closePlannerMoreDropdown` (`js/app-planner-autobalance.js`) migrated to `PlannerAutoBalanceModal` + `PlannerMoreDropdown` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`)
    - [x] 4.1d-2 `openContinueWorkModal` (`js/app-planner.js`) migrated to `PlannerContinueWorkModal` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`)
    - [x] 4.1d-3 `openPlannerSeriesModal` / `closePlannerSeriesModal` (`js/app-planner.js`) migrated to `PlannerSeriesModal` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`)
    - [x] 4.1d-4 `openPlannerModal` / `closePlannerDynamicModal` (`js/app-planner.js`) migrated to `PlannerDynamicModal` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`), backing `openPlanEventModal` and `#pe-recurrence-overlay` inside the React portal shell
  - [x] 4.1e Planner calendar grid (`renderCalendarGrid`, `renderEmptyPlannerSlotsHTML`, `renderPlannerEventsForDayHTML`) migrated to `PlannerCalendarGrid` + `PlannerPanel` (`__secretaryPlannerBridge.syncGrid`)
- [ ] 4.2 Collab (`app-collab.js`, `app-collab-links.js`)
- [ ] 4.3 Boards / todos (`app-board.js`, `app-todos-board.js`)
- [ ] 4.4 Notes editor (`app-overlay.js`, `app-overlay-media.js`, `app-notes.js`)

## Phase 5 – Remove the bridge

- [ ] 5.1 Replace `window.*` UI APIs with hooks / store
- [ ] 5.2 Delete `app-bridge.js`; keep only non-UI logic modules

## Progress log

- 2026-12-12: Plan created; Phase 1 started.
- 2026-12-12: Items 1.2-1.6 done. Added `src/hooks/useOverlayLifecycle.ts`, `src/components/ui/Modal.tsx`
  (`Modal`, `ModalBody`, `ModalFooter`) and `tests/unit/react-modal-shell.test.tsx` (12 tests).
  `TrashBinModal`, `QuickStashModal` and `KnowledgeGraphModal` migrated (-~100 duplicated lines).
  Verified: translations check OK, `npm run test:unit` 163 files / 1799 tests pass, `npm run build` OK, `tsc` clean,
  `npm run test:e2e` 24/24 pass. Note: E2E needs localhost access (blocked in the sandbox; run unsandboxed).
- 2026-12-12: 1.7 done. 24 modal shells now use `<Modal>`. Verified: tsc, 1799 unit tests, build, E2E 24/24.
- 2026-12-12: 1.8a and 1.9 done (6 new unit tests; Knowledge Graph test updated: close button accessible name is now "Close dialog"). Verified: tsc, 1805 unit tests, build, E2E 24/24.
- 2026-12-12: 1.10a done. `ConfirmModal`/`DialogButton` added (2 unit tests); `AccountModals` rewritten on top of them (~170 fewer lines). Verified: tsc, 1807 unit tests, build, E2E 24/24.
- 2026-12-12: 1.12 done. Mechanical split, no behavior change. Verified: tsc, 1807 unit tests, build, E2E 24/24.
- 2026-12-12: 1.11 and 1.8c done (4 new unit tests). Verified: tsc, 1811 unit tests, build, E2E 24/24.
- 2026-12-13: 1.8b and 1.8 done. Extended `ModalHeader` (`plainIcon`, `iconStyle`, `titleStyle`, +1 unit test) and adopted across all 8 `cloud-sync/` modals, `TrashBinModal`, `QuickStashModal`, and 4 `WorkspaceModals` headers. Verified: tsc, check_translations, 1812 unit tests, build, E2E 24/24.
- 2026-12-13: 1.10b, 1.10c, and 1.10 done — Phase 1 complete. Added `FormModal` (`ui/FormModal.tsx`, +2 unit tests), made `DialogButton.onClick` optional, adopted `FormModal`/`ModalFooter`/`DialogButton` across `CloudPasswordResetModal`, `CloudLinkEmailModal`, `CloudSyncUnlockModal`, `CloudPasswordRotateModal`, `RevertCleanupModal`, and `modal-delete-workstream`. Verified: tsc, check_translations, 1814 unit tests, build, E2E 24/24.
- 2026-12-13: 2.1 and 2.3 done. Inventoried legacy dialogs; added `src/store/dialogStore.ts` + `src/components/SystemDialogHost.tsx` + `__secretaryDialogBridge` and delegated `showConfirmDialog`/`showPromptDialog`/`showAlertDialog` in `js/app-utils.js` (+5 unit tests in `react-system-dialog.test.tsx`). Verified: tsc, check_translations, 1819 unit tests, build, E2E 24/24.
- 2026-12-13: Completed remainder of 2.3. Extended `SystemDialogHost` for `showUnsavedChangesDialog` (+1 unit test) and added `src/store/migrationProgressStore.ts` + `src/components/MigrationProgressModal.tsx` (`__secretaryMigrationProgressBridge`) for `showMigrationProgressDialog` in `js/app-init.js` (+2 unit tests). Verified: tsc, check_translations, 1822 unit tests, build, E2E 24/24.
- 2026-12-13: 2.2a done. Migrated `openLinkNotePicker` / `closeLinkNotePicker` (`js/app-overlay-modals.js`) to `src/store/linkNotePickerStore.ts` + `src/components/LinkNotePicker.tsx` + `__secretaryLinkNotePickerBridge` (+4 unit tests in `react-link-note-picker.test.tsx`). Verified: tsc, check_translations, check_form_fields, 1826 unit tests, build, E2E 24/24.
- 2026-12-13: 3.1a done. Added `PrefsSection` & `SettingRow` (`src/components/ui/PrefsPrimitives.tsx`, +2 unit tests in `react-prefs-primitives.test.tsx`) and adopted them across `PrefsAppearanceSection` and `PrefsGeneralSection`. Verified: tsc, check_translations, check_version, check_form_fields, 1828 unit tests, build, E2E 24/24.
- 2026-12-13: 3.1b and 3.1 done. Extended `SettingRow` (`labelId`, `rowRef`, `hintId`, `hintStyle`) and adopted `PrefsSection`/`SettingRow` across `PrefsAISection`, `PrefsScheduleSection`, and `PrefsSystemSection`. Verified: tsc, npm test (170 files / 1828 tests), build, E2E 24/24.
- 2026-12-13: 3.2 done. Migrated `#retro-hover-card` (`js/app-retro.js`) to `src/store/retroHoverStore.ts` + `src/components/RetroHoverCard.tsx` (`__secretaryRetroHoverBridge`) mounted in `TopbarNav` (+2 unit tests in `react-retro-hover-card.test.tsx`). Verified: tsc, npm test (171 files / 1830 tests), build, E2E 24/24.
- 2026-12-13: 3.4a done. Migrated `#agent-guided-tour-modal` (`js/app-chat.js`) to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.toggleAgentGuide`, +1 unit test in `react-chat-panel.test.tsx`). Verified: tsc, npm test (171 files / 1831 tests), build, E2E 24/24.
- 2026-12-13: 3.4b done. Migrated `#chat-history-list` (`js/app-chat.js` `renderHistoryList`) to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncHistoryList`, +1 unit test in `react-chat-panel.test.tsx`). Verified: tsc, npm test (171 files / 1832 tests), build, E2E 24/24.
- 2026-12-13: 3.4c done. Migrated `#chat-attachments-container` (`js/app-chat.js` `renderAttachments`) to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncAttachments`, +1 unit test in `react-chat-panel.test.tsx`). Verified: tsc, npm test (171 files / 1833 tests), build, E2E 24/24.
- 2026-12-13: 3.4d done. Migrated `#modal-attach-context` (`js/app-chat.js` `openAttachModal`/`closeAttachModal`/`switchModalTab`/`handleModalSearchInput`/`renderAttachModalContents`/`renderModalSearchResults`) to `src/store/attachContextStore.ts` + `src/components/modals/AttachContextModal.tsx` (`__secretaryAttachContextBridge`) wired in `WorkspaceModals` (+3 unit tests in `react-attach-context-modal.test.tsx`). Verified: tsc, npm test (172 files / 1836 tests), build, E2E 24/24.
- 2026-12-13: 3.4e done. Migrated `#chat-autocomplete-popup` and `#chat-questions-popup` (`js/app-chat.js`) to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncAutocomplete` / `syncQuestionsPopup`) with 5 localized translation keys in `js/translations.js` (+2 unit tests in `react-chat-panel.test.tsx`). Verified: tsc, npm test (172 files / 1838 tests), build, E2E 24/24.
- 2026-12-13: 3.4f done. Migrated `#chat-messages-container` (`js/app-chat.js` `renderMessages`/`copyMessageText`) to `AIChatPanel` + `chatPanelStore` (`__secretaryChatPanelBridge.syncMessages`, +1 unit test in `react-chat-panel.test.tsx`). Verified: tsc, npm test (172 files / 1839 tests), build, E2E 24/24.
- 2026-12-13: 3.4 complete & 3.3a done. Confirmed `#inspector-chat-*` / `mountAiConversationLaneInInspector` is dead superseded code in `app-chat.js`; migrated Daily Review `#dr-guided-tour-modal` to `DailyReviewGuidedTourModal` + `dailyReviewStore` (`__secretaryDailyReviewBridge.openGuidedTour`/`closeGuidedTour`, +1 unit test in `react-daily-review-overlay.test.tsx`). Verified: tsc, npm test (172 files / 1840 tests), build, E2E 24/24.
- 2026-12-13: 3.3b done. Migrated Step 5 `#dr-ai-meeting-summaries-list` & `#dr-ai-workstream-updates-list` (`js/app-dailyreview.js`) to `DailyReviewOverlay` + `dailyReviewStore` (`__secretaryDailyReviewBridge.syncStep5MeetingSummaries`/`syncStep5WorkstreamUpdates`, +1 unit test in `react-daily-review-overlay.test.tsx`). Verified: tsc, npm test (172 files / 1841 tests), build, E2E 24/24.
- 2026-12-13: 3.3c done. Migrated Step 1 `#stash-routing-grid` and Step 5 `#dr-ai-suggestions-list` (`js/app-dailyreview.js`) to `DailyReviewOverlay` + `DailyReviewStep5Suggestions` + `dailyReviewStore` (`__secretaryDailyReviewBridge.syncStep1StashItems`/`syncStep5Suggestions`) with 7 localized tooltip/prompt keys in `js/translations.js` (+1 unit test in `react-daily-review-overlay.test.tsx`). Verified: tsc, npm test (172 files / 1842 tests), build, E2E 24/24.
- 2026-12-13: 3.3d and 3.3 done. Migrated Step 3 `#dr-notes-to-review-list`, `#dr-integrated-questions-container`, and `#dr-integrated-actions-container` (`js/app-dailyreview.js`) to `DailyReviewStep3NotesList` + `DailyReviewOverlay` + `dailyReviewStore` (`__secretaryDailyReviewBridge.syncStep3NotesList`/`syncStep3IntegratedQuestions`/`syncStep3IntegratedActions`) with 4 tooltip keys in `js/translations.js` (+1 unit test in `react-daily-review-overlay.test.tsx`). Verified: tsc, npm test (172 files / 1843 tests), build, E2E 24/24.
- 2026-12-13: 3.5a done. Migrated `#uncertainty-hover-popover` (`js/app-llm-refactor.js` `setupUncertaintyHoverCards`) to `src/store/uncertaintyPopoverStore.ts` + `src/components/UncertaintyHoverPopover.tsx` (`__secretaryUncertaintyPopoverBridge`) mounted in `App.tsx` with 3 localized tooltip/label keys in `js/translations.js` (+2 unit tests in `react-uncertainty-hover-popover.test.tsx`). Verified: tsc, npm test (173 files / 1845 tests), build, E2E 24/24.
- 2026-12-13: 3.5b done. Migrated `#refactor-questions-list`, `#refactor-topic-memory-badge`, `#refactor-topic-split-container`, `#refactor-tags-container`, and `#refactor-scratchpad-content` (`js/app-llm-refactor.js`) to `RefactorModals` + `src/store/refactorModalStore.ts` (`__secretaryRefactorModalBridge`, +2 unit tests in `react-refactor-modals.test.tsx`). Verified: tsc, npm test (174 files / 1847 tests), build, E2E 24/24.
- 2026-12-13: 3.5c done. Migrated Prefs AI test card & model discovery (`#prefs-ai-test-status`, `#prefs-ai-test-result`, `#prefs-ai-model-list`, `#btn-test-ai-connection`) to `PrefsAISection` + `prefsStore` (`__secretaryPrefsAiBridge`), and delegated Note Editor AI action button state (`#btn-ai-analyze`, `#btn-ai-refactor`, `#btn-generate-summary-ai`) in `NoteEditorBody` + `noteEditorHostStore` (`__secretaryNoteEditorBridge.syncAiControls`) with `setupWizard.selectDiscoveredModelTooltip` in `js/translations.js` (+2 unit tests). Verified: tsc, npm test (174 files / 1849 tests), build, E2E 24/24.
- 2026-12-13: 3.5d and 3.5 done — Phase 3 complete. Migrated `.inline-correction-popup-menu` (`js/app-llm.js` `showInlineCorrectionMenu`/`closeInlineCorrectionMenu`) to `src/store/inlineCorrectionMenuStore.ts` + `src/components/InlineCorrectionMenu.tsx` (`__secretaryInlineCorrectionMenuBridge`) mounted in `App.tsx` with `llm.reject`/`llm.rejectCorrection` in `js/translations.js` (+2 unit tests in `react-inline-correction-menu.test.tsx`). Confirmed `#ai-ask-floating-menu` was already superseded/removed and inline diff wrappers inside `#edit-textarea` (`contenteditable`) intentionally remain DOM-inserted inside the childless editor node. Verified: tsc, npm test (175 files / 1851 tests), build, E2E 24/24.
- 2026-12-13: 2.2b-1 done. Migrated `#nested-note-overlay` (`openNestedNote`/`closeNestedNoteOverlay`) and `#overlay-images-strip` (`syncImageStrip`, extracting `focusNoteImageFromStrip`/`removeNoteImageFromStrip`) in `js/app-overlay-modals.js` to `NoteEditorOverlay`, `NoteEditorMetadata`, and `noteEditorHostStore` (`__secretaryNoteEditorBridge.syncNestedNote`/`syncImageStrip`), while keeping DOM fallbacks for non-React unit tests (+2 unit tests in `react-note-editor-overlay.test.tsx`). Verified: tsc, npm test (175 files / 1853 tests), build, E2E 24/24.
- 2026-12-13: 2.2b-2 and 2.2 done. Migrated `#overlay-right-panel` and `#overlay-inspector-resize-handle` (`js/app-overlay-modals.js` `renderInspectorPanel`) to `src/store/noteInspectorStore.ts` + `src/components/note-editor/NoteInspectorPanel.tsx` (`__secretaryNoteInspectorBridge`) with 7 localized keys in `js/translations.js` and non-React DOM fallbacks preserved (+3 unit tests in `react-note-inspector-panel.test.tsx`). Verified: tsc, npm test (176 files / 1856 tests), build, E2E 24/24.
- 2026-12-13: 2.4 done — Phase 2 complete. Removed dead `#decision-action-popover` shims (`window.closeDecisionPopover`, `window.saveDecisionFromPopover`, `window.deleteDecisionFromNote`, and `activeDecisionElement`) from `js/app-overlay-modals.js` and unused `window.openAiConversationInInspector`/`window.closeAiConversationLane` exports from `js/app-llm.js`; `window.openModal`/`window.closeModal` remain active until Phase 5.1. Verified: tsc, npm test (176 files / 1856 tests), build, E2E 24/24.
- 2026-12-13: 4.1a done. Migrated Planner progress overlays (`showPlannerNoteGenerationProgress`, `showPlannerBlocCreationProgress` via shared `_createPlannerProgressDialog`), recurrence scope prompt (`showScopePromptDialog`), delete confirmation (`showPlannerDeleteConfirmDialog`), and keyboard shortcuts modal (`openPlannerShortcutsModal` in `js/app-planner-autobalance.js`) to `src/store/plannerDialogsStore.ts` + `src/components/PlannerDialogsHost.tsx` (`__secretaryPlannerDialogsBridge`) with 13 localized keys in `js/translations.js` and non-React DOM fallbacks preserved (+4 unit tests in `react-planner-dialogs.test.tsx`). Verified: tsc, npm test (177 files / 1860 tests), build, E2E 24/24.
- 2026-12-13: 4.1b done. Migrated Planner event and empty-slot context menus (`showPlannerEventContextMenu`, `showPlannerEmptyContextMenu`, `closePlannerContextMenu` in `js/app-planner.js`) to `src/store/plannerContextMenuStore.ts` + `src/components/PlannerContextMenu.tsx` (`__secretaryPlannerContextMenuBridge`, mounted in `src/App.tsx`) with viewport-clamped positioning, SVG icons, arrow-key navigation, Escape/deferred outside-click dismissal, 10 localized 15-language keys in `js/translations.js`, and non-React DOM fallbacks preserved (+3 unit tests in `react-planner-context-menu.test.tsx`). Verified: tsc, npm test (178 files / 1863 tests), build, E2E 24/24.
- 2026-12-13: 4.1c done. Migrated Planner virtualized side pane todo lists (`renderUnscheduledTodos`, `renderNotDoneTodos`) and right sidebar block details inspector (`renderPlannerInspector`) in `js/app-planner.js` to `src/components/planner/PlannerSideTodoList.tsx` + `src/components/planner/PlannerInspector.tsx` inside `PlannerPanel` via `plannerStore` (`__secretaryPlannerBridge.syncUnassignedTodos`/`syncNotDoneTodos`/`syncInspector`), with 3 localized 15-language keys in `js/translations.js` and non-React DOM fallbacks preserved (+2 unit tests in `react-planner-side-and-inspector.test.tsx`). Verified: tsc, npm test (179 files / 1865 tests), build, E2E 24/24.
- 2026-12-13: 4.1d-1 done. Migrated `openPlannerAutoBalanceModal` and `togglePlannerMoreDropdown`/`closePlannerMoreDropdown` (`js/app-planner-autobalance.js`) to `src/components/planner/PlannerAutoBalanceModal.tsx` + `src/components/planner/PlannerMoreDropdown.tsx` hosted by `PlannerDialogsHost` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge`), with 6 localized 15-language tooltip keys in `js/translations.js` and non-React DOM fallbacks preserved (+2 unit tests in `react-planner-autobalance-and-more.test.tsx`). Verified: tsc, npm test (180 files / 1867 tests), build, E2E 24/24.
- 2026-12-13: 4.1d-2 done. Migrated `openContinueWorkModal` (`js/app-planner.js`) to `src/components/planner/PlannerContinueWorkModal.tsx` hosted by `PlannerDialogsHost` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge.openContinueWork`/`closeContinueWork`), with 9 localized 15-language tooltip/error keys in `js/translations.js` and non-React DOM fallback preserved (+2 unit tests in `react-planner-continue-work-modal.test.tsx`). Verified: tsc, npm test (181 files / 1869 tests), build, E2E 24/24.
- 2026-12-13: 4.1d-3 done. Migrated `openPlannerSeriesModal` / `closePlannerSeriesModal` (`js/app-planner.js`) to `src/components/planner/PlannerSeriesModal.tsx` hosted by `PlannerDialogsHost` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge.openSeriesModal`/`closeSeriesModal`), extracting `_initPlannerSeriesModalWidgets`, adding 3 localized 15-language tooltip keys in `js/translations.js`, and preserving the non-React DOM fallback (+2 unit tests in `react-planner-series-modal.test.tsx`). Verified: tsc, npm test (182 files / 1871 tests), build, E2E 24/24.
- 2026-12-13: 4.1d-4 (and 4.1d) done. Migrated `openPlannerModal` (`js/app-planner.js`) to `src/components/planner/PlannerDynamicModal.tsx` hosted by `PlannerDialogsHost` via `plannerDialogsStore` (`__secretaryPlannerDialogsBridge.openDynamicModal`/`closeDynamicModal`) using synchronous `flushSync` mounting, added `closePlannerDynamicModal()` and preserved the non-React DOM fallback (+2 unit tests in `react-planner-dynamic-modal.test.tsx`). Verified: tsc, npm test (183 files / 1873 tests), build, E2E 24/24.
- 2026-12-13: 4.1e (and 4.1) done. Migrated `renderCalendarGrid`, `renderEmptyPlannerSlotsHTML`, `renderPlannerEventsForDayHTML`, and `_renderPlannerDayZones` (`js/app-planner.js`) to `src/components/planner/PlannerCalendarGrid.tsx` and `#planner-week-range-title` inside `PlannerPanel` via `plannerStore` (`__secretaryPlannerBridge.syncGrid`), extracting `_buildPlannerGridState`, `_computePlannerDayEventLayoutItems`, `_computePlannerDayZonesData`, and `_startPlannerEventResize`, adding 3 localized 15-language keys in `js/translations.js`, and preserving the non-React DOM fallback (+2 unit tests in `react-planner-calendar-grid.test.tsx`). Verified: tsc, npm test (184 files / 1875 tests), build, E2E 24/24.
