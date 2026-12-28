import { test, expect } from '@playwright/test';

/** Details that depend on the real cascade: theme, accent colour and window width. */
async function openDemo(page, { theme = 'light', accent } = {}) {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').click();
  await expect(page.locator('#screen-main.active')).toBeVisible();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').click();
    await expect(wizard).toBeHidden();
  }
  await page.evaluate(([value, color]) => {
    for (const el of [document.documentElement, document.body]) el.setAttribute('data-theme', value);
    if (color) document.documentElement.style.setProperty('--accent', color);
  }, [theme, accent]);
}

const css = (locator, prop) => locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), prop);

test.describe('Interface details', () => {
  test('dark mode keeps the chosen accent colour and has no white scratchpad', async ({ page }) => {
    await openDemo(page, { theme: 'dark', accent: '#e11d48' });
    expect((await css(page.locator('body'), '--accent')).trim()).toBe('#e11d48');
    await page.locator('#tab-decisions').click();
    const box = page.locator('.workstream-scratchpad-container');
    await expect(box).toBeVisible();
    expect(await css(box, 'background-color')).not.toBe('rgb(255, 255, 255)');
  });

  test('day statistics in the retrospective are readable in light mode', async ({ page }) => {
    await openDemo(page);
    await page.locator('#tab-retro').click();
    const label = page.locator('.retro-day-stats-label').first();
    await expect(label).toBeVisible();
    expect(await css(label, 'color')).not.toMatch(/255, 255, 255/);
  });

  test('toolbar buttons keep one line in a narrow window', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 720 });
    await openDemo(page);
    await page.locator('#tab-todos-mode').click();
    await expect(page.locator('.eisenhower-add-btn').first()).toBeVisible();
    const lines = await page.locator('.eisenhower-toolbar-actions button').evaluateAll((buttons) =>
      buttons.map((b) => {
        const range = document.createRange();
        range.selectNodeContents(b);
        return range.getBoundingClientRect().height;
      }));
    expect(lines.length).toBeGreaterThan(2);
    for (const height of lines) expect(height).toBeLessThan(26);
  });

  test('dialogs are opaque', async ({ page }) => {
    await openDemo(page);
    await page.keyboard.press('ControlOrMeta+k');
    const box = page.locator('.omnibar-overlay.active .omnibar-container');
    await expect(box).toBeVisible();
    expect(await css(box, 'background-color')).toBe('rgb(255, 255, 255)');
  });

  test('the demo shows its sample tasks, and the task dialog is opaque', async ({ page }) => {
    await openDemo(page);
    await page.locator('#tab-todos-mode').click();
    await expect(page.locator('.eisenhower-task-text').first()).toBeVisible();
    await page.locator('.eisenhower-task-text').first().dblclick();
    const panel = page.locator('.todo-overlay-panel');
    await expect(panel).toBeVisible();
    expect(await css(panel, 'background-color')).toBe('rgb(255, 255, 255)');
  });

  test('main buttons have the accent colour, and Daily Review names each step once', async ({ page }) => {
    await openDemo(page, { accent: '#e11d48' });
    await page.evaluate(() => { void window.startDailyReview(null, 3); });
    const guide = page.locator('#dr-guided-tour-modal');
    if (await guide.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
      await guide.locator('button').first().click();
    }
    const next = page.locator('#btn-dr-next');
    await expect(next).toBeVisible();
    expect(await css(next, 'background-color')).toBe('rgb(225, 29, 72)');
    await expect(page.getByText('Inbox (Stash Routing)')).toHaveCount(0);
  });

  test('the first screen of the AI chat can be read from its top', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await openDemo(page);
    await page.evaluate(() => window.switchTab('chat'));
    const box = page.locator('.chat-onboarding');
    await expect(box).toBeVisible();
    const hidden = await box.evaluate((el) => {
      el.scrollTop = 0;
      return el.getBoundingClientRect().top - el.firstElementChild.getBoundingClientRect().top;
    });
    expect(hidden).toBeLessThanOrEqual(0);
  });

  test('the meeting preparation dialog is opaque and follows the language', async ({ page }) => {
    await openDemo(page);
    await page.evaluate(() => {
      window.setAppLanguage('de');
      WorkstreamMemoryEngine.generateMeetingAgendaWithAI = async () => ({ talkingPoints: ['Budget'] });
      void openMeetingPrepBriefingModal(plannerEvents[0], 'Demo');
    });
    const card = page.locator('#modal-meeting-prep-briefing .modal-card');
    await expect(card).toContainText('Ziel des Meetings');
    await expect(card).not.toContainText('Objectif');
    expect(await css(card, 'background-color')).toBe('rgb(255, 255, 255)');
  });
});
