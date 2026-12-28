// Benchmark runner: runs every benchmarks/*.loom file in a fresh VM and
// records wall-clock time to benchmarks/results.json.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileSource } from '../src/index.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith('.loom')).sort();
const results = [];

for (const file of files) {
  const source = readFileSync(path.join(dir, file), 'utf8');

  const compileStart = performance.now();
  const chunk = compileSource(source);
  const compileMs = performance.now() - compileStart;

  const output = [];
  const vm = new VM({ stdout: (s) => output.push(s) });

  const runStart = performance.now();
  vm.interpret(chunk);
  const runMs = performance.now() - runStart;

  const text = output.join('').trim().replace(/\n/g, ' | ');
  results.push({
    benchmark: file,
    compileMs: Number(compileMs.toFixed(1)),
    runMs: Number(runMs.toFixed(1)),
    output: text,
  });
  console.log(`${file.padEnd(10)} compile ${compileMs.toFixed(1).padStart(7)} ms   run ${runMs.toFixed(1).padStart(8)} ms   ${text}`);
}

writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('\nwrote results.json');
