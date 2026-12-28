// Instruction coverage report over the example programs and benchmarks.
//   node tools/coverage.mjs [--no-slow]
// Runs each program in a fresh VM with `coverage: true` and aggregates the
// executed-instruction bitmaps per chunk.

import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileSource } from '../src/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slow = !process.argv.includes('--no-slow');

function collectChunks(chunk, out) {
  out.push(chunk);
  for (const constant of chunk.constants) {
    if (constant && typeof constant === 'object' && Array.isArray(constant.code)) {
      collectChunks(constant, out);
    }
  }
}

function runFile(file) {
  const source = readFileSync(file, 'utf8');
  const chunk = compileSource(source, { basePath: file });
  const vm = new VM({
    stdout: () => {},
    coverage: true,
    readFile: (p) => readFileSync(path.resolve(root, p), 'utf8'),
    writeFile: (p, text) => writeFileSync(path.resolve(root, p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(path.resolve(root, p), text, 'utf8'),
    fileExists: (p) => existsSync(path.resolve(root, p)),
    listDir: (p) => readdirSync(path.resolve(root, p)).sort(),
    makeDir: (p) => mkdirSync(path.resolve(root, p), { recursive: true }),
  });
  vm.interpret(chunk);

  const chunks = [];
  collectChunks(chunk, chunks);

  let total = 0;
  let executed = 0;
  const details = [];
  for (const c of chunks) {
    const hits = vm.coverage.get(c);
    let covered = 0;
    if (hits) for (let i = 0; i < hits.length; i++) if (hits[i]) covered++;
    total += c.code.length;
    executed += covered;
    details.push({ name: c.name, total: c.code.length, covered });
  }
  return {
    file: path.relative(root, file),
    total,
    executed,
    percent: total === 0 ? 100 : (executed / total) * 100,
    chunks: details,
  };
}

const files = [
  ...readdirSync(path.join(root, 'examples')).filter((f) => f.endsWith('.loom')).map((f) => path.join(root, 'examples', f)),
  ...readdirSync(path.join(root, 'benchmarks')).filter((f) => f.endsWith('.loom')).map((f) => path.join(root, 'benchmarks', f)),
].filter((f) => slow || !f.endsWith('raytrace.loom'));

const results = [];
for (const file of files) {
  try {
    const result = runFile(file);
    results.push(result);
    console.log(`${result.file.padEnd(32)} ${result.executed}/${result.total} instructions  ${result.percent.toFixed(1)}%`);
  } catch (error) {
    console.log(`${path.relative(root, file).padEnd(32)} ERROR ${error.message}`);
  }
}

const totalAll = results.reduce((s, r) => s + r.total, 0);
const executedAll = results.reduce((s, r) => s + r.executed, 0);
const percentAll = totalAll === 0 ? 100 : (executedAll / totalAll) * 100;
console.log(`\nOverall: ${executedAll}/${totalAll} instructions covered (${percentAll.toFixed(1)}%)`);

const outFile = path.join(root, 'artifacts', 'coverage.json');
writeFileSync(outFile, JSON.stringify({ overall: { total: totalAll, executed: executedAll, percent: percentAll }, results }, null, 2) + '\n');
console.log(`wrote artifacts/coverage.json`);
