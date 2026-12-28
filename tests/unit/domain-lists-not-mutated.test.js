import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * `push`, `splice` and the like change the shared lists without telling subscribers, so the lists
 * must be replaced instead (`manifest = [...manifest, note]`). This reads the source, so it only
 * finds changes that name the list, not those made through another variable.
 */
const GLOBAL = String.raw`(?<![\w$.])(?:(?:window|globalThis)\.)?(?:manifest|todosManifest|plannerEvents|decisionsList|pendingDecisionsList)\b`;
const GETTER = String.raw`\b(?:getNotes|getTodos|getPlannerEvents|getDecisions|getPendingDecisions)\(\)`;
const LIST = `(?:${GLOBAL}|${GETTER})!?`;
const IN_PLACE_CHANGE = new RegExp(
  [
    String.raw`${LIST}\s*(?:\?\.|\.)\s*(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)\s*\(`,
    String.raw`${LIST}\s*\[[^\]]+\]\s*=(?![=>])`,
    String.raw`${LIST}\s*\.\s*length\s*=(?!=)`,
  ].join('|'),
  'g',
);

function findInPlaceChanges(source) {
  return [...source.matchAll(IN_PLACE_CHANGE)].map((match) => ({
    line: source.slice(0, match.index).split('\n').length,
    code: match[0],
  }));
}

describe('shared lists of notes, todos, events and decisions', () => {
  it('are not changed in place', () => {
    const root = path.resolve(__dirname, '../..');
    const files = ['js', 'src'].flatMap((dir) =>
      fs
        .readdirSync(path.join(root, dir), { recursive: true })
        .filter((file) => /\.(js|tsx?)$/.test(file))
        .map((file) => path.join(dir, file)),
    );
    expect(files.length).toBeGreaterThan(100);

    const found = files.flatMap((file) =>
      findInPlaceChanges(fs.readFileSync(path.join(root, file), 'utf8'))
        // There, a local `manifest` lists the saved revisions of a note.
        .filter(({ code }) => !(file === path.join('src', 'modules', 'storageApi.ts') && code.startsWith('manifest.')))
        .map(({ line, code }) => `${file}:${line} ${code}`));

    expect(found).toEqual([]);
  });

  it.each([
    'manifest.push(note)',
    'window.todosManifest!.splice(0, 1)',
    'plannerEvents\n  .sort(byDate)',
    'plannerEvents[index] = event',
    'decisionsList.length = 0',
    'getNotes().unshift(note)',
  ])('recognises %s', (code) => {
    expect(findInPlaceChanges(code)).toHaveLength(1);
  });

  it.each([
    'manifest = [...manifest, note]',
    '[...plannerEvents].sort(byDate)',
    'plannerEvents.filter(isToday).sort(byDate)',
    'manifest[index].title = title',
    'if (manifest[index] === note) return',
    'stored.manifest.push(note)',
  ])('accepts %s', (code) => {
    expect(findInPlaceChanges(code)).toEqual([]);
  });
});
