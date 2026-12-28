import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Shared Notes/Todos Workspace Board Host
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Switching between Notes (#tab-notes) and Todos (#tab-todos-mode) renders inside the React-owned
 *      #notes-board-slot and #todos-board-slot containers under #swimlane-board without DOM collisions,
 *      preserving isolated visibility across repeated switches.
 * 2. Regression Target:
 *    - Fails if Notes or Todos board slots fail to mount, show both/neither slots active, or throw runtime
 *      errors during view cycling.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-workspace-board-host.test.tsx.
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

test.describe('React Shared Workspace Board Host E2E', () => {
  test('switches between Notes and Todos board slots cleanly without DOM collisions', async ({ page }) => {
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
    const notesSlot = page.locator('#swimlane-board #notes-board-slot');
    const todosSlot = page.locator('#swimlane-board #todos-board-slot');
    await expect(notesSlot).toHaveAttribute('data-active', 'true');
    await expect(notesSlot).toBeVisible();
    await expect(notesSlot).not.toBeEmpty();
    await expect(todosSlot).toBeHidden();

    await page.locator('#tab-todos-mode').click();
    await expect(todosSlot).toHaveAttribute('data-active', 'true');
    await expect(todosSlot).toBeVisible();
    await expect(todosSlot).not.toBeEmpty();
    await expect(notesSlot).toBeHidden();

    await page.locator('#tab-notes').click();
    await expect(notesSlot).toHaveAttribute('data-active', 'true');
    await expect(notesSlot).toBeVisible();
    await expect(todosSlot).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
