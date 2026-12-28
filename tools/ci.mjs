// One-command verification pipeline.
//   node tools/ci.mjs
// Runs the test suites, a fixed-seed fuzz pass, coverage, benchmarks, the
// image verification and the docs/code consistency audit, then prints a
// summary and exits non-zero on failure.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const steps = [
  { name: 'core tests', args: ['tests/run.mjs'] },
  { name: 'module tests', args: ['tests/modules.mjs'] },
  { name: 'CLI tests', args: ['tests/cli.mjs'] },
  { name: 'example goldens', args: ['tests/examples.mjs'] },
  { name: 'Loom self-tests', args: ['tests/loom.mjs'] },
  { name: 'playground smoke', args: ['tests/playground.mjs'] },
  { name: 'fuzz (fixed seed)', args: ['tools/fuzz.mjs', '--iterations', '400', '--seed', '12345'] },
  { name: 'coverage (fast)', args: ['tools/coverage.mjs', '--no-slow'] },
  { name: 'benchmarks', args: ['benchmarks/run.mjs'] },
  { name: 'image check', args: ['tools/verify-image.mjs', 'artifacts/raytrace.ppm', 'artifacts/raytrace.png'] },
  { name: 'docs audit', args: ['tools/audit.mjs'] },
];

const results = [];
for (const step of steps) {
  const started = Date.now();
  const result = spawnSync(process.execPath, step.args, { cwd: root, stdio: 'inherit' });
  const ms = Date.now() - started;
  const ok = result.status === 0;
  results.push({ name: step.name, ok, ms });
  console.log(`\n[ci] ${step.name}: ${ok ? 'OK' : 'FAILED'} (${ms} ms)\n`);
}

console.log('\n=== ci summary ===');
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(20)} ${String(r.ms).padStart(7)} ms`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} steps passed`);
if (failed > 0) process.exitCode = 1;
