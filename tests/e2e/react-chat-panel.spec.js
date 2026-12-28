import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Floating AI Chat Panel Body
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Clicking #btn-topbar-ai in Demo Workspace opens #floating-secretary-chat and renders
 *      #floating-chat-body [data-react-chat-body="true"] cleanly, and closing restores hidden state
 *      with zero runtime errors.
 * 2. Regression Target:
 *    - Fails if Floating AI Chat body fails to mount React portal content or throws console/page errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-chat-panel.test.tsx.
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

test.describe('React Floating AI Chat Panel Body E2E', () => {
  test('opens Floating AI Chat body via React portal and closes cleanly without errors', async ({ page }) => {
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

    await page.locator('#btn-topbar-ai').click();
    await expect(page.locator('#floating-secretary-chat')).toBeVisible();
    await expect(page.locator('#floating-chat-body [data-react-chat-body="true"]')).toBeVisible();

    await page.locator('#floating-chat-header .close-btn').click();
    await expect(page.locator('#floating-secretary-chat')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
