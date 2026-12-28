import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PAGES = ['app.html', 'note-window.html', 'secretary-window.html'];
const read = (file) => fs.readFileSync(file, 'utf8');
const sourceFiles = fs
  .readdirSync('src', { recursive: true })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => path.join('src', file));

describe('Page policy', () => {
  it.each(PAGES)('%s forbids scripts written into the page', (page) => {
    const policy = read(page).match(/Content-Security-Policy" content="([^"]*)"/)[1];
    const rules = policy.split(';').map((rule) => rule.trim()).filter((rule) => rule.startsWith('script-src'));
    expect(rules).toHaveLength(2);
    for (const rule of rules) expect(rule).not.toMatch(/unsafe|blob:|data:|https?:\/\/\*?(?:\s|$)/);
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("form-action 'self'");
  });

  it.each(PAGES)('%s contains no scripts or handlers that the policy would block', (page) => {
    const html = read(page);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
    expect(html).not.toMatch(/\son[a-z]+=/);
  });

  // The policy would silently disable such a button. Use onAction from services/inlineActions instead.
  it('the app builds no HTML with handlers in it', () => {
    const found = sourceFiles.filter((file) =>
      /\son(?:click|dblclick|auxclick|change|input|error|load|key\w+|mouse\w+|drag\w*|drop|contextmenu|submit)=\\?["'](?!…)/.test(read(file)),
    );
    expect(found).toEqual([]);
  });
});

describe('Libraries that are copied into the project', () => {
  // The copies are what the app loads. As packages they also show up in the check for known vulnerabilities.
  it.each([
    ['js/vendor/katex.min.js', 'katex/dist/katex.min.js'],
    ['js/vendor/katex-auto-render.min.js', 'katex/dist/contrib/auto-render.min.js'],
    ['css/vendor/katex.min.css', 'katex/dist/katex.min.css'],
    ['js/vendor/marked.min.js', 'marked/lib/marked.umd.js'],
  ])('%s is the installed version', (copy, installed) => {
    expect(read(copy) === read(path.join('node_modules', installed))).toBe(true);
  });

  it('the HTML filter comes from the package, not from a copy', () => {
    expect(fs.existsSync('js/vendor/dompurify.min.js')).toBe(false);
    expect(JSON.parse(read('package.json')).dependencies.dompurify).toBeTruthy();
  });
});
