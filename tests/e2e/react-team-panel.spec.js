import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Team & Workstreams Panel Shell
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Clicking #tab-decisions (Workstreams / Decisions Registry) and #tab-team (Team / Org Tree) renders
 *      #team-panel with React shell [data-react-team-panel="true"] and persistent #collab-team-layout-host.
 * 2. Regression Target:
 *    - Fails if Team or Workstreams view fails to mount, loses React wrapper on re-render, or emits
 *      console/page/network errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in tests/unit/react-team-panel.test.tsx.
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

test.describe('React Team & Workstreams Panel E2E', () => {
  test('renders React TeamPanel shell in Workstreams and Team views without errors', async ({ page }) => {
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

    await page.locator('#tab-decisions').click();
    const shell = page.locator('#team-panel [data-react-team-panel="true"]');
    await expect(shell).toBeVisible();
    await expect(shell).toHaveAttribute('data-collab-view', 'registry');
    await expect(page.locator('#collab-team-layout-host')).not.toBeEmpty();

    await page.locator('#tab-team').click();
    await expect(shell).toBeVisible();
    await expect(shell).toHaveAttribute('data-collab-view', 'org');
    await expect(page.locator('#collab-team-layout-host')).not.toBeEmpty();

    // A second manager chosen in the person details appears on the org card.
    for (const name of ['Paula Test', 'Quinn Test']) {
      await page.locator('#collab-team-layout-host .btn-primary').first().click();
      await page.locator('#system-dialog-input').fill(name);
      await page.keyboard.press('Enter');
      await expect(page.locator(`[data-colleague-label="${name}"]`)).toBeVisible();
    }
    const card = page.locator('[data-colleague-label="Paula Test"]');
    await card.click();
    await page.locator('#collab-details-second-manager').selectOption({ label: 'Quinn Test' });
    await expect(page.locator('#modal-collab-details [data-second-manager-people]')).toContainText('Quinn Test');
    await page.keyboard.press('Escape');
    await expect(card.locator('.org-node-second-manager')).toContainText('Quinn Test');

    await page.locator('#tab-decisions').click();
    await expect(shell).toHaveAttribute('data-collab-view', 'registry');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
