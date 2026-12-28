import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppUpdateBanner, CheckForUpdatesRow } from '../../src/components/AppUpdateBanner';
import { AppVersionBanner } from '../../src/components/AppVersionBanner';
import { checkForAppUpdate, resetAppUpdateForTest } from '../../src/services/appUpdate';
import { setVersionBannerStore } from '../../src/store/appChromeStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const win = window as unknown as Record<string, unknown>;
const phase = (): string | undefined => document.querySelector<HTMLElement>('[data-update-phase]')?.dataset.updatePhase;
const click = async (name: string): Promise<void> => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
};
let api: Record<string, ReturnType<typeof vi.fn>>;

beforeAll(() => loadScriptsIntoGlobal(['js/translations.js', 'js/app-i18n.js']));

beforeEach(() => {
  api = {
    checkForUpdate: vi.fn(async () => ({ version: '9.0.0' })),
    downloadUpdate: vi.fn(async () => 'ready'),
    restartForUpdate: vi.fn(async () => {}),
    onUpdateProgress: vi.fn(() => () => {}),
  };
  win.electronAPI = api;
  render(<><AppVersionBanner variant="main" /><AppUpdateBanner variant="main" /><CheckForUpdatesRow /></>);
});
afterEach(() => {
  cleanup();
  resetAppUpdateForTest();
  setVersionBannerStore(null);
  delete win.electronAPI;
  delete win.handleMainWindowCloseRequest;
});

describe('Updating the desktop app', () => {
  it('goes from the offer to the restart in two clicks', async () => {
    const close = vi.fn(async () => true);
    win.handleMainWindowCloseRequest = close;
    expect(phase()).toBeUndefined();
    await act(async () => { await checkForAppUpdate(); });
    expect(phase()).toBe('available');
    await click('Update now');
    expect(phase()).toBe('ready');
    await click('Restart now');
    expect(api.restartForUpdate.mock.calls).toEqual([[true]]);
    expect(close).toHaveBeenCalledWith({ isConfirmed: true });
  });

  it('does not restart later if the user keeps the app open', async () => {
    win.handleMainWindowCloseRequest = vi.fn(async () => false);
    await act(async () => { await checkForAppUpdate(); });
    await click('Update now');
    await click('Restart now');
    expect(api.restartForUpdate.mock.calls).toEqual([[true], [false]]);
  });

  it('shows the progress, and the download page if it fails', async () => {
    let fail = (_error: Error): void => {};
    let report = (_percent: number): void => {};
    api.onUpdateProgress.mockImplementation((callback) => { report = callback; return () => {}; });
    api.downloadUpdate.mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
    await act(async () => { await checkForAppUpdate(); });
    await click('Update now');
    act(() => report(42));
    expect(document.body.textContent).toContain('42');
    await act(async () => { fail(new Error('offline')); });
    expect(phase()).toBe('failed');
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://github.com/ebelt9hf/The_Secretary/releases/latest');
  });

  it('is offered once a session after it was dismissed, unless the user asks', async () => {
    await act(async () => { await checkForAppUpdate(); });
    await click('Dismiss');
    await act(async () => { await checkForAppUpdate(); });
    expect(phase()).toBeUndefined();
    await click('Check for updates');
    expect(phase()).toBe('available');
  });

  it('says in the preferences if there is none or if it could not check', async () => {
    api.checkForUpdate.mockResolvedValueOnce(null);
    await click('Check for updates');
    expect(document.body.textContent).toContain('Secretary is up to date.');
    api.checkForUpdate.mockRejectedValueOnce(new Error('offline'));
    await click('Check for updates');
    expect(document.body.textContent).toContain('Could not check for updates');
  });

  it('is offered in one banner only', async () => {
    act(() => setVersionBannerStore({ status: 'update_available', latestVersion: '9.0.0' }));
    const other = document.getElementById('app-version-banner') as HTMLElement;
    expect(other.style.display).toBe('flex');
    await act(async () => { await checkForAppUpdate(); });
    expect(other.style.display).toBe('none');
  });
});
