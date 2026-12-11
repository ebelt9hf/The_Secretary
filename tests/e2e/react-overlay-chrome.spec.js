import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Note & Todo Editor Overlays Chrome
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Opening a Note opens #note-edit-overlay with React header [data-react-note-overlay-header="true"]
 *      and closes cleanly via #overlay-close-note-btn.
 *    - Opening a Todo in Todos mode opens #todo-edit-overlay with React actions bar
 *      [data-react-todo-overlay-actions="true"] and closes cleanly via Cancel button.
 * 2. Regression Target:
 *    - Fails if Note or Todo overlays fail to render React headers/actions, break imperative show/hide
 *      buttons, or emit console/page/HTTP errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-overlay-chrome.test.tsx.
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
  test('opens Note and Todo overlays with React chrome and closes both cleanly', async ({ page }) => {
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
    await expect(page.locator('#overlay-header [data-react-note-overlay-header="true"]')).toBeVisible();
    await page.locator('#overlay-close-note-btn').click();
    await expect(page.locator('#note-edit-overlay')).toBeHidden();

    await page.locator('#tab-todos-mode').click();
    const newTodoBtn = page.getByRole('button', { name: '+ Todo' });
    await expect(newTodoBtn).toBeVisible();
    await newTodoBtn.click();

    await expect(page.locator('#todo-edit-overlay')).toBeVisible();
    await expect(page.locator('#todo-edit-actions-bar [data-react-todo-overlay-actions="true"]')).toBeVisible();
    await page.locator('#todo-edit-actions-bar .todo-edit-actions-right .btn-secondary').click();
    await expect(page.locator('#todo-edit-overlay')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
