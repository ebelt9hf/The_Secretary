import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/**
 * The scripts that copy calendar events into planner-proposals.json only ever add to that file.
 * The tests replace the part that asks the calendars, so they never reach a real one.
 */
const readScript = (name) => fs.readFileSync(path.resolve('development', name), 'utf-8');

let folder;
let file;

beforeAll(() => loadScriptsIntoGlobal(['js/app-calendar-sync.js']));

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'secretary-calendar-'));
  file = path.join(folder, 'planner-proposals.json');
});

afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

/** Runs only the function of the Python script that adds events to the file. */
function runPython() {
  const code = `
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
from sync_local_calendar import merge_proposals
merge_proposals(sys.argv[2], [{"id": "new", "title": "Neu"}])`;
  return spawnSync('python3', ['-c', code, path.resolve('development'), folder], { encoding: 'utf-8' });
}

/** Runs the macOS script. `inPlaceOfCalendars` is the code that runs instead of asking the calendars. */
function runJxa(shellScript, inPlaceOfCalendars = '') {
  const script = shellScript.match(/<< 'EOF'\n([\s\S]*?)\nEOF\n/)[1]
    .replace(/ {2}try \{\n {4}var calApp[\s\S]*(?= {2}\/\/ Read again)/, () => `
      newEvents.push({ id: 'new', title: 'Neu' });
      ${inPlaceOfCalendars}
    `);
  if (script.includes('Application')) throw new Error('The script would reach a real calendar');
  return spawnSync('/usr/bin/osascript', ['-l', 'JavaScript', '-', folder], { input: script, encoding: 'utf-8' });
}

const macScripts = process.platform !== 'darwin' ? [] : [
  ['the macOS script', () => readScript('sync_local_calendar.sh')],
  ['the macOS script that the app places in a folder', () => CalendarSyncService.getSyncScriptContent()],
];

describe.each([
  ['the Python script', runPython],
  ...macScripts.map(([name, getScript]) => [name, () => runJxa(getScript())]),
])('%s', (_name, run) => {
  const proposals = () => JSON.parse(fs.readFileSync(file, 'utf-8')).proposals;

  it('creates the file', () => {
    expect(run().status).toBe(0);
    expect(proposals()).toMatchObject([{ title: 'Neu' }]);
  });

  it.each([['', ''], ['after a byte order mark', '\uFEFF']])('keeps every entry and unknown field %s', (_case, start) => {
    const before = { version: 1, owner: 'Zoë', proposals: [{ id: 'old', title: 'Réunion ✓', extra: { deep: [1] } }, 'note'] };
    fs.writeFileSync(file, start + JSON.stringify(before));
    expect(run().status).toBe(0);
    const { proposals: [old, note, added], ...rest } = JSON.parse(fs.readFileSync(file, 'utf-8'));
    expect([old, note]).toEqual(before.proposals);
    expect(added.title).toBe('Neu');
    expect(rest).toEqual({ version: 1, owner: 'Zoë' });
    expect(fs.readdirSync(folder)).toEqual(['planner-proposals.json']);
  });

  it('does not add an event twice', () => {
    run();
    run();
    expect(proposals()).toHaveLength(1);
  });

  it.each([
    ['half-written', '{"version": 1, "proposals": [{"id": "old"'],
    ['empty', ''],
    ['of another structure', '{"proposals": {"id": "old"}}'],
    ['a list', '[{"id": "old"}]'],
    ['not valid UTF-8', Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d])],
  ])('stops without writing if the file is %s', (_case, content) => {
    fs.writeFileSync(file, content);
    const before = fs.readFileSync(file);
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('nothing was changed');
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    expect(fs.readdirSync(folder)).toEqual(['planner-proposals.json']);
  });
});

it.each(macScripts)('%s keeps proposals that are added while it reads the calendars', (_name, getScript) => {
  fs.writeFileSync(file, JSON.stringify({ version: 1, proposals: [] }));
  const other = JSON.stringify({ version: 1, proposals: [{ id: 'other-agent' }] });
  const result = runJxa(getScript(), `
    $(${JSON.stringify(other)}).writeToFileAtomicallyEncodingError(targetPath, true, $.NSUTF8StringEncoding, null);`);
  expect(result.status).toBe(0);
  expect(JSON.parse(fs.readFileSync(file, 'utf-8')).proposals.map(({ id }) => id)).toEqual(['other-agent', 'new']);
});

it('all copies of a script read and write the file in the same way', () => {
  const functionsOf = (script, names) => names.map((name) => script.match(new RegExp(`^( *)function ${name}\\b[\\s\\S]*?\\n\\1\\}`, 'm'))[0]);
  const jxa = ['readProposals', 'writeProposals', 'listIds'];
  expect(functionsOf(CalendarSyncService.getSyncScriptContent(), jxa)).toEqual(functionsOf(readScript('sync_local_calendar.sh'), jxa));
  const powerShell = ['Stop-Sync', 'Read-Proposals', 'Write-Proposals'];
  expect(functionsOf(CalendarSyncService.getWindowsSyncScriptContent(), powerShell)).toEqual(functionsOf(readScript('sync_local_calendar.ps1'), powerShell));
});
