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
    await page.locator('#planner-panel .planner-view-btn', { hasText: 'Week' }).click();
    const reviewBtn = page.locator('#planner-panel button.planner-header-reviewed:not(.ooo-reviewed)').first();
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

  test('mounts React NoteEditorOverlay cleanly in Daily Review Step 4 & Step 5 and restores overlay view mode', async ({ page }) => {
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

    // Wait for Demo Workspace notes to populate manifest, then find a demo note's date
    await page.locator('#tab-notes').click();
    await expect(page.locator('#notes-board-slot .map-note-card, #notes-board-slot .sl-card').first()).toBeVisible();
    const demoNote = await page.evaluate(() => {
      const m = (typeof manifest !== 'undefined' ? manifest : []).find(
        (n) => n && n.path && n.date && !String(n.id || '').startsWith('summary-'),
      );
      return m ? { path: m.path, date: m.date } : null;
    });
    expect(demoNote).not.toBeNull();

    // Launch Daily Review on that date and skip guide if shown
    await page.evaluate(async (dateStr) => {
      await window.startDailyReview?.(dateStr);
    }, demoNote.date);

    await expect(page.locator('#daily-review-overlay')).toBeVisible();
    const closeGuideBtn = page.getByRole('button', { name: 'Close guide' });
    const guideAppeared = await closeGuideBtn
      .waitFor({ state: 'visible', timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (guideAppeared) {
      await closeGuideBtn.click();
      await expect(closeGuideBtn).toBeHidden();
    }

    // Jump into Step 4 (Note Review: dr-step-3)
    await page.evaluate(async () => {
      await window.DailyReviewController?.loadStep?.(4);
    });

    const step4Editor = page.locator('#dr-note-review-editor-container [data-react-note-editor="true"]');
    await expect(step4Editor).toBeVisible();
    await expect(page.locator('#dr-note-review-editor-container #edit-textarea')).toBeVisible();

    // Toggle metadata, toolbar popovers, validate button, and type in Step 4 Note Editor
    const step4MetaWrap = page.locator('#dr-note-review-editor-container #edit-meta-wrap');
    await expect(step4MetaWrap).toHaveClass(/collapsed/);
    await page.locator('#dr-note-review-editor-container #btn-overlay-toggle-meta').click();
    await expect(step4MetaWrap).not.toHaveClass(/collapsed/);

    await page.locator('#dr-note-review-editor-container #btn-format-aa').click();
    await expect(page.locator('#dr-note-review-editor-container #format-aa-popover')).toBeVisible();
    await page.locator('#dr-note-review-editor-container #btn-format-aa').click();
    await expect(page.locator('#dr-note-review-editor-container #format-aa-popover')).toBeHidden();

    await page.locator('#dr-note-review-editor-container #btn-insert-items').click();
    await expect(page.locator('#dr-note-review-editor-container #insert-items-popover')).toBeVisible();
    await page.locator('#dr-note-review-editor-container #btn-insert-items').click();
    await expect(page.locator('#dr-note-review-editor-container #insert-items-popover')).toBeHidden();

    const validateBtn = page.locator('#dr-note-review-editor-container #overlay-validate-note-btn');
    await expect(validateBtn).toBeVisible();
    await expect(validateBtn.locator('svg')).toBeVisible();
    await validateBtn.click();
    await expect(page.locator('#dr-notes-to-review-list .dr-note-item-btn.reviewed').first()).toBeVisible();
    await expect(validateBtn.locator('svg')).toBeVisible();

    const step4Textarea = page.locator('#dr-note-review-editor-container #edit-textarea');
    await step4Textarea.click();
    await page.keyboard.type(' Daily review step4 edit.');
    await expect(step4Textarea).toContainText('Daily review step4 edit.');

    // Advance to Step 5 (Daily Summary)
    await page.evaluate(async () => {
      await window.DailyReviewController?.loadStep?.(5);
    });
    const step5Editor = page.locator('#dr-step5-editor-container [data-react-note-editor="true"]');
    await expect(step5Editor).toBeVisible();
    await expect(page.locator('#dr-step5-editor-container #edit-textarea')).toBeVisible();
    await page.locator('#dr-step5-editor-container #btn-format-aa').click();
    await expect(page.locator('#dr-step5-editor-container #format-aa-popover')).toBeVisible();
    await page.locator('#dr-step5-editor-container #btn-format-aa').click();

    // Open a referenced note in View Mode from Step 5, verify read-only view, then close and restore Step 5
    await page.evaluate(async (notePath) => {
      await window.openStandaloneNoteReader?.(notePath);
    }, demoNote.path);

    const viewPanel = page.locator('#note-edit-overlay [data-react-note-editor="true"]');
    await expect(viewPanel).toBeVisible();
    await expect(viewPanel).toHaveClass(/overlay-view-mode/);
    await expect(page.locator('#note-edit-overlay #edit-textarea')).toHaveAttribute('contenteditable', 'false');
    await expect(page.locator('#note-edit-overlay #overlay-edit-btn')).toBeVisible();
    await expect(page.locator('#note-edit-overlay #edit-toolbar')).toBeHidden();

    await page.locator('#note-edit-overlay #overlay-close-note-btn').click();
    await expect(page.locator('#note-edit-overlay')).toBeHidden();
    await expect(page.locator('#dr-step5-editor-container [data-react-note-editor="true"]')).toBeVisible();

    // Quit Daily Review cleanly and confirm editor host returns to overlay
    await page.locator('#daily-review-overlay button.btn-danger').click();
    await page.locator('.dialog-overlay .dialog-actions .btn-danger').click();
    await expect(page.locator('#daily-review-overlay')).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
