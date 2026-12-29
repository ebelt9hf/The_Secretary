// Opens the large test workspace in the page. Only `npm run large-workspace` loads this script.
// The files are kept in memory: a reload starts again with a fresh workspace.
import { generateLargeWorkspace } from './generate.js';

const options = new URLSearchParams(location.search);
const number = (name, fallback) => Number(options.get(name)) || fallback;

async function open() {
  while (typeof window.mountFolder !== 'function' || typeof window.createVirtualDirectoryHandle !== 'function') {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const { files, counts } = generateLargeWorkspace({ years: number('years', 3), meetingsPerDay: number('meetings', 10) });
  localStorage.setItem('secretary_folder_init_Large Test Workspace', 'true');
  const handle = window.createVirtualDirectoryHandle('Large Test Workspace', files);
  handle.isVirtual = true;
  console.info('Large test workspace', counts);
  window.largeWorkspace = { counts };
  await window.mountFolder(handle, { usesFolderStorage: true });
}
open();
