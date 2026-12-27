import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

/** The steps are buttons, and browsers give buttons a border and a grey background. */
describe('Setup wizard steps', () => {
  it('do not look like default buttons', () => {
    const css = fs.readFileSync('css/app-tutorial.css', 'utf8');
    const rule = css.match(/^\.setup-wizard-step-pill \{([^}]*)\}/m)[1];
    expect(rule).toMatch(/border:\s*none/);
    expect(rule).toMatch(/background:\s*transparent/);
  });
});
