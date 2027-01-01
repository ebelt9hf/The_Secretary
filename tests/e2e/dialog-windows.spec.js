import { test, expect } from '@playwright/test';

/** Dialogs in a window of their own (src/services/dialogWindows.ts), with real browser windows. */
async function openDemo(page, tab) {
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
  await page.locator(tab).click();
  return errors;
}

async function popOut(page, dialog) {
  const opened = page.waitForEvent('popup');
  await page.locator(dialog).locator('.dialog-window-btn').click();
  const own = await opened;
  await expect(own.locator(dialog)).toBeVisible();
  await expect(page.locator(dialog)).toHaveCount(0);
  return own;
}

const newTask = (page) => page.evaluate(() => window.openNewTodoDialog({}));
const openBlock = (page, title) => page.evaluate((value) => window.openPlanEventModal({ title: value, type: 'work' }), title);

test('a task moves into its own window with its text, and is saved from there', async ({ page }) => {
  const errors = await openDemo(page, '#tab-todos-mode');
  await newTask(page);
  await page.locator('#todo-edit-title').fill('Typed in the main window');
  const own = await popOut(page, '#todo-edit-overlay');

  const title = own.locator('#todo-edit-title');
  await expect(title).toHaveValue('Typed in the main window');
  await expect(own.locator('.dialog-window-btn')).toHaveCount(0);
  await own.locator('#todo-edit-title-btn').click();
  await title.fill('Finished in its own window');
  await expect(own).toHaveTitle('Finished in its own window');

  // It fills the window and has the app's styles
  const panel = await own.locator('.todo-overlay-panel').boundingBox();
  const size = await own.evaluate(() => [innerWidth, innerHeight]);
  expect([panel.x, panel.y, panel.width, panel.height]).toEqual([0, 0, ...size]);

  // The list of people belongs to the field, so it opens in the same window
  await own.locator('#todo-edit-owner-picker input').click();
  await expect(own.locator('.tag-suggest-dropdown')).toBeVisible();
  await expect(page.locator('.tag-suggest-dropdown')).toHaveCount(0);

  // The main window stays usable, and Escape there does not close the task
  await page.locator('#tab-planner').click();
  await page.keyboard.press('Escape');
  await expect(title).toBeVisible();

  const closed = own.waitForEvent('close');
  await own.locator('#todo-edit-overlay .btn-save').last().click();
  await closed;
  await expect.poll(() => page.evaluate(() => todosManifest.some((todo) => todo.title === 'Finished in its own window'))).toBe(true);
  await expect(page.locator('#todo-edit-overlay')).toBeHidden();
  expect(errors).toEqual([]);
});

test('closing the window of an unsaved task asks in the main window', async ({ page }) => {
  const errors = await openDemo(page, '#tab-todos-mode');
  await newTask(page);
  await page.locator('#todo-edit-title').fill('Not saved yet');
  const own = await popOut(page, '#todo-edit-overlay');
  await own.close();

  const question = page.locator('[data-react-dialog]');
  await expect(question).toBeVisible();
  await question.locator('button', { hasText: /keep editing/i }).click();
  await expect(page.locator('#todo-edit-title')).toHaveValue('Not saved yet');
  await expect(page.locator('#todo-edit-overlay')).toBeVisible();

  // And once more, with Escape in the window: the question appears there
  const again = await popOut(page, '#todo-edit-overlay');
  await again.locator('#todo-edit-title').focus();
  await again.keyboard.press('Escape');
  await expect(again.locator('[data-react-dialog]')).toBeVisible();
  const closed = again.waitForEvent('close');
  await again.locator('[data-react-dialog] .btn-danger').click();
  await closed;
  await expect(page.locator('#todo-edit-overlay')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a planner block works in its own window and is not lost when another one opens', async ({ page }) => {
  const errors = await openDemo(page, '#tab-planner');
  await openBlock(page, 'First block');
  const own = await popOut(page, '#planner-dynamic-modal');
  await expect(own.locator('#pe-title')).toHaveValue('First block');
  const panel = await own.locator('#planner-dynamic-modal > .modal').boundingBox();
  const size = await own.evaluate(() => [innerWidth, innerHeight]);
  expect([panel.x, panel.y, panel.width, panel.height]).toEqual([0, 0, ...size]);
  await own.locator('#pe-title').fill('Changed block');
  await own.locator('.pe-segment-call').click();
  await expect(own.locator('#planner-dynamic-modal')).toHaveClass(/pe-type-call/);

  const closed = own.waitForEvent('close');
  await page.locator('#tab-planner').click();
  await openBlock(page, 'Second block');
  await closed;
  await expect(page.locator('#pe-title')).toHaveValue('Second block');
  expect(errors).toEqual([]);
});

test('a dialog opened by its class has the button too, and the theme follows', async ({ page }) => {
  const errors = await openDemo(page, '#tab-notes');
  await page.evaluate(() => window.openModal('modal-new-note'));
  await page.locator('#nn-title').fill('A new note');
  const own = await popOut(page, '#modal-new-note');
  await expect(own.locator('#nn-title')).toHaveValue('A new note');
  for (const theme of ['dark', 'light']) {
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme);
    await expect(own.locator('html')).toHaveAttribute('data-theme', theme);
  }
  const closed = own.waitForEvent('close');
  await page.evaluate(() => window.closeModal('modal-new-note'));
  await closed;

  // It opens in the main window the next time
  await page.evaluate(() => window.openModal('modal-new-note'));
  await expect(page.locator('#nn-title')).toBeVisible();
  expect(errors).toEqual([]);
});
