// Part of the build: work that waits goes on with the note it started with (src/services/noteSessions.ts).
//
//   async function save() { const html = await read(); write(currentNote); }
// becomes
//   async function save() { const __note = __hold(); const html = __back(__note, await read()); write(currentNote); }
//
// Callbacks of timers, promises and observers are wrapped in the same way.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walk } from 'estree-walker';
import MagicString from 'magic-string';
import { parseAst } from 'vite';

const SOURCE = `${dirname(dirname(fileURLToPath(import.meta.url))).replaceAll('\\', '/')}/src/`;
const SESSIONS = `${SOURCE}services/noteSessions.ts`;
const TIMERS = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback', 'queueMicrotask']);
const PROMISE_METHODS = new Set(['then', 'catch', 'finally']);
const OBSERVERS = /^(Mutation|Resize|Intersection)Observer$/;
const isFunction = (node) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type);
const nameOf = (node) => (node.type === 'Identifier' ? node.name : node.type === 'MemberExpression' && !node.computed ? node.property.name : '');

export function addNoteSession(code, sessionsPath = SESSIONS) {
  if (!/\bawait\b|\.(then|catch|finally)\b|setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|queueMicrotask|Observer\b/.test(code)) return null;
  const out = new MagicString(code);
  const functions = [];
  const bind = (args) => {
    for (const arg of args) {
      if (!arg || arg.type === 'SpreadElement' || arg.type === 'Literal') continue;
      out.appendLeft(arg.start, '__bind(').prependRight(arg.end, ')');
    }
  };

  walk(parseAst(code), {
    enter(node) {
      if (isFunction(node)) {
        functions.push({ node, held: false });
        return;
      }
      const fn = functions.at(-1);
      const hasBody = fn?.node.async && fn.node.body.type === 'BlockStatement';
      const hold = () => {
        if (fn.held) return;
        fn.held = true;
        const directives = fn.node.body.body.filter((line) => line.directive);
        out.appendLeft(directives.length ? directives.at(-1).end : fn.node.body.start + 1, ' const __note = __hold();');
      };
      if (node.type === 'AwaitExpression' && fn) {
        if (hasBody) hold();
        out.appendLeft(node.start, `__back(${hasBody ? '__note' : '__hold()'}, `).prependRight(node.end, ')');
      } else if (node.type === 'ForOfStatement' && node.await && hasBody && node.body.type === 'BlockStatement') {
        hold();
        out.appendLeft(node.body.start + 1, ' __back(__note);');
        out.prependRight(node.end, ' __back(__note);');
      } else if (node.type === 'TryStatement' && hasBody) {
        // A rejected `await` lands here
        hold();
        for (const block of [node.handler?.body, node.finalizer]) {
          if (block) out.appendLeft(block.start + 1, ' __back(__note);');
        }
      } else if (node.type === 'CallExpression') {
        const name = nameOf(node.callee);
        if (TIMERS.has(name)) bind(node.arguments.slice(0, 1));
        else if (node.callee.type === 'MemberExpression' && PROMISE_METHODS.has(name)) bind(node.arguments.slice(0, 2));
      } else if (node.type === 'NewExpression' && OBSERVERS.test(nameOf(node.callee))) {
        bind(node.arguments.slice(0, 1));
      }
    },
    leave(node) {
      if (isFunction(node)) functions.pop();
    },
  });
  if (!out.hasChanged()) return null;
  // At the end, so that the first lines keep their place. Imports count for the whole file.
  out.append(`\nimport { holdNote as __hold, backToNote as __back, bindNote as __bind } from ${JSON.stringify(sessionsPath)};\n`);
  return out;
}

export function keepNoteSession() {
  return {
    name: 'keep-note-session',
    enforce: 'post', // the code is plain JavaScript by then
    transform(code, id) {
      const path = id.split('?')[0].replaceAll('\\', '/');
      if (!path.startsWith(SOURCE) || path === SESSIONS || !/\.tsx?$/.test(path) || id.includes('?raw')) return null;
      const out = addNoteSession(code);
      return out && { code: out.toString(), map: out.generateMap({ hires: 'boundary', source: path }) };
    },
  };
}
