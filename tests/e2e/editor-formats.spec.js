import { test, expect } from '@playwright/test';

/** Formats, tasks, decisions and mentions in the note editor, with real keys and buttons. */
async function openNoteWith(page, html) {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
  }
  await page.evaluate(async (text) => {
    await openNoteOverlay(manifest.find((n) => n.path).path);
    enterOverlayEditMode();
    const editor = document.getElementById('edit-textarea');
    editor.innerHTML = text;
    editor.focus();
  }, html);
}

/** Selects from the start of one text to the end of another. */
const select = (page, from, to = from) =>
  page.evaluate(([first, last]) => {
    const find = (text) => {
      const walker = document.createTreeWalker(document.getElementById('edit-textarea'), NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const at = walker.currentNode.data.indexOf(text);
        if (at >= 0) return [walker.currentNode, at];
      }
      throw new Error(`No text "${text}"`);
    };
    const start = find(first);
    const end = find(last);
    getSelection().setBaseAndExtent(start[0], start[1], end[0], end[1] + last.length);
  }, [from, to]);

const text = (page) => page.locator('#edit-textarea').evaluate((el) => el.innerHTML.replace(/\u200B/g, '').replace(/&nbsp;/g, ' ').replace(/ (style|title|contenteditable)="[^"]*"/g, ''));

test('formats combine, and every step can be undone and redone', async ({ page }) => {
  await openNoteWith(page, '<p>one two three</p><p>last</p>');
  await select(page, 'two');
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.press('ControlOrMeta+i');
  await page.keyboard.press('ControlOrMeta+Shift+h');
  expect(await text(page)).toBe('<p>one <mark><b><i>two</i></b></mark> three</p><p>last</p>');
  await page.evaluate(() => window.insertMd('ul'));
  await select(page, ' three');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.type('new');
  await page.keyboard.press('Tab');
  const all = '<ul><li>one <mark><b><i>two</i></b></mark> three<ul><li>new</li></ul></li></ul><p>last</p>';
  expect(await text(page)).toBe(all);

  for (let i = 0; i < 12; i++) await page.keyboard.press('ControlOrMeta+z');
  expect(await text(page)).not.toContain('<b>');
  expect(await text(page)).not.toContain('<ul>');
  for (let i = 0; i < 12; i++) await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await text(page)).toBe(all);
});

test('tasks, decisions and mentions keep their formats and are saved', async ({ page }) => {
  await openNoteWith(page, '<p>Call Anna <b>today</b> now</p><p>We use blue paint</p><ul><li>first item</li><li>second item</li></ul>');
  const path = await page.evaluate(() => currentNote.path);

  await select(page, 'Anna', 'today');
  await page.evaluate(() => window.toggleTodoPriority('High'));
  await expect(page.locator('#todo-edit-overlay')).toBeVisible();
  await page.evaluate(() => window.closeTodoOverlay());
  await select(page, 'blue paint');
  await page.evaluate(() => window.toggleDecision());
  await expect(page.locator('#edit-textarea .note-decision-text')).toHaveText('blue paint');
  await select(page, 'first item', 'second item');
  await page.evaluate(() => window.toggleTodoPriority('Low'));
  await expect(page.locator('#edit-textarea li .note-todo')).toHaveCount(2);

  // Enter within the last task starts a new item, where a mention and a task are typed
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ask @Bob');
  await expect(page.locator('.editor-autocomplete-dropdown')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type('soon !todo');
  await expect(page.locator('.editor-autocomplete-dropdown')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe('New Todo');
  await page.keyboard.type('typed task');
  await page.keyboard.press('Enter');
  await page.keyboard.type('end');
  await expect(page.locator('#edit-textarea li')).toHaveCount(4);
  await expect(page.locator('#edit-textarea li').last()).toHaveText('end');

  const before = await text(page);
  await page.evaluate(() => saveCurrentNote());
  expect(await page.evaluate(() => todosManifest.filter((t) => t.noteId === currentNote.id && /item|Anna|typed/.test(t.title)).map((t) => `${t.title} ${t.priority}`)))
    .toEqual(['Anna today High', 'first item Low', 'second item Low', 'typed task High']);
  await page.evaluate(async (own) => {
    await openNoteOverlay(manifest.find((n) => n.path && n.path !== own).path);
    await openNoteOverlay(own);
    enterOverlayEditMode();
  }, path);
  await expect.poll(() => text(page)).toBe(before);
  expect(before).toContain('Anna <b>today</b>');
});
