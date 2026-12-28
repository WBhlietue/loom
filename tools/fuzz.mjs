// Loom fuzzer / property tester.
//   node tools/fuzz.mjs [--iterations N] [--seed S]
//
// Four independent passes:
//   1. random well-formed programs (statements + expressions) are executed;
//   2. random token soup is fed to the compiler (parse-level robustness);
//   3. random arithmetic expressions are compared against a JavaScript oracle;
//   4. random pipelines of list builtins (take/drop/chunk/unique/reverse/sort/
//      zip/sortBy/sum/len) are compared against a JavaScript oracle.
//
// Only Loom-level errors are acceptable. Any internal JS error or arithmetic
// mismatch is written to artifacts/fuzz-failures/ and counted.

import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runCapture, compileSource } from '../src/index.js';
import { LoomSyntaxError } from '../src/lexer.js';
import { LoomRuntimeError } from '../src/vm.js';
import { formatNumber } from '../src/values.js';

const args = process.argv.slice(2);
function argValue(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
}

const iterations = Number(argValue('--iterations', 2000));
const seedBase = Number(argValue('--seed', 12345));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failuresDir = path.join(root, 'artifacts', 'fuzz-failures');
mkdirSync(failuresDir, { recursive: true });

function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, list) => list[Math.floor(r() * list.length)];
const int = (r, n) => Math.floor(r() * n);

let failureCount = 0;
function saveFailure(label, source, detail) {
  failureCount++;
  const file = path.join(failuresDir, `${label}-${failureCount}.loom`);
  writeFileSync(file, `// ${detail}\n${source}\n`);
  console.log(`  saved ${path.relative(root, file)}: ${detail}`);
}

// ---------------------------------------------------- 1. random programs

function genAtom(r, vars) {
  const t = r();
  if (t < 0.45) return String(int(r, 100));
  if (t < 0.6) return JSON.stringify(pick(r, ['', 'a', 'hello', 'xyz', 'Loom']));
  if (t < 0.72) return pick(r, ['true', 'false', 'nil']);
  if (vars.length > 0) return pick(r, vars);
  return String(int(r, 10));
}

function genExpr(r, vars, depth) {
  if (depth <= 0) return genAtom(r, vars);
  const t = r();
  if (t < 0.35) return genAtom(r, vars);
  if (t < 0.55) {
    const op = pick(r, ['+', '-', '*', '%', '==', '!=', '<', '<=', '>', '>=', 'and', 'or']);
    return `(${genExpr(r, vars, depth - 1)} ${op} ${genExpr(r, vars, depth - 1)})`;
  }
  if (t < 0.65) return `(-${genExpr(r, vars, depth - 1)})`;
  if (t < 0.75) return `(!${genExpr(r, vars, depth - 1)})`;
  if (t < 0.85) {
    return `(${genExpr(r, vars, depth - 1)} ? ${genExpr(r, vars, depth - 1)} : ${genExpr(r, vars, depth - 1)})`;
  }
  if (t < 0.92) {
    const parts = [];
    const n = int(r, 4);
    for (let i = 0; i < n; i++) parts.push(genExpr(r, vars, depth - 1));
    return `[${parts.join(', ')}]`;
  }
  if (t < 0.96) {
    return `{${['a', 'b', 'c'].map((k) => `${k}: ${genExpr(r, vars, depth - 1)}`).join(', ')}}`;
  }
  // Only quote-free atoms go inside a template string, otherwise a nested
  // string literal would need escaping and could produce invalid source.
  const atom = r() < 0.5 ? String(int(r, 100))
    : r() < 0.75 ? pick(r, ['true', 'false', 'nil'])
    : vars.length > 0 ? pick(r, vars) : '1';
  return `"v=${atom}"`;
}

function genProgram(r) {
  const lines = [];
  const vars = [];
  const fns = [];
  let counter = 0;
  const newName = () => `v${counter++}`;
  const stmtCount = 3 + int(r, 8);

  for (let i = 0; i < stmtCount; i++) {
    const kind = int(r, 10);

    if (kind < 3 || (vars.length === 0 && fns.length === 0)) {
      const name = newName();
      lines.push(`let ${name} = ${genExpr(r, vars, 3)};`);
      vars.push(name);
    } else if (kind < 5) {
      lines.push(`${pick(r, vars.length > 0 ? vars : fns)} = ${genExpr(r, vars, 2)};`);
    } else if (kind < 6) {
      lines.push(`${pick(r, vars.length > 0 ? vars : fns)} ${pick(r, ['+=', '-=', '*='])} ${genExpr(r, vars, 1)};`);
    } else if (kind < 7) {
      lines.push(`print(${genExpr(r, vars, 2)});`);
    } else if (kind < 8) {
      lines.push(`if (${genExpr(r, vars, 2)}) { print(${genExpr(r, vars, 1)}); } else { print(${genExpr(r, vars, 1)}); }`);
    } else if (kind < 9) {
      const loopVar = `i${i}`;
      const items = [];
      const n = 1 + int(r, 3);
      for (let k = 0; k < n; k++) items.push(genExpr(r, vars, 0));
      const body = vars.length > 0
        ? `print(${pick(r, vars)});`
        : `print(${loopVar});`;
      lines.push(`for (${loopVar} in [${items.join(', ')}]) { ${body} }`);
    } else if (fns.length === 0 && r() < 0.5) {
      const fname = `f${i}`;
      const body = genExpr(r, ['a', 'b'], 2);
      lines.push(`fn ${fname}(a, b) { return ${body}; }`);
      fns.push(fname);
      lines.push(`print(${fname}(${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}));`);
    } else {
      lines.push(`try { throw ${genExpr(r, vars, 1)}; } catch (e) { print(${genExpr(r, vars, 1)}); }`);
    }
  }

  if (fns.length > 0 && r() < 0.5) {
    lines.push(`print(${pick(r, fns)}(${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}));`);
  }
  return lines.join('\n');
}

// -------------------------------------------------- 2. random source soup

const TOKENS = [
  'let', 'const', 'fn', 'class', 'this', 'if', 'else', 'while', 'do', 'for', 'in',
  'switch', 'case', 'default', 'break', 'continue', 'return', 'try', 'catch',
  'finally', 'throw', 'import', 'export', 'true', 'false', 'nil', 'and', 'or',
  'not', 'print', 'x', 'y', 'foo', 'as', '0', '1', '2.5', '1e3', '"s"', "'t'",
  '"${x}"', '+', '-', '*', '/', '%', '==', '!=', '<', '<=', '>', '>=', '=',
  '+=', '-=', '*=', '/=', '&=', '|=', '^=', '<<', '>>', '!', '~', '&', '|', '^',
  '(', ')', '{', '}', '[', ']', ',', ';', ':', '.', '?', '\n', ' ', '//c\n',
  '/*c*/',
];

// ------------------------------------------- 3. arithmetic oracle testing

function genArith(r, depth) {
  if (depth <= 0) return { kind: 'num', value: int(r, 25) };
  const t = r();
  if (t < 0.25) return { kind: 'num', value: int(r, 50) };
  if (t < 0.35) return { kind: 'neg', operand: genArith(r, depth - 1) };
  const op = pick(r, ['+', '-', '*', '%']);
  let right = genArith(r, depth - 1);
  if (op === '%') right = { kind: 'num', value: 1 + int(r, 7) };
  return { kind: 'bin', op, left: genArith(r, depth - 1), right };
}
function renderArith(node) {
  if (node.kind === 'num') return String(node.value);
  if (node.kind === 'neg') return `(-${renderArith(node.operand)})`;
  return `(${renderArith(node.left)} ${node.op} ${renderArith(node.right)})`;
}

function evalArith(node) {
  if (node.kind === 'num') return node.value;
  if (node.kind === 'neg') return -evalArith(node.operand);
  const a = evalArith(node.left);
  const b = evalArith(node.right);
  switch (node.op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '%': return a % b;
  }
  return 0;
}

// ------------------------------------------- 4. collection builtin oracle

function genList(r) {
  const n = int(r, 8);
  const out = [];
  for (let i = 0; i < n; i++) out.push(int(r, 10));
  return out;
}

function loomRepr(value) {
  if (Array.isArray(value)) return `[${value.map(loomRepr).join(', ')}]`;
  if (typeof value === 'number') return formatNumber(value);
  return String(value);
}

// Builds a random pipeline of list builtins and computes the expected result
// with plain JavaScript. Only list-preserving ops are chained; `sum`/`len`
// may appear as the final step.
function genCollectionCase(r) {
  const initial = genList(r);
  let expr = `[${initial.join(', ')}]`;
  let value = initial.slice();

  const chain = 1 + int(r, 3);
  for (let i = 0; i < chain; i++) {
    const op = pick(r, ['take', 'drop', 'unique', 'reverse', 'sort', 'sortBy']);
    if (op === 'take') {
      const k = int(r, 10);
      expr = `take(${expr}, ${k})`;
      value = value.slice(0, Math.max(0, Math.min(value.length, k)));
    } else if (op === 'drop') {
      const k = int(r, 10);
      expr = `drop(${expr}, ${k})`;
      value = value.slice(Math.max(0, Math.min(value.length, k)));
    } else if (op === 'unique') {
      expr = `unique(${expr})`;
      value = [...new Set(value)];
    } else if (op === 'reverse') {
      expr = `reverse(${expr})`;
      value = value.slice().reverse();
    } else if (op === 'sort') {
      expr = `sort(${expr})`;
      value = value.slice().sort((a, b) => a - b);
    } else if (op === 'sortBy') {
      expr = `sortBy(${expr}, fn(x) { return x; })`;
      value = value.slice().sort((a, b) => a - b);
    }
  }

  // Final step: either a list-producing op (chunk/zip) or a reducer (sum/len).
  const finalOp = r();
  if (finalOp < 0.15) {
    const k = 1 + int(r, 4);
    expr = `chunk(${expr}, ${k})`;
    const out = [];
    for (let j = 0; j < value.length; j += k) out.push(value.slice(j, j + k));
    value = out;
  } else if (finalOp < 0.3) {
    const other = genList(r);
    expr = `zip(${expr}, [${other.join(', ')}])`;
    const out = [];
    const m = Math.min(value.length, other.length);
    for (let j = 0; j < m; j++) out.push([value[j], other[j]]);
    value = out;
  } else if (finalOp < 0.45) {
    expr = `sum(${expr})`;
    value = value.reduce((a, b) => a + b, 0);
  } else if (finalOp < 0.55) {
    expr = `len(${expr})`;
    value = value.length;
  }
  return { expr, value };
}

// ------------------------------------------------------------------- run

const stats = {
  seed: seedBase,
  iterations,
  programs: { ok: 0, syntax: 0, runtime: 0, internal: 0 },
  source: { ok: 0, syntax: 0, internal: 0 },
  arithmetic: { ok: 0, mismatch: 0, internal: 0 },
  collections: { ok: 0, mismatch: 0, internal: 0 },
  savedFailures: 0,
};

const r = makeRng(seedBase);

for (let i = 0; i < iterations; i++) {
  const source = genProgram(r);
  const result = runCapture(source);
  if (!result.error) {
    stats.programs.ok++;
  } else if (result.error instanceof LoomRuntimeError) {
    stats.programs.runtime++;
  } else if (result.error instanceof LoomSyntaxError) {
    stats.programs.syntax++;
    saveFailure('program-syntax', source, result.error.message);
  } else {
    stats.programs.internal++;
    saveFailure('program-internal', source, `${result.error.name}: ${result.error.message}`);
  }
}

for (let i = 0; i < iterations; i++) {
  const count = 3 + int(r, 20);
  const parts = [];
  for (let k = 0; k < count; k++) parts.push(pick(r, TOKENS));
  const source = parts.join(' ');
  try {
    compileSource(source);
    stats.source.ok++;
  } catch (error) {
    if (error instanceof LoomSyntaxError) {
      stats.source.syntax++;
    } else {
      stats.source.internal++;
      saveFailure('source-internal', source, `${error.name}: ${error.message}`);
    }
  }
}

const arithIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < arithIterations; i++) {
  const node = genArith(r, 4);
  const source = `print(${renderArith(node)});`;
  const expected = formatNumber(evalArith(node)) + '\n';
  const result = runCapture(source);
  if (result.error) {
    if (result.error instanceof LoomRuntimeError || result.error instanceof LoomSyntaxError) {
      stats.arithmetic.internal++;
      saveFailure('arith-loom-error', source, `${result.error.name}: ${result.error.message}`);
    } else {
      stats.arithmetic.internal++;
      saveFailure('arith-internal', source, `${result.error.name}: ${result.error.message}`);
    }
  } else if (result.output !== expected) {
    stats.arithmetic.mismatch++;
    saveFailure('arith-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.arithmetic.ok++;
  }
}

stats.savedFailures = failureCount;

const collectionIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < collectionIterations; i++) {
  const { expr, value } = genCollectionCase(r);
  const source = `print(${expr});`;
  const expected = loomRepr(value) + '\n';
  const result = runCapture(source);
  if (result.error) {
    stats.collections.internal++;
    saveFailure('collection-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.collections.mismatch++;
    saveFailure('collection-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.collections.ok++;
  }
}

stats.savedFailures = failureCount;

const reportFile = path.join(root, 'artifacts', 'fuzz-report.json');
writeFileSync(reportFile, JSON.stringify(stats, null, 2) + '\n');

console.log(`\nFuzz report (seed ${seedBase}, ${iterations} iterations)`);
console.log(`  random programs : ok ${stats.programs.ok}, runtime errors ${stats.programs.runtime}, syntax errors ${stats.programs.syntax}, internal ${stats.programs.internal}`);
console.log(`  source soup     : ok ${stats.source.ok}, syntax errors ${stats.source.syntax}, internal ${stats.source.internal}`);
console.log(`  arithmetic      : ok ${stats.arithmetic.ok}, mismatches ${stats.arithmetic.mismatch}, internal ${stats.arithmetic.internal}`);
console.log(`  collections     : ok ${stats.collections.ok}, mismatches ${stats.collections.mismatch}, internal ${stats.collections.internal}`);
console.log(`  saved failures  : ${stats.savedFailures} (artifacts/fuzz-failures/)`);
console.log(`  wrote ${path.relative(root, reportFile)}`);

const internalProblems = stats.programs.internal + stats.source.internal +
  stats.arithmetic.internal + stats.arithmetic.mismatch + stats.programs.syntax +
  stats.collections.internal + stats.collections.mismatch;
if (internalProblems > 0) process.exitCode = 1;
