import { expect, test } from '@playwright/test';

async function openDemo(page, { lang = 'en', width = 1280, height = 850 } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/app.html');
  await page.evaluate((code) => window.setLanguage(code), lang);
  await page.click('#btn-landing-welcome-demo');
  await page.locator('#setup-wizard-overlay.active .setup-wizard-close').click({ timeout: 5000 }).catch(() => {});
}

test('the top bar stays complete in the smallest window, in every language', async ({ page }) => {
  await openDemo(page, { width: 900, height: 600 });
  for (const lang of ['en', 'de', 'fr', 'cs', 'es', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk']) {
    await page.evaluate((code) => window.setLanguage(code), lang);
    await expect
      .poll(() => page.locator('#topbar-main-row').evaluate((row) => row.scrollWidth - row.clientWidth), { message: lang })
      .toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1500, height: 850 });
  await expect(page.locator('.topbar-title-text')).toBeVisible();
});

test('the title of a planner block uses the lines the block has room for', async ({ page }) => {
  await openDemo(page);
  await page.click('#tab-planner');
  await page.selectOption('#planner-view-select', 'week');
  const cut = await page.locator('.planner-event-card:not(.short-event)').evaluateAll((cards) =>
    cards
      .filter((card) => card.offsetHeight >= 110)
      .map((card) => card.querySelector('.planner-event-title'))
      .filter((title) => title.scrollHeight > title.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1)
      .map((title) => title.textContent),
  );
  expect(cut).toEqual([]);
});

test('today in the notes is not hidden behind the header of the week', async ({ page }) => {
  await openDemo(page);
  await page.click('#tab-notes');
  const day = page.locator('.map-day-section[data-is-today="true"]');
  await expect(day).toBeVisible();
  await page.click('#btn-notes-today');
  await expect
    .poll(() =>
      day.evaluate((el) => {
        const header = el.closest('.map-milestone').querySelector('.map-milestone-header');
        return el.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      }),
    )
    .toBeGreaterThanOrEqual(0);
});
