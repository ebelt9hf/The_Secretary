import { test, expect } from '@playwright/test';

const PICTURE = 'icon-192.png';

// Its requests would not reach page.route
test.use({ serviceWorkers: 'block' });

async function openApp(page) {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
  }
}

async function openNoteWith(page, html) {
  await page.evaluate(async (html) => {
    await openNoteOverlay(manifest.find((n) => n.path).path);
    enterOverlayEditMode();
    document.getElementById('edit-textarea').innerHTML = html;
  }, html);
}

/** The text of the note, with [IMG] for a picture. */
const text = (page) =>
  page.locator('#edit-textarea').evaluate((el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('img').forEach((img) => img.replaceWith('[IMG]'));
    return [...copy.querySelectorAll('p')].map((p) => p.textContent.trim());
  });

test('the button puts a picture at the caret, on its own line or in the text', async ({ page }) => {
  await openApp(page);
  await openNoteWith(page, '<p>Before after</p><p>End</p>');
  const editor = page.locator('#edit-textarea');
  await editor.evaluate((el) => {
    el.focus();
    getSelection().collapse(el.querySelector('p').firstChild, 6);
  });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#fmt-btn-image').click();
  await (await chooser).setFiles(PICTURE);
  const image = editor.locator('img');
  await expect(image).toHaveCount(1);
  await page.keyboard.type('new');
  expect(await text(page)).toEqual(['Before[IMG] newafter', 'End']);
  await expect(image).toHaveCSS('display', 'block');

  await image.click();
  await page.locator('.img-inline-btn').click();
  await expect(image).toHaveCSS('display', 'inline-block');
  const isSaved = await page.evaluate(async () => {
    const { path } = currentNote;
    await autoSaveNote({ silent: true, isFinal: false });
    await closeNoteOverlay();
    await openNoteOverlay(path);
    const img = document.querySelector('#edit-textarea img');
    return img.style.display === 'inline-block' && img.dataset.assetPath.startsWith('notes/_assets/');
  });
  expect(isSaved).toBe(true);
});

test('dropped pictures land under the mouse', async ({ page }) => {
  await openApp(page);
  await openNoteWith(page, '<p>First line</p><p>Second line</p><p>End</p>');
  const editor = page.locator('#edit-textarea');
  const drop = (selector, files) =>
    page.evaluate(async ([selector, files]) => {
      const data = new DataTransfer();
      for (const [name, type] of files) {
        const canvas = document.createElement('canvas');
        canvas.width = 60 + name.length;
        canvas.height = 40;
        canvas.getContext('2d').fillRect(0, 0, 20, 40);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        data.items.add(new File([type === 'image/png' ? blob : 'nothing'], name, { type }));
      }
      const target = document.querySelector(selector);
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
      const range = document.createRange();
      range.selectNodeContents(target);
      const box = range.getBoundingClientRect();
      const at = { clientX: Math.ceil(box.right) + 2, clientY: box.top + box.height / 2 };
      for (const type of ['dragover', 'drop']) {
        target.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, ...at }));
        if (type === 'dragover' && !document.querySelector('.editor-drop-marker')) throw new Error('No marker');
      }
    }, [selector, files]);

  await drop('#edit-textarea p:nth-of-type(2)', [['a.png', 'image/png'], ['bb.png', 'image/png']]);
  await expect(editor.locator('img')).toHaveCount(2);
  await expect(page.locator('.editor-drop-marker')).toHaveCount(0);
  expect(await text(page)).toEqual(['First line', 'Second line[IMG] [IMG]', 'End']);

  // A format that the app cannot show leaves no broken picture
  await drop('#edit-textarea p:nth-of-type(1)', [['photo.heic', 'image/heic']]);
  await expect(page.getByText('photo.heic').first()).toBeVisible();
  expect(await editor.locator('img').count()).toBe(2);

});

test('a picture is moved with the mouse', async ({ page }) => {
  // High enough for the last line, also with the larger letters of Linux
  await page.setViewportSize({ width: 1280, height: 1000 });
  await openApp(page);
  const editor = page.locator('#edit-textarea');
  await openNoteWith(page, `<p>Top</p><p><img src="${PICTURE}" style="display: block; width: 100px"></p><p>Bottom</p>`);
  await expect.poll(() => editor.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  // Waits until the note has finished opening
  await editor.locator('img').hover({ position: { x: 20, y: 20 } });
  const from = await editor.locator('img').boundingBox();
  const to = await editor.locator('p', { hasText: 'Bottom' }).boundingBox();
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 50, { steps: 3 });
  await page.mouse.move(to.x + 150, to.y + to.height / 2, { steps: 4 });
  // Unlike a real mouse, this one only reports that it is over the text with the next move
  await page.mouse.move(to.x + 151, to.y + to.height / 2);
  await expect(page.locator('.editor-drop-marker')).toBeVisible();
  await page.mouse.up();
  await expect.poll(() => text(page)).toEqual(['Top', 'Bottom[IMG]']);
});

test('an old note asks before it downloads linked pictures, and its code is blocked and reported', async ({ page }) => {
  const url = 'https://pictures.example/old.png';
  await page.route(url, (route) => route.fulfill({ path: PICTURE, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await openApp(page);
  const open = (main) =>
    page.evaluate(async (main) => {
      const { path } = manifest.find((n) => n.path);
      await closeNoteOverlay();
      await StorageAPI.writeNoteContent(path, `<!DOCTYPE html><html><head><title>Old</title></head><body><main>${main}</main></body></html>`);
      await openNoteOverlay(path);
    }, main);
  const code = page.locator('#note-code-banner');
  const linked = page.locator('#note-linked-images-banner');
  const image = page.locator('#edit-textarea img').first();

  await open('<p>Plain old note</p>');
  await expect(page.locator('#edit-textarea')).toContainText('Plain old note');
  await expect(code).toHaveCount(0);
  await expect(linked).toHaveCount(0);

  await open(`<p>Old note</p><img src="${url}"><script>window.attacked = 1</script><img src="x" onerror="window.attacked = 2"><a href="javascript:window.attacked = 3">link</a>`);
  await expect(code).toBeVisible();
  await expect(linked).toContainText('1');
  await expect(image).toHaveAttribute('src', url);
  await page.locator('#edit-textarea a', { hasText: 'link' }).click();
  expect(await page.evaluate(() => window.attacked)).toBeUndefined();

  await page.locator('#btn-download-linked-images').click();
  await expect(image).toHaveAttribute('src', /^data:image\//);
  await expect(linked).toHaveCount(0);
  await code.getByRole('button').click();
  await expect(code).toHaveCount(0);
  const file = await page.evaluate(async () => {
    await autoSaveNote({ silent: true, isFinal: false });
    return String(await StorageAPI.readNoteContent(currentNote.path));
  });
  expect(file).toContain('notes/_assets/');
  expect(file).not.toContain('pictures.example');
  expect(file).not.toContain('attacked');
});
