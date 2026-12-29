import { test, expect, devices } from '@playwright/test';

const { defaultBrowserType, ...iPhone } = devices['iPhone 13'];
test.use(iPhone);

test.beforeEach(async ({ page }) => {
  await page.goto('/app.html');
  await page.locator('#btn-landing-welcome-demo').tap();
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) {
    await wizard.locator('.setup-wizard-close').tap();
  }
});

/** Buttons and fields that lie outside of the screen and cannot be reached by scrolling. */
const cutOff = (page) => page.evaluate(() => {
  const canScroll = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  };
  return [...document.querySelectorAll('button, a, input, select, textarea, [role=button]')]
    .filter((el) => {
      const { left, right, width } = el.getBoundingClientRect();
      return width && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        && (right > innerWidth + 2 || left < -2) && !canScroll(el);
    })
    .map((el) => el.id || el.className);
});

test('every tab fits on the screen', async ({ page }) => {
  for (const tab of ['planner', 'todos-mode', 'retro', 'notes', 'decisions', 'team']) {
    await page.locator(`#tab-${tab}`).tap();
    await expect(page.locator(`#tab-${tab}`)).toHaveClass(/active/);
    await expect.poll(() => cutOff(page), { message: tab }).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), tab).toBeLessThanOrEqual(390);
  }
});

test('a tap on a task of the matrix opens it and changes nothing', async ({ page }) => {
  await page.locator('#tab-todos-mode').tap();
  const statuses = () => page.evaluate(() => todosManifest.map((todo) => [todo.id, todo.status, todo.priority]));
  const before = await statuses();
  await page.locator('.eisenhower-task-text[data-todo-id]').first().tap();
  const popover = page.locator('.eisenhower-quick-popover');
  await expect(popover).toBeVisible();
  await expect(popover).toHaveCSS('pointer-events', 'auto');
  expect(await statuses()).toEqual(before);

  await popover.locator('#eq-status-wip').tap();
  await expect.poll(statuses).not.toEqual(before);
});

test('planner: a tap opens an event, tasks can be planned without dragging', async ({ page }) => {
  await page.locator('#tab-planner').tap();
  await expect(page.locator('.planner-event-card').first()).toBeVisible();
  expect(await page.evaluate(() => getPlannerDaysToDisplay().length)).toBe(1);
  await page.locator('.planner-event-card').first().tap();
  await expect(page.locator('#pe-title')).toHaveValue(/.+/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#planner-dynamic-modal')).toBeHidden();

  await page.locator('.planner-pane-open-btn').tap();
  await page.locator('#planner-tab-btn-notdone').tap();
  const count = await page.evaluate(() => plannerEvents.length);
  await page.locator('.planner-todo-card:visible').first().getByRole('button', { name: /work/i }).tap();
  await page.locator('#planner-dynamic-modal').getByRole('button', { name: 'Save', exact: false }).last().tap();
  await expect.poll(() => page.evaluate(() => plannerEvents.length)).toBeGreaterThan(count);
});

/** Holds a finger on an element until it can be dragged. */
async function hold(page, element) {
  await element.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const { x, y, width } = await element.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  let at = { x: x + width / 2, y: y + 12 };
  await send('touchStart', [at]);
  await expect(page.locator('.planner-move-boxes')).toBeVisible();
  return {
    at,
    up: () => send('touchEnd', []),
    to: async (toX, toY) => {
      const from = at;
      for (let i = 1; i <= 5; i++) {
        at = { x: from.x + ((toX - from.x) * i) / 5, y: from.y + ((toY - from.y) * i) / 5 };
        await send('touchMove', [at]);
      }
    },
  };
}

const middleOf = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return [x + width / 2, y + height / 2];
};

test.describe('an event is moved with the finger', () => {
  let card;
  let id;
  const eventNow = (page) => page.evaluate((i) => {
    const event = plannerEvents.find((e) => e.id === i);
    return event && { date: event.date, start: event.startTime, end: event.endTime };
  }, id);

  test.beforeEach(async ({ page }) => {
    await page.locator('#tab-planner').tap();
    card = page.locator('.planner-event-card[data-movable]').first();
    id = await card.getAttribute('data-event-id');
  });

  test('to another time', async ({ page }) => {
    const before = await eventNow(page);
    const finger = await hold(page, card);
    await finger.to(finger.at.x, finger.at.y + 80);
    await finger.up();
    const hour = String(Number(before.start.slice(0, 2)) + 1).padStart(2, '0');
    await expect.poll(async () => (await eventNow(page)).start).toBe(hour + before.start.slice(2));
    expect((await eventNow(page)).date).toBe(before.date);
    await expect(page.locator('.planner-move-boxes, .planner-move-ghost, .planner-move-time')).toHaveCount(0);
    await expect(page.locator('#planner-dynamic-modal')).toBeHidden();
  });

  test('to another day at the edge of the screen', async ({ page }) => {
    const before = await eventNow(page);
    const day = await page.locator('.planner-day-col').first().getAttribute('data-date');
    const finger = await hold(page, card);
    await finger.to(382, finger.at.y);
    await expect(page.locator('.planner-day-col').first()).not.toHaveAttribute('data-date', day);
    await finger.to(220, finger.at.y);
    await finger.up();
    await expect.poll(async () => (await eventNow(page)).date > before.date).toBe(true);
    const { start, end } = await eventNow(page);
    expect({ start, end }).toEqual({ start: before.start, end: before.end });
  });

  test('and stays where it was in the box to cancel', async ({ page }) => {
    const before = await eventNow(page);
    const day = await page.locator('.planner-day-col').first().getAttribute('data-date');
    const finger = await hold(page, card);
    await finger.to(382, finger.at.y);
    await expect(page.locator('.planner-day-col').first()).not.toHaveAttribute('data-date', day);
    await finger.to(...await middleOf(page.locator('.planner-move-box.is-cancel')));
    await finger.up();
    await expect(page.locator('.planner-day-col').first()).toHaveAttribute('data-date', day);
    expect(await eventNow(page)).toEqual(before);
  });

  test('and is deleted in the other box, after a question', async ({ page }) => {
    const finger = await hold(page, card);
    await finger.to(...await middleOf(page.locator('.planner-move-box.is-delete')));
    await finger.up();
    const isSeries = await page.evaluate((i) => Boolean(plannerEvents.find((e) => e.id === i).recurrenceId), id);
    expect(isSeries).toBe(false);
    await page.getByRole('button', { name: /^(Delete|Confirm|Yes)/ }).last().tap();
    await expect.poll(() => eventNow(page)).toBeFalsy();
  });
});

test('a long press opens the menu of an event', async ({ page }) => {
  await page.locator('#tab-planner').tap();
  const card = page.locator('.planner-event-card').first();
  await expect(card).toBeVisible();
  const finger = await hold(page, card);
  await finger.up();
  await expect(page.getByText('Modify Block')).toBeVisible();

  // A tap beside it closes it, and does not plan something new there
  const menu = await page.locator('[data-context-menu]').boundingBox();
  await page.touchscreen.tap(menu.x > 100 ? menu.x - 20 : menu.x + menu.width + 20, 560);
  await expect(page.locator('[data-context-menu]')).toHaveCount(0);
  await expect(page.locator('#planner-dynamic-modal')).toBeHidden();
});

test('notes and chat use the whole width', async ({ page }) => {
  await page.locator('#tab-notes').tap();
  await page.locator('[data-path]').first().tap();
  const text = page.locator('#edit-textarea');
  await expect(text).toBeVisible();
  expect((await text.boundingBox()).width).toBeGreaterThan(300);
  await expect(page.locator('#overlay-right-panel')).toHaveClass(/collapsed/);
  await expect(page.locator('#overlay-right-panel')).toBeHidden();
  await page.locator('#overlay-more-btn').tap();
  await page.getByRole('menuitem', { name: 'Linked Notes' }).tap();
  await expect(page.locator('#overlay-right-panel')).toBeVisible();
  await page.locator('.overlay-related-notes-header').tap();
  await expect(page.locator('#overlay-right-panel')).toBeHidden();
  // The tools are below the text, within reach of the thumb
  const tools = await page.locator('#edit-toolbar').boundingBox();
  expect(tools.y + tools.height).toBeGreaterThan(640);
  await text.tap();
  await page.keyboard.type('Written on a phone');
  await expect(text).toContainText('Written on a phone');

  // The bar has room for the title, the other actions are in a menu
  expect((await page.locator('#edit-meta-title-preview').boundingBox()).width).toBeGreaterThan(110);
  await page.locator('#overlay-more-btn').tap();
  await expect(page.locator('[data-context-menu] [role=menuitem]')).toHaveCount(7);
  await page.getByRole('menuitem', { name: 'Revision History' }).tap();
  await expect(page.locator('[data-context-menu]')).toHaveCount(0);
  await expect(page.locator('#note-history-empty-hint, #note-history-list').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.locator('#overlay-close-note-btn').tap();
  await expect(text).toBeHidden();

  await page.locator('#btn-topbar-ai').tap();
  await expect.poll(() => page.locator('.floating-chat-window').boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 664 });
});

test('a note can be created without a keyboard shortcut', async ({ page }) => {
  await page.locator('#topbar-main-row .topbar-title').tap();
  await page.locator('.omnibar-section:visible').first().tap();
  await page.locator('.omnibar-combo-item').filter({ hasText: 'Create Note' }).tap();
  await page.locator('.omnibar-preview-card').tap();
  await expect(page.locator('#omnibar-segmented-input')).toBeFocused();
  await page.keyboard.type('Phone note');
  await page.locator('.omnibar-preview-card').tap();
  await expect(page.locator('#note-edit-overlay')).toBeVisible();
  await expect.poll(() => page.evaluate(() => manifest.some((note) => note.title === 'Phone note'))).toBe(true);
  await expect.poll(() => cutOff(page)).toEqual([]);
});

test('the top bar names the screen and has the rest in a menu', async ({ page }) => {
  await page.locator('#tab-notes').tap();
  await expect(page.locator('.phone-screen-title')).toHaveText('Notes');
  await page.locator('#btn-topbar-more').tap();
  await page.getByRole('menuitem', { name: 'Preferences' }).tap();
  await expect(page.locator('.phone-screen-title')).toHaveText('Preferences');
  await expect.poll(() => cutOff(page)).toEqual([]);
});

test('delegated tasks are cards that fit on the screen', async ({ page }) => {
  await page.evaluate(() => { Object.assign(todosManifest[0], { owner: 'Anna Kurz', delegatedTo: 'Anna Kurz', delegatedDate: '2026-12-20' }); });
  await page.locator('#tab-todos-mode').tap();
  const card = page.locator('.delegated-task-row').first();
  await expect(card).toBeVisible();
  const bar = await card.locator('.delegated-timeline-col').boundingBox();
  expect(bar.x + bar.width).toBeLessThanOrEqual(390);
  await expect.poll(() => cutOff(page)).toEqual([]);
  await card.locator('.btn-delegated-action').last().tap();
  await expect(page.locator('.btn-save:visible').first()).toBeVisible();
});

test('the daily review shows the list of notes, then one note', async ({ page }) => {
  await page.evaluate(() => startDailyReview());
  const closeGuide = () => page.locator('.dr-tour-close').tap({ timeout: 1500 }).catch(() => {});
  await closeGuide();
  await page.locator('#btn-dr-start').tap();
  await page.locator('#btn-dr-next').tap();
  await closeGuide();
  const note = page.locator('.dr-note-item-btn').first();
  await expect(page.locator('#dr-step3-note-pane')).toBeHidden();
  await note.tap();
  await expect(page.locator('#dr-step3-note-pane')).toBeVisible();
  await expect(note).toBeHidden();
  await expect.poll(() => cutOff(page)).toEqual([]);
  await page.locator('#btn-dr-step3-note-toggle').tap();
  await expect(note).toBeVisible();
});

test('the cross of an event lies clear of its types', async ({ page }) => {
  await page.locator('#tab-planner').tap();
  await page.locator('.planner-event-card').first().tap();
  const cross = await page.locator('#planner-dynamic-modal .planner-modal-close-btn').boundingBox();
  const types = await page.locator('#planner-dynamic-modal .pe-type-segmented-control').boundingBox();
  expect(cross.y + cross.height).toBeLessThanOrEqual(types.y);
});

// An older iPhone lays the keyboard over the page, a newer one makes the page smaller
for (const kind of ['covers the page', 'makes the page smaller']) {
  test(`a tag field and its suggestions stay visible when the keyboard ${kind}`, async ({ page }) => {
    await page.locator('#tab-planner').tap();
    await page.locator('.planner-event-card').first().tap();
    const field = page.locator('#pe-topic-tags');
    await field.locator('input').tap();
    if (kind === 'covers the page') {
      await page.evaluate(() => {
        Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 340 });
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
    } else {
      await page.setViewportSize({ width: 390, height: 340 });
    }
    const strip = page.locator('.tag-suggest-dropdown');
    const bottom = async (locator) => { const box = await locator.boundingBox(); return Math.round(box.y + box.height); };
    await expect.poll(() => bottom(strip)).toBe(340);
    await expect.poll(async () => await bottom(field) <= (await strip.boundingBox()).y).toBe(true);
    expect((await field.boundingBox()).y).toBeGreaterThanOrEqual(0);

    const chip = strip.locator('.tag-suggest-chip.suggestion').first();
    const tag = await chip.textContent();
    await chip.tap();
    await expect(field.locator('.tag-pill')).toHaveAttribute('data-tag', tag);
  });
}

test('the date is the button for the days shown', async ({ page }) => {
  await page.locator('#tab-planner').tap();
  const title = page.locator('#planner-week-range-title');
  const view = page.locator('#planner-view-select');
  const days = page.locator('#planner-panel .planner-header-cell');
  const day = await title.textContent();
  await expect(view.locator('option:checked')).toHaveText('1 Day');
  const [date, list] = [await title.boundingBox(), await view.boundingBox()];
  expect(list.x).toBeLessThanOrEqual(date.x);
  expect(list.x + list.width).toBeGreaterThanOrEqual(date.x + date.width);

  await page.locator('#planner-panel .planner-nav-next-btn').tap();
  await expect(title).not.toHaveText(day);
  const next = await title.textContent();
  await expect(view.locator('option:checked')).toHaveText('1 Day');
  await view.selectOption('3days');
  await expect(days).toHaveCount(3);
  await view.selectOption('today');
  await expect(title).toHaveText(next);
});
