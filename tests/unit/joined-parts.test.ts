import { expect, it } from 'vitest';
import { installDailyReviewModule } from '../../src/modules/dailyReview';
import { FirebaseSyncService } from '../../src/modules/firebaseSync';

type Files = Record<string, Record<string, object>>;

installDailyReviewModule();

// The parts are joined into one object, where the later of two equal names would silently replace the other.
it.each<[string, Files, object]>([
  ['cloud sync', import.meta.glob('../../src/modules/cloudSync/*.ts', { eager: true }), FirebaseSyncService],
  [
    'the daily review',
    import.meta.glob('../../src/modules/dailyReview/*.ts', { eager: true }),
    (globalThis as unknown as { DailyReviewController: object }).DailyReviewController,
  ],
])('every name exists in one part of %s only, and every part is used', (_, files, whole) => {
  const parts = Object.values(files).flatMap((file) => Object.entries(file).filter(([name]) => name.endsWith('Part') && name !== 'definePart'));
  expect(parts.length).toBeGreaterThan(10);
  const names = parts.flatMap(([, part]) => Object.keys(part));
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  expect(Object.keys(whole).sort()).toEqual([...names].sort());
});
