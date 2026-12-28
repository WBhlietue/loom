// Golden-output tests for the example programs.
//   node tests/examples.mjs            compare against tests/expected/*.out
//   node tests/examples.mjs --update   regenerate the expected files

import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileSource } from '../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const examplesDir = path.join(root, 'examples');
const expectedDir = path.join(here, 'expected');
const update = process.argv.includes('--update');

mkdirSync(expectedDir, { recursive: true });

const files = readdirSync(examplesDir).filter((f) => f.endsWith('.loom')).sort();

let passed = 0;
let failed = 0;
const failures = [];

for (const file of files) {
  const source = readFileSync(path.join(examplesDir, file), 'utf8');
  const name = file.replace(/\.loom$/, '');
  const output = [];
  const vm = new VM({
    stdout: (s) => output.push(s),
    readFile: (p) => readFileSync(path.resolve(root, p), 'utf8'),
    writeFile: (p, text) => writeFileSync(path.resolve(root, p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(path.resolve(root, p), text, 'utf8'),
    fileExists: (p) => existsSync(path.resolve(root, p)),
    listDir: (p) => readdirSync(path.resolve(root, p)).sort(),
    makeDir: (p) => mkdirSync(path.resolve(root, p), { recursive: true }),
  });

  let text;
  try {
    vm.interpret(compileSource(source));
    text = output.join('');
  } catch (error) {
    failed++;
    failures.push(`${file}: threw ${error.name}: ${error.message}`);
    continue;
  }

  const expectedPath = path.join(expectedDir, name + '.out');
  if (update || !existsSync(expectedPath)) {
    writeFileSync(expectedPath, text);
    console.log(`wrote ${path.relative(root, expectedPath)}`);
    passed++;
    continue;
  }

  const expected = readFileSync(expectedPath, 'utf8');
  if (expected !== text) {
    failed++;
    failures.push(`${file}: output differs from tests/expected/${name}.out`);
  } else {
    passed++;
  }
}

console.log(`\nLoom examples: ${passed} passed, ${failed} failed`);
for (const failure of failures) console.log('  FAIL ' + failure);
if (failed) process.exitCode = 1;
