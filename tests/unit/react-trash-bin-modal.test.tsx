import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import { TrashBinModal } from '../../src/components/TrashBinModal';
import {
  openTrashBin,
  resetTrashBinStore,
} from '../../src/store/trashBinStore';

/**
 * Unit Tests: React Trash Bin Modal (TrashBinModal & trashBinStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #modal-trash-bin, loads items from StorageAPI.listTrash(), and displays empty state when empty.
 *    - Renders trashed notes and wires Restore, Permanent Delete, and Empty Trash buttons to host handlers.
 *    - Closes via Close button and Escape key.
 * 2. Regression Target:
 *    - Fails if empty hint / #btn-empty-trash visibility diverges, if restore/delete actions receive wrong filename,
 *      or if Escape / Close button stops dismissing the modal.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React TrashBinModal component and trashBinStore directly.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Trash Bin Modal (src/components/TrashBinModal.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetTrashBinStore();

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.StorageAPI = {
      listTrash: vi.fn().mockResolvedValue([]),
    };
    window.restoreNoteFromTrashUI = vi.fn().mockResolvedValue(undefined);
    window.permanentDeleteTrashUI = vi.fn().mockResolvedValue(undefined);
    window.emptyTrashFromUI = vi.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    resetTrashBinStore();
    vi.restoreAllMocks();
    delete window.StorageAPI;
    delete window.restoreNoteFromTrashUI;
    delete window.permanentDeleteTrashUI;
    delete window.emptyTrashFromUI;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('shows empty state and hides Empty Trash button when trash is empty', async () => {
    render(<TrashBinModal />);

    await act(async () => {
      openTrashBin();
    });

    await waitFor(() => {
      expect(window.StorageAPI?.listTrash).toHaveBeenCalledTimes(1);
    });

    const emptyHint = document.getElementById('trash-bin-empty-hint')!;
    const emptyBtn = document.getElementById('btn-empty-trash')!;
    expect(emptyHint.style.display).toBe('block');
    expect(emptyBtn.style.display).toBe('none');
  });

  it('renders trashed items and triggers restore, permanent delete, and empty trash handlers', async () => {
    window.StorageAPI!.listTrash = vi.fn().mockResolvedValue([
      {
        filename: 'deleted-note-1.html',
        title: 'Old Sprint Plan',
        deletedAt: '2026-11-01T10:00:00.000Z',
        originalPath: 'notes/old-sprint-plan.html',
      },
    ]);

    render(<TrashBinModal />);

    await act(async () => {
      openTrashBin();
    });

    await screen.findByText('Old Sprint Plan');
    expect(document.getElementById('trash-bin-empty-hint')?.style.display).toBe('none');
    expect(document.getElementById('btn-empty-trash')?.style.display).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(window.restoreNoteFromTrashUI).toHaveBeenCalledWith('deleted-note-1.html');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(window.permanentDeleteTrashUI).toHaveBeenCalledWith('deleted-note-1.html');

    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    expect(window.emptyTrashFromUI).toHaveBeenCalledTimes(1);
  });

  it('calls listTrash as a method of StorageAPI, which the real implementation needs', async () => {
    const storage = {
      items: [{ filename: 'kept.html', title: 'Kept Context', deletedAt: '2026-11-01T10:00:00.000Z', originalPath: 'notes/kept.html' }],
      async listTrash() {
        return this.items;
      },
    };
    window.StorageAPI = storage;

    render(<TrashBinModal />);
    await act(async () => {
      openTrashBin();
    });

    await screen.findByText('Kept Context');
  });

  it('closes via Close button and Escape key', async () => {
    render(<TrashBinModal />);

    await act(async () => {
      openTrashBin();
    });

    const overlay = document.getElementById('modal-trash-bin')!;
    expect(overlay.classList.contains('active')).toBe(true);

    const closeButtons = screen.getAllByRole('button', { name: 'Close' });
    fireEvent.click(closeButtons[0]);
    expect(overlay.classList.contains('active')).toBe(false);

    await act(async () => {
      openTrashBin();
    });
    expect(overlay.classList.contains('active')).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(overlay.classList.contains('active')).toBe(false);
  });
});
