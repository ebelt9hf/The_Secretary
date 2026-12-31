import { test, expect } from '@playwright/test';

/** E2E: signing in on a second computer whose folder has notes, with the real encryption and a stand-in for the cloud. */
const PASSPHRASE = 'a-long-passphrase';
const html = (title, date, body) => `<!DOCTYPE html><html><head><title>${title}</title><meta name="date" content="${date}"></head><body><main>${body}</main></body></html>`;
const entry = (id, title, date) => ({ id, path: `notes/${id}.html`, title, date });

const KICK_OFF = html('Kick-off', '2026-05-04', '<p>Budget is fixed</p>');
const FOLDER = {
  'notes/manifest.json': [
    entry('kick-off-copy', 'Kick-off', '2026-05-04'), entry('kick-off-longer', 'Kick-off', '2026-05-04'),
    entry('other-day', 'Kick-off', '2026-05-05'), entry('only-here', 'Only here', '2026-05-06'),
    entry('shared', 'Shared', '2026-05-07'), entry('moved', 'Old text', '2026-05-07'),
  ],
  'notes/kick-off-copy.html': KICK_OFF,
  'notes/kick-off-longer.html': html('Kick-off', '2026-05-04', '<p>Budget is fixed, but not signed</p>'),
  'notes/other-day.html': html('Kick-off', '2026-05-05', '<p>Budget is fixed</p>'),
  'notes/only-here.html': html('Only here', '2026-05-06', '<p>See <a href="#" class="note-link" data-note-id="kick-off-copy" data-note-path="notes/kick-off-copy.html">Kick-off</a></p>'),
  'notes/shared.html': html('Shared', '2026-05-07', '<p>New text of the folder</p>'),
  // The same as the vault's version of "shared", which the merge replaces: skipping it would lose the text
  'notes/moved.html': html('Old text', '2026-05-07', '<p>Old text of the vault</p>'),
  'planner.json': { version: 1, events: [{ id: 'e1', title: 'Kick-off', date: '2026-05-04', startTime: '10:00', endTime: '11:00', type: 'call', noteId: 'kick-off-copy', linkedNoteIds: ['kick-off-copy'] }] },
  'todos/manifest.json': [{ id: 't1', text: 'Sign the budget', noteId: 'kick-off-copy' }],
};

async function openApp(browser, vaults) {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => {
    localStorage.setItem('secretary_etienne_invite_code', 'TEST');
    localStorage.setItem('secretary_folder_init_My notes', 'true');
  });
  await page.goto('/app.html');
  await page.evaluate(async (stored) => {
    await window.checkSavedFolderPromise;
    const { createFakeCloud } = await import('/tests/helpers/fake-cloud.js');
    window.testCloud = createFakeCloud();
    window.FirebaseBridge = globalThis.FirebaseBridge = window.testCloud.bridge;
    for (const [uid, vault] of stored) window.testCloud.vaults.set(uid, vault);
  }, vaults);
  return page;
}

/** What the first computer left in the cloud. */
async function fillVault(browser) {
  const page = await openApp(browser, []);
  const vaults = await page.evaluate(async ({ pass, notes }) => {
    const sync = window.FirebaseSyncService;
    await sync.signInWithEmail('anna@example.com', 'account-password');
    await sync.setupVault(pass);
    for (const note of notes) await sync.queueSyncNote(note, 0);
    await sync.flushQueue();
    return [...window.testCloud.vaults];
  }, {
    pass: PASSPHRASE,
    notes: [
      { ...entry('kick-off', 'Kick-off', '2026-05-04'), contentHtml: KICK_OFF },
      { ...entry('shared', 'Old text', '2026-05-07'), contentHtml: html('Old text', '2026-05-07', '<p>Old text of the vault</p>') },
    ],
  });
  await page.context().close();
  expect(Object.keys(vaults[0][1].notes).sort()).toEqual(['kick-off', 'shared']);
  return vaults;
}

async function signInWithFolder(browser, { skipDuplicates }) {
  const page = await openApp(browser, await fillVault(browser));
  await page.evaluate(async (files) => {
    window.testFolder = window.createVirtualDirectoryHandle('My notes', files);
    window.testFolder.isVirtual = false; // or it counts as the demo, whose notes do not go into the vault
    await window.mountFolder(window.testFolder, { usesFolderStorage: true });
    window.openModal('modal-cloud-sync-setup');
    window.setCloudSyncStep('connect');
  }, FOLDER);
  const wizard = page.locator('#setup-wizard-overlay.active');
  if (await wizard.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)) await wizard.locator('.setup-wizard-close').click();
  await page.locator('#sync-setup-email').fill('anna@example.com');
  await page.locator('#sync-setup-auth-password').fill('account-password');
  await page.locator('#sync-setup-passphrase').fill(PASSPHRASE);
  await page.locator('#btn-submit-cloud-sync').click();

  const dialog = page.locator('#modal-sync-conflict-resolution');
  const option = dialog.getByRole('checkbox', { name: 'Skip duplicate notes' });
  await expect(option).not.toBeChecked();
  if (skipDuplicates) {
    await dialog.locator('#card-strategy-overwrite-local').click();
    await dialog.getByText('Skip duplicate notes').click(); // also chooses the merge it belongs to
    await expect(option).toBeChecked();
    await expect(dialog.locator('#strategy-radio-merge')).toBeChecked();
    await dialog.screenshot({ path: test.info().outputPath('dialog.png') });
  }
  await dialog.locator('#btn-submit-sync-conflict').click();
  await expect(page.locator('#toast.show')).toContainText('Signed in');
  return page;
}

const readVault = (page) => page.evaluate(async () => {
  const sync = window.FirebaseSyncService;
  await sync.flushQueue();
  const text = async (id) => (await sync.getNote(id))?.contentHtml || '';
  return {
    ids: Object.entries(window.testCloud.vault('anna').notes).filter(([, note]) => !note.meta.deleted).map(([id]) => id).sort(),
    shared: await text('shared'), moved: await text('moved'), onlyHere: await text('only-here'),
    event: (await sync.getDoc('planner', 'events')).events[0],
    todo: (await sync.getDoc('todos', 'manifest'))[0],
  };
});

test.describe('Signing in with a folder that has notes of the vault under other names', () => {
  test('skips duplicates, keeps everything else, and leads links to the note that stays', async ({ browser }) => {
    const page = await signInWithFolder(browser, { skipDuplicates: true });
    await expect(page.locator('#toast')).toContainText('Duplicate notes skipped: 1');

    const vault = await readVault(page);
    expect(vault.ids).toEqual(['kick-off', 'kick-off-longer', 'moved', 'only-here', 'other-day', 'shared']);
    expect(vault.shared).toContain('New text of the folder');
    expect(vault.moved).toContain('Old text of the vault');
    expect(vault.onlyHere).toContain('data-note-id="kick-off" data-note-path="notes/kick-off.html"');
    expect(vault.event).toMatchObject({ noteId: 'kick-off', linkedNoteIds: ['kick-off'] });
    expect(vault.todo.noteId).toBe('kick-off');

    // The skipped note is still in the backup, and looking for missing notes there does not bring it back
    const backup = await page.evaluate(async () => {
      const folder = await (await window.testFolder.getDirectoryHandle('_migrated_to_cloud_backup')).getDirectoryHandle('notes');
      const text = await (await (await folder.getFileHandle('kick-off-copy.html')).getFile()).text();
      await window.StorageAPI.reconcileMigrationBackup({ force: true });
      return text;
    });
    expect(backup).toContain('<p>Budget is fixed</p>');
    expect((await readVault(page)).ids).not.toContain('kick-off-copy');
  });

  test('adds every note if the option is off', async ({ browser }) => {
    const page = await signInWithFolder(browser, { skipDuplicates: false });
    await expect(page.locator('#toast')).not.toContainText('Duplicate');
    const vault = await readVault(page);
    expect(vault.ids).toEqual(['kick-off', 'kick-off-copy', 'kick-off-longer', 'moved', 'only-here', 'other-day', 'shared']);
    expect(vault.event.noteId).toBe('kick-off-copy');
  });
});
