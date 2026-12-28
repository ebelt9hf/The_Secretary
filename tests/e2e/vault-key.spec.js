import { test, expect } from '@playwright/test';

/** E2E: the key change dialog, and how long unlocking takes with a real browser's encryption. */
test.describe('Changing the passphrase', () => {
  test('offers a new key, and passes on what the user chose', async ({ page }) => {
    await page.goto('/app.html');
    await page.locator('#btn-landing-welcome-demo').click();
    await expect(page.locator('#screen-main.active')).toBeVisible();
    const wizard = page.locator('#setup-wizard-overlay.active');
    if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
      await wizard.locator('.setup-wizard-close').click();
    }
    await page.evaluate(() => {
      FirebaseSyncService.state.engine = 'firebase';
      FirebaseSyncService.state.isUnlocked = true;
      FirebaseSyncService.rotatePassphrase = async (...args) => { window.__rotated = args; };
      openModal('modal-cloud-sync-password-rotate');
    });
    const dialog = page.locator('#modal-cloud-sync-password-rotate');
    const option = dialog.getByRole('checkbox', { name: 'Encrypt all data again with a new key' });
    await expect(option).toBeChecked();
    await dialog.screenshot({ path: test.info().outputPath('dialog.png') });
    await dialog.locator('#sync-rotate-current-pass').fill('the-old-passphrase');
    await dialog.locator('#sync-rotate-new-pass').fill('the-new-passphrase');
    await dialog.locator('#sync-rotate-confirm-pass').fill('the-new-passphrase');
    await option.uncheck();
    await dialog.locator('#btn-sync-rotate-submit').click();
    await expect.poll(() => page.evaluate(() => window.__rotated)).toEqual(['the-old-passphrase', 'the-new-passphrase', { isNewKey: false }]);
  });

  test('keeps unlocking fast in spite of the stronger protection', async ({ page }) => {
    await page.goto('/app.html');
    const times = await page.evaluate(async () => {
      const { vaultMeta } = await CryptoEngine.setupVault('a-long-passphrase');
      const start = performance.now();
      const { valid } = await CryptoEngine.verifyPassphrase('a-long-passphrase', vaultMeta);
      return { valid, ms: Math.round(performance.now() - start) };
    });
    console.log(`unlocking: ${times.ms} ms`);
    expect(times.valid).toBe(true);
    expect(times.ms).toBeLessThan(3000);
  });
});
