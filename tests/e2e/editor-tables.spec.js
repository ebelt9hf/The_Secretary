import { test, expect } from '@playwright/test';

/** Tables, paste from Excel, and the functions around the text of a note. */
test.beforeEach(async ({ page }) => {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
  }
  await page.evaluate(async () => {
    await openNoteOverlay(manifest.find((n) => n.path).path);
    enterOverlayEditMode();
  });
});

/** Sets the text, with the caret at the [. */
const set = (page, html) => page.evaluate((text) => {
  const editor = document.getElementById('edit-textarea');
  editor.innerHTML = text;
  editor.focus();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const at = node.data.indexOf('[');
    if (at < 0) continue;
    node.deleteData(at, 1);
    getSelection().collapse(node, at);
    return;
  }
}, html);

const paste = (page, data, withPicture = false) => page.evaluate(([types, hasPicture]) => {
  const clipboard = new DataTransfer();
  for (const [type, value] of Object.entries(types)) clipboard.setData(type, value);
  if (hasPicture) clipboard.items.add(new File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' }));
  document.getElementById('edit-textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
}, [data, withPicture]);

const cells = (page) => page.locator('#edit-textarea table').first().evaluate((table) =>
  Array.from(table.rows).map((row) => Array.from(row.cells).map((cell) => cell.innerText.replace(/\u200B/g, '').trim()).join('|')).join('/'));
const stored = (page) => page.evaluate(async () => {
  const note = parseNoteHTML(await StorageAPI.readNoteContent(currentNote.path));
  return { title: note.title, main: note.mainHTML, summary: note.summary, tags: note.group_tags };
});

test('cells copied in Excel become a table, although a picture comes with them', async ({ page }) => {
  await set(page, '<p>before[</p>');
  await paste(page, {
    'text/html': '<html><head><style>.xl65{font-weight:700}</style></head><body><table><tr><td class="xl65">Name</td><td>Sum</td></tr><tr><td>A</td><td>1,5</td></tr></table></body></html>',
    'text/plain': 'Name\tSum\r\nA\t1,5\r\n',
  }, true);
  await expect(page.locator('#edit-textarea table')).toHaveCount(1);
  await expect(page.locator('#edit-textarea img')).toHaveCount(0);
  expect(await cells(page)).toBe('Name|Sum/A|1,5');

  await page.locator('#edit-textarea td', { hasText: '1,5' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Tab');
  await page.keyboard.type('B');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  expect(await cells(page)).toBe('Name|Sum/A|1,5/B|2');
  await paste(page, { 'text/plain': 'x\ty\nz\tw' });
  await expect.poll(() => cells(page)).toContain('x|y');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await cells(page)).toBe('Name|Sum/A|1,5/B|2');
});

test('a link to another note and a task go to the caret', async ({ page }) => {
  await set(page, '<p>start [end</p>');
  await page.evaluate(() => window.insertNoteLink());
  const search = page.locator('#link-note-picker-filter');
  await expect(search).toBeVisible();
  await search.fill('Zero');
  await search.press('Enter');
  await expect(page.locator('#edit-textarea a.note-link')).toHaveCount(1);
  expect(await page.locator('#edit-textarea').innerText()).toMatch(/^start .*Zero-Knowledge.*end\s*$/);
});

test('an earlier version brings back the title, the tags and the summary too', async ({ page }) => {
  await page.locator('#edit-title').fill('First title');
  await page.locator('#editor-group input').fill('team');
  await page.locator('#editor-group input').press('Enter');
  await page.locator('#edit-summary').click();
  await page.keyboard.type('In short');
  await set(page, '<p>First text[</p>');
  await page.evaluate(() => createManualSnapshotFromUI());

  await page.locator('#edit-title').fill('Second title');
  await set(page, '<p>Second text[</p>');
  await page.keyboard.type('!');
  const id = await page.evaluate(async () => (await StorageAPI.listSnapshots(currentNote.path)).find((version) => version.reason === 'manual').id);
  page.evaluate((version) => { restoreSnapshotFromUI(version); }, id);
  await page.locator('.dialog-box button').last().click();

  await expect(page.locator('#edit-title')).toHaveValue('First title');
  const note = await stored(page);
  expect(note).toMatchObject({ title: 'First title', tags: ['team'] });
  expect(note.main).toContain('First text');
  expect(note.summary).toContain('In short');
});

test('a new note keeps its summary and can be deleted right away', async ({ page }) => {
  await page.evaluate(() => closeNoteOverlay(true));
  await page.evaluate(() => showNewNote());
  await page.locator('#edit-title').fill('New one');
  await page.locator('#edit-summary').click();
  await page.keyboard.type('Short');
  await page.evaluate(() => saveCurrentNote());
  expect((await stored(page)).summary).toContain('Short');

  const path = await page.evaluate(() => currentNote.path);
  await set(page, '<p>Typed[</p><p><img class="editor-img-selected" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></p>');
  await page.keyboard.type(' last');
  await page.locator('#overlay-delete-note-btn').click();
  await expect(page.locator('.dialog-box')).toContainText('moved to the trash');
  await page.locator('.dialog-box button').last().click();
  await expect.poll(() => page.evaluate(() => manifest.some((n) => n.title === 'New one'))).toBe(false);

  // The trash holds what was typed just before, without the mark of the selected picture
  await expect.poll(() => page.evaluate(async () => (await StorageAPI.listTrash()).length)).toBeGreaterThan(0);
  const restored = await page.evaluate(async (file) => {
    await StorageAPI.restoreFromTrash((await StorageAPI.listTrash())[0].filename);
    return StorageAPI.readNoteContent(file);
  }, path);
  expect(restored).toContain('Typed last');
  expect(restored).not.toContain('editor-img-selected');
});
