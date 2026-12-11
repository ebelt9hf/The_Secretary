import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Planner Panel Shell & Controls
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Entering Demo Workspace renders #planner-panel with [data-react-planner-panel="true"],
 *      switches 3 Days -> Week -> Today views, navigates Next/Today dates, switches side tabs
 *      (Unassigned / Tasks) and priority pills (Q1 / All), and collapses/expands the sidebar.
 * 2. Regression Target:
 *    - Fails if Planner toolbar controls, calendar grid host (#planner-grid-body), or sidebar
 *      controls break or trigger React DOM reconciliation errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-planner-panel.test.tsx.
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

test.describe('React Planner Panel E2E', () => {
  test('switches Planner views, navigates dates, toggles side tabs & sidebar cleanly', async ({ page }) => {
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

    await page.locator('#tab-planner').click();
    await expect(page.locator('#planner-panel [data-react-planner-panel="true"]')).toBeVisible();
    await expect(page.locator('#planner-grid-body')).not.toBeEmpty();

    const weekBtn = page.locator('#planner-panel .planner-view-switcher button').nth(3);
    await weekBtn.click();
    await expect(weekBtn).toHaveClass(/active/);

    const threeDayBtn = page.locator('#planner-panel .planner-view-switcher button').nth(1);
    await threeDayBtn.click();
    await expect(threeDayBtn).toHaveClass(/active/);

    await page.locator('#planner-panel .planner-nav-next-btn').click();
    await page.locator('#planner-panel .today-btn').click();

    await page.locator('#planner-tab-btn-notdone').click();
    await expect(page.locator('#planner-tab-btn-notdone')).toHaveClass(/active/);
    await expect(page.locator('#planner-pane-tab-notdone')).toHaveClass(/active/);

    await page.locator('#planner-panel .planner-side-pill.pill-q1').click();
    await expect(page.locator('#planner-panel .planner-side-pill.pill-q1')).toHaveClass(/active/);

    await page.locator('#planner-panel .planner-sidebar-contract-btn').click();
    await expect(page.locator('#planner-panel .planner-sidebar-right')).toHaveClass(/collapsed/);

    await page.locator('#planner-panel .planner-sidebar-toggle').click();
    await expect(page.locator('#planner-panel .planner-sidebar-right')).not.toHaveClass(/collapsed/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
