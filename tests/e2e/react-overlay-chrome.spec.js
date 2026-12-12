import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Note & Todo Editor Overlays + Standalone Note Window
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Opening a Note opens #note-edit-overlay with full React NoteEditorOverlay
 *      ([data-react-note-editor="true"]), toggles metadata (#edit-meta-wrap) and toolbar
 *      popovers (#format-aa-popover, #insert-items-popover), supports typing in #edit-textarea,
 *      and closes cleanly via #overlay-close-note-btn.
 *    - Opening a Todo in Todos mode opens #todo-edit-overlay with React actions bar
 *      [data-react-todo-overlay-actions="true"] and closes cleanly via Cancel button.
 *    - Navigating to /note-window.html mounts the React NoteEditorOverlay cleanly in standalone mode.
 * 2. Regression Target:
 *    - Fails if Note or Todo overlays fail to render React components, break toolbar popovers or
 *      editor DOM event binding, fail to mount in note-window.html, or emit console/page/HTTP errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in
 *      tests/unit/react-note-editor-overlay.test.tsx and tests/unit/react-overlay-chrome.test.tsx.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; runs inside isolated Demo Workspace (#btn-landing-welcome-demo).
 */
function attachRuntimeErrorCollectors(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedLocalResponses = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('response', (response) => {
    if (response.url().startsWith('http://localhost:5173') && response.status() >= 400) {
      failedLocalResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  return { pageErrors, consoleErrors, failedLocalResponses };
}

test.describe('React Note & Todo Overlays Chrome E2E', () => {
  test('opens Note and Todo overlays with full React NoteEditorOverlay and closes both cleanly', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/app.html');
    await page.locator('#btn-landing-welcome-demo').click();
    await expect(page.locator('#screen-main.active')).toBeVisible();

    const setupWizardOverlay = page.locator('#setup-wizard-overlay.active');
    const wizardAppeared = await setupWizardOverlay
      .waitFor({ state: 'visible', timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (wizardAppeared) {
      await setupWizardOverlay.locator('.setup-wizard-close').click();
      await expect(setupWizardOverlay).toBeHidden();
    }

    await page.locator('#tab-notes').click();
    const noteCard = page.locator('#notes-board-slot .map-note-card, #notes-board-slot .sl-card').first();
    await expect(noteCard).toBeVisible();
    await noteCard.click();

    await expect(page.locator('#note-edit-overlay')).toBeVisible();
    await expect(page.locator('#note-edit-overlay [data-react-note-editor="true"]')).toBeVisible();
    await expect(page.locator('#overlay-header [data-react-note-overlay-header="true"]')).toBeVisible();

    // Expand metadata section and collapse it again
    const metaWrap = page.locator('#edit-meta-wrap');
    await expect(metaWrap).toHaveClass(/collapsed/);
    await page.locator('#btn-overlay-toggle-meta').click();
    await expect(metaWrap).not.toHaveClass(/collapsed/);
    await page.locator('#btn-overlay-toggle-meta').click();
    await expect(metaWrap).toHaveClass(/collapsed/);

    // Switch to edit mode if in view mode, then exercise toolbar popovers & editor input
    const editBtn = page.locator('#overlay-edit-btn');
    if (await editBtn.isVisible()) {
      await editBtn.click();
    }

    await page.locator('#btn-format-aa').click();
    await expect(page.locator('#format-aa-popover')).toBeVisible();
    await page.locator('#btn-format-aa').click();
    await expect(page.locator('#format-aa-popover')).toBeHidden();

    await page.locator('#btn-insert-items').click();
    await expect(page.locator('#insert-items-popover')).toBeVisible();
    await page.locator('#btn-insert-items').click();
    await expect(page.locator('#insert-items-popover')).toBeHidden();

    const editorBody = page.locator('#edit-textarea');
    await expect(editorBody).toHaveAttribute('contenteditable', 'true');
    await editorBody.click();
    await page.keyboard.type(' E2E verified.');
    await expect(editorBody).toContainText('E2E verified.');

    await page.locator('#overlay-close-note-btn').click();
    await expect(page.locator('#note-edit-overlay')).toBeHidden();

    await page.locator('#tab-todos-mode').click();
    const newTodoBtn = page.getByRole('button', { name: '+ Todo' });
    await expect(newTodoBtn).toBeVisible();
    await newTodoBtn.click();

    await expect(page.locator('#todo-edit-overlay')).toBeVisible();
    await expect(page.locator('#todo-edit-overlay [data-react-todo-overlay="true"]')).toBeVisible();
    await expect(page.locator('#todo-edit-actions-bar [data-react-todo-overlay-actions="true"]')).toBeVisible();

    // Open status combo menu and select In Progress
    await page.locator('#todo-status-combo-trigger').click();
    await page.locator('.todo-status-combo-option[data-status="wip"]').click();
    await expect(page.locator('#todo-status-combo')).toHaveAttribute('data-status', 'wip');

    // Open and close Interactive Matrix Picker React modal
    await page.locator('#todo-matrix-picker-btn').click();
    await expect(page.locator('#todo-matrix-picker-overlay')).toBeVisible();
    await expect(page.locator('#todo-matrix-picker-overlay [data-react-todo-matrix-picker="true"]')).toBeVisible();
    await page.locator('#todo-matrix-picker-cancel-btn').click();
    await expect(page.locator('#todo-matrix-picker-overlay')).toBeHidden();

    // Toggle recurrence controls and save a test todo so Merge/Delete panel can be exercised on an existing todo
    await page.locator('#todo-edit-title').dblclick();
    await page.locator('#todo-edit-title').fill('E2E React Overlay Task');
    await page.locator('#todo-edit-recurrence-enabled').check();
    await expect(page.locator('#todo-edit-recurrence-controls')).toBeVisible();
    await page.locator('#todo-edit-actions-bar .todo-edit-actions-right .btn-save').click();
    await expect(page.locator('#todo-edit-overlay')).toBeHidden();

    // Reopen saved todo and verify Merge panel open/cancel
    await page.evaluate(() => {
      const created = (typeof todosManifest !== 'undefined' ? todosManifest : []).find((t) =>
        t && String(t.text || t.title || '').includes('E2E React Overlay Task'),
      );
      if (created) window.openTodoOverlay?.(created.id);
    });
    await expect(page.locator('#todo-edit-overlay')).toBeVisible();
    await page.locator('#todo-edit-merge-btn').click();
    await expect(page.locator('#todo-edit-merge-panel')).toBeVisible();
    await page.locator('#todo-edit-merge-panel button[data-i18n="todo.mergeCancelBtn"]').click();
    await expect(page.locator('#todo-edit-merge-panel')).toBeHidden();

    await page.locator('#todo-edit-actions-bar .todo-edit-actions-right .btn-secondary').click();
    await expect(page.locator('#todo-edit-overlay')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('mounts React NoteEditorOverlay cleanly in standalone note-window.html', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/note-window.html');
    await expect(page.locator('#note-edit-overlay [data-react-note-editor="true"]')).toBeAttached();
    await expect(page.locator('#overlay-header [data-react-note-overlay-header="true"]')).toBeAttached();
    await expect(page.locator('#edit-toolbar')).toBeAttached();
    await expect(page.locator('#edit-textarea')).toBeAttached();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('supports View Mode, edit-mode transition, click-to-edit, Nested Note View, and Notes Reader Mode', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/app.html');
    await page.locator('#btn-landing-welcome-demo').click();
    await expect(page.locator('#screen-main.active')).toBeVisible();

    const setupWizardOverlay = page.locator('#setup-wizard-overlay.active');
    const wizardAppeared = await setupWizardOverlay
      .waitFor({ state: 'visible', timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (wizardAppeared) {
      await setupWizardOverlay.locator('.setup-wizard-close').click();
      await expect(setupWizardOverlay).toBeHidden();
    }

    await page.locator('#tab-notes').click();
    await expect(page.locator('#notes-board-slot .map-note-card, #notes-board-slot .sl-card').first()).toBeVisible();

    const samplePaths = await page.evaluate(() => {
      const notes = (typeof manifest !== 'undefined' ? manifest : []).filter((n) => n && n.path);
      return notes.slice(0, 2).map((n) => n.path);
    });
    expect(samplePaths.length).toBeGreaterThan(0);

    // 1. Open Note in View Mode and transition via #overlay-edit-btn
    await page.evaluate(async (path) => {
      await window.openNoteOverlay?.(path, null, null, false, null, { viewMode: true, sameWindow: true });
    }, samplePaths[0]);

    const overlayPanel = page.locator('#note-edit-overlay [data-react-note-editor="true"]');
    const overlayTextarea = page.locator('#note-edit-overlay #edit-textarea');
    const overlaySummary = page.locator('#note-edit-overlay #edit-summary');
    const overlayToolbar = page.locator('#note-edit-overlay #edit-toolbar');
    const editBtn = page.locator('#note-edit-overlay #overlay-edit-btn');

    await expect(overlayPanel).toBeVisible();
    await expect(overlayPanel).toHaveClass(/overlay-view-mode/);
    await expect(overlayTextarea).toHaveAttribute('contenteditable', 'false');
    await expect(overlaySummary).toHaveAttribute('contenteditable', 'false');
    await expect(overlayToolbar).toBeHidden();
    await expect(editBtn).toBeVisible();

    await editBtn.click();
    await expect(overlayPanel).not.toHaveClass(/overlay-view-mode/);
    await expect(overlayTextarea).toHaveAttribute('contenteditable', 'true');
    await expect(overlayToolbar).toBeVisible();

    // 2. Reopen in View Mode and verify click-to-edit on #edit-textarea via bindNoteEditorDomEvents()
    await page.evaluate(async (path) => {
      await window.openNoteOverlay?.(path, null, null, false, null, { viewMode: true, sameWindow: true });
    }, samplePaths[0]);
    await expect(overlayPanel).toHaveClass(/overlay-view-mode/);
    await expect(overlayTextarea).toHaveAttribute('contenteditable', 'false');

    await overlayTextarea.click();
    await expect(overlayPanel).not.toHaveClass(/overlay-view-mode/);
    await expect(overlayTextarea).toHaveAttribute('contenteditable', 'true');
    await expect(overlayToolbar).toBeVisible();

    // 3. Open Nested Note Overlay View and close cleanly
    const nestedPath = samplePaths[1] || samplePaths[0];
    await page.evaluate(async (path) => {
      await window.openNestedNote?.(path);
    }, nestedPath);

    const nestedOverlay = page.locator('#nested-note-overlay');
    await expect(nestedOverlay).toBeVisible();
    await expect(page.locator('#nested-note-title')).not.toBeEmpty();
    await expect(page.locator('#nested-note-body')).not.toBeEmpty();

    await page.locator('#nested-note-close-btn').click();
    await expect(nestedOverlay).toBeHidden();

    await page.locator('#overlay-close-note-btn').click();
    await expect(page.locator('#note-edit-overlay')).toBeHidden();

    // 4. Switch Notes tab into Reader View Mode and verify integrated reader renders cleanly
    await page.locator('#tab-notes').click();
    await page.locator('#btn-notes-view-reader').click();
    await expect(page.locator('#btn-notes-view-reader')).toHaveClass(/active/);
    await expect(page.locator('#notes-board-slot').getByRole('heading', { name: 'Integrated Reader' })).toBeVisible();
    await expect(page.locator('#notes-board-slot').getByRole('button', { name: 'Edit note' }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
