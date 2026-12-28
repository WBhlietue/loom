// Module system tests: run with `node tests/modules.mjs`.
// Uses fixtures in tests/fixtures/ and a host loader wired the same way as the
// CLI (resolveModule + compileModule).

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VM, LoomRuntimeError } from '../src/vm.js';
import { LoomSyntaxError } from '../src/lexer.js';
import { compileSource, compileModule, runCapture } from '../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.join(here, 'fixtures');

let passed = 0;
let failed = 0;
const failures = [];

function loader() {
  return {
    resolveModule(specifier, fromPath) {
      const baseDir = fromPath ? path.dirname(fromPath) : fixtures;
      let target = path.resolve(baseDir, specifier);
      if (!existsSync(target) && existsSync(target + '.loom')) target += '.loom';
      if (!existsSync(target)) return null;
      return { id: target, source: readFileSync(target, 'utf8') };
    },
    compileModule,
  };
}

function check(name, fn, expected) {
  try {
    const actual = fn();
    if (actual === expected) {
      passed++;
    } else {
      failed++;
      failures.push(`${name}:\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
    }
  } catch (error) {
    failed++;
    failures.push(`${name}: unexpected error ${error.name}: ${error.message}`);
  }
}

function checkThrows(name, fn, predicate, description) {
  try {
    fn();
    failed++;
    failures.push(`${name}: expected an error (${description})`);
  } catch (error) {
    if (predicate(error)) {
      passed++;
    } else {
      failed++;
      failures.push(`${name}: wrong error ${error.name}: ${error.message}`);
    }
  }
}

function runProgram(source, basePath) {
  const output = [];
  const vm = new VM({ stdout: (s) => output.push(s), ...loader() });
  vm.interpret(compileSource(source, { basePath }));
  return output.join('');
}

function runFixture(file) {
  const full = path.join(fixtures, file);
  return runProgram(readFileSync(full, 'utf8'), full);
}

// ------------------------------------------------------------- main fixture

check(
  'module fixture program',
  () => runFixture('main.loom'),
  [
    'math module loaded',
    '5',
    '20',
    '3.141592653589793',
    '1',
    '2',
    '0',
    'hello Loom',
    'hi there',
    'nil',
    '1',
    '41',
    '6',
    '',
  ].join('\n'),
);

// ------------------------------------------- export * as namespace

check(
  'export * as ns re-exports a namespace',
  () => runProgram(
    'import { math } from "./reexport-ns.loom";\nprint(math.add(2, 3), math.PI);\n',
    path.join(fixtures, 'inline-reexport-ns.loom'),
  ),
  'math module loaded\n5 3.141592653589793\n',
);

check(
  're-exported namespace is a map of exports',
  () => runProgram(
    'import { math } from "./reexport-ns.loom";\nprint(len(math), contains(math, "add"));\nprint(keys(math));\n',
    path.join(fixtures, 'inline-reexport-ns-keys.loom'),
  ),
  'math module loaded\n5 true\n["PI", "counter", "add", "mul", "bump"]\n',
);

check(
  're-exported namespace is reachable through a namespace import',
  () => runProgram(
    'import * as re from "./reexport-ns.loom";\nprint(re.math.mul(4, 5));\n',
    path.join(fixtures, 'inline-reexport-ns-nested.loom'),
  ),
  'math module loaded\n20\n',
);

checkThrows(
  'export * as ns rejects duplicate export names',
  () => runProgram(
    'import "./reexport-ns-dup.loom" as dup;\n',
    path.join(fixtures, 'inline-reexport-ns-dup.loom'),
  ),
  (e) => e instanceof LoomSyntaxError && e.message.includes("duplicate export 'math'"),
  'duplicate namespace export',
);

// ------------------------------------------- default + named import

check(
  'import default plus named bindings',
  () => runProgram(
    'import triple, { version, double } from "./both.loom";\nprint(triple(2), version, double(5));\n',
    path.join(fixtures, 'inline-mixed.loom'),
  ),
  '6 2 10\n',
);

check(
  'import default plus an empty named list',
  () => runProgram(
    'import triple, {} from "./both.loom";\nprint(triple(3));\n',
    path.join(fixtures, 'inline-mixed-empty.loom'),
  ),
  '9\n',
);

check(
  'default + named import supports aliases',
  () => runProgram(
    'import t, { double as d2 } from "./both.loom";\nprint(t(1), d2(4));\n',
    path.join(fixtures, 'inline-mixed-alias.loom'),
  ),
  '3 8\n',
);

checkThrows(
  'default + named import needs a name list',
  () => runProgram('import a, b from "./both.loom";\n', path.join(fixtures, 'inline-mixed-bad.loom')),
  (e) => e instanceof LoomSyntaxError && e.message.includes("'{'"),
  'default + named import syntax error',
);

// ------------------------------------------------------- namespace imports

check(
  'import * as ns exposes all named exports',
  () => runProgram(
    'import * as m from "./math.loom";\nprint(m.add(1, 2), m.mul(3, 4), m.PI);\n',
    path.join(fixtures, 'inline-ns.loom'),
  ),
  'math module loaded\n3 12 3.141592653589793\n',
);

check(
  'namespace is a map (keys work)',
  () => runProgram(
    'import * as m from "./math.loom";\nlet ks = keys(m);\nprint(sort(ks));\n',
    path.join(fixtures, 'inline-ns-keys.loom'),
  ),
  'math module loaded\n["PI", "add", "bump", "counter", "mul"]\n',
);

check(
  'namespace exposes the default export as .default',
  () => runProgram(
    'import * as dv from "./default-value.loom";\nprint(dv.default);\n',
    path.join(fixtures, 'inline-ns-default.loom'),
  ),
  '42\n',
);

check(
  'namespace is a copy of the exports map',
  () => runProgram(
    'import * as m1 from "./math.loom";\nimport * as m2 from "./math.loom";\nm1.add = nil;\nprint(m2.add(1, 2), m1.add);\n',
    path.join(fixtures, 'inline-ns-copy.loom'),
  ),
  'math module loaded\n3 nil\n',
);

checkThrows(
  'namespace import needs "as"',
  () => runProgram('import * from "./math.loom";\n', path.join(fixtures, 'inline-ns-bad.loom')),
  (e) => e instanceof LoomSyntaxError && e.message.includes("'as'"),
  'namespace import syntax error',
);

// ------------------------------------------------------- multi-declarator export

check(
  'export let a = 1, b = 2 exports both names',
  () => runProgram(
    'import {a, b, c} from "./multi-export.loom";\nprint(a, b, c);\n',
    path.join(fixtures, 'inline-multi-export.loom'),
  ),
  '1 2 3\n',
);

// --------------------------------------------------------------- caching

check(
  'module is evaluated once and cached',
  () => runProgram(
    'import "./math.loom" as m1;\nimport "./math.loom" as m2;\nprint(m1.add(1, 2));\nprint(m2.add(3, 4));\nprint(m1.add == m2.add);\n',
    path.join(fixtures, 'inline-cache.loom'),
  ),
  'math module loaded\n3\n7\ntrue\n',
);

// ----------------------------------------------------------------- errors

checkThrows(
  'circular imports are detected',
  () => runProgram('import "./cycleA.loom" as a;\n', path.join(fixtures, 'inline-cycle.loom')),
  (e) => e instanceof LoomRuntimeError && e.message.includes('circular import'),
  'circular import error',
);

checkThrows(
  'missing module reports a clear error',
  () => runProgram('import "./does-not-exist.loom" as m;\n', path.join(fixtures, 'inline-missing.loom')),
  (e) => e instanceof LoomRuntimeError && e.message.includes("cannot resolve module './does-not-exist.loom'"),
  'cannot resolve module error',
);

{
  const r = runCapture('import "./x.loom" as x;');
  if (r.error instanceof LoomRuntimeError && r.error.message.includes('import is not available in this host')) passed++;
  else {
    failed++;
    failures.push(`import without host loader: got ${r.error && r.error.message}`);
  }
}

checkThrows(
  'export is rejected in a main script',
  () => compileSource('export let x = 1;'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export outside module syntax error',
);

checkThrows(
  'export is rejected inside a function of a module',
  () => compileModule('fn f() { export let x = 1; }\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export inside function syntax error',
);

checkThrows(
  'a module runtime error propagates',
  () => runProgram(
    'import "./broken.loom" as b;\n',
    path.join(fixtures, 'inline-broken.loom'),
  ),
  (e) => e instanceof LoomRuntimeError && e.message.includes('module boom'),
  'module runtime error',
);

// module functions keep working after the module frame has returned
check(
  'exported closures keep module locals alive',
  () => runProgram(
    'import "./counter.loom" as c;\nprint(c.next());\nprint(c.next());\nprint(c.value());\n',
    path.join(fixtures, 'inline-counter.loom'),
  ),
  '1\n2\n2\n',
);

// ----------------------------------------------------- named imports/exports

check('named import and export list', () => runFixture('named-main.loom'), '16\n27\n100\n');

check(
  'named import of a missing export binds nil',
  () => runProgram(
    'import { nope } from "./shapes.loom";\nprint(nope);\n',
    path.join(fixtures, 'inline-named-missing.loom'),
  ),
  'nil\n',
);

checkThrows(
  'export list rejects unknown names',
  () => compileModule('export { nope };\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes("cannot export 'nope'"),
  'cannot export error',
);

checkThrows(
  'export list outside a module is rejected',
  () => compileSource('fn f() {}\nexport { f };\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export outside module error',
);

// --------------------------------------------------------- re-exports

check('export * re-exports every name', () => runFixture('reexport-main.loom'), '16\n27\n100\n50\n');

check(
  'explicit export wins over export *',
  () => runProgram(
    'import { MAX } from "./reexport-override.loom";\nprint(MAX);\n',
    path.join(fixtures, 'inline-reexport-override.loom'),
  ),
  '7\n',
);

check(
  'export * from a module with no exports is empty',
  () => runProgram(
    'import { helper } from "./star-extra.loom";\nprint(helper);\n',
    path.join(fixtures, 'inline-star-missing.loom'),
  ),
  'nil\n',
);

checkThrows(
  'export * outside a module is rejected',
  () => compileSource('export * from "./shapes.loom";\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export * outside module error',
);

checkThrows(
  'export from outside a module is rejected',
  () => compileSource('export { square } from "./shapes.loom";\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export from outside module error',
);

// ------------------------------------------------------ default exports

check('default export and default import', () => runFixture('default-main.loom'), '5\n42\n');

checkThrows(
  'duplicate default export is rejected',
  () => compileModule('export default 1;\nexport default 2;\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes("duplicate export 'default'"),
  'duplicate default export error',
);

checkThrows(
  'default export outside a module is rejected',
  () => compileSource('export default 1;\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('only allowed at the top level of a module'),
  'export default outside module error',
);

check('default export of a function/class declaration', () => runFixture('default-decl-main.loom'), '120\n7\n');

checkThrows(
  'duplicate default export with a declaration is rejected',
  () => compileModule('export default fn a() { return 1; }\nexport default 2;\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes("duplicate export 'default'"),
  'duplicate default export declaration error',
);

// ------------------------------------------------------ import/export aliases

check('import aliases', () => runFixture('alias-main.loom'), '7 6 5 10\n');
check('export list and re-export aliases', () => runFixture('alias-reexport-main.loom'), '7 2\n');

checkThrows(
  'duplicate aliased export from is rejected',
  () => compileModule('export { a as x, b as x } from "./shapes.loom";\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes("duplicate export 'x'"),
  'duplicate aliased export error',
);

// ------------------------------------------------------ default export aliases

check('export list as default and import { default as x }', () => runFixture('default-alias-main.loom'), 'hello loom\n5\n');

checkThrows(
  'default import without alias is rejected',
  () => compileModule('import { default } from "./shapes.loom";\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes('the default import needs an alias'),
  'default import alias error',
);

checkThrows(
  'aliasing a second default export is rejected',
  () => compileModule('let a = 1;\nexport default 1;\nexport { a as default };\n'),
  (e) => e instanceof LoomSyntaxError && e.message.includes("duplicate export 'default'"),
  'duplicate default alias error',
);

// ------------------------------------------------- side-effect imports

check(
  'side-effect import evaluates the module',
  () => runProgram('import "./side-effect.loom";\nprint("after");\n', path.join(fixtures, 'inline-side-effect.loom')),
  'side effect ran\nafter\n',
);

check(
  'side-effect import is cached (runs once)',
  () => runProgram('import "./side-effect.loom";\nimport "./side-effect.loom";\nprint("after");\n', path.join(fixtures, 'inline-side-effect.loom')),
  'side effect ran\nafter\n',
);

check(
  'the `as` spelling still binds a namespace',
  () => runProgram('import "./math.loom" as m;\nprint(m.add(2, 3));\n', path.join(fixtures, 'inline-ns-as.loom')),
  'math module loaded\n5\n',
);

console.log(`\nLoom modules: ${passed} passed, ${failed} failed`);
for (const failure of failures) console.log('  FAIL ' + failure);
if (failed) process.exitCode = 1;
