// Project statistics:
//   node tools/stats.mjs
// Walks the repository (excluding .git, dist, artifacts and node_modules),
// counts files/lines per group, reads the opcode / builtin / example counts
// from the sources, asks git for the commit count and writes artifacts/stats.json.

import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXCLUDED_DIRS = new Set(['.git', 'node_modules', 'dist', 'artifacts']);
const EXCLUDED_FILES = new Set(['results.json']);
const BINARY_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.ico', '.zip', '.woff', '.woff2', '.exe', '.dll']);

const groups = {
  src: { files: 0, lines: 0 },
  bin: { files: 0, lines: 0 },
  tests: { files: 0, lines: 0 },
  examples: { files: 0, lines: 0 },
  benchmarks: { files: 0, lines: 0 },
  tools: { files: 0, lines: 0 },
  docs: { files: 0, lines: 0 },
  root: { files: 0, lines: 0 },
};

function groupOf(rel) {
  const top = rel.split('/')[0];
  if (groups[top]) return top;
  if (!rel.includes('/')) return 'root';
  return 'root';
}

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const rel = path.relative(root, full).replace(/\\/g, '/');
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry)) continue;
      walk(full, out);
    } else {
      if (EXCLUDED_FILES.has(entry)) continue;
      out.push({ full, rel, size: stat.size });
    }
  }
}

const files = [];
walk(root, files);

let totalFiles = 0;
let totalLines = 0;
for (const file of files) {
  const ext = path.extname(file.rel).toLowerCase();
  if (BINARY_EXT.has(ext)) continue;
  const text = readFileSync(file.full, 'utf8');
  const lines = text.split('\n').length;
  const group = groupOf(file.rel);
  groups[group].files += 1;
  groups[group].lines += lines;
  totalFiles += 1;
  totalLines += lines;
}

const opcodeSource = readFileSync(path.join(root, 'src', 'opcodes.js'), 'utf8');
const opcodes = (opcodeSource.match(/^\s+[A-Z0-9_]+: \d+,/gm) || []).length;
const builtinsSource = readFileSync(path.join(root, 'src', 'builtins.js'), 'utf8');
const builtins = (builtinsSource.match(/def\('/g) || []).length;

function countFiles(dir, ext) {
  try {
    return readdirSync(path.join(root, dir)).filter((f) => f.endsWith(ext)).length;
  } catch {
    return 0;
  }
}

let commits = 0;
try {
  commits = Number(execSync('git rev-list --count HEAD', { cwd: root, encoding: 'utf8' }).trim());
} catch {
  commits = 0;
}

const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const playground = readFileSync(path.join(root, 'playground.html'), 'utf8');
const playgroundExamples = (playground.match(/examples\.[a-z0-9]+ = `/g) || []).length;

const stats = {
  version: pkg.version,
  commits,
  files: totalFiles,
  lines: totalLines,
  groups,
  opcodes,
  builtins,
  loomFiles: files.filter((f) => f.rel.endsWith('.loom')).length,
  exampleFiles: countFiles('examples', '.loom'),
  fixtureFiles: countFiles('tests/fixtures', '.loom'),
  playgroundExamples,
};

mkdirSync(path.join(root, 'artifacts'), { recursive: true });
writeFileSync(path.join(root, 'artifacts', 'stats.json'), JSON.stringify(stats, null, 2) + '\n');

console.log(`Loom ${stats.version} — ${stats.files} files, ${stats.lines} lines, ${stats.commits} commits`);
for (const [name, g] of Object.entries(groups)) {
  if (g.files === 0) continue;
  console.log(`  ${name.padEnd(10)} ${String(g.files).padStart(4)} files ${String(g.lines).padStart(6)} lines`);
}
console.log(`  opcodes ${stats.opcodes}, builtins ${stats.builtins}, .loom files ${stats.loomFiles}`);
console.log(`  examples ${stats.exampleFiles}, fixtures ${stats.fixtureFiles}, playground examples ${stats.playgroundExamples}`);
console.log('wrote artifacts/stats.json');
