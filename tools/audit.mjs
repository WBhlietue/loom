// Static consistency audit for the Loom repository.
//
//   node tools/audit.mjs
//
// Checks facts that are easy to get out of sync between code and docs:
//   - opcode numbering is contiguous 0..N-1 and names are unique;
//   - builtin names are unique and every builtin / opcode is mentioned in
//     docs/language.md / docs/internals.md;
//   - opcode/builtin/.loom/example counts stated in README.md and REPORT.md
//     match the repository;
//   - package.json, bin/loom.mjs, CHANGELOG.md and REPORT.md agree on the
//     current version, and every CHANGELOG version has a REPORT table row.
//
// Exits 1 if any check fails; part of tools/ci.mjs.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const failures = [];
let passed = 0;

function expect(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`  ok    ${message}`);
  } else {
    failures.push(message);
    console.log(`  FAIL  ${message}`);
  }
}

function countFiles(dir, extension) {
  let count = 0;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) count += countFiles(full, extension);
    else if (entry.endsWith(extension)) count += 1;
  }
  return count;
}

// ---------------------------------------------------------------- code facts

const opcodesSrc = read('src/opcodes.js');
const opcodeEntries = [...opcodesSrc.matchAll(/^\s+([A-Z0-9_]+): (\d+),/gm)].map((m) => ({
  name: m[1],
  value: Number(m[2]),
}));
const opcodeCount = opcodeEntries.length;
const opcodeValues = new Set(opcodeEntries.map((e) => e.value));
let contiguous = true;
for (let i = 0; i < opcodeCount; i++) if (!opcodeValues.has(i)) contiguous = false;
expect(contiguous, `opcode numbers are contiguous 0..${opcodeCount - 1} (${opcodeCount} opcodes)`);
expect(new Set(opcodeEntries.map((e) => e.name)).size === opcodeCount, 'opcode names are unique');

const builtinsSrc = read('src/builtins.js');
const builtinNames = [...builtinsSrc.matchAll(/def\('([^']+)'/g)].map((m) => m[1]);
const builtinCount = builtinNames.length;
expect(new Set(builtinNames).size === builtinCount, `builtin names are unique (${builtinCount} builtins)`);

const exampleCount = countFiles(path.join(root, 'examples'), '.loom');
const loomCount =
  countFiles(path.join(root, 'examples'), '.loom') +
  countFiles(path.join(root, 'tests'), '.loom') +
  countFiles(path.join(root, 'benchmarks'), '.loom');

// ---------------------------------------------------------------- docs coverage

const language = read('docs/language.md');
const missingBuiltins = builtinNames.filter((name) => !language.includes('`' + name));
expect(
  missingBuiltins.length === 0,
  `every builtin is mentioned in docs/language.md${missingBuiltins.length ? ` (missing: ${missingBuiltins.join(', ')})` : ''}`,
);

const internals = read('docs/internals.md');
const missingOpcodes = opcodeEntries.filter((e) => !internals.includes('`' + e.name)).map((e) => e.name);
expect(
  missingOpcodes.length === 0,
  `every opcode is mentioned in docs/internals.md${missingOpcodes.length ? ` (missing: ${missingOpcodes.join(', ')})` : ''}`,
);

// ---------------------------------------------------------------- stated counts

const report = read('REPORT.md');
const readme = read('README.md');

const reportBuiltinCounts = [...report.matchAll(/(\d+) 个内置/g)].map((m) => Number(m[1]));
expect(
  reportBuiltinCounts.length > 0 && reportBuiltinCounts.every((n) => n === builtinCount),
  `REPORT builtin counts match ${builtinCount} (found: ${reportBuiltinCounts.join(', ')})`,
);

const reportOpcodeCounts = [...report.matchAll(/(\d+) 条字节码指令/g)].map((m) => Number(m[1]));
expect(
  reportOpcodeCounts.length > 0 && reportOpcodeCounts.every((n) => n === opcodeCount),
  `REPORT opcode counts match ${opcodeCount} (found: ${reportOpcodeCounts.join(', ')})`,
);

const readmeOpcodeCounts = [...readme.matchAll(/(\d+) 条(?:字节码)?指令/g)].map((m) => Number(m[1]));
expect(
  readmeOpcodeCounts.length > 0 && readmeOpcodeCounts.every((n) => n === opcodeCount),
  `README opcode counts match ${opcodeCount} (found: ${readmeOpcodeCounts.join(', ')})`,
);

const finalTable = report.match(/\| 字节码指令 \/ 内置函数 \/ `\.loom` 文件 \| (\d+) \/ (\d+) \/ (\d+) \|/);
if (finalTable) {
  expect(
    Number(finalTable[1]) === opcodeCount && Number(finalTable[2]) === builtinCount,
    `REPORT final table lists ${finalTable[1]} / ${finalTable[2]} opcodes/builtins (expected ${opcodeCount} / ${builtinCount})`,
  );
  expect(
    Number(finalTable[3]) === loomCount,
    `REPORT final table .loom count (${finalTable[3]}) matches the repository (${loomCount})`,
  );
} else {
  expect(false, 'REPORT final table row for opcodes/builtins/.loom files exists');
}

const exampleRow = report.match(/\| `tests\/examples\.mjs` \| (\d+) 个示例程序/);
expect(
  exampleRow !== null && Number(exampleRow[1]) === exampleCount,
  `REPORT example count matches ${exampleCount} (found: ${exampleRow ? exampleRow[1] : 'none'})`,
);

// ---------------------------------------------------------------- versions

const pkg = JSON.parse(read('package.json'));
const binVersion = (read('bin/loom.mjs').match(/const VERSION = '([^']+)'/) || [])[1];
expect(pkg.version === binVersion, `package.json version (${pkg.version}) matches bin/loom.mjs VERSION (${binVersion})`);

const changelog = read('CHANGELOG.md');
const changelogVersions = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((m) => m[1]);
expect(
  changelogVersions[0] === pkg.version,
  `CHANGELOG top version (${changelogVersions[0]}) matches package.json (${pkg.version})`,
);
expect(
  new Set(changelogVersions).size === changelogVersions.length,
  `CHANGELOG has no duplicate versions (${changelogVersions.length} entries)`,
);

const missingRows = changelogVersions.filter((version) => !report.includes(`| ${version} |`));
expect(
  missingRows.length === 0,
  `every CHANGELOG version has a REPORT version-table row${missingRows.length ? ` (missing: ${missingRows.join(', ')})` : ''}`,
);

const header = report.match(/当前版本：\*\*(\d+\.\d+\.\d+)\*\*/);
expect(
  header !== null && header[1] === pkg.version,
  `REPORT header version (${header ? header[1] : 'none'}) matches package.json (${pkg.version})`,
);

// ---------------------------------------------------------------- summary

console.log(`\nAudit: ${passed} checks passed, ${failures.length} failed`);
for (const failure of failures) console.log(`  FAIL ${failure}`);
if (failures.length > 0) process.exitCode = 1;
