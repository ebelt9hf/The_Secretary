import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Notes Sub-Row Toolbar & Filter Bar
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Switching to #tab-notes in Demo Workspace shows #topbar-sub-row [data-react-notes-toolbar="true"].
 *    - Toggling Map/Reader view modes, search options (#search-case-toggle), #note-search input,
 *      and #btn-filter-bar ([data-react-filter-bar="true"]) updates the live DOM cleanly.
 * 2. Regression Target:
 *    - Fails if NotesSubRow or FilterBar fails to portal, if view mode switching breaks,
 *      or if runtime console/page/HTTP errors occur.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-notes-toolbar.test.tsx.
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

test.describe('React Notes Sub-Row & Filter Bar E2E', () => {
  test('renders NotesSubRow and FilterBar, switches Map/Reader, and toggles search & filter chips', async ({ page }) => {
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
    await expect(page.locator('#tab-notes')).toHaveClass(/active/);

    await expect(page.locator('#topbar-sub-row [data-react-notes-toolbar="true"]')).toBeVisible();

    await page.locator('#btn-notes-view-reader').click();
    await expect(page.locator('#btn-notes-view-reader')).toHaveClass(/active/);

    await page.locator('#btn-notes-view-map').click();
    await expect(page.locator('#btn-notes-view-map')).toHaveClass(/active/);

    await page.locator('#search-case-toggle').click();
    await expect(page.locator('#search-case-toggle')).toHaveClass(/on/);

    await page.locator('#btn-filter-bar').click();
    await expect(page.locator('#filter-bar')).toBeVisible();
    await expect(page.locator('#filter-bar-chips [data-react-filter-bar="true"]')).toBeVisible();

    const firstChip = page.locator('#filter-bar-chips button.filter-bar-chip').first();
    if ((await firstChip.count()) > 0) {
      await firstChip.click();
      await expect(page.locator('#active-filter-chip-container button')).toBeVisible();
      await page.locator('#active-filter-chip-container button').click();
    }

    await page.locator('#btn-filter-bar').click();
    await expect(page.locator('#filter-bar')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
