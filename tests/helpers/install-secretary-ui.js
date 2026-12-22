// Import this for components that render from `window.SecretaryUI` in tests that do not load
// js/app-state.js. Unlike load-app-state.js, it adds no other globals: app-state.js runs in a
// sandbox and only its `SecretaryUI` repositories are copied to `window`. A test that loads
// app-state.js afterwards replaces them, and components read the new ones.
import fs from 'fs';
import path from 'path';
import vm from 'vm';

if (!globalThis.SecretaryUI) {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'js/app-state.js'), 'utf-8');
  const storage = new Map();
  const sandbox = {
    console,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(
    `${code}\n;globalThis.__exportedSecretaryUI = SecretaryUI;\n;globalThis.__exportedSecretaryState = SecretaryState;`,
    sandbox,
    { filename: 'js/app-state.js' },
  );
  globalThis.SecretaryUI = sandbox.__exportedSecretaryUI;
  if (!globalThis.SecretaryState) {
    globalThis.SecretaryState = sandbox.__exportedSecretaryState;
  }
}
