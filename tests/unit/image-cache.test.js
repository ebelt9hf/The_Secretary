import { describe, expect, it } from 'vitest';
import { ImageCache } from '../../src/services/imageCache.ts';

describe('image cache', () => {
  const cacheOf = (limit) => new ImageCache(() => limit);

  it('drops the images that were not used for longest, under all their paths', () => {
    const cache = cacheOf(25);
    cache.set('notes/_assets/a.webp', 'a'.repeat(10));
    cache.set('a.webp', 'a'.repeat(10));
    cache.set('notes/_assets/b.webp', 'b'.repeat(10));
    expect(cache.characters).toBe(20);
    cache.get('a.webp');
    cache.set('notes/_assets/c.webp', 'c'.repeat(10));
    expect([...cache.keys()]).toEqual(['notes/_assets/a.webp', 'a.webp', 'notes/_assets/c.webp']);
    expect(cache.characters).toBe(20);
  });

  it('keeps the newest image, even one above the limit', () => {
    const cache = cacheOf(5);
    cache.set('a.webp', 'a'.repeat(10));
    cache.set('b.webp', 'b'.repeat(10));
    expect([...cache.keys()]).toEqual(['b.webp']);
  });

  it('counts right after changes, removal and clearing', () => {
    const cache = cacheOf(100);
    cache.set('a.webp', 'a'.repeat(10));
    cache.set('a.webp', 'a'.repeat(4));
    cache.set('x/a.webp', 'a'.repeat(4));
    expect(cache.characters).toBe(4);
    expect(cache.delete('a.webp')).toBe(true);
    expect(cache.characters).toBe(4);
    expect(cache.delete('x/a.webp')).toBe(true);
    expect(cache.delete('x/a.webp')).toBe(false);
    expect(cache.characters).toBe(0);
    cache.set('b.webp', 'b');
    cache.clear();
    expect([cache.size, cache.characters]).toEqual([0, 0]);
  });
});
