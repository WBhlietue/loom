// Loom fuzzer / property tester.
//   node tools/fuzz.mjs [--iterations N] [--seed S] [--seeds N]
//
// Nine independent passes:
//   1. random well-formed programs (statements + expressions) are executed;
//   2. random token soup is fed to the compiler (parse-level robustness);
//   3. random arithmetic expressions are compared against a JavaScript oracle;
//   4. random pipelines of list builtins (take/drop/chunk/unique/reverse/sort/
//      zip/sortBy/sum/len) are compared against a JavaScript oracle;
//   5. random string pipelines (upper/lower/trim/reverse/repeat/pad/replace/
//      slice/split-join) compared against a JavaScript oracle;
//   6. random map builtin pipelines (keys/values/entries/has/del/merge/
//      mapValues/mapKeys/fromEntries) compared against a JavaScript Map oracle;
//   7. random boolean/nullish/conditional expressions (`??`, `and`, `or`,
//      `?:`, comparisons) are compared against a JavaScript oracle. This one
//      exercises the short-circuit code generation and the optimizer's jump
//      target handling.
//
// Only Loom-level errors are acceptable. Any internal JS error or arithmetic
// mismatch is written to artifacts/fuzz-failures/ and counted.

import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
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
const seedCount = Number(argValue('--seeds', 1));

// A multi-seed campaign runs this script once per seed (seedBase, seedBase+1,
// ...) and prints an aggregate report. Each child writes its own
// artifacts/fuzz-report.json, which is read back here.
if (seedCount > 1) {
  const { spawnSync } = await import('node:child_process');
  const reportPath = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'artifacts', 'fuzz-report.json');
  const totals = {
    programs: { ok: 0, syntax: 0, runtime: 0, internal: 0 },
    source: { ok: 0, syntax: 0, internal: 0 },
    arithmetic: { ok: 0, mismatch: 0, internal: 0 },
    collections: { ok: 0, mismatch: 0, internal: 0 },
    strings: { ok: 0, mismatch: 0, internal: 0 },
    maps: { ok: 0, mismatch: 0, internal: 0 },
    searches: { ok: 0, mismatch: 0, internal: 0 },
    modern: { ok: 0, mismatch: 0, internal: 0 },
    logic: { ok: 0, mismatch: 0, internal: 0 },
    savedFailures: 0,
  };
  let badSeeds = 0;
  for (let i = 0; i < seedCount; i++) {
    const seed = seedBase + i;
    const child = spawnSync(
      process.execPath,
      [fileURLToPath(import.meta.url), '--iterations', String(iterations), '--seed', String(seed)],
      { encoding: 'utf8' },
    );
    let report = null;
    try {
      report = JSON.parse(readFileSync(reportPath, 'utf8'));
    } catch {
      report = null;
    }
    if (!report || child.status !== 0) badSeeds++;
    if (!report) {
      console.error(`seed ${seed}: no report (exit ${child.status})`);
      continue;
    }
    let internal = 0;
    let mismatches = 0;
    for (const key of ['programs', 'source', 'arithmetic', 'collections', 'strings', 'maps', 'searches', 'modern', 'logic']) {
      for (const field of Object.keys(totals[key])) totals[key][field] += report[key][field] || 0;
    }
    totals.savedFailures += report.savedFailures || 0;
    internal = report.programs.internal + report.source.internal +
      report.arithmetic.internal + report.collections.internal + report.strings.internal + report.maps.internal + report.searches.internal + report.modern.internal + report.logic.internal;
    mismatches = report.arithmetic.mismatch + report.collections.mismatch + report.strings.mismatch + report.maps.mismatch + report.searches.mismatch + report.modern.mismatch + report.logic.mismatch;
    console.log(`seed ${seed}: ${report.programs.ok} programs ok, ${internal} internal, ${mismatches} mismatches`);
  }
  const internalTotal = totals.programs.internal + totals.source.internal +
    totals.arithmetic.internal + totals.collections.internal + totals.strings.internal + totals.maps.internal + totals.searches.internal + totals.modern.internal + totals.logic.internal;
  const mismatchTotal = totals.arithmetic.mismatch + totals.collections.mismatch + totals.strings.mismatch + totals.maps.mismatch + totals.searches.mismatch + totals.modern.mismatch + totals.logic.mismatch;
  console.log(`\nFuzz campaign (seeds ${seedBase}..${seedBase + seedCount - 1}, ${iterations} iterations each)`);
  console.log(`  random programs : ok ${totals.programs.ok}, runtime errors ${totals.programs.runtime}, syntax errors ${totals.programs.syntax}, internal ${totals.programs.internal}`);
  console.log(`  source soup     : ok ${totals.source.ok}, syntax errors ${totals.source.syntax}, internal ${totals.source.internal}`);
  console.log(`  arithmetic      : ok ${totals.arithmetic.ok}, mismatches ${totals.arithmetic.mismatch}, internal ${totals.arithmetic.internal}`);
  console.log(`  collections     : ok ${totals.collections.ok}, mismatches ${totals.collections.mismatch}, internal ${totals.collections.internal}`);
  console.log(`  strings         : ok ${totals.strings.ok}, mismatches ${totals.strings.mismatch}, internal ${totals.strings.internal}`);
  console.log(`  maps            : ok ${totals.maps.ok}, mismatches ${totals.maps.mismatch}, internal ${totals.maps.internal}`);
  console.log(`  searches        : ok ${totals.searches.ok}, mismatches ${totals.searches.mismatch}, internal ${totals.searches.internal}`);
  console.log(`  modern          : ok ${totals.modern.ok}, mismatches ${totals.modern.mismatch}, internal ${totals.modern.internal}`);
  console.log(`  logic           : ok ${totals.logic.ok}, mismatches ${totals.logic.mismatch}, internal ${totals.logic.internal}`);
  console.log(`  saved failures  : ${totals.savedFailures} (artifacts/fuzz-failures/)`);
  console.log(`  internal problems: ${internalTotal + mismatchTotal + totals.programs.syntax} in ${badSeeds} bad seed(s)`);
  process.exit(internalTotal + mismatchTotal + totals.programs.syntax + badSeeds > 0 ? 1 : 0);
}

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
  if (t < 0.33) return genAtom(r, vars);
  if (t < 0.51) {
    const op = pick(r, ['+', '-', '*', '%', '==', '!=', '<', '<=', '>', '>=', 'and', 'or']);
    return `(${genExpr(r, vars, depth - 1)} ${op} ${genExpr(r, vars, depth - 1)})`;
  }
  if (t < 0.60) return `(-${genExpr(r, vars, depth - 1)})`;
  if (t < 0.69) return `(!${genExpr(r, vars, depth - 1)})`;
  if (t < 0.78) {
    return `(${genExpr(r, vars, depth - 1)} ? ${genExpr(r, vars, depth - 1)} : ${genExpr(r, vars, depth - 1)})`;
  }
  if (t < 0.84) {
    const parts = [];
    const n = int(r, 4);
    for (let i = 0; i < n; i++) parts.push(genExpr(r, vars, depth - 1));
    return `[${parts.join(', ')}]`;
  }
  if (t < 0.88) {
    return `{${['a', 'b', 'c'].map((k) => `${k}: ${genExpr(r, vars, depth - 1)}`).join(', ')}}`;
  }
  if (t < 0.92) {
    return `(${genExpr(r, vars, depth - 1)} ?? ${genExpr(r, vars, depth - 1)})`;
  }
  if (t < 0.95) {
    return `(${genExpr(r, vars, depth - 1)} in [${genExpr(r, vars, depth - 1)}, ${genExpr(r, vars, depth - 1)}])`;
  }
  if (t < 0.97) {
    return `(${genExpr(r, vars, depth - 1)}?.length)`;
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
    const kind = int(r, 24);

    if (kind < 3 || (vars.length === 0 && fns.length === 0)) {
      const name = newName();
      lines.push(`let ${name} = ${genExpr(r, vars, 3)};`);
      vars.push(name);
    } else if (kind === 3) {
      // destructuring declaration
      const a = newName();
      const b = newName();
      lines.push(`let [${a}, ${b}] = [${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}];`);
      vars.push(a, b);
    } else if (kind === 4) {
      // destructuring assignment into existing variables
      if (vars.length >= 2) {
        lines.push(`[${vars[0]}, ${pick(r, vars)}] = [${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}];`);
      } else {
        lines.push(`print(${genExpr(r, vars, 2)});`);
      }
    } else if (kind === 5) {
      lines.push(`${pick(r, vars.length > 0 ? vars : fns)} = ${genExpr(r, vars, 2)};`);
    } else if (kind === 6) {
      lines.push(`${pick(r, vars.length > 0 ? vars : fns)} ${pick(r, ['+=', '-=', '*=', '??='])} ${genExpr(r, vars, 1)};`);
    } else if (kind === 7) {
      lines.push(`print(${genExpr(r, vars, 2)});`);
    } else if (kind === 8) {
      lines.push(`if (${genExpr(r, vars, 2)}) { print(${genExpr(r, vars, 1)}); } else { print(${genExpr(r, vars, 1)}); }`);
    } else if (kind === 9) {
      const loopVar = `i${i}`;
      const items = [];
      const n = 1 + int(r, 3);
      for (let k = 0; k < n; k++) items.push(genExpr(r, vars, 0));
      const body = vars.length > 0
        ? `print(${pick(r, vars)});`
        : `print(${loopVar});`;
      lines.push(`for (${loopVar} in [${items.join(', ')}]) { ${body} }`);
    } else if (kind === 10) {
      // labeled loops with break/continue label
      const loopVar = `k${i}`;
      const innerVar = `j${i}`;
      lines.push(
        `outer${i}: for (let ${loopVar} = 0; ${loopVar} < 3; ${loopVar} += 1) { ` +
        `for (${innerVar} in [${genExpr(r, vars, 0)}, ${genExpr(r, vars, 0)}]) { ` +
        `if (${innerVar} == ${genExpr(r, vars, 0)}) ${pick(r, ['break', 'continue'])} outer${i}; print(${innerVar}); } }`,
      );
    } else if (kind === 11) {
      // function with default parameter, rest parameter and spread call
      const fname = `g${i}`;
      lines.push(`fn ${fname}(a, b = ${genExpr(r, vars, 1)}, ...rest) { return a; }`);
      fns.push(fname);
      lines.push(`print(${fname}(...[${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}]));`);
      lines.push(`print(${fname}(${genExpr(r, vars, 1)}));`);
    } else if (kind === 12) {
      // destructuring declaration with a default and a rest element
      const a = newName();
      const b = newName();
      const rest = newName();
      lines.push(`let [${a}, ${b} = ${genExpr(r, vars, 1)}, ...${rest}] = [${genExpr(r, vars, 1)}, ${genExpr(r, vars, 1)}];`);
      vars.push(a, b, rest);
    } else if (kind === 13) {
      // map destructuring declaration with a rest element
      const p = newName();
      const rest = newName();
      lines.push(`let {p: ${p}, ...${rest}} = {p: ${genExpr(r, vars, 1)}, q: ${genExpr(r, vars, 1)}};`);
      vars.push(p, rest);
    } else if (kind === 14) {
      // spread in list and map literals
      lines.push(`print([${genExpr(r, vars, 0)}, ...[${genExpr(r, vars, 0)}, ${genExpr(r, vars, 0)}], ${genExpr(r, vars, 0)}]);`);
      lines.push(`print({...{a: ${genExpr(r, vars, 0)}}, b: ${genExpr(r, vars, 0)}});`);
    } else if (kind === 15) {
      // computed map keys
      const ck = `ck${i}`;
      lines.push(`let ${ck} = "k${i}";`);
      lines.push(`print({[${ck}]: ${genExpr(r, vars, 0)}, a: ${genExpr(r, vars, 0)}});`);
      vars.push(ck);
    } else if (kind === 16) {
      // class expression with accessors
      const cn = `c${i}`;
      const inst = `c${i}i`;
      lines.push(`let ${cn} = class { init(v) { this._v = v; } get v() { return this._v; } set v(x) { this._v = x; } };`);
      lines.push(`let ${inst} = ${cn}(${genExpr(r, vars, 0)});`);
      lines.push(`${inst}.v = ${genExpr(r, vars, 0)};`);
      lines.push(`print(${inst}.v);`);
      vars.push(inst);
    } else if (kind === 17) {
      // named function expression
      const fname = `nf${i}`;
      lines.push(`let ${fname} = fn rec${i}(n) { return n <= 0 ? 0 : rec${i}(n - 1); };`);
      lines.push(`print(${fname}(2));`);
      fns.push(fname);
    } else if (kind === 18) {
      // JSON builtins
      lines.push(`print(toJson({a: ${genExpr(r, vars, 0)}}));`);
      lines.push(`print(parseJson("[1, 2]")[1]);`);
    } else if (kind === 19) {
      // class expression with field initializers, a static field and a getter
      const cn = `fc${i}`;
      lines.push(`let ${cn} = class { x = ${genExpr(r, vars, 0)}; y = this.x; static n = ${genExpr(r, vars, 0)}; get sum() { return this.x + this.y; } };`);
      lines.push(`print(${cn}().sum, ${cn}.n);`);
    } else if (kind === 20) {
      // defer inside a function (LIFO at exit)
      const fn = `df${i}`;
      lines.push(`fn ${fn}() { defer print(${genExpr(r, vars, 0)}); defer print("end${i}"); print("body${i}"); }`);
      lines.push(`${fn}();`);
    } else if (kind === 21) {
      // defer plus an exception propagating out of the function
      const fn = `dt${i}`;
      lines.push(`fn ${fn}() { defer print("cleanup${i}"); throw ${genExpr(r, vars, 0)}; }`);
      lines.push(`try { ${fn}(); } catch (e) { print("caught${i} " + str(e)); }`);
    } else if (kind === 22) {
      // switch with multi-value labels, a guard, fallthrough and a default
      lines.push(`switch (${genExpr(r, vars, 1)}) {`);
      const breakFirst = r() < 0.5 ? ' break;' : '';
      lines.push(`  case ${genExpr(r, vars, 0)}: print("s${i}");${breakFirst}`);
      lines.push(`  case ${genExpr(r, vars, 0)}, ${genExpr(r, vars, 0)} when ${genExpr(r, vars, 0)}: print("g${i}"); break;`);
      lines.push(`  default: print("d${i}");`);
      lines.push(`}`);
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

// ------------------------------------------- 5. logic / nullish oracle

// Generates expressions over numbers, booleans and nil using arithmetic,
// comparisons, not/and/or, ?? and ?:, then compares the printed result against
// a JavaScript evaluator. This exercises the short-circuit code generation and
// the optimizer's handling of jump targets inside constant expressions.

function genNum(r, depth) {
  if (depth <= 0) return { kind: 'num', value: int(r, 12) };
  const t = r();
  if (t < 0.35) return { kind: 'num', value: int(r, 12) };
  if (t < 0.45) return { kind: 'neg', operand: genNum(r, depth - 1) };
  if (t < 0.70) {
    const op = pick(r, ['+', '-', '*', '%']);
    let right = genNum(r, depth - 1);
    if (op === '%') right = { kind: 'num', value: 1 + int(r, 5) };
    return { kind: 'bin', op, left: genNum(r, depth - 1), right };
  }
  if (t < 0.82) {
    const left = r() < 0.5 ? genNum(r, depth - 1) : { kind: 'nil' };
    return { kind: 'nullish', left, right: genNum(r, depth - 1) };
  }
  return { kind: 'cond', cond: genCond(r, depth - 1), then: genNum(r, depth - 1), else: genNum(r, depth - 1) };
}

function genCond(r, depth) {
  if (depth <= 0) return { kind: 'bool', value: r() < 0.5 };
  const t = r();
  if (t < 0.2) return { kind: 'bool', value: r() < 0.5 };
  if (t < 0.55) {
    const op = pick(r, ['<', '<=', '>', '>=', '==', '!=']);
    return { kind: 'cmp', op, left: genNum(r, depth - 1), right: genNum(r, depth - 1) };
  }
  if (t < 0.68) return { kind: 'not', operand: genCond(r, depth - 1) };
  if (t < 0.86) {
    return { kind: pick(r, ['and', 'or']), left: genCond(r, depth - 1), right: genCond(r, depth - 1) };
  }
  if (t < 0.93) return { kind: 'nullish', left: genCond(r, depth - 1), right: genCond(r, depth - 1) };
  return { kind: 'cond', cond: genCond(r, depth - 1), then: genCond(r, depth - 1), else: genCond(r, depth - 1) };
}

function genValue(r, depth) {
  if (depth <= 0) return r() < 0.6 ? genNum(r, 0) : { kind: 'bool', value: r() < 0.5 };
  return r() < 0.5 ? genNum(r, depth) : genCond(r, depth);
}

function evalValue(node) {
  switch (node.kind) {
    case 'num': return node.value;
    case 'bool': return node.value;
    case 'nil': return null;
    case 'neg': return -evalValue(node.operand);
    case 'bin': {
      const a = evalValue(node.left);
      const b = evalValue(node.right);
      if (node.op === '+') return a + b;
      if (node.op === '-') return a - b;
      if (node.op === '*') return a * b;
      return a % b;
    }
    case 'cmp': {
      const a = evalValue(node.left);
      const b = evalValue(node.right);
      switch (node.op) {
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        case '==': return a === b;
        default: return a !== b;
      }
    }
    case 'not': {
      const v = evalValue(node.operand);
      return v === false || v === null;
    }
    case 'and': {
      const a = evalValue(node.left);
      if (a === false || a === null) return a;
      return evalValue(node.right);
    }
    case 'or': {
      const a = evalValue(node.left);
      if (a === false || a === null) return evalValue(node.right);
      return a;
    }
    case 'nullish': {
      const a = evalValue(node.left);
      return a === null ? evalValue(node.right) : a;
    }
    case 'cond': {
      const c = evalValue(node.cond);
      return c === false || c === null ? evalValue(node.else) : evalValue(node.then);
    }
  }
  throw new Error(`bad logic node ${node.kind}`);
}

function renderLogic(node) {
  switch (node.kind) {
    case 'num': return node.value < 0 ? `(${node.value})` : String(node.value);
    case 'bool': return node.value ? 'true' : 'false';
    case 'nil': return 'nil';
    case 'neg': return `(-${renderLogic(node.operand)})`;
    case 'bin':
    case 'cmp': return `(${renderLogic(node.left)} ${node.op} ${renderLogic(node.right)})`;
    case 'not': return `(not ${renderLogic(node.operand)})`;
    case 'and':
    case 'or': return `(${renderLogic(node.left)} ${node.kind} ${renderLogic(node.right)})`;
    case 'nullish': return `(${renderLogic(node.left)} ?? ${renderLogic(node.right)})`;
    case 'cond': return `(${renderLogic(node.cond)} ? ${renderLogic(node.then)} : ${renderLogic(node.else)})`;
  }
  throw new Error(`bad logic node ${node.kind}`);
}

function logicShow(value) {
  if (value === null) return 'nil';
  if (value === true) return 'true';
  if (value === false) return 'false';
  return formatNumber(value);
}

// ------------------------------------------------------------------- run

const stats = {
  seed: seedBase,
  iterations,
  programs: { ok: 0, syntax: 0, runtime: 0, internal: 0 },
  source: { ok: 0, syntax: 0, internal: 0 },
  arithmetic: { ok: 0, mismatch: 0, internal: 0 },
  collections: { ok: 0, mismatch: 0, internal: 0 },
  strings: { ok: 0, mismatch: 0, internal: 0 },
  maps: { ok: 0, mismatch: 0, internal: 0 },
  searches: { ok: 0, mismatch: 0, internal: 0 },
  modern: { ok: 0, mismatch: 0, internal: 0 },
  logic: { ok: 0, mismatch: 0, internal: 0 },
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

// Pass 6: random string pipelines compared against a JavaScript oracle.
const STRING_ALPHABET = 'abcxyzABCXYZ0123456789 -_.';

function randomString(r, maxLength) {
  const length = Math.floor(r() * (maxLength + 1));
  let out = '';
  for (let i = 0; i < length; i++) out += STRING_ALPHABET[Math.floor(r() * STRING_ALPHABET.length)];
  return out;
}

function genStringCase(r) {
  let value = randomString(r, 10);
  let expr = JSON.stringify(value);
  const steps = 1 + Math.floor(r() * 4);
  for (let i = 0; i < steps; i++) {
    const op = Math.floor(r() * 12);
    if (op === 0) {
      expr = `upper(${expr})`;
      value = value.toUpperCase();
    } else if (op === 1) {
      expr = `lower(${expr})`;
      value = value.toLowerCase();
    } else if (op === 2) {
      expr = `trim(${expr})`;
      value = value.trim();
    } else if (op === 3) {
      expr = `trimStart(${expr})`;
      value = value.trimStart();
    } else if (op === 4) {
      expr = `trimEnd(${expr})`;
      value = value.trimEnd();
    } else if (op === 5) {
      expr = `reverse(${expr})`;
      value = [...value].reverse().join('');
    } else if (op === 6) {
      const n = Math.floor(r() * 3);
      expr = `repeat(${expr}, ${n})`;
      value = value.repeat(n);
    } else if (op === 7) {
      const width = Math.floor(r() * 12);
      expr = `padEnd(${expr}, ${width})`;
      value = value.padEnd(width);
    } else if (op === 8) {
      const width = Math.floor(r() * 12);
      expr = `padStart(${expr}, ${width})`;
      value = value.padStart(width);
    } else if (op === 9) {
      const needle = randomString(r, 2);
      const replacement = randomString(r, 2);
      if (needle === '') {
        expr = `upper(${expr})`;
        value = value.toUpperCase();
      } else {
        expr = `replace(${expr}, ${JSON.stringify(needle)}, ${JSON.stringify(replacement)})`;
        value = value.split(needle).join(replacement);
      }
    } else if (op === 10) {
      const start = Math.floor(r() * (value.length + 1));
      const end = start + Math.floor(r() * (value.length - start + 1));
      expr = `slice(${expr}, ${start}, ${end})`;
      value = value.slice(start, Math.max(start, end));
    } else {
      const sep = randomString(r, 1) || ',';
      expr = `join(split(${expr}, ${JSON.stringify(sep)}), ${JSON.stringify(sep)})`;
      value = value.split(sep).join(sep);
    }
  }
  return { expr, value };
}

const stringIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < stringIterations; i++) {
  const { expr, value } = genStringCase(r);
  const source = `print(${expr});`;
  const expected = value + '\n';
  const result = runCapture(source);
  if (result.error) {
    stats.strings.internal++;
    saveFailure('string-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.strings.mismatch++;
    saveFailure('string-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.strings.ok++;
  }
}

stats.savedFailures = failureCount;
// Pass 7: map builtins (keys/values/entries/has/del/merge/mapValues/mapKeys/
// fromEntries) compared against a JavaScript Map oracle.
// Loom's show() for lists: [a, b] with strings quoted.
function mapRepr(value) {
  if (Array.isArray(value)) return `[${value.map(mapRepr).join(', ')}]`;
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return formatNumber(value);
  return String(value);
}

function genMapCase(r) {
  const keys = ['a', 'b', 'c', 'd', 'e'];
  const pairs = [];
  const count = 1 + Math.floor(r() * 5);
  for (let i = 0; i < count; i++) {
    pairs.push([keys[Math.floor(r() * keys.length)], Math.floor(r() * 10)]);
  }
  const literal = '{' + pairs.map(([k, v]) => `${k}: ${v}`).join(', ') + '}';
  const oracle = new Map(pairs);
  const op = Math.floor(r() * 10);
  if (op === 0) {
    return { source: `let m = ${literal}; print(keys(m));`, expected: mapRepr([...oracle.keys()]) + '\n' };
  }
  if (op === 1) {
    return { source: `let m = ${literal}; print(values(m));`, expected: mapRepr([...oracle.values()]) + '\n' };
  }
  if (op === 2) {
    return { source: `let m = ${literal}; print(entries(m));`, expected: mapRepr([...oracle.entries()]) + '\n' };
  }
  if (op === 3) {
    const probe = keys[Math.floor(r() * keys.length)];
    return { source: `let m = ${literal}; print(has(m, ${JSON.stringify(probe)}));`, expected: `${oracle.has(probe)}` + '\n' };
  }
  if (op === 4) {
    return { source: `let m = ${literal}; print(len(m));`, expected: `${oracle.size}` + '\n' };
  }
  if (op === 5) {
    const victim = keys[Math.floor(r() * keys.length)];
    oracle.delete(victim);
    return {
      source: `let m = ${literal}; del(m, ${JSON.stringify(victim)}); print(keys(m));`,
      expected: mapRepr([...oracle.keys()]) + '\n',
    };
  }
  if (op === 6) {
    const merged = new Map(oracle);
    merged.set('z', 99);
    return {
      source: `let m = ${literal}; print(keys(merge(m, {z: 99})));`,
      expected: mapRepr([...merged.keys()]) + '\n',
    };
  }
  if (op === 7) {
    return {
      source: `let m = ${literal}; print(values(mapValues(m, fn(v) { return v * 2; })));`,
      expected: mapRepr([...oracle.values()].map((v) => v * 2)) + '\n',
    };
  }
  if (op === 8) {
    return {
      source: `let m = ${literal}; print(keys(fromEntries(entries(m))));`,
      expected: mapRepr([...oracle.keys()]) + '\n',
    };
  }
  return {
    source: `let m = ${literal}; print(values(mapKeys(m, fn(k) { return k + "!"; })));`,
    expected: mapRepr([...oracle.values()]) + '\n',
  };
}

const mapIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < mapIterations; i++) {
  const { source, expected } = genMapCase(r);
  const result = runCapture(source);
  if (result.error) {
    stats.maps.internal++;
    saveFailure('map-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.maps.mismatch++;
    saveFailure('map-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.maps.ok++;
  }
}

stats.savedFailures = failureCount;
// Pass 8: string predicates and searches (contains/starts/ends/indexOf/
// lastIndexOf/at/replaceFirst/chars) compared against JavaScript.
function genSearchCase(r) {
  const value = randomString(r, 12);
  let needle = randomString(r, 3);
  const op = Math.floor(r() * 8);
  if (needle === '') needle = 'a';
  const literal = JSON.stringify(value);
  const target = JSON.stringify(needle);
  if (op === 0) {
    return { source: `print(contains(${literal}, ${target}));`, expected: `${value.includes(needle)}\n` };
  }
  if (op === 1) {
    return { source: `print(starts(${literal}, ${target}));`, expected: `${value.startsWith(needle)}\n` };
  }
  if (op === 2) {
    return { source: `print(ends(${literal}, ${target}));`, expected: `${value.endsWith(needle)}\n` };
  }
  if (op === 3) {
    return { source: `print(indexOf(${literal}, ${target}));`, expected: `${value.indexOf(needle)}\n` };
  }
  if (op === 4) {
    return { source: `print(lastIndexOf(${literal}, ${target}));`, expected: `${value.lastIndexOf(needle)}\n` };
  }
  if (op === 5) {
    // `at` accepts negative indices (from the end); out of range yields nil.
    const index = Math.floor(r() * (value.length + 4)) - 2;
    const ch = index >= 0 ? value[index] : value[value.length + index];
    return { source: `print(at(${literal}, ${index}));`, expected: `${ch === undefined ? 'nil' : ch}\n` };
  }
  if (op === 6) {
    const replacement = randomString(r, 2);
    const from = value.indexOf(needle);
    const expected = from < 0
      ? value
      : value.slice(0, from) + replacement + value.slice(from + needle.length);
    return {
      source: `print(replaceFirst(${literal}, ${target}, ${JSON.stringify(replacement)}));`,
      expected: `${expected}\n`,
    };
  }
  return { source: `print(len(chars(${literal})));`, expected: `${value.length}\n` };
}

const searchIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < searchIterations; i++) {
  const { source, expected } = genSearchCase(r);
  const result = runCapture(source);
  if (result.error) {
    stats.searches.internal++;
    saveFailure('search-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.searches.mismatch++;
    saveFailure('search-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.searches.ok++;
  }
}

stats.savedFailures = failureCount;
// Pass 9: newer builtins (windows / unzip / parseInt / format) against plain
// JavaScript.
function genModernCase(r) {
  const op = int(r, 4);
  if (op === 0) {
    const list = Array.from({ length: int(r, 7) }, () => int(r, 9) - 4);
    const n = 1 + int(r, 4);
    const expected = [];
    for (let i = 0; i + n <= list.length; i++) expected.push(list.slice(i, i + n));
    return {
      source: `print(windows([${list.join(', ')}], ${n}));`,
      expected: `${loomRepr(expected)}\n`,
    };
  }
  if (op === 1) {
    const rows = Array.from({ length: 1 + int(r, 4) }, () => Array.from({ length: 1 + int(r, 4) }, () => int(r, 9)));
    const columns = Math.min(...rows.map((row) => row.length));
    const expected = [];
    for (let i = 0; i < columns; i++) expected.push(rows.map((row) => row[i]));
    return {
      source: `print(unzip([${rows.map((row) => `[${row.join(', ')}]`).join(', ')}]));`,
      expected: `${loomRepr(expected)}\n`,
    };
  }
  if (op === 2) {
    const base = 2 + int(r, 35);
    const digits = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base);
    let text = '';
    const len = 1 + int(r, 4);
    for (let i = 0; i < len; i++) text += digits[int(r, base)];
    const negative = int(r, 3) === 0;
    const magnitude = Number.parseInt(text, base);
    return {
      source: `print(parseInt(${JSON.stringify(`${negative ? '-' : ''}${text}`)}, ${base}));`,
      expected: `${negative ? -magnitude : magnitude}\n`,
    };
  }
  const value = int(r, 2000) - 1000;
  const width = 2 + int(r, 8);
  const kind = int(r, 4);
  if (kind === 0) {
    return { source: `print(format("{:${width}}", ${value}));`, expected: `${String(value).padStart(width)}\n` };
  }
  if (kind === 1) {
    return { source: `print(format("{:<${width}}", ${value}));`, expected: `${String(value).padEnd(width)}\n` };
  }
  if (kind === 2) {
    // Zero padding goes after the sign.
    const digits = String(Math.abs(value)).padStart(width - (value < 0 ? 1 : 0), '0');
    return {
      source: `print(format("{:0${width}}", ${value}));`,
      expected: `${value < 0 ? '-' : ''}${digits}\n`,
    };
  }
  return {
    source: `print(format("{:+d}", ${value}));`,
    expected: `${value < 0 ? value : `+${value}`}\n`,
  };
}

const modernIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < modernIterations; i++) {
  const { source, expected } = genModernCase(r);
  const result = runCapture(source);
  if (result.error) {
    stats.modern.internal++;
    saveFailure('modern-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.modern.mismatch++;
    saveFailure('modern-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.modern.ok++;
  }
}
const logicIterations = Math.max(200, Math.floor(iterations / 2));
for (let i = 0; i < logicIterations; i++) {
  const node = genValue(r, 4);
  const source = `print(${renderLogic(node)});`;
  const expected = logicShow(evalValue(node)) + '\n';
  const result = runCapture(source);
  if (result.error) {
    stats.logic.internal++;
    saveFailure('logic-error', source, `${result.error.name}: ${result.error.message}`);
  } else if (result.output !== expected) {
    stats.logic.mismatch++;
    saveFailure('logic-mismatch', source, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(result.output)}`);
  } else {
    stats.logic.ok++;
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
console.log(`  strings         : ok ${stats.strings.ok}, mismatches ${stats.strings.mismatch}, internal ${stats.strings.internal}`);
console.log(`  maps            : ok ${stats.maps.ok}, mismatches ${stats.maps.mismatch}, internal ${stats.maps.internal}`);
console.log(`  searches        : ok ${stats.searches.ok}, mismatches ${stats.searches.mismatch}, internal ${stats.searches.internal}`);
console.log(`  modern          : ok ${stats.modern.ok}, mismatches ${stats.modern.mismatch}, internal ${stats.modern.internal}`);
console.log(`  logic           : ok ${stats.logic.ok}, mismatches ${stats.logic.mismatch}, internal ${stats.logic.internal}`);
console.log(`  saved failures  : ${stats.savedFailures} (artifacts/fuzz-failures/)`);
console.log(`  wrote ${path.relative(root, reportFile)}`);

const internalProblems = stats.programs.internal + stats.source.internal +
  stats.arithmetic.internal + stats.arithmetic.mismatch + stats.programs.syntax +
  stats.collections.internal + stats.collections.mismatch +
  stats.logic.internal + stats.logic.mismatch;
if (internalProblems > 0) process.exitCode = 1;
