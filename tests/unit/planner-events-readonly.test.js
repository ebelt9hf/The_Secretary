import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Events are changed only in src/store/domain/plannerDataStore.ts. Each file describes an event with a type of its own;
// with readonly fields and lists the compiler refuses a direct change. This finds a type that leaves something open.
const src = resolve(import.meta.dirname, '../../src');
const files = readdirSync(src, { recursive: true })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ name: f, text: readFileSync(join(src, f), 'utf8') }));

const fieldsOf = (text, type) => {
  const body = new RegExp(`interface ${type}\\b[^{]*\\{([\\s\\S]*?)\\n\\s*\\}`).exec(text)?.[1];
  return body === undefined ? null : body.split('\n').map((l) => l.trim()).filter((l) => /^(readonly )?(\w+|\[.*?\])\??:/.test(l));
};

describe('planner events are changed in one place', () => {
  const declared = files.flatMap(({ name, text }) =>
    [...text.matchAll(/\bplannerEvents\??: (?:Array<)?(\w+)/g)].map((m) => ({ name, text, type: m[1] })));

  it('every type of the calendar list has only readonly fields and lists', () => {
    const open = declared.flatMap(({ name, text, type }) => {
      const fields = fieldsOf(text, type) ?? files.map((f) => fieldsOf(f.text, type)).find(Boolean) ?? [];
      return fields
        .filter((f) => !f.startsWith('readonly ') || /: (string|number)\[\]/.test(f))
        .map((f) => `${name} ${type}: ${f}`);
    });
    expect(declared.length).toBeGreaterThan(10);
    expect(open).toEqual([]);
  });

  it('no file changes the list itself', () => {
    const direct = /\bplannerEvents[!?]?(\.(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)\(|\.length = |\[[^\]]*\] = )/;
    expect(files.filter(({ text }) => direct.test(text)).map((f) => f.name)).toEqual([]);
    expect(files.filter(({ text }) => /declare (let|var) plannerEvents\b/.test(text)).map((f) => f.name)).toEqual([]);
  });
});
