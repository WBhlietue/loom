// Benchmark runner: runs every benchmarks/*.loom file in a fresh VM and
// records wall-clock time to benchmarks/results.json.
//
//   node benchmarks/run.mjs [--repeat N] [--compare FILE]
//
// With --repeat N each benchmark is executed N times in fresh VMs and the
// best (minimum) run time is recorded, which is much more stable than a
// single cold run. With --compare FILE each result is printed with the
// percentage change against that earlier results.json (read before the new
// results are written, so `--compare benchmarks/results.json` compares with
// the previous run).

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileSource } from '../src/index.js';

const args = process.argv.slice(2);
let repeat = 1;
let comparePath = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--repeat') {
    repeat = Math.max(1, Math.floor(Number(args[++i])));
    if (!Number.isFinite(repeat)) repeat = 1;
  } else if (args[i] === '--compare') {
    comparePath = args[++i] || null;
  }
}

let baseline = null;
if (comparePath) {
  try {
    baseline = JSON.parse(readFileSync(path.resolve(process.cwd(), comparePath), 'utf8'));
  } catch (error) {
    console.error(`cannot read baseline '${comparePath}': ${error.message}`);
    process.exitCode = 1;
  }
}
const baselineByBench = new Map(
  Array.isArray(baseline) ? baseline.map((entry) => [entry.benchmark, entry]) : [],
);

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
  let delta = '';
  if (comparePath) {
    const base = baselineByBench.get(file);
    if (base && typeof base.runMs === 'number' && base.runMs > 0) {
      const pct = ((runMs - base.runMs) / base.runMs) * 100;
      delta = `   ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% vs baseline (${base.runMs} ms)`;
    } else {
      delta = '   (no baseline)';
    }
  }
  console.log(`${file.padEnd(10)} compile ${compileMs.toFixed(1).padStart(7)} ms   run ${runMs.toFixed(1).padStart(8)} ms${suffix}   ${text}${delta}`);
}

writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('\nwrote results.json');
