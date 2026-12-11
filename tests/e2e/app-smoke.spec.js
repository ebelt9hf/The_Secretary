import { test, expect } from '@playwright/test';

/**
 * E2E Smoke Tests: Startup Screen, Demo Workspace & Core Navigation
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - /app.html loads #screen-connect and #landing-step-welcome with version hint and Demo button visible.
 *    - Clicking #btn-landing-welcome-demo enters the isolated Demo workspace (#screen-main.active) with zero real user data mutation.
 *    - Clicking core topbar tabs (#tab-todos-mode, #tab-planner, #tab-decisions, #tab-team, #tab-notes) activates each tab cleanly with zero page errors, console errors, or failed local HTTP responses.
 * 2. Regression Target:
 *    - Fails if startup scripts fail to initialize, Demo workspace fails to mount #screen-main.active, tab switching breaks, or any uncaught JS/network error occurs on load or navigation.
 * 3. Coverage Overlap & Redundancy:
 *    - Exercises real Chromium rendering, asset loading, and live DOM/JS execution (complementary to happy-dom unit tests in tests/unit/).
 * 4. Production Code Footprint:
 *    - Zero test-only code or flags in production; tests authentic DOM selectors and user-visible workflows in an isolated browser context.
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

test.describe('Secretary App Smoke Suite', () => {
  test('loads startup connect screen cleanly with no runtime errors or failed local assets', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/app.html');

    await expect(page.locator('#screen-connect')).toBeVisible();
    await expect(page.locator('#landing-step-welcome')).toBeVisible();
    await expect(page.locator('#connect-version-hint')).toBeVisible();
    await expect(page.locator('#btn-landing-welcome-demo')).toBeVisible();

    const versionText = (await page.locator('#connect-version-hint').innerText()).trim();
    expect(versionText.length).toBeGreaterThan(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('launches isolated demo workspace and switches core navigation tabs without errors', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/app.html');
    const demoBtn = page.locator('#btn-landing-welcome-demo');
    await expect(demoBtn).toBeVisible();
    await demoBtn.click();

    await expect(page.locator('#screen-main.active')).toBeVisible();

    const setupWizardOverlay = page.locator('#setup-wizard-overlay.active');
    const wizardAppeared = await setupWizardOverlay
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (wizardAppeared) {
      await setupWizardOverlay.locator('.setup-wizard-close').click();
      await expect(setupWizardOverlay).toBeHidden();
    }

    const coreTabIds = [
      '#tab-notes',
      '#tab-todos-mode',
      '#tab-planner',
      '#tab-retro',
      '#tab-decisions',
      '#tab-team',
      '#btn-prefs-icon',
    ];
    for (const selector of coreTabIds) {
      await expect(page.locator(selector)).toBeVisible();
    }

    const tabsToSwitch = [
      '#tab-todos-mode',
      '#tab-planner',
      '#tab-decisions',
      '#tab-team',
      '#tab-notes',
    ];
    for (const tabSelector of tabsToSwitch) {
      const tab = page.locator(tabSelector);
      await tab.click();
      await expect(tab).toHaveClass(/active/);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
