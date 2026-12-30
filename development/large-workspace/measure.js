// Opens the large test workspace and goes through the app, as on a desktop computer and as on a slow
// phone. Prints for each step how long it takes and the longest time in which nothing reacts.
//   npm run large-workspace            (in another terminal)
//   npm run large-workspace:measure -- [desktop|phone] [profile] [cloud] [built] [only=<start of a step>]
// `cloud` opens the workspace as a cloud vault, as phones do. `built` measures the built app instead:
// run `npm run large-workspace:build` and `npm run large-workspace:preview` first.
// `profile` also saves a CPU profile of each step in test-results/, to open in Chrome's DevTools.
import fs from 'node:fs';
import { chromium, devices } from '@playwright/test';

const args = process.argv.slice(2);
const names = args.filter((arg) => arg === 'desktop' || arg === 'phone');
const withProfile = args.includes('profile');
const only = args.find((arg) => arg.startsWith('only='))?.slice(5);
const isCloud = args.includes('cloud');
const url = process.env.LARGE_WORKSPACE_URL || `http://localhost:${args.includes('built') ? 5181 : 5180}/app.html${isCloud ? '?cloud' : ''}`;
// A processor that is four times slower stands for an older phone.
const DEVICES = {
  desktop: { context: { viewport: { width: 1440, height: 900 } }, slowdown: 1 },
  phone: { context: (({ defaultBrowserType, ...phone }) => phone)(devices['Pixel 7']), slowdown: 4 },
};

const STEPS = [
  ['planner', () => switchTab('planner')],
  ['planner: next week', () => navigatePlannerWeek(7)],
  ['tasks', () => switchTab('todos')],
  ['retro', () => switchTab('retro')],
  ['team', () => switchTab('team')],
  ['decisions', () => switchTab('decisions')],
  ['notes', () => switchTab('notes')],
  ['notes: reader', () => setNotesViewMode('reader')],
  ['notes: map', () => setNotesViewMode('map')],
  ['notes: type in search', async () => {
    const input = document.getElementById('note-search');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const text of ['b', 'bu', 'bud', 'budg', 'budge', 'budget']) {
      setValue.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }],
  ['notes: clear search', () => {
    const input = document.getElementById('note-search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }],
  ['note: open', () => openNoteOverlay(manifest[manifest.length - 5].path)],
  ['note: type and save', async () => {
    const editor = document.getElementById('edit-textarea');
    editor.focus();
    for (let i = 0; i < 10; i++) {
      document.execCommand('insertText', false, 'a');
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    await autoSaveNote({ silent: true });
    await saveManifest({ force: true });
  }],
  ['note: close', () => closeNoteOverlay({ forceCloseAll: true })],
  ['notes: scroll', async () => {
    const boxes = [...document.querySelectorAll('#swimlane-board, #swimlane-board *')].filter((box) => box.scrollHeight > box.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(box).overflowY));
    const box = boxes[0] || document.scrollingElement;
    for (let i = 0; i < 40; i++) {
      box.scrollTop += 400;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }],
  ['notes: search in texts', async () => {
    const input = document.getElementById('note-search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'supplier');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const count = document.getElementById('search-match-count');
    const before = count.textContent;
    // The notes found by title come first
    for (let i = 0; i < 1200 && (count.textContent === before || (parseInt(count.textContent) || 0) < 1000); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  }],
  ['graph', () => window.KnowledgeGraphViewer.openGraphModal()],
];

async function measure(name) {
  const { context: options, slowdown } = DEVICES[name];
  const browser = await chromium.launch();
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log('  page error:', error.message));
  await page.addInitScript(() => {
    window.__tasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__tasks.push({ start: entry.startTime, time: entry.duration });
    }).observe({ type: 'longtask', buffered: true });
    const timer = setInterval(() => {
      if (globalThis.startupState === 'BOOT_HYDRATING') window.__shown ??= performance.now();
      if (globalThis.startupState !== 'BOOT_READY') return;
      window.__loaded = performance.now();
      window.__shown ??= window.__loaded;
      clearInterval(timer);
    }, 4);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  if (withProfile) await cdp.send('Profiler.enable');

  const results = [];
  const run = async (step, action) => {
    if (withProfile) await cdp.send('Profiler.start');
    const start = await page.evaluate(() => { window.__tasks = []; return performance.now(); });
    let error = '';
    await action().catch((e) => { error = e.message.split('\n')[0]; });
    // Finished when nothing long has run for a while.
    const result = await page.evaluate(async (since) => {
      const done = performance.now();
      const last = () => Math.max(done, ...window.__tasks.map((task) => task.start + task.time));
      while (performance.now() - last() < 700) await new Promise((resolve) => setTimeout(resolve, 100));
      return {
        total: last() - since,
        freeze: Math.max(0, ...window.__tasks.map((task) => task.time)),
        blocked: window.__tasks.reduce((sum, task) => sum + task.time, 0),
      };
    }, start);
    if (withProfile) {
      const { profile } = await cdp.send('Profiler.stop');
      fs.mkdirSync('test-results', { recursive: true });
      fs.writeFileSync(`test-results/${name}-${step.replace(/\W+/g, '-')}.cpuprofile`, JSON.stringify(profile));
    }
    results.push({ step, 'total ms': Math.round(result.total), 'longest freeze ms': Math.round(result.freeze), 'blocked ms': Math.round(result.blocked), ...(error && { error }) });
  };

  const isOpen = () => window.largeWorkspace && globalThis.startupState === 'BOOT_READY';
  await page.goto(url, { waitUntil: 'commit' });
  if (isCloud) {
    // Fills the cloud first, which is not part of the measurement
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForFunction(() => window.isNewDevice, null, { timeout: 120_000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    await run('first start: download', () => page.waitForFunction(isOpen, null, { timeout: 180_000 }));
    await page.waitForTimeout(3000);
    await page.goto('about:blank');
    await page.goto(url, { waitUntil: 'commit' });
  }
  await page.waitForFunction(isOpen, null, { timeout: 180_000 });
  await page.waitForTimeout(1500);
  // Without the time in which the page makes its test data
  results.push(...await page.evaluate(() => {
    const setup = performance.getEntriesByName('test-setup', 'measure')[0];
    const opened = setup.startTime + setup.duration;
    const inSetup = (task) => Math.max(0, Math.min(task.start + task.time, opened) - Math.max(task.start, setup.startTime));
    const tasks = window.__tasks.map((task) => ({ start: task.start, time: task.time - inSetup(task) }));
    const row = (step, until) => {
      const own = tasks.filter((task) => task.start < until);
      return {
        step,
        'total ms': Math.round(until - setup.duration),
        'longest freeze ms': Math.round(Math.max(0, ...own.map((task) => task.time))),
        'blocked ms': Math.round(own.reduce((sum, task) => sum + task.time, 0)),
      };
    };
    return [row('start: planner is shown', window.__shown), row('start: all loaded', window.__loaded)];
  }));
  // The steps for notes start from their tab
  if (only && !only.startsWith('planner')) await page.evaluate(() => switchTab('notes'));
  for (const [step, action] of STEPS) {
    if (only && !step.startsWith(only)) continue;
    // From a timer, because the browser does not report long tasks that the test itself runs
    await run(step, () => page.evaluate(`new Promise((done, fail) => setTimeout(() => Promise.resolve().then(${action}).then(() => done(), fail), 0))`));
  }
  const memory = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576));
  const elements = await page.evaluate(() => document.getElementsByTagName('*').length);
  await browser.close();
  console.log(`\n${name} (${memory} MB memory, ${elements} elements)`);
  console.table(results);
}

for (const name of names.length ? names : Object.keys(DEVICES)) await measure(name);
