import { test, expect } from '@playwright/test';

/** Notes in windows that share the running app (src/services/noteWindows.ts), with real browser windows. */
async function openDemo(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err?.message || String(err)));
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true).catch(() => false)) {
    await wizard.locator('.setup-wizard-close').click();
    await expect(wizard).toBeHidden();
  }
  await page.locator('#tab-notes').click().catch(() => {});
  return errors;
}

const paths = (page) => page.evaluate(() => manifest.slice(0, 3).map((note) => note.path));
const openInWindow = async (page, path) => {
  const opened = page.context().waitForEvent('page'); // the window used last opens it
  await page.evaluate((p) => { void openNoteOverlay(p, null, null, false, null, { openInNewWindow: true }); }, path);
  const own = await opened;
  await expect(own.locator('#edit-textarea')).toBeVisible();
  await expect.poll(() => own.locator('#edit-title').inputValue()).not.toBe('');
  return own;
};
/** In the main window, which the user has to click first: a note opened from a note window gets its own. */
const openInMain = async (page, path) => {
  await page.bringToFront();
  await page.locator('#tab-notes').click();
  await page.evaluate((p) => openNoteOverlay(p), path);
  await expect(page.locator('#edit-textarea')).toBeVisible();
};
const stored = (page, path) => page.evaluate((p) => StorageAPI.readNoteContent(p), path);
const typeAtEnd = async (win, text) => {
  await win.locator('#edit-textarea').click();
  await win.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
  await win.keyboard.type(text);
};

test('two notes are written in two windows at once, and each text stays in its note', async ({ page }) => {
  const errors = await openDemo(page);
  const [first, second, third] = await paths(page);
  const a = await openInWindow(page, first);
  const b = await openInWindow(page, second);
  await openInMain(page, third);

  // In turns, with saves of one note while another is being written
  for (let i = 0; i < 3; i++) {
    await typeAtEnd(a, ` alpha${i}`);
    await typeAtEnd(b, ` beta${i}`);
    await typeAtEnd(page, ` gamma${i}`);
  }
  const expected = { [first]: 'alpha', [second]: 'beta', [third]: 'gamma' };
  for (const [path, word] of Object.entries(expected)) {
    await expect.poll(() => stored(page, path), { timeout: 15000 }).toContain(`${word}2`);
    const html = await stored(page, path);
    for (const other of ['alpha', 'beta', 'gamma']) expect(html.includes(other)).toBe(other === word);
  }
  expect(await a.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'script').length)).toBe(0);
  expect(errors).toEqual([]);
});

test('the open note moves to its own window with unsaved text, cursor and undo', async ({ page }) => {
  const errors = await openDemo(page);
  const [first, second] = await paths(page);
  await openInMain(page, first);
  await typeAtEnd(page, ' moved');
  const opened = page.waitForEvent('popup');
  await page.locator('#overlay-newwindow-btn').click();
  const own = await opened;
  await expect(own.locator('#edit-textarea')).toContainText('moved');
  await expect(page.locator('#note-edit-overlay')).toBeHidden();
  await own.keyboard.type('XY');
  await expect(own.locator('#edit-textarea')).toContainText('movedXY');
  await own.keyboard.press('ControlOrMeta+z');
  await expect(own.locator('#edit-textarea')).not.toContainText('movedXY');

  // It fills the window, and the main window can open another note
  const panel = await own.locator('#note-edit-overlay .overlay-panel').boundingBox();
  expect([panel.x, panel.y, panel.width, panel.height]).toEqual([0, 0, ...(await own.evaluate(() => [innerWidth, innerHeight]))]);
  await openInMain(page, second);
  await expect(page.locator('#edit-textarea')).not.toContainText('moved');
  await expect(own.locator('#edit-textarea')).toContainText('moved');
  expect(errors).toEqual([]);
});

test('formatting, menus and questions work in the window of the note', async ({ page }) => {
  const errors = await openDemo(page);
  const own = await openInWindow(page, (await paths(page))[0]);
  await typeAtEnd(own, ' boldword');
  for (let i = 0; i < 8; i++) await own.keyboard.press('Shift+ArrowLeft');
  await expect(own.locator('.floating-format-toolbar')).toBeVisible();
  await expect(page.locator('.floating-format-toolbar')).toHaveCount(0);
  await own.keyboard.press('ControlOrMeta+b');
  await expect(own.locator('#edit-textarea').locator('b, strong').filter({ hasText: 'boldword' })).toHaveCount(1);
  await own.keyboard.press('ArrowRight');

  await own.locator('#fmt-link-note-btn').click();
  await expect(own.locator('.todo-link-picker')).toBeVisible();
  await expect(page.locator('.todo-link-picker')).toHaveCount(0);
  await own.keyboard.press('Escape');
  await expect(own.locator('.todo-link-picker')).toHaveCount(0);

  await typeAtEnd(own, ' unsaved');
  await own.keyboard.press('Escape');
  await expect(own.locator('.dialog-overlay, .dialog-box').first()).toBeVisible();
  await expect(page.locator('.dialog-box')).toHaveCount(0);
  await own.keyboard.press('Escape');
  await expect(own.locator('#edit-textarea')).toBeVisible();
  expect(errors).toEqual([]);
});

test('copying works in the window of the note, and its menu opens there', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openDemo(page);
  const own = await openInWindow(page, (await paths(page))[0]);
  await own.bringToFront();
  await own.locator('#edit-title').click();
  await page.evaluate(() => {
    const link = document.createElement('a');
    link.href = 'https://example.com/copied';
    window.copyLinkElementUrl(link);
  });
  await expect.poll(() => own.evaluate(() => navigator.clipboard.readText())).toContain('example.com/copied');
  const more = own.locator('#note-edit-overlay [aria-haspopup="menu"]:visible').first();
  if (await more.count()) {
    await more.click();
    await expect(own.locator('[role="menu"]:visible').first()).toBeVisible();
    await expect(page.locator('[role="menu"]:visible')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('closing the window saves the note, and opening it twice brings it to the front', async ({ page }) => {
  const errors = await openDemo(page);
  const [first] = await paths(page);
  const own = await openInWindow(page, first);
  await page.evaluate((p) => openNoteOverlay(p, null, null, false, null, { openInNewWindow: true }), first);
  expect(page.context().pages()).toHaveLength(2);
  await typeAtEnd(own, ' lastwords');
  await own.close({ runBeforeUnload: true });
  await expect.poll(() => stored(page, first)).toContain('lastwords');
  const again = await openInWindow(page, first);
  await expect(again.locator('#edit-textarea')).toContainText('lastwords');
  expect(errors).toEqual([]);
});

test('deleting a note closes only its window', async ({ page }) => {
  const errors = await openDemo(page);
  const [first, second] = await paths(page);
  const a = await openInWindow(page, first);
  const b = await openInWindow(page, second);
  const closed = a.waitForEvent('close');
  await a.locator('#overlay-delete-note-btn').click();
  await a.locator('.dialog-box .btn-danger').click();
  await closed;
  await expect.poll(() => page.evaluate((p) => manifest.some((note) => note.path === p), first)).toBe(false);
  await expect(b.locator('#edit-textarea')).toBeVisible();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  expect(errors).toEqual([]);
});

test('closing the main window asks while notes are open, and closes their windows', async ({ page }) => {
  await openDemo(page);
  const own = await openInWindow(page, (await paths(page))[0]);
  const asked = page.waitForEvent('dialog');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  void page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(own.locator('#edit-textarea')).toBeVisible();
  const closed = own.waitForEvent('close');
  page.once('dialog', (d) => d.accept());
  await page.close({ runBeforeUnload: true });
  await closed;
});
