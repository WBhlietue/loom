// Benchmark runner: runs every benchmarks/*.loom file in a fresh VM and
// records wall-clock time to benchmarks/results.json.
//
//   node benchmarks/run.mjs [--repeat N]
//
// With --repeat N each benchmark is executed N times in fresh VMs and the
// best (minimum) run time is recorded, which is much more stable than a
// single cold run.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileSource } from '../src/index.js';

const args = process.argv.slice(2);
let repeat = 1;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--repeat') {
    repeat = Math.max(1, Math.floor(Number(args[++i])));
    if (!Number.isFinite(repeat)) repeat = 1;
  }
}

const dir = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith('.loom')).sort();
const results = [];

for (const file of files) {
  const source = readFileSync(path.join(dir, file), 'utf8');

  const compileStart = performance.now();
  const chunk = compileSource(source);
  const compileMs = performance.now() - compileStart;

  let output = [];
  let runMs = Infinity;
  for (let attempt = 0; attempt < repeat; attempt++) {
    const captured = [];
    const vm = new VM({ stdout: (s) => captured.push(s) });

    const runStart = performance.now();
    vm.interpret(chunk);
    const elapsed = performance.now() - runStart;

    if (elapsed < runMs) {
      runMs = elapsed;
      output = captured;
    }
  }

  const text = output.join('').trim().replace(/\n/g, ' | ');
  results.push({
    benchmark: file,
    compileMs: Number(compileMs.toFixed(1)),
    runMs: Number(runMs.toFixed(1)),
    repeat,
    output: text,
  });
  const suffix = repeat > 1 ? ` (best of ${repeat})` : '';
  console.log(`${file.padEnd(10)} compile ${compileMs.toFixed(1).padStart(7)} ms   run ${runMs.toFixed(1).padStart(8)} ms${suffix}   ${text}`);
}

writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('\nwrote results.json');
