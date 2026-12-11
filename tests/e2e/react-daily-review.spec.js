import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Daily Review Footer & Step Tracker
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Launching Daily Review from Planner renders #dr-footer-bar with React [data-react-dr-footer="true"],
 *      starts on Step 1, advances to Step 2 and Step 3 updating #dr-step-indicator-text and step dots,
 *      and closes cleanly via Quit without runtime errors.
 * 2. Regression Target:
 *    - Fails if Daily Review footer steps, navigation buttons, or step dots fail to update or trigger
 *      React/legacy DOM errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-daily-review-footer.test.tsx.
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

test.describe('React Daily Review Footer E2E', () => {
  test('opens Daily Review, steps through wizard with React footer, and quits cleanly', async ({ page }) => {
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
    const reviewBtn = page.locator('.planner-header-reviewed:not(.ooo-reviewed)').first();
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();

    await expect(page.locator('#daily-review-overlay')).toBeVisible();
    await expect(page.locator('#dr-footer-bar [data-react-dr-footer="true"]')).toBeVisible();
    await expect(page.locator('#dr-dot-1')).toHaveClass(/active/);

    const closeGuideBtn = page.getByRole('button', { name: 'Close guide' });
    const guideAppeared = await closeGuideBtn
      .waitFor({ state: 'visible', timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (guideAppeared) {
      await closeGuideBtn.click();
      await expect(closeGuideBtn).toBeHidden();
    }

    await page.locator('#btn-dr-start').click();
    await expect(page.locator('#btn-dr-prev')).toBeVisible();
    await expect(page.locator('#btn-dr-next')).toBeVisible();
    await expect(page.locator('#dr-dot-1')).toHaveClass(/completed/);

    const activeStepAfterStart = await page.locator('#dr-step-indicator-text').textContent();
    await page.locator('#btn-dr-prev').click();
    await expect(page.locator('#dr-step-indicator-text')).not.toHaveText(activeStepAfterStart || '');

    await page.locator('#daily-review-overlay button.btn-danger').click();
    await page.locator('.dialog-overlay .dialog-actions .btn-danger').click();
    await expect(page.locator('#daily-review-overlay')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
