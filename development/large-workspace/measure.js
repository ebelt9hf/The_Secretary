// Opens the large test workspace and goes through the app, as on a desktop computer and as on a slow
// phone. Prints for each step how long it takes and the longest time in which nothing reacts.
//   npm run large-workspace            (in another terminal)
//   npm run large-workspace:measure -- [desktop|phone] [profile] [only=<start of a step>]
// `profile` also saves a CPU profile of each step in test-results/, to open in Chrome's DevTools.
import fs from 'node:fs';
import { chromium, devices } from '@playwright/test';

const args = process.argv.slice(2);
const names = args.filter((arg) => arg === 'desktop' || arg === 'phone');
const withProfile = args.includes('profile');
const only = args.find((arg) => arg.startsWith('only='))?.slice(5);
const url = process.env.LARGE_WORKSPACE_URL || 'http://localhost:5180/app.html';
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
    toggleSearchOption('content');
    const input = document.getElementById('note-search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'supplier');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const count = document.getElementById('search-match-count');
    const before = count.textContent;
    for (let i = 0; i < 600 && count.textContent === before; i++) await new Promise((resolve) => setTimeout(resolve, 50));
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

  await page.goto(url, { waitUntil: 'commit' });
  await run('start', () => page.waitForFunction(() => window.largeWorkspace && globalThis.startupState === 'BOOT_READY', null, { timeout: 180_000 }));
  await page.waitForTimeout(1500);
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
