import { test, expect } from '@playwright/test';

const COUNT = 30;

test.beforeEach(async ({ page }) => {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await page.waitForFunction(() => globalThis.startupState === 'BOOT_READY');
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
  }
  await page.evaluate(async (count) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 300;
    const context = canvas.getContext('2d');
    const parts = [];
    window.pictures = {};
    for (let i = 0; i < count; i++) {
      context.fillStyle = `hsl(${i * 12} 80% 50%)`;
      context.fillRect(0, 0, 600, 300);
      const path = `notes/_assets/many-${i}.png`;
      window.pictures[path] = canvas.toDataURL('image/png');
      await StorageAPI.writeAsset(path, window.pictures[path]);
      parts.push(`<p>Picture ${i}</p><p><img src="${path}" data-asset-path="${path}" alt="P${i}"></p>`);
    }
    window.notePath = manifest[0].path;
    await StorageAPI.writeNoteContent(notePath, `<!DOCTYPE html><html><head><title>Pictures</title></head><body><main>${parts.join('')}</main></body></html>`);
    await openNoteOverlay(notePath);
  }, COUNT);
  await expect(page.locator('#edit-textarea img')).toHaveCount(COUNT);
});

/** How many pictures of the editor show the right content, and how many are a placeholder */
const state = (page) => page.evaluate(() => {
  const images = [...document.querySelectorAll('#edit-textarea img')];
  return {
    right: images.filter((img) => img.getAttribute('src') === pictures[img.dataset.assetPath]).length,
    waiting: images.filter((img) => img.dataset.pendingAsset).length,
  };
});
const storedImages = (page) => page.evaluate(async () => {
  StorageAPI._noteCache.clear();
  const html = await StorageAPI.readNoteContent(notePath);
  return [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('main img')].map((img) => `${img.getAttribute('src')}|${img.hasAttribute('data-pending-asset')}`);
});
const allPaths = Array.from({ length: COUNT }, (_, i) => `notes/_assets/many-${i}.png|false`);
const press = (page, name) => page.keyboard.press(`ControlOrMeta+${name}`);

test('only pictures near the visible part are loaded, and they are let go again', async ({ page }) => {
  await expect.poll(async () => (await state(page)).right).toBeGreaterThan(4);
  expect((await state(page)).waiting).toBeGreaterThan(10);

  const last = page.locator('#edit-textarea img').last();
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => last.evaluate((img) => img.getAttribute('src') === pictures[img.dataset.assetPath])).toBe(true);
  await expect.poll(async () => (await state(page)).waiting).toBeGreaterThan(10);
  const { right, waiting } = await state(page);
  expect(right + waiting).toBe(COUNT);
});

test('saving keeps every picture, also those that were not loaded', async ({ page }) => {
  await page.locator('#edit-textarea p').first().click();
  await page.keyboard.type('Changed ');
  await page.evaluate(() => autoSaveNote({ silent: true }));
  expect(await storedImages(page)).toEqual(allPaths);
  const stored = await page.evaluate(async () => {
    _assetDataUrlCache.clear();
    const same = [];
    for (const path of Object.keys(pictures)) same.push(await StorageAPI.readAsset(path) === pictures[path]);
    return same;
  });
  expect(stored.every(Boolean)).toBe(true);
});

test('undo brings back a picture, and loading one is no step', async ({ page }) => {
  const text = page.locator('#edit-textarea p').first();
  await text.click();
  await page.keyboard.type('One ');
  await page.locator('#edit-textarea img').last().scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('#edit-textarea img').last().getAttribute('data-pending-asset')).toBe(null);
  await page.evaluate(() => {
    const editor = document.getElementById('edit-textarea');
    editor.focus();
    const range = document.createRange();
    range.selectNode(editor.querySelectorAll('img')[20]);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.keyboard.press('Delete');
  await expect(page.locator('#edit-textarea img')).toHaveCount(COUNT - 1);
  await press(page, 'z');
  await expect(page.locator('#edit-textarea img')).toHaveCount(COUNT);
  await press(page, 'z');
  await expect(text).toHaveText('Picture 0');
  const back = page.locator('#edit-textarea img').nth(20);
  await back.scrollIntoViewIfNeeded();
  await expect.poll(() => back.evaluate((img) => img.getAttribute('src') === pictures[img.dataset.assetPath])).toBe(true);
  await page.evaluate(() => autoSaveNote({ silent: true, isFinal: true }));
  expect(await storedImages(page)).toEqual(allPaths);
});

test('copying, sharing and printing have all pictures', async ({ page }) => {
  await page.evaluate(() => openNoteShareModal());
  await page.evaluate(() => switchShareTab('email'));
  const shared = await page.evaluate(() => [...new DOMParser().parseFromString(_currentShareNoteData.mainHTML, 'text/html').images]
    .filter((img) => img.getAttribute('src') === pictures[img.dataset.assetPath]).length);
  expect(shared).toBe(COUNT);

  const printed = await page.evaluate(() => new Promise((resolve) => {
    window.print = () => resolve([...document.querySelectorAll('#edit-textarea img')].filter((img) => img.dataset.pendingAsset).length);
    NoteFileExportEngine.printToPdf();
  }));
  expect(printed).toBe(0);
  await expect.poll(async () => (await state(page)).waiting).toBeGreaterThan(10);

  await page.evaluate(() => {
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    const editor = document.getElementById('edit-textarea');
    editor.focus();
    getSelection().selectAllChildren(editor);
  });
  await expect.poll(async () => (await state(page)).right).toBe(COUNT);
});
