import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Primary Topbar Navigation (#topbar-main-row)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - #topbar-main-row renders React TopbarNav ([data-react-topbar="true"]) in Demo Workspace.
 *    - Clicking through #tab-notes, #tab-todos-mode, #tab-planner, #tab-retro, #tab-decisions, #tab-team,
 *      #btn-prefs-icon, and back to #tab-notes updates active classes and switches panels cleanly.
 * 2. Regression Target:
 *    - Fails if TopbarNav fails to portal into #topbar-main-row, if tab active classes stop tracking clicks,
 *      or if any page/console/network error occurs during full navigation cycling.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test verifying React TopbarNav alongside full host panels.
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

test.describe('React Primary Topbar Navigation E2E', () => {
  test('renders React TopbarNav and cycles through every primary tab cleanly', async ({ page }) => {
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

    await expect(page.locator('#topbar-main-row [data-react-topbar="true"]')).toBeVisible();

    const tabs = [
      { selector: '#tab-notes', expectActive: true },
      { selector: '#tab-todos-mode', expectActive: true },
      { selector: '#tab-planner', expectActive: true },
      { selector: '#tab-retro', expectActive: true },
      { selector: '#tab-decisions', expectActive: true },
      { selector: '#tab-team', expectActive: true },
      { selector: '#btn-prefs-icon', expectActive: false },
      { selector: '#tab-notes', expectActive: true },
    ];

    for (const item of tabs) {
      const el = page.locator(item.selector);
      await el.click();
      if (item.expectActive) {
        await expect(el).toHaveClass(/active/);
      } else {
        await expect(page.locator('#prefs-panel')).toBeVisible();
      }
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
