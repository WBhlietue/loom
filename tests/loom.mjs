// Runs the Loom self-test suite: every tests/loom/*.loom file is executed and
// must finish without an error. Assertions use the `assert` builtin.
//
//   node tests/loom.mjs [--verbose]

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { compileSource, compileModule, runCapture } from '../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, 'loom');
const verbose = process.argv.includes('--verbose');

function loader(options) {
  return {
    readFile: options.readFile,
    writeFile: options.writeFile,
    maxFrames: options.maxFrames,
    resolveModule(specifier, fromPath) {
      const baseDir = fromPath ? path.dirname(fromPath) : dir;
      let target = path.resolve(baseDir, specifier);
      if (!existsSync(target) && existsSync(target + '.loom')) target += '.loom';
      if (!existsSync(target)) return null;
      return { id: target, source: readFileSync(target, 'utf8') };
    },
    compileModule,
  };
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.loom'))
  .sort();

let passed = 0; // files
let checks = 0; // extra checks that are not files
let failed = 0;
let assertionsRun = 0;
const failures = [];

for (const file of files) {
  const full = path.join(dir, file);
  const source = readFileSync(full, 'utf8');
  const result = runCapture(source, {
    ...loader({}),
    basePath: full,
  });
  if (result.error) {
    failed++;
    failures.push(`${file}: ${result.error.name}: ${result.error.message}`);
  } else {
    passed++;
    // The VM counts the `assert` builtin calls it executed.
    assertionsRun += result.vm ? result.vm.assertCount : 0;
    if (verbose) console.log(`  ok   ${file} (${source.split('\n').length} lines)`);
  }
}

// Check that a failing assertion really fails with the expected message.
const negative = runCapture('assert(1 == 2, "one is not two");');
if (!negative.error || !String(negative.error.message).includes('one is not two')) {
  failed++;
  failures.push(`failing assert: got ${negative.error ? negative.error.message : 'no error'}`);
} else {
  checks++;
}

console.log(`\nLoom self-tests: ${passed} files passed, ${failed} failed`);
if (assertionsRun > 0) console.log(`  (${assertionsRun} assertions executed in the suite; ${checks} negative check)`);
for (const f of failures) console.log(`  FAIL ${f}`);
if (failed > 0) process.exitCode = 1;
