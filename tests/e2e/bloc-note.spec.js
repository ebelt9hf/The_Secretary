import { test, expect } from '@playwright/test';

test('the note of a call block starts with real headings', async ({ page }) => {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  await page.evaluate(() => {
    plannerEvents.push({ id: 'evt-call', type: 'call', title: 'Call', date: formatLocalDateValue(new Date()), startTime: '09:00', endTime: '10:00', noteId: '' });
    void window.openNoteForEventById('evt-call');
  });
  const editor = page.locator('#edit-textarea');
  await expect(editor.locator('h2')).toHaveText(['Call Goal', 'Notes']);
  await expect(editor).not.toContainText('#');
});
