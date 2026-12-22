import { describe, it, expect, vi } from 'vitest';
import {
  loadScriptsIntoGlobal,
  readScriptWithCompanions,
  registerEsModuleShim,
} from '../helpers/load-globals.js';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `registerEsModuleShim` allows `loadScriptsIntoGlobal` to synchronously invoke ES-module
 *      installers for migrated `js/app-*.js` paths (idempotently) and resolves migrated source
 *      paths in `readScriptWithCompanions`.
 * 2. Regression Target:
 *    - Fails if `loadScriptsIntoGlobal` tries to `fs.readFileSync` a deleted classic script that has
 *      an ES-module shim, or invokes its installer more than once.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated test for the Step 3.8a dual-mode test harness.
 * 4. Production Code Footprint:
 *    - Test-harness-only (`tests/helpers/load-globals.js`); zero production code footprint.
 */
describe('load-globals ES-module dual-mode (Step 3.8a)', () => {
  it('invokes registered ES-module shims synchronously and idempotently without reading disk', () => {
    const installer = vi.fn(() => {
      (globalThis as Record<string, unknown>).__dualModeProbe = 'ready';
    });
    registerEsModuleShim(
      'js/__virtual-migrated-probe.js',
      installer,
      'src/services/bootstrapService.ts',
    );

    loadScriptsIntoGlobal(['js/__virtual-migrated-probe.js']);
    loadScriptsIntoGlobal(['js/__virtual-migrated-probe.js']);

    expect(installer).toHaveBeenCalledTimes(1);
    expect((globalThis as Record<string, unknown>).__dualModeProbe).toBe('ready');
    expect(readScriptWithCompanions('js/__virtual-migrated-probe.js')).toContain(
      'startSecretaryApp',
    );

    delete (globalThis as Record<string, unknown>).__dualModeProbe;
  });
});
