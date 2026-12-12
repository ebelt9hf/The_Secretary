import fs from 'node:fs';
import path from 'node:path';

/**
 * Reads an HTML file and recursively expands `<include src="..." />` partials
 * using the same syntax as Vite's `htmlPartialsPlugin`.
 */
export function readExpandedHtml(relPath, visited = new Set()) {
  const rootDir = process.cwd();
  const absPath = path.resolve(rootDir, relPath);
  if (!fs.existsSync(absPath) || visited.has(absPath)) {
    return '';
  }
  const nextVisited = new Set(visited);
  nextVisited.add(absPath);
  const raw = fs.readFileSync(absPath, 'utf-8');
  return raw.replace(/<include\s+src=["']([^"']+)["']\s*(?:\/>|><\/include>)/g, (match, src) => {
    const cleanSrc = src.replace(/^\//, '');
    const included = readExpandedHtml(cleanSrc, nextVisited);
    return included || match;
  });
}
