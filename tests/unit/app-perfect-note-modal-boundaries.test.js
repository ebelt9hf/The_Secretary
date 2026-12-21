import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '../helpers/install-secretary-ui.js';
import { RefactorModals } from '../../src/components/modals/RefactorModals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - RefactorModals (#modal-refactor-proposals) must render with responsive viewport
 *      boundaries (max-width: 94vw; max-height: 90vh) and never full-screen 100vw/100vh,
 *      and css/app-dailyreview.css must not override them with 100vw/100vh.
 * 2. Regression Target:
 *    - Fails if .refactor-proposals-modal inline styles or CSS rules regress to 100vw/100vh.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom boundary contract test for #modal-refactor-proposals layout constraints.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; cleans up mounted React DOM in afterEach.
 */
describe('Perfect Note Modal Window Boundaries & Responsive Layout', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="modal-overlay" id="modal-refactor-clarifications" style="display:none;"></div>
      <div class="modal-overlay" id="modal-refactor-proposals" style="display:none;"></div>
    `;
    window.t = (key, fallback) => (typeof fallback === 'string' ? fallback : key);
  });

  afterEach(() => {
    cleanup();
    delete window.t;
    document.body.innerHTML = '';
  });

  it('ensures modal-refactor-proposals rendered by RefactorModals does not hardcode full screen 100vw/100vh', () => {
    render(React.createElement(RefactorModals));

    const modalEl = document.querySelector('#modal-refactor-proposals .refactor-proposals-modal');
    expect(modalEl).not.toBeNull();
    expect(modalEl.style.maxWidth).toBe('94vw');
    expect(modalEl.style.maxHeight).toBe('90vh');
    expect(modalEl.style.width).not.toBe('100vw');
    expect(modalEl.style.height).not.toBe('100vh');
  });

  it('ensures css/app-dailyreview.css does not force full-screen 100vw/100vh on modal-refactor-proposals', () => {
    const dailyReviewCss = fs.readFileSync(path.join(rootDir, 'css/app-dailyreview.css'), 'utf-8');

    // Look for #modal-refactor-proposals.modal-overlay or .refactor-proposals-modal
    expect(dailyReviewCss).not.toMatch(/#modal-refactor-proposals\.modal-overlay\s*\{[^}]*width:\s*100vw\s*!important/);
    expect(dailyReviewCss).not.toMatch(/#modal-refactor-proposals\.modal-overlay\s*\{[^}]*height:\s*100vh\s*!important/);
    expect(dailyReviewCss).not.toMatch(/\.refactor-proposals-modal[^}]*\{[^}]*width:\s*100vw\s*!important/);
    expect(dailyReviewCss).not.toMatch(/\.refactor-proposals-modal[^}]*\{[^}]*height:\s*100vh\s*!important/);
  });
});
