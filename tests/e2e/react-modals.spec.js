import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: React Workspace & Note Action Modals
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceModals renders live React content into #modal-note-share, #modal-note-history,
 *      and #modal-template-picker inside the Demo Workspace Note Editor, supports tab switching
 *      and modal dismissal, and emits zero runtime errors or HTTP failures.
 * 2. Regression Target:
 *    - Fails if React modal portals fail to render [data-react-modal="true"] content or break
 *      modal open/close handlers, share tab switching, or template picker dropdowns.
 * 3. Coverage Overlap & Redundancy:
 *    - Live Chromium E2E test complementing happy-dom unit tests in
 *      tests/unit/react-workspace-modals.test.tsx.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; runs in isolated Demo Workspace (#btn-landing-welcome-demo).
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

test.describe('React Workspace & Action Modals E2E', () => {
  test('opens Note Share, Note History, and Template Picker React modals cleanly in Demo Workspace', async ({ page }) => {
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
    const noteCard = page.locator('#notes-board-slot .map-note-card, #notes-board-slot .sl-card').first();
    await expect(noteCard).toBeVisible();
    await noteCard.click();
    await expect(page.locator('#note-edit-overlay')).toBeVisible();

    // 1. Open Note Share modal, switch tabs, and close
    await page.locator('#overlay-share-btn').click();
    const shareModal = page.locator('#modal-note-share');
    await expect(shareModal).toBeVisible();
    await expect(shareModal.locator('[data-react-modal="true"]')).toBeVisible();
    await page.locator('#share-tab-email-btn').click();
    await expect(page.locator('#share-export-email-preview')).toBeVisible();
    await page.locator('#share-tab-slack-btn').click();
    await expect(page.locator('#share-export-text')).toBeVisible();
    await shareModal.locator('.modal-close-icon-btn').click();
    await expect(shareModal).toBeHidden();

    // 2. Open Note History modal and close
    await page.locator('#overlay-history-btn').click();
    const historyModal = page.locator('#modal-note-history');
    await expect(historyModal).toBeVisible();
    await expect(historyModal.locator('[data-react-modal="true"]')).toBeVisible();
    await historyModal.locator('.modal-close-icon-btn').click();
    await expect(historyModal).toBeHidden();

    // 3. Switch to edit mode, open Template Picker modal from Insert popover, and close
    const editBtn = page.locator('#overlay-edit-btn');
    if (await editBtn.isVisible()) {
      await editBtn.click();
    }
    await page.locator('#btn-insert-items').click();
    await expect(page.locator('#insert-items-popover')).toBeVisible();
    await page.locator('#insert-items-popover button').filter({ hasText: /Template/i }).click();
    const templateModal = page.locator('#modal-template-picker');
    await expect(templateModal).toBeVisible();
    await expect(templateModal.locator('[data-react-modal="true"]')).toBeVisible();
    await templateModal.locator('.modal-close-icon-btn').click();
    await expect(templateModal).toBeHidden();

    await page.locator('#overlay-close-note-btn').click();
    await expect(page.locator('#note-edit-overlay')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('opens Cloud Sync Setup and Log Off Warning React modals cleanly in Demo Workspace', async ({ page }) => {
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

    // 1. Open Unified Log Off Confirmation modal via Topbar Logoff button and close cleanly
    await page.locator('#btn-topbar-logoff').click();
    const logoffConfirmModal = page.locator('#modal-logoff-confirm');
    await expect(logoffConfirmModal).toBeVisible();
    await expect(logoffConfirmModal.locator('[data-react-modal="true"]')).toBeVisible();
    await logoffConfirmModal.locator('.modal-close-icon-btn').click();
    await expect(logoffConfirmModal).toBeHidden();

    // 2. Open Cloud Sync Setup modal via openCloudSyncSetupUI/openModal and close cleanly
    await page.evaluate(() => {
      if (typeof window.openCloudSyncModal === 'function') {
        window.openCloudSyncModal();
      } else {
        window.openModal?.('modal-cloud-sync-setup');
      }
    });
    const cloudSyncModal = page.locator('#modal-cloud-sync-setup');
    await expect(cloudSyncModal).toBeVisible();
    await expect(cloudSyncModal.locator('[data-react-modal="true"]')).toBeVisible();
    await cloudSyncModal.locator('.modal-close-icon-btn').click();
    await expect(cloudSyncModal).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
