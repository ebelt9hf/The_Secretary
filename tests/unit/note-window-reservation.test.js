import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeReservedNoteWindow, withNoteWindow } from '../../src/services/noteWindowReservation';
import { installPlatformModule } from '../../src/modules/platform';

const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

describe('a note window that opens at the click', () => {
  let noteWindow;

  beforeAll(() => installPlatformModule());

  const browser = ({ userAgent = MAC_SAFARI, touchPoints = 0, isInstalled = true } = {}) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    Object.defineProperty(navigator, 'maxTouchPoints', { value: touchPoints, configurable: true });
    window.matchMedia = (query) => ({ matches: isInstalled && query === '(display-mode: standalone)' });
  };

  beforeEach(() => {
    delete window.electronAPI;
    delete window.rootHandle;
    window.activeTab = 'planner';
    document.body.className = '';
    noteWindow = { closed: false, close: vi.fn(), location: { replace: vi.fn() } };
    window.open = vi.fn(() => noteWindow);
    browser();
  });

  afterEach(() => {
    takeReservedNoteWindow();
    vi.restoreAllMocks();
  });

  it('opens before the note is saved, and then loads the note', async () => {
    let finishSaving;
    const done = withNoteWindow(async () => {
      await new Promise((resolve) => { finishSaving = resolve; });
      return window.AppBridge.noteWindow.open('note-1', 'notes/note-1.html');
    });
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(window.open.mock.calls[0][2]).toContain('popup');
    expect(window.open.mock.calls[0][2]).not.toContain('noopener');

    finishSaving();
    expect(await done).toBe(true);
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(noteWindow.location.replace.mock.calls[0][0]).toContain('#note=note-1');
    expect(noteWindow.close).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing was opened', async () => false],
    ['saving failed', async () => { throw new Error('disk full'); }],
  ])('closes again if %s', async (_case, openNote) => {
    await withNoteWindow(openNote).catch(() => {});
    expect(noteWindow.close).toHaveBeenCalledTimes(1);
    expect(takeReservedNoteWindow()).toBe(null);
  });

  it('opens only one window when the steps are nested', async () => {
    await withNoteWindow(() => withNoteWindow(async () => window.AppBridge.noteWindow.open('note-1', '')));
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(noteWindow.close).not.toHaveBeenCalled();
  });

  it.each([
    ['Chrome', { userAgent: MAC_CHROME }],
    ['an iPad', { touchPoints: 5 }],
    ['a Safari tab', { isInstalled: false }],
  ])('does not open early in %s', async (_case, options) => {
    browser(options);
    await withNoteWindow(async () => {});
    expect(window.open).not.toHaveBeenCalled();
  });

  it('does not open for the demo, whose notes exist only in the main window', async () => {
    window.rootHandle = { isDemo: true };
    await withNoteWindow(async () => {});
    expect(window.open).not.toHaveBeenCalled();
  });

  it('opens from a Safari tab when the user asks for a new window', async () => {
    browser({ isInstalled: false });
    await withNoteWindow(async () => window.AppBridge.noteWindow.open('note-1', ''), { isRequested: true });
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(noteWindow.location.replace).toHaveBeenCalledTimes(1);
  });
});
