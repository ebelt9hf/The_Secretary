import { expect, it } from 'vitest';
import { FirebaseSyncService } from '../../src/modules/firebaseSync';

// The parts are joined into one object, where the later of two equal names would silently replace the other.
it('every name exists in one part of cloud sync only, and every part is used', () => {
  const files = import.meta.glob<Record<string, object>>('../../src/modules/cloudSync/*.ts', { eager: true });
  const parts = Object.values(files).flatMap((file) => Object.entries(file).filter(([name]) => name.endsWith('Part') && name !== 'definePart'));
  expect(parts.length).toBeGreaterThan(10);
  const names = parts.flatMap(([, part]) => Object.keys(part));
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  expect(Object.keys(FirebaseSyncService).sort()).toEqual([...names].sort());
});
