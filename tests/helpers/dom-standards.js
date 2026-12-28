import { afterAll, afterEach } from 'vitest';
/**
 * Two corrections that bring happy-dom in line with browsers, so tests use the app's real HTML filter.
 *
 * 1. happy-dom answers `nodeName` and similar reads only on the subclass; on `Node.prototype` it returns
 *    an empty value. Browsers answer them there, and DOMPurify reads them there because a page cannot
 *    tamper with it.
 * 2. A NodeIterator must carry on from the node before when its current node is removed; happy-dom's
 *    skips the next sibling.
 */
if (typeof window !== 'undefined' && typeof Node !== 'undefined') {
  for (const name of ['nodeName', 'nodeType', 'ownerDocument', 'childNodes', 'parentNode']) {
    const base = Object.getOwnPropertyDescriptor(Node.prototype, name);
    if (!base?.get) continue;
    const getterOf = (node) => {
      for (let proto = Object.getPrototypeOf(node); proto && proto !== Node.prototype; proto = Object.getPrototypeOf(proto)) {
        const own = Object.getOwnPropertyDescriptor(proto, name);
        if (own?.get) return own.get;
      }
      return base.get;
    };
    Object.defineProperty(Node.prototype, name, {
      ...base,
      get() {
        return getterOf(this).call(this);
      },
    });
  }

  const following = (node, root) => {
    if (node.firstChild) return node.firstChild;
    for (let at = node; at && at !== root; at = at.parentNode) if (at.nextSibling) return at.nextSibling;
    return null;
  };
  const shown = (node, whatToShow) => ((whatToShow >>> 0) & (1 << (node.nodeType - 1))) !== 0;
  document.createNodeIterator = function createNodeIterator(root, whatToShow = 0xffffffff) {
    const visited = [];
    return {
      root,
      nextNode() {
        while (visited.length && !root.contains(visited[visited.length - 1])) visited.pop();
        let node = visited.length ? following(visited[visited.length - 1], root) : root;
        while (node && !shown(node, whatToShow)) node = following(node, root);
        if (node) visited.push(node);
        return node;
      },
    };
  };
}

// Stops what a test leaves behind, such as a delayed save or reload. It would run in the middle of the next test,
// or after the file without a page, and the run would report an error although all tests pass.
let timers = [];
const { setTimeout: startTimer, clearTimeout: stopTimer } = globalThis; // the real ones, also while a test uses fake timers
globalThis.setTimeout = Object.assign((...args) => {
  const timer = startTimer(...args);
  timers.push(timer);
  return timer;
}, startTimer);
const stopTimers = () => {
  timers.forEach((timer) => stopTimer(timer));
  timers = [];
};
afterEach(stopTimers);
afterAll(stopTimers);
