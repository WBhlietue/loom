// Instruction coverage report over the example programs and benchmarks.
//   node tools/coverage.mjs [--no-slow]
// Runs each program in a fresh VM with `coverage: true` and aggregates the
// executed-instruction bitmaps per chunk. Also reports which opcodes were
// executed at least once across the whole corpus.

import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM } from '../src/vm.js';
import { compileFile, compileModule } from '../src/index.js';
import { OP_NAMES } from '../src/opcodes.js';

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
  // A file with top-level xport is a module; compileFile handles both, and the
  // module loader below lets examples import each other (their chunks are
  // collected too, so the denominator includes module code).
  const chunk = compileFile(source, { basePath: file });
  const moduleChunks = [];
  const vm = new VM({
    stdout: () => {},
    coverage: true,
    readFile: (p) => readFileSync(path.resolve(root, p), 'utf8'),
    writeFile: (p, text) => writeFileSync(path.resolve(root, p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(path.resolve(root, p), text, 'utf8'),
    fileExists: (p) => existsSync(path.resolve(root, p)),
    listDir: (p) => readdirSync(path.resolve(root, p)).sort(),
    makeDir: (p) => mkdirSync(path.resolve(root, p), { recursive: true }),
    resolveModule: (specifier, fromPath) => {
      const baseDir = fromPath ? path.dirname(fromPath) : path.dirname(file);
      let target = path.resolve(baseDir, specifier);
      if (!existsSync(target) && existsSync(target + '.loom')) target += '.loom';
      if (!existsSync(target)) return null;
      return { id: target, source: readFileSync(target, 'utf8') };
    },
    compileModule: (text, options) => {
      const compiled = compileModule(text, options);
      moduleChunks.push(compiled);
      return compiled;
    },
  });
  vm.interpret(chunk);

  const chunks = [];
  collectChunks(chunk, chunks);
  for (const moduleChunk of moduleChunks) collectChunks(moduleChunk, chunks);

  let total = 0;
  let executed = 0;
  const details = [];
  const opcodes = new Set();
  for (const c of chunks) {
    const hits = vm.coverage.get(c);
    let covered = 0;
    if (hits) {
      for (let i = 0; i < hits.length; i++) {
        if (hits[i]) {
          covered++;
          opcodes.add(c.code[i].op);
        }
      }
    }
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
    opcodes: [...opcodes].sort((a, b) => a - b).map((op) => OP_NAMES[op]),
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

// Which opcodes ran at least once across every example and benchmark?
const allOpcodes = Object.values(OP_NAMES);
const executedOpcodes = new Set();
for (const result of results) for (const name of result.opcodes) executedOpcodes.add(name);
const missingOpcodes = allOpcodes.filter((name) => !executedOpcodes.has(name));
console.log(
  `Opcodes: ${allOpcodes.length - missingOpcodes.length}/${allOpcodes.length} executed${missingOpcodes.length ? ` (never: ${missingOpcodes.join(', ')})` : ''}`,
);

const outFile = path.join(root, 'artifacts', 'coverage.json');
writeFileSync(
  outFile,
  JSON.stringify(
    {
      overall: { total: totalAll, executed: executedAll, percent: percentAll },
      opcodes: {
        total: allOpcodes.length,
        executed: executedOpcodes.size,
        missing: missingOpcodes,
      },
      results,
    },
    null,
    2,
  ) + '\n',
);
console.log(`wrote artifacts/coverage.json`);
