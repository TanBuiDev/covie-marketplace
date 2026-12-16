import fs from 'fs';
import path from 'path';

const webRoot = path.resolve('apps/web');

function getAllFiles(dir, exts = ['.tsx', '.jsx']) {
  let files = [];
  if (!fs.existsSync(dir)) return files;
  const list = fs.readdirSync(dir);
  for (const item of list) {
    if (['node_modules', '.next', 'dist', 'build', '.git'].includes(item)) continue;
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      files = files.concat(getAllFiles(full, exts));
    } else if (exts.some(ext => item.endsWith(ext)) && !item.includes('.test.') && !item.includes('.spec.')) {
      files.push(full);
    }
  }
  return files;
}

const allFiles = getAllFiles(webRoot);
const results = [];

for (const filePath of allFiles) {
  const relPath = path.relative(path.resolve('.'), filePath).replace(/\\/g, '/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/<input\b/.test(line)) {
      let chunk = lines.slice(Math.max(0, i), Math.min(lines.length, i + 8)).join(' ');
      const match = chunk.match(/<input\b([^>]*)/);
      const attrs = match ? match[1] : '';

      const typeMatch = attrs.match(/type=(?:\{["']([^"']+)["']\}|["']([^"']+)["'])/i);
      const type = (typeMatch ? (typeMatch[1] || typeMatch[2]) : 'text').toLowerCase();

      results.push({
        file: relPath,
        line: i + 1,
        type,
        snippet: line.trim()
      });
    }
  }
}

console.log(`Total <input> elements found: ${results.length}`);

const typeCounts = {};
results.forEach(r => {
  typeCounts[r.type] = (typeCounts[r.type] || 0) + 1;
});
console.log('\nBreakdown by type:');
console.table(typeCounts);

const filesGrouped = {};
results.forEach(r => {
  if (!filesGrouped[r.file]) filesGrouped[r.file] = [];
  filesGrouped[r.file].push(r);
});

console.log(`\nFiles with inputs (${Object.keys(filesGrouped).length} files):`);
Object.entries(filesGrouped).forEach(([file, items]) => {
  const types = [...new Set(items.map(it => it.type))].join(', ');
  console.log(`- ${file} (${items.length}): [${types}]`);
});
