import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { MigrationProgressModal } from '../../src/components/MigrationProgressModal';
import { resetMigrationProgressStore } from '../../src/store/migrationProgressStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `MigrationProgressModal` registers `window.__secretaryMigrationProgressBridge` on mount
 *      and deletes it on unmount, renders `#migration-progress-overlay` with `role="dialog"`,
 *      `aria-modal="true"`, localized fallback title/message when omitted, clamped `0–100%`
 *      progress updates (preserving message when `msg` is omitted), and hides on `close()`.
 * 2. Regression Target:
 *    - Fails if bridge mount/cleanup breaks, fallback title/message is empty, `update(null, pct)`
 *      wipes existing message, percentages outside `[0, 100]` are not clamped/rounded, or `close()`
 *      leaves the overlay mounted.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering `MigrationProgressModal` and `migrationProgressStore` (`app-firebase-email-auth.test.js`
 *      mocks `showMigrationProgressDialog`).
 * 4. Production Code Footprint:
 *    - Uses `resetMigrationProgressStore()` in `beforeEach`/`afterEach`; zero test-only branches.
 */

describe('MigrationProgressModal & migrationProgressStore', () => {
  beforeEach(() => {
    resetMigrationProgressStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetMigrationProgressStore();
    vi.restoreAllMocks();
    delete window.t;
  });

  it('registers __secretaryMigrationProgressBridge on mount and cleans it up on unmount', () => {
    const { unmount } = render(<MigrationProgressModal />);
    expect(window.__secretaryMigrationProgressBridge).toBeDefined();
    expect(typeof window.__secretaryMigrationProgressBridge?.open).toBe('function');

    unmount();
    expect(window.__secretaryMigrationProgressBridge).toBeUndefined();
  });

  it('opens with defaults or custom text, clamps/updates progress, and closes cleanly', () => {
    const { container } = render(<MigrationProgressModal />);
    expect(container.querySelector('#migration-progress-overlay')).toBeNull();

    // 1. Open with default strings
    let handle!: ReturnType<NonNullable<typeof window.__secretaryMigrationProgressBridge>['open']>;
    act(() => {
      handle = window.__secretaryMigrationProgressBridge!.open();
    });

    const overlay = document.getElementById('migration-progress-overlay') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('data-react-migration-progress')).toBe('true');
    expect(overlay.style.display).toBe('flex');
    expect(overlay.style.zIndex).toBe('99999');
    expect(overlay.querySelector('.planner-progress-dialog')?.getAttribute('role')).toBe('dialog');
    expect(overlay.querySelector('.planner-progress-dialog')?.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById('migration-progress-title')?.textContent).toBe(
      'Migrating to Cloud Vault…',
    );
    expect(document.getElementById('migration-progress-message')?.textContent).toBe(
      'Collecting local notes and documents…',
    );
    expect(document.getElementById('migration-progress-pct')?.textContent).toBe('0%');
    expect((document.getElementById('migration-progress-fill') as HTMLElement).style.width).toBe(
      '0%',
    );

    // 2. Update with custom message and fractional pct -> rounds
    act(() => {
      handle.update('Encrypting notes...', 42.6);
    });
    expect(document.getElementById('migration-progress-message')?.textContent).toBe(
      'Encrypting notes...',
    );
    expect(document.getElementById('migration-progress-pct')?.textContent).toBe('43%');
    expect((document.getElementById('migration-progress-fill') as HTMLElement).style.width).toBe(
      '43%',
    );

    // 3. Update with null message and out-of-range pct -> preserves message, clamps to 100%
    act(() => {
      handle.update(null, 150);
    });
    expect(document.getElementById('migration-progress-message')?.textContent).toBe(
      'Encrypting notes...',
    );
    expect(document.getElementById('migration-progress-pct')?.textContent).toBe('100%');

    // 4. Negative pct clamps to 0%
    act(() => {
      handle.update('Resetting', -10);
    });
    expect(document.getElementById('migration-progress-pct')?.textContent).toBe('0%');

    // 5. Close unmounts overlay
    act(() => {
      handle.close();
    });
    expect(document.getElementById('migration-progress-overlay')).toBeNull();

    // 6. Custom title & initial message
    act(() => {
      handle = window.__secretaryMigrationProgressBridge!.open('Syncing Vault', 'Starting...');
    });
    expect(document.getElementById('migration-progress-title')?.textContent).toBe('Syncing Vault');
    expect(document.getElementById('migration-progress-message')?.textContent).toBe('Starting...');
  });
});
