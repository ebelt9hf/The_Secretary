import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Preferences Tab Bar & Floating AI Chat Header
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Opening Preferences renders React [data-react-prefs-tab="true"] buttons inside #prefs-tabs-bar,
 *      switches active sections on click (e.g. Appearance, AI, System), and preserves aria-selected.
 *    - Clicking #tab-ai opens #floating-secretary-chat with React header [data-react-floating-chat-header="true"],
 *      and clicking its .close-btn closes the floating chat cleanly.
 * 2. Regression Target:
 *    - Fails if Prefs tabs fail to switch preference panes, if Floating Chat header fails to render or close,
 *      or if runtime console/page/network errors occur.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-prefs-and-chat-shell.test.tsx.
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

test.describe('React Preferences Tabs & Floating AI Chat Header E2E', () => {
  test('switches React Preferences tabs and opens/closes React Floating AI Chat header cleanly', async ({ page }) => {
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

    await page.locator('#btn-prefs-icon').click();
    await expect(page.locator('#prefs-panel')).toBeVisible();
    await expect(page.locator('#prefs-tabs-bar [data-react-prefs-tab="true"]')).toHaveCount(6);

    await page.locator('#prefs-tab-appearance-btn').click();
    await expect(page.locator('#prefs-tab-appearance-btn')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#prefs-sec-appearance')).toBeVisible();

    await page.locator('#prefs-tab-system-btn').click();
    await expect(page.locator('#prefs-tab-system-btn')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#prefs-sec-about')).toBeVisible();

    await page.locator('#btn-topbar-ai').click();
    const floatingChat = page.locator('#floating-secretary-chat');
    await expect(floatingChat).toBeVisible();
    await expect(page.locator('#floating-chat-header [data-react-floating-chat-header="true"]')).toBeVisible();

    await page.locator('#floating-chat-header .close-btn').click();
    await expect(floatingChat).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('mounts React FloatingChatHeader and AIChatPanel cleanly in standalone secretary-window.html', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/secretary-window.html');
    await expect(page.locator('#floating-secretary-chat')).toHaveClass(/is-open/);
    await expect(page.locator('#floating-chat-header [data-react-floating-chat-header="true"]')).toBeVisible();
    await expect(page.locator('#floating-chat-body [data-react-chat-body="true"]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
