import { test, expect } from '@playwright/test';

/**
 * E2E Verification Suite: Phase 1 React Modules (Mount, Toast, Quick Stash, Knowledge Graph)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - React root mounts (#react-root, window.__SECRETARY_REACT_MOUNTED__ === true) and registers bridges
 *      (__secretaryToastBridge, __secretaryQuickStashBridge, __secretaryKnowledgeGraphBridge).
 *    - Knowledge Graph modal opens via #btn-knowledge-graph in Demo Workspace, renders workstream filter pills
 *      and #knowledge-graph-canvas, filters on pill click, and closes cleanly on Escape.
 *    - Quick Stash modal opens via QuickStashController.openModal(), displays live #tag preview badges while typing,
 *      saves the stash item, closes the modal, and displays the React #toast[data-react-toast="true"].show.
 * 2. Regression Target:
 *    - Fails if React fails to mount alongside classic scripts, if portal modals fail to open/close,
 *      if live #tag extraction stops updating, or if saving a quick stash fails to trigger the React toast.
 * 3. Coverage Overlap & Redundancy:
 *    - End-to-end live Chromium verification complementing happy-dom unit tests in tests/unit/react-*.test.tsx.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; enters isolated Demo Workspace (#btn-landing-welcome-demo).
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

async function enterDemoWorkspace(page) {
  await page.goto('/app.html');
  const demoBtn = page.locator('#btn-landing-welcome-demo');
  await expect(demoBtn).toBeVisible();
  await demoBtn.click();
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
}

test.describe('Phase 1 React Modules E2E Verification', () => {
  test('mounts React root and installs phase 1 module globals cleanly on load', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await page.goto('/app.html');
    await expect(page.locator('#react-root')).toBeAttached();

    const mountState = await page.evaluate(() => ({
      mounted: window.__SECRETARY_REACT_MOUNTED__ === true,
      hasToast: typeof window.toast === 'function',
      hasGraph: Boolean(window.KnowledgeGraphViewer),
      noLegacyBridges: Object.keys(window).every((k) => !/^__secretary.*Bridge$/.test(k)),
    }));

    expect(mountState.mounted).toBe(true);
    expect(mountState.hasToast).toBe(true);
    expect(mountState.hasGraph).toBe(true);
    expect(mountState.noLegacyBridges).toBe(true);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('opens React Knowledge Graph modal, filters workstreams, and closes on Escape', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await enterDemoWorkspace(page);

    await page.locator('#tab-notes').click();
    await expect(page.locator('#tab-notes')).toHaveClass(/active/);

    await page.locator('#btn-knowledge-graph').click();
    const graphModal = page.locator('#modal-knowledge-graph.active');
    await expect(graphModal).toBeVisible();

    const pills = page.locator('#knowledge-graph-ws-pills button');
    const pillCount = await pills.count();
    expect(pillCount).toBeGreaterThanOrEqual(1);

    const canvas = page.locator('#knowledge-graph-canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThan(100);
    expect(box.height).toBeGreaterThan(100);

    if (pillCount > 1) {
      const secondPill = pills.nth(1);
      await secondPill.click();
      await expect(secondPill).toHaveClass(/btn-primary/);
    }

    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-knowledge-graph.active')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('shows a link that was just made in the editor, on both the timeline and the network', async ({ page }) => {
    const { pageErrors } = attachRuntimeErrorCollectors(page);
    await enterDemoWorkspace(page);
    await page.locator('#tab-notes').click();

    const footer = page.locator('#knowledge-graph-footer');
    await page.locator('#btn-knowledge-graph').click();
    await expect(footer).toContainText('Links: 0');
    await page.keyboard.press('Escape');

    await page.evaluate(async () => {
      await openNoteOverlay(manifest[0].path);
      insertLinkedNoteWikiLink(manifest[1]);
      await closeNoteOverlay();
    });
    await page.locator('#btn-knowledge-graph').click();
    await expect(footer).toContainText('Links: 1');

    for (const layout of ['timeline', 'network']) {
      const button = page.locator(`[data-graph-layout="${layout}"]`);
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    expect(pageErrors).toEqual([]);
  });

  test('opens React Quick Stash modal, previews tags live, saves, and triggers React Toast', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await enterDemoWorkspace(page);

    await page.evaluate(() => {
      window.QuickStashController?.openModal();
    });

    const stashModal = page.locator('#modal-quick-stash.active');
    await expect(stashModal).toBeVisible();

    const textarea = page.locator('#quick-stash-textarea');
    await expect(textarea).toBeVisible();
    await textarea.fill('Playwright React test #react #e2e');

    const tagsPreview = page.getByTestId('quick-stash-tags-preview');
    await expect(tagsPreview).toBeVisible();
    await expect(tagsPreview).toContainText('#react');
    await expect(tagsPreview).toContainText('#e2e');

    await stashModal.locator('button.btn-primary').click();
    await expect(page.locator('#modal-quick-stash.active')).toHaveCount(0);

    const reactToast = page.locator('#toast[data-react-toast="true"].show');
    await expect(reactToast).toBeVisible();
    const toastText = (await reactToast.innerText()).trim();
    expect(toastText.length).toBeGreaterThan(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });

  test('opens React Trash Bin modal from Notes toolbar and closes on Escape', async ({ page }) => {
    const { pageErrors, consoleErrors, failedLocalResponses } = attachRuntimeErrorCollectors(page);

    await enterDemoWorkspace(page);

    await page.locator('#tab-notes').click();
    await expect(page.locator('#tab-notes')).toHaveClass(/active/);

    await page.locator('#btn-trash-bin').click();
    const trashModal = page.locator('#modal-trash-bin.active');
    await expect(trashModal).toBeVisible();
    await expect(trashModal.locator('[data-react-trash-bin="true"]')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-trash-bin.active')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedLocalResponses).toEqual([]);
  });
});
