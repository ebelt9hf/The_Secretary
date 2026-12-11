import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Retrospective Tab Panel (#retro-panel)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Clicking #tab-retro in Demo Workspace renders #retro-panel [data-react-retro="true"] with week title,
 *      summaries section, Debt column, and Velocity column.
 *    - Clicking Previous week and Today buttons updates .retro-week-title cleanly with zero page/console/HTTP errors.
 * 2. Regression Target:
 *    - Fails if #retro-panel stays empty, if week navigation fails to update the displayed week,
 *      or if runtime errors occur during tab activation or navigation.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-retro-panel.test.tsx.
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

test.describe('React Retrospective Panel E2E', () => {
  test('renders React Retrospective panel and navigates weeks cleanly in Demo Workspace', async ({ page }) => {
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

    await page.locator('#tab-retro').click();
    await expect(page.locator('#tab-retro')).toHaveClass(/active/);

    const reactRetro = page.locator('#retro-panel [data-react-retro="true"]');
    await expect(reactRetro).toBeVisible();
    await expect(page.locator('#retro-summaries-section')).toBeVisible();
    await expect(page.locator('#retro-col-debt')).toBeVisible();
    await expect(page.locator('#retro-col-velocity')).toBeVisible();

    const weekTitleLocator = reactRetro.locator('.retro-week-title');
    await expect(weekTitleLocator).toBeVisible();
    const initialTitle = (await weekTitleLocator.innerText()).trim();
    expect(initialTitle.length).toBeGreaterThan(0);

    const navBtns = reactRetro.locator('.retro-nav-group button');
    await navBtns.nth(0).click();
    await expect(weekTitleLocator).not.toHaveText(initialTitle);

    await navBtns.nth(1).click();
    await expect(weekTitleLocator).toHaveText(initialTitle);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
