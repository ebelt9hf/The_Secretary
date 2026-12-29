// Writes the large test workspace into a new folder, to open it with the desktop app:
//   npm run large-workspace:folder -- <folder> [years] [meetings per day]
import fs from 'node:fs';
import path from 'node:path';
import { generateLargeWorkspace } from './generate.js';

const [folder, years = 3, meetingsPerDay = 10] = process.argv.slice(2);
if (!folder) {
  console.error('Usage: npm run large-workspace:folder -- <folder> [years] [meetings per day]');
  process.exit(1);
}
const root = path.resolve(folder);
// Never mixes with, or replaces, someone's own notes.
if (fs.existsSync(root) && fs.readdirSync(root).length > 0) {
  console.error(`${root} is not empty. Choose a new folder.`);
  process.exit(1);
}
const { files, counts } = generateLargeWorkspace({ years: Number(years), meetingsPerDay: Number(meetingsPerDay) });
for (const [name, content] of Object.entries(files)) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
console.log(`Wrote ${root}`, counts);
