import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { readExpandedHtml } from '../helpers/load-html.js';

describe('Global Script Execution & Identifier Scope (app-fs.js, app-state.js, app-init.js)', () => {
  it('has no top-level const/let identifier collisions across script files loaded in app.html', () => {
    const htmlContent = readExpandedHtml('app.html');
    const scriptSrcMatches = [...htmlContent.matchAll(/<script\s+src=["'](js\/[^"']+)["']/g)];
    const scriptPaths = scriptSrcMatches.map(m => m[1].split('?')[0]);

    const topLevelDeclarations = new Map();
    const collisions = [];

    for (const relPath of scriptPaths) {
      const fullPath = path.resolve(process.cwd(), relPath);
      if (!fs.existsSync(fullPath)) continue;

      const code = fs.readFileSync(fullPath, 'utf-8');
      const matches = [...code.matchAll(/^(?:const|let)\s+([a-zA-Z0-9_$]+)/gm)];

      for (const m of matches) {
        const identifier = m[1];
        if (topLevelDeclarations.has(identifier)) {
          collisions.push({
            identifier,
            firstFile: topLevelDeclarations.get(identifier),
            secondFile: relPath
          });
        } else {
          topLevelDeclarations.set(identifier, relPath);
        }
      }
    }

    expect(collisions).toEqual([]);
  });

  it('installs src/modules/appState.ts and src/modules/fs.ts without SyntaxError or undefined exports', async () => {
    const { installAppStateModule } = await import('../../src/modules/appState');
    const { deepMerge, fileExists } = await import('../../src/modules/fs');

    expect(() => {
      installAppStateModule();
    }).not.toThrow();

    expect(typeof deepMerge).toBe('function');
    expect(typeof fileExists).toBe('function');
  });
});
