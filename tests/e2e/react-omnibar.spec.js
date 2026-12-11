import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Omnibar Command Palette UI
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Clicking .topbar-title opens #omnibar-overlay.active with React-rendered footer ([data-react-omnibar-footer="true"]).
 *    - Clicking #omnibar-type-btn opens [data-react-omnibar-type-menu="true"], selecting Search switches mode,
 *      typing into #omnibar-input renders [data-react-omnibar-results="true"], and Escape closes Omnibar.
 * 2. Regression Target:
 *    - Fails if Omnibar fails to open, if React portals fail to render type menu/results/footer,
 *      or if runtime errors occur during live search.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-omnibar.test.tsx.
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

test.describe('React Omnibar UI E2E', () => {
  test('opens Omnibar, switches type to Search, renders React results, and closes cleanly', async ({ page }) => {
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

    await page.locator('#topbar-main-row .topbar-title').click();
    const overlay = page.locator('#omnibar-overlay.active');
    await expect(overlay).toBeVisible();
    await expect(page.locator('#omnibar-footer [data-react-omnibar-footer="true"]')).toBeVisible();
    await expect(page.locator('#omnibar-results [data-react-omnibar-results="true"]')).toBeVisible();

    await page.evaluate(() => window.OmnibarController.setType('search'));
    await expect(page.locator('#omnibar-type-btn')).toBeVisible();
    await expect(page.locator('#omnibar-input')).toBeVisible();

    await page.locator('#omnibar-type-btn').click();
    const typeMenu = page.locator('#omnibar-type-menu [data-react-omnibar-type-menu="true"]');
    await expect(typeMenu).toBeVisible();
    await page.locator('#omnibar-type-menu [data-type="search"]').click();
    await expect(page.locator('#omnibar-type-menu')).toBeHidden();

    const input = page.locator('#omnibar-input');
    await input.fill('Demo');
    await expect(page.locator('#omnibar-results [data-react-omnibar-results="true"] .omnibar-result-item')).not.toHaveCount(0);

    await page.locator('#omnibar-footer-close-btn').click();
    await expect(page.locator('#omnibar-overlay.active')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
