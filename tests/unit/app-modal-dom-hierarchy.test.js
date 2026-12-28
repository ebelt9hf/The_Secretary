import fs from 'fs';
import path from 'path';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { App } from '../../src/App';
import '../helpers/load-app-state.js';

describe('Modal DOM Hierarchy & Tag Parity (tests/unit/app-modal-dom-hierarchy.test.js)', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('ensures all modals are portaled outside #screen-main so they remain visible on initial screens', () => {
    document.body.innerHTML = '<div id="react-root"></div>';
    render(React.createElement(App));

    const screenMain = document.getElementById('screen-main');
    const setupModal = document.getElementById('modal-cloud-sync-setup');
    const unlockModal = document.getElementById('modal-cloud-sync-unlock');
    const kgModal = document.getElementById('modal-knowledge-graph');
    const omnibarOverlay = document.getElementById('omnibar-overlay');
    const lightbox = document.getElementById('note-image-lightbox');

    expect(screenMain).not.toBeNull();
    expect(setupModal).not.toBeNull();
    expect(unlockModal).not.toBeNull();
    expect(kgModal).not.toBeNull();
    expect(omnibarOverlay).not.toBeNull();
    expect(lightbox).not.toBeNull();

    // Every modal/overlay must sit outside #screen-main (which has display:none on landing screens)
    const allModals = Array.from(document.querySelectorAll('.modal-overlay'));
    expect(allModals.length).toBeGreaterThanOrEqual(25);
    for (const modal of allModals) {
      expect(screenMain.contains(modal)).toBe(false);
    }
    expect(screenMain.contains(omnibarOverlay)).toBe(false);
    expect(screenMain.contains(lightbox)).toBe(false);
  });

  it('ensures app.html, note-window.html, and secretary-window.html have balanced div tags with no unclosed opening tags', () => {
    for (const htmlName of ['app.html', 'note-window.html', 'secretary-window.html']) {
      const html = fs.readFileSync(path.join(process.cwd(), htmlName), 'utf-8');
      const lines = html.split('\n');
      const stack = [];
      const extraClosing = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const regex = /<\/?div\b([^>]*)>/gi;
        let m;
        while ((m = regex.exec(line)) !== null) {
          if (m[0].startsWith('</')) {
            if (stack.length === 0) {
              extraClosing.push({ file: htmlName, line: i + 1, content: line.trim() });
            } else {
              stack.pop();
            }
          } else if (!m[0].endsWith('/>')) {
            const idM = m[1].match(/id=[\"']([^\"']+)[\"']/);
            stack.push({ file: htmlName, line: i + 1, id: idM ? idM[1] : null });
          }
        }
      }

      expect(extraClosing).toEqual([]);
      expect(stack).toEqual([]);
    }
  });

  it('ensures every <label> rendered by React App is associated with a labelable form control', () => {
    document.body.innerHTML = '<div id="react-root"></div>';
    render(React.createElement(App));

    const labelableTags = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'METER', 'OUTPUT', 'PROGRESS']);
    const labels = Array.from(document.querySelectorAll('label'));
    const unassociated = [];

    for (const label of labels) {
      const forAttr = label.getAttribute('for');
      const nestedControl = label.querySelector('input, select, textarea, button, meter, output, progress');
      if (forAttr) {
        const target = document.getElementById(forAttr);
        if (!target || !labelableTags.has(target.tagName.toUpperCase())) {
          unassociated.push(`for="${forAttr}" -> ${target ? target.tagName : 'MISSING'}`);
        }
      } else if (!nestedControl) {
        unassociated.push(label.outerHTML.replace(/\s+/g, ' ').slice(0, 80));
      }
    }

    expect(unassociated).toEqual([]);
  });

  it('ensures dynamic JS <label> markup always specifies a for attribute or wraps a form control', () => {
    const jsFiles = [
      'src/modules/board.ts',
      'src/modules/collab.ts',
      ...['dailyReview', 'planner'].flatMap((dir) =>
        fs.readdirSync(path.join(process.cwd(), 'src/modules', dir)).map((name) => `src/modules/${dir}/${name}`)),
      'src/modules/tutorial.ts'
    ];
    const invalidLabels = [];

    for (const relPath of jsFiles) {
      const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf-8');
      const regex = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
      let m;
      while ((m = regex.exec(content)) !== null) {
        const attrs = m[1];
        const inner = m[2];
        const hasFor = /\bfor\s*=\s*["'][^"']+["']/i.test(attrs);
        const hasControl = /<(input|select|textarea)\b/i.test(inner);
        const hasNonFormTarget = /\bfor\s*=\s*["']ws-dossier-summary["']/i.test(attrs);
        if (hasNonFormTarget || (!hasFor && !hasControl)) {
          const line = content.slice(0, m.index).split('\n').length;
          invalidLabels.push(`${relPath}:${line}`);
        }
      }
    }

    expect(invalidLabels).toEqual([]);
  });
});
