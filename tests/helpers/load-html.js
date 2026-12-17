import fs from 'node:fs';
import path from 'node:path';

/**
 * Reads an HTML file relative to the repository root.
 */
export function readExpandedHtml(relPath) {
  const absPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) {
    return '';
  }
  return fs.readFileSync(absPath, 'utf-8');
}
