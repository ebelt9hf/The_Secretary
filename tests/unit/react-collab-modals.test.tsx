import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `TeamAssignModal`, `TeamSettingsModal`, and `AssociateNoteModal` (hosted in `CollabOverlaysHost`
 *      and controlled via `__secretaryCollabOverlaysBridge`) render accessible dialog forms with
 *      localized labels and tooltips (`title != textContent`), `id`/`name` on all form fields, Escape and
 *      backdrop dismissal, live preview updates on team selection, quick colleague creation in team
 *      settings, and search filtering in associate-note picker.
 * 2. Regression Target:
 *    - Fails if `openTeamAssignModal` / `openTeamSettingsModal` / `openAssociateNoteModal` stop
 *      mounting synchronously, if combobox selection stops refreshing preview metadata, if `onSave` /
 *      `onCancel` / `onSelectNote` fail to fire with expected args, or if Escape stops dismissing.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering `TeamAssignModal`, `TeamSettingsModal`, and `AssociateNoteModal`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `collabOverlaysStore`, DOM, and mocks in `afterEach`.
 */
describe('CollabModals (TeamAssignModal, TeamSettingsModal, AssociateNoteModal)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetCollabOverlaysStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetCollabOverlaysStore();
    delete window.__secretaryCollabOverlaysBridge;
  });

  it('mounts TeamAssignModal, updates live preview via combobox callback, and saves/cancels cleanly', async () => {
    let triggerTeamSelect: ((id: string) => void) | null = null;
    const onMountCombobox = vi.fn((el: HTMLElement, onSelected: (teamId: string) => void) => {
      triggerTeamSelect = onSelected;
      const stub = document.createElement('div');
      stub.className = 'stub-team-combo';
      el.appendChild(stub);
      return () => {
        stub.remove();
      };
    });
    const onSave = vi.fn(async () => true);
    const onCancel = vi.fn();

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openTeamAssignModal({
        cleanName: 'Alice',
        initials: 'AL',
        colorBg: '#e0f2fe',
        colorText: '#0369a1',
        currentTeamName: 'Product',
        initialTeamId: 'team-prod',
        getPreview: (teamId: string) =>
          teamId === 'team-eng'
            ? { teamName: 'Engineering', memberCount: 1, bossLabel: 'Etienne', hasBoss: true }
            : { teamName: 'Product', memberCount: 4, bossLabel: '', hasBoss: false },
        onMountCombobox,
        onSave,
        onCancel,
      });
    });

    expect(onMountCombobox).toHaveBeenCalledTimes(1);
    const preview = document.getElementById('collab-team-assign-preview')!;
    expect(preview.textContent).toContain('Product');
    expect(preview.textContent).toContain('4 members');
    expect(preview.textContent).toContain('No leader assigned');

    act(() => {
      triggerTeamSelect?.('team-eng');
    });
    expect(preview.textContent).toContain('Engineering');
    expect(preview.textContent).toContain('1 member');
    expect(preview.textContent).toContain('Etienne');

    const saveBtn = document.querySelector('#collab-team-assign-modal .btn-save') as HTMLButtonElement;
    expect(saveBtn.getAttribute('title')).toBe('Save');
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    expect(onSave).toHaveBeenCalledWith('team-eng');
    expect(onCancel).not.toHaveBeenCalled();
    expect(document.getElementById('collab-team-assign-modal')).toBeNull();

    // Open again and verify Escape cancels
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openTeamAssignModal({
        cleanName: 'Alice',
        initials: 'AL',
        colorBg: '#e0f2fe',
        colorText: '#0369a1',
        currentTeamName: 'Product',
        initialTeamId: 'team-prod',
        getPreview: () => ({ teamName: 'Product', memberCount: 4, bossLabel: '', hasBoss: false }),
        onMountCombobox,
        onSave,
        onCancel,
      });
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(document.getElementById('collab-team-assign-modal')).toBeNull();
  });

  it('mounts TeamSettingsModal, adds quick colleague leader, and saves updated settings', async () => {
    const onAddColleague = vi.fn(async () => ({
      newId: 'col-new',
      leaderOptions: [
        { value: '', label: 'Not set' },
        { value: 'me', label: 'Etienne (Me)' },
        { value: 'col-new', label: 'Clara' },
      ],
    }));
    const onSave = vi.fn(async () => {});

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openTeamSettingsModal({
        teamId: 'team-1',
        initialName: 'Core Team',
        initialManagerId: 'me',
        leaderOptions: [
          { value: '', label: 'Not set' },
          { value: 'me', label: 'Etienne (Me)' },
        ],
        onAddColleague,
        onSave,
      });
    });

    const nameInput = document.getElementById('team-settings-name-input') as HTMLInputElement;
    const leaderSelect = document.getElementById('team-settings-leader-select') as HTMLSelectElement;
    expect(nameInput.name).toBe('team-settings-name-input');
    expect(leaderSelect.name).toBe('team-settings-leader-select');

    fireEvent.change(nameInput, { target: { value: 'Platform Core' } });

    const addBtn = document.getElementById('team-settings-add-colleague-btn') as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(addBtn);
    });
    expect(onAddColleague).toHaveBeenCalledTimes(1);
    expect(leaderSelect.value).toBe('col-new');

    const saveBtn = document.querySelector('#collab-team-settings-modal .btn-save') as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    expect(onSave).toHaveBeenCalledWith('Platform Core', 'col-new');
    expect(document.getElementById('collab-team-settings-modal')).toBeNull();
  });

  it('mounts AssociateNoteModal, filters notes, invokes onSelectNote, and closes on Escape', async () => {
    const onSelectNote = vi.fn(async () => {});

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openAssociateNoteModal({
        topicName: 'React Migration',
        notes: [
          { id: 'n-1', title: 'Planner Architecture', path: 'notes/planner.md' },
          { id: 'n-2', title: 'Collab Modals Plan', path: 'notes/collab.md' },
        ],
        onSelectNote,
      });
    });

    const searchInput = document.getElementById('search-assoc-note-input') as HTMLInputElement;
    expect(searchInput.name).toBe('search-assoc-note-input');
    expect(document.querySelectorAll('.assoc-note-picker-item').length).toBe(2);

    fireEvent.change(searchInput, { target: { value: 'nomatch' } });
    expect(document.querySelectorAll('.assoc-note-picker-item').length).toBe(0);
    expect(document.getElementById('assoc-notes-picker-list')?.textContent).toContain(
      'No matching notes found',
    );

    fireEvent.change(searchInput, { target: { value: 'collab' } });
    const rows = document.querySelectorAll('.assoc-note-picker-item');
    expect(rows.length).toBe(1);
    const addBtn = rows[0].querySelector('button') as HTMLButtonElement;
    expect(addBtn.getAttribute('title')).toBe('Associate this note with the workstream');
    expect(addBtn.getAttribute('title')).not.toBe(addBtn.textContent);

    await act(async () => {
      fireEvent.click(rows[0]);
    });
    expect(onSelectNote).toHaveBeenCalledWith({
      id: 'n-2',
      title: 'Collab Modals Plan',
      path: 'notes/collab.md',
    });
    expect(document.getElementById('modal-associate-note')).toBeNull();

    // Verify Escape dismisses
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openAssociateNoteModal({
        topicName: 'React Migration',
        notes: [{ id: 'n-1', title: 'Planner Architecture', path: 'notes/planner.md' }],
        onSelectNote,
      });
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('modal-associate-note')).toBeNull();
  });
});
