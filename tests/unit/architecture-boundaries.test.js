import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();

function listSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(rel));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Enforces architectural invariants from `react-architecture-decoupling-plan.md` (Step 3.9):
 *      pure domain services have zero DOM/UI calls, `imperativeRefs` is completely removed,
 *      `dangerouslySetInnerHTML` is restricted to the sanitized-rich-content allowlist,
 *      React components do not call `StorageAPI` / `FirebaseSyncService` / `AppBridge` directly,
 *      and entry HTML files contain zero inline event-handler attributes.
 * 2. Regression Target:
 *    - Fails immediately if a service touches `document.` or `toast(`, if a component reintroduces
 *      direct persistence/IPC calls or unallowlisted `dangerouslySetInnerHTML`, or if inline HTML
 *      handlers reappear in entry shells.
 * 3. Coverage Overlap & Redundancy:
 *    - Static architecture boundary test suite; complements runtime unit and E2E tests.
 * 4. Production Code Footprint:
 *    - Zero production code modifications.
 */
describe('Architecture Boundaries (Step 3.9)', () => {
  it('3.9a: pure domain services in src/services/ have zero DOM or UI-renderer calls', () => {
    const pureServices = [
      'src/services/collabService.ts',
      'src/services/eventBus.ts',
      'src/services/llmService.ts',
      'src/services/markdownService.ts',
      'src/services/noteEditorService.ts',
      'src/services/notesService.ts',
      'src/services/plannerService.ts',
      'src/services/platformGateway.ts',
      'src/services/retroService.ts',
      'src/services/richText.ts',
      'src/services/todosBoardSelectors.ts',
      'src/services/todosService.ts',
    ];

    const forbidden = /\b(document\.|openModal\(|renderBoard\(|toast\()|\.innerHTML\b/;
    const violations = [];
    for (const rel of pureServices) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      if (forbidden.test(content)) {
        violations.push(rel);
      }
    }
    expect(violations).toEqual([]);
  });

  it('3.9b: zero imperativeRefs imports, zero window.__secretary*Bridge, zero app-* script tags, zero direct persistence/IPC in components, and dangerouslySetInnerHTML allowlisted', () => {
    expect(fs.existsSync(path.join(ROOT, 'src/components/ui/imperativeRefs.ts'))).toBe(false);

    const srcFiles = listSourceFiles('src');
    const imperativeImports = srcFiles.filter((rel) =>
      /imperativeRefs/.test(fs.readFileSync(path.join(ROOT, rel), 'utf-8')),
    );
    expect(imperativeImports).toEqual([]);

    const windowBridgeRefs = srcFiles.filter((rel) => {
      const codeOnly = fs
        .readFileSync(path.join(ROOT, rel), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      return /window\.__secretary[A-Za-z0-9]*Bridge\b/.test(codeOnly);
    });
    expect(windowBridgeRefs).toEqual([]);

    const entryHtmlFiles = ['app.html', 'note-window.html', 'secretary-window.html'];
    const legacyAppScriptTag = /<script\b[^>]*\bsrc=["']js\/app-[^"']+\.js/i;
    for (const rel of entryHtmlFiles) {
      const html = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      expect(legacyAppScriptTag.test(html), `${rel} should not contain js/app-*.js script tags`).toBe(false);
    }

    const componentFiles = listSourceFiles('src/components');
    const directPersistenceViolations = componentFiles.filter((rel) =>
      /\b(StorageAPI|FirebaseSyncService|AppBridge)\b/.test(
        fs.readFileSync(path.join(ROOT, rel), 'utf-8'),
      ),
    );
    expect(directPersistenceViolations).toEqual([]);

    const allowedRichHtmlFiles = new Set([
      'src/components/AIChatPanel.tsx',
      'src/components/RetroPanel.tsx',
      'src/components/board/NotesBoardView.tsx',
      'src/components/collab/CollabRegisterView.tsx',
      'src/components/collab/WorkstreamChat.tsx',
      'src/components/collab/WorkstreamOverview.tsx',
      'src/components/daily-review/DailyReviewOverlay.tsx',
      'src/components/modals/RefactorModals.tsx',
      'src/components/modals/WorkspaceModals.tsx',
      'src/components/note-editor/NoteEditorBanners.tsx',
      'src/components/note-editor/NoteEditorOverlay.tsx',
    ]);

    const unallowlistedDanger = srcFiles.filter((rel) => {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      return content.includes('dangerouslySetInnerHTML') && !allowedRichHtmlFiles.has(rel);
    });
    expect(unallowlistedDanger).toEqual([]);
  });

  it('3.9c: entry HTML files contain zero inline event-handler attributes', () => {
    const entryHtmlFiles = ['app.html', 'note-window.html', 'secretary-window.html'];
    const inlineHandler = /\son(?:click|change|input|dblclick|submit|keydown|keyup)=/i;

    for (const rel of entryHtmlFiles) {
      const html = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      expect(inlineHandler.test(html), `${rel} should not contain inline event handlers`).toBe(false);
    }
  });
});
