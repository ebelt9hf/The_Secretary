import { test, expect } from '@playwright/test';

/** Lists in the note editor, with real keys: only a real browser moves the caret and splits items by itself. */
async function openEmptyNote(page) {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
  }
  return page.evaluate(async () => {
    const note = manifest.find((n) => n.path);
    await openNoteOverlay(note.path);
    enterOverlayEditMode();
    document.getElementById('edit-textarea').innerHTML = '<p><br></p>';
    return note.path;
  });
}

/** The items with the level they are shown at. A picture is shown as [IMG]. */
const outline = (page) =>
  page.locator('#edit-textarea').evaluate((el) =>
    [...el.querySelectorAll('li')]
      .map((li) => {
        const own = li.cloneNode(true);
        own.querySelectorAll('ul, ol').forEach((list) => list.remove());
        own.querySelectorAll('img').forEach((img) => img.replaceWith('[IMG]'));
        return [li, own.textContent.trim()];
      })
      .filter(([, text]) => text)
      .map(([li, text]) => {
        let level = 0;
        for (let up = li.parentElement; up !== el; up = up.parentElement) if (/^(UL|OL)$/.test(up.tagName)) level++;
        return `${level} ${text}`;
      }),
  );

test('typing, indenting and saving a list', async ({ page }) => {
  const path = await openEmptyNote(page);
  const editor = page.locator('#edit-textarea');
  const levels = () => outline(page);

  await editor.click();
  await page.keyboard.type('- One. More');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Sub');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('Two');
  expect(await levels()).toEqual(['1 One. More', '2 Sub', '1 Two']);

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await levels()).toEqual(['3 One. More', '4 Sub', '3 Two']);
  await page.keyboard.press('Shift+Tab');
  expect(await levels()).toEqual(['2 One. More', '3 Sub', '2 Two']);

  await page.evaluate(async (p) => {
    await autoSaveNote({ silent: true, isFinal: false });
    await closeNoteOverlay();
    await openNoteOverlay(p);
  }, path);
  await expect(editor).toContainText('One. More');
  expect(await levels()).toEqual(['2 One. More', '3 Sub', '2 Two']);

  // The button of the toolbar turns lines into a list and back
  await page.evaluate(() => enterOverlayEditMode());
  const html = await editor.evaluate(async (el) => {
    el.innerHTML = '<p>A</p><p>B</p>';
    el.focus();
    getSelection().setBaseAndExtent(el.firstChild.firstChild, 0, el.lastChild.firstChild, 1);
    await formatRichTextInEditor(el, 'ul');
    const on = el.innerHTML;
    await formatRichTextInEditor(el, 'ul');
    return [on, el.innerHTML];
  });
  expect(html).toEqual(['<ul><li>A</li><li>B</li></ul>', '<p>A</p><p>B</p>']);
});

test('Enter after adding a picture to a list', async ({ page }) => {
  await openEmptyNote(page);
  const editor = page.locator('#edit-textarea');
  const image = editor.locator('img');
  const start = async (html, text) => {
    await editor.evaluate((el, [html, text]) => {
      el.innerHTML = html;
      el.focus();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode() && walker.currentNode.data !== text);
      getSelection().collapse(walker.currentNode, text.length);
    }, [html, text]);
  };
  const pastePicture = () =>
    editor.evaluate(async (el) => {
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 200;
      canvas.getContext('2d').fillRect(0, 0, 150, 200);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const data = new DataTransfer();
      data.items.add(new File([blob], 'x.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
  const LIST = '<ul><li>A<ul><li>A1</li></ul></li><li>B</li><li>C</li></ul>';

  // Text typed behind the picture stays in the item and does not go to its sub-item
  await start(LIST, 'A');
  await pastePicture();
  await expect(image).toHaveCount(1);
  await page.keyboard.type('x');
  expect((await outline(page)).slice(0, 2)).toEqual(['1 A[IMG]x', '2 A1']);

  await start(LIST, 'A');
  await pastePicture();
  await expect(image).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('new');
  expect(await outline(page)).toEqual(['1 A[IMG]', '1 new', '2 A1', '1 B', '1 C']);

  // Typing goes on while the picture is still being stored
  await start(LIST, 'B');
  await page.evaluate(() => {
    const write = StorageAPI.writeAsset.bind(StorageAPI);
    StorageAPI.writeAsset = async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return write(...args);
    };
  });
  await pastePicture();
  await page.keyboard.press('Enter');
  await page.keyboard.type('new');
  await expect(image).toHaveCount(1);
  await page.keyboard.type('er');
  expect(await outline(page)).toEqual(['1 A', '2 A1', '1 B[IMG]', '1 newer', '1 C']);

  // A click on the picture takes the caret there
  await start(LIST.replace('B', 'B<img src="icon-192.png" style="display: block; width: 100px; height: 100px">'), 'C');
  await image.click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('new');
  expect(await outline(page)).toEqual(['1 A', '2 A1', '1 B[IMG]', '1 new', '1 C']);
});
