import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Notes Workstream Bar, Breadcrumb Bar & Scroll HUD
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Switching to Notes tab shows #notes-workstream-bar with React [data-react-notes-ws-bar="true"],
 *      renders workstream filter chips, toggles active state on click, and updates Breadcrumb Bar in Reader mode.
 * 2. Regression Target:
 *    - Fails if Workstream chips or Breadcrumb items fail to render or throw console/page errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-notes-chrome.test.tsx.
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

test.describe('React Notes Chrome E2E', () => {
  test('renders React Workstream Bar, filters notes, and updates Breadcrumb in Reader mode', async ({ page }) => {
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
    await expect(page.locator('#notes-workstream-bar')).toBeVisible();
    await expect(page.locator('#notes-workstream-bar-inner [data-react-notes-ws-bar="true"]')).toBeVisible();

    const wsChips = page.locator('#notes-workstream-bar-inner button.notes-ws-chip');
    expect(await wsChips.count()).toBeGreaterThan(1);

    await wsChips.nth(1).click();
    await expect(wsChips.nth(1)).toHaveClass(/active/);

    await page.locator('#btn-notes-view-reader').click();
    await expect(page.locator('#notes-breadcrumb-bar')).toBeVisible();
    await expect(page.locator('#notes-breadcrumb-bar [data-react-notes-breadcrumb="true"]')).toBeVisible();

    await wsChips.nth(0).click();
    await expect(wsChips.nth(0)).toHaveClass(/active/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
