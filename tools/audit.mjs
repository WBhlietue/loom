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
import { runCapture } from '../src/index.js';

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

// ---------------------------------------------------------------- examples / tests

const exampleNames = readdirSync(path.join(root, 'examples'))
  .filter((entry) => entry.endsWith('.loom'))
  .map((entry) => entry.replace(/\.loom$/, ''));
const goldenNames = readdirSync(path.join(root, 'tests', 'expected'))
  .filter((entry) => entry.endsWith('.out'))
  .map((entry) => entry.replace(/\.out$/, ''));
const missingGoldens = exampleNames.filter((name) => !goldenNames.includes(name));
expect(
  missingGoldens.length === 0,
  `every example has a golden output${missingGoldens.length ? ` (missing: ${missingGoldens.join(', ')})` : ''}`,
);
const orphanGoldens = goldenNames.filter((name) => !exampleNames.includes(name));
expect(
  orphanGoldens.length === 0,
  `every golden output belongs to an example${orphanGoldens.length ? ` (orphans: ${orphanGoldens.join(', ')})` : ''}`,
);

const unlistedExamples = exampleNames.filter((name) => !readme.includes('`' + name + '.loom`'));
expect(
  unlistedExamples.length === 0,
  `every example is listed in README.md${unlistedExamples.length ? ` (missing: ${unlistedExamples.join(', ')})` : ''}`,
);

// Every builtin must be exercised somewhere: tests, Loom self-tests, fixtures,
// examples, benchmarks or tools.
const corpus = [
  ...readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.mjs')).map((f) => read('tests/' + f)),
  ...readdirSync(path.join(root, 'tests', 'loom')).map((f) => read('tests/loom/' + f)),
  ...readdirSync(path.join(root, 'tests', 'fixtures')).map((f) => read('tests/fixtures/' + f)),
  ...readdirSync(path.join(root, 'examples')).map((f) => read('examples/' + f)),
  ...readdirSync(path.join(root, 'benchmarks')).filter((f) => f.endsWith('.loom')).map((f) => read('benchmarks/' + f)),
  ...readdirSync(path.join(root, 'tools')).map((f) => read('tools/' + f)),
].join('\n');
const untestedBuiltins = builtinNames.filter((name) => !new RegExp(`\\b${name}\\b`).test(corpus));
expect(
  untestedBuiltins.length === 0,
  `every builtin is exercised in tests/examples/tools${untestedBuiltins.length ? ` (missing: ${untestedBuiltins.join(', ')})` : ''}`,
);

// Every ```loom block in docs/cookbook.md must compile and run without error,
// so the recipes cannot rot.
const cookbook = read('docs/cookbook.md');
const cookbookBlocks = [...cookbook.matchAll(/```loom\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
const cookbookFailures = [];
for (const [index, source] of cookbookBlocks.entries()) {
  const result = runCapture(source);
  if (result.error) cookbookFailures.push(`#${index + 1}: ${result.error.message}`);
}
expect(
  cookbookBlocks.length >= 10 && cookbookFailures.length === 0,
  `all ${cookbookBlocks.length} Loom blocks in docs/cookbook.md compile and run${cookbookFailures.length ? ` (${cookbookFailures.join('; ')})` : ''}`,
);


// The playground example count must agree between playground.html, README and
// REPORT (all three drifted apart in the past).
const playgroundOptions = [...read('playground.html').matchAll(/<option value="/g)].length;
const readmePlayground = readme.match(/带 (\d+) 个内置示例/);
const reportPlayground = report.match(/(\d+) 个演练场示例/);
expect(
  playgroundOptions > 0 &&
    readmePlayground !== null && Number(readmePlayground[1]) === playgroundOptions &&
    reportPlayground !== null && Number(reportPlayground[1]) === playgroundOptions,
  `playground example count matches README/REPORT (playground.html has ${playgroundOptions}, README says ${readmePlayground ? readmePlayground[1] : '?'}, REPORT says ${reportPlayground ? reportPlayground[1] : '?'})`,
);

// README and REPORT must agree on the five headline counts (they are edited by
// hand every round).
const readmeCounts = readme.match(/(\d+) 条语言测试 \+ (\d+) 条模块测试 \+ (\d+) 条 CLI 测试 \+ (\d+) 个示例程序的黄金输出 \+ (\d+) 个演练场嵌入式示例/);
const reportCounts = report.match(/(\d+) 条核心测试 \+ (\d+) 条模块测试 \+ (\d+) 条 CLI 测试 \+ (\d+) 个黄金示例 \+ (\d+) 个演练场示例/);
expect(
  readmeCounts !== null && reportCounts !== null &&
    readmeCounts.slice(1).every((value, index) => value === reportCounts[index + 1]),
  `README and REPORT agree on the headline counts (README: ${readmeCounts ? readmeCounts.slice(1).join('/') : '?'}, REPORT: ${reportCounts ? reportCounts.slice(1).join('/') : '?'})`,
);

// The Loom self-test file count must match tests/loom/*.loom.
const loomTestFiles = readdirSync(path.join(root, 'tests', 'loom')).filter((f) => f.endsWith('.loom')).length;
const readmeLoomTests = readme.match(/(\d+) 个用 Loom 自己写的自测文件/);
const reportLoomTests = report.match(/(\d+) 个 Loom 自测文件/);
expect(
  readmeLoomTests !== null && Number(readmeLoomTests[1]) === loomTestFiles &&
    reportLoomTests !== null && Number(reportLoomTests[1]) === loomTestFiles,
  `Loom self-test file count matches README/REPORT (tests/loom has ${loomTestFiles}, README says ${readmeLoomTests ? readmeLoomTests[1] : '?'}, REPORT says ${reportLoomTests ? reportLoomTests[1] : '?'})`,
);


// The English playground must list the same examples and link back.
const playgroundEn = read('playground.en.html');
const playgroundNames = [...read('playground.html').matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
const playgroundEnNames = [...playgroundEn.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
expect(
  playgroundEnNames.join(',') === playgroundNames.join(','),
  `playground.en.html lists the same examples as playground.html (${playgroundEnNames.length} vs ${playgroundNames.length})`,
);
expect(
  read('playground.html').includes('href="playground.en.html"') && playgroundEn.includes('href="playground.html"'),
  'playground.html and playground.en.html link to each other',
);

// ---------------------------------------------------------------- English twins

const readmeEn = read('README.en.md');
const reportEn = read('REPORT.en.md');

// Both language variants must link to each other (the switcher line).
const docPairs = [
  ['README.md', 'README.en.md'],
  ['REPORT.md', 'REPORT.en.md'],
  ['docs/language.md', 'docs/language.en.md'],
  ['docs/cookbook.md', 'docs/cookbook.en.md'],
  ['docs/internals.md', 'docs/internals.en.md'],
  ['CHANGELOG.zh-CN.md', 'CHANGELOG.md'],
];
const missingSwitchers = [];
const baseName = (p) => p.split('/').pop();
for (const [zh, en] of docPairs) {
  // The switcher links are relative to the file's own directory.
  if (!read(zh).includes('(' + baseName(en) + ')')) missingSwitchers.push(zh + ' -> ' + baseName(en));
  if (!read(en).includes('(' + baseName(zh) + ')')) missingSwitchers.push(en + ' -> ' + baseName(zh));
}
expect(
  missingSwitchers.length === 0,
  `every doc pair links to its other language${missingSwitchers.length ? ` (missing: ${missingSwitchers.join(', ')})` : ''}`,
);

const unlistedEn = exampleNames.filter((name) => !readmeEn.includes('`' + name + '.loom`'));
expect(
  unlistedEn.length === 0,
  `every example is listed in README.en.md${unlistedEn.length ? ` (missing: ${unlistedEn.join(', ')})` : ''}`,
);

const reportEnBuiltinCounts = [...reportEn.matchAll(/(\d+) built-in functions/g)].map((m) => Number(m[1]));
expect(
  reportEnBuiltinCounts.length > 0 && reportEnBuiltinCounts.every((n) => n === builtinCount),
  `REPORT.en.md builtin counts match ${builtinCount} (found: ${reportEnBuiltinCounts.join(', ')})`,
);

const reportEnOpcodeCounts = [...reportEn.matchAll(/(\d+) bytecode instructions/g)].map((m) => Number(m[1]));
expect(
  reportEnOpcodeCounts.length > 0 && reportEnOpcodeCounts.every((n) => n === opcodeCount),
  `REPORT.en.md opcode counts match ${opcodeCount} (found: ${reportEnOpcodeCounts.join(', ')})`,
);

const readmeEnOpcodeCounts = [...readmeEn.matchAll(/(\d+) instructions/g)].map((m) => Number(m[1]));
expect(
  readmeEnOpcodeCounts.length > 0 && readmeEnOpcodeCounts.every((n) => n === opcodeCount),
  `README.en.md opcode counts match ${opcodeCount} (found: ${readmeEnOpcodeCounts.join(', ')})`,
);

const finalTableEn = reportEn.match(/\| bytecode instructions \/ builtins \/ `\.loom` files \| (\d+) \/ (\d+) \/ (\d+) \|/);
expect(
  finalTableEn !== null && Number(finalTableEn[1]) === opcodeCount &&
    Number(finalTableEn[2]) === builtinCount && Number(finalTableEn[3]) === loomCount,
  `REPORT.en.md final table lists ${finalTableEn ? finalTableEn.slice(1).join(' / ') : 'none'} (expected ${opcodeCount} / ${builtinCount} / ${loomCount})`,
);

const exampleRowEn = reportEn.match(/\| `tests\/examples\.mjs` \| (\d+) example programs/);
expect(
  exampleRowEn !== null && Number(exampleRowEn[1]) === exampleCount,
  `REPORT.en.md example count matches ${exampleCount} (found: ${exampleRowEn ? exampleRowEn[1] : 'none'})`,
);

const headerEn = reportEn.match(/Current version: \*\*(\d+\.\d+\.\d+)\*\*/);
expect(
  headerEn !== null && headerEn[1] === pkg.version,
  `REPORT.en.md header version (${headerEn ? headerEn[1] : 'none'}) matches package.json (${pkg.version})`,
);

const readmePlaygroundEn = readmeEn.match(/with (\d+) built-in examples/);
expect(
  readmePlaygroundEn !== null && Number(readmePlaygroundEn[1]) === playgroundOptions,
  `README.en.md playground example count (${readmePlaygroundEn ? readmePlaygroundEn[1] : 'none'}) matches playground.html (${playgroundOptions})`,
);

const readmeLoomTestsEn = readmeEn.match(/(\d+) Loom self-test files/);
const reportLoomTestsEn = reportEn.match(/(\d+) Loom self-test files/);
expect(
  readmeLoomTestsEn !== null && Number(readmeLoomTestsEn[1]) === loomTestFiles &&
    reportLoomTestsEn !== null && Number(reportLoomTestsEn[1]) === loomTestFiles,
  `Loom self-test file count matches README.en.md/REPORT.en.md (tests/loom has ${loomTestFiles}, README.en says ${readmeLoomTestsEn ? readmeLoomTestsEn[1] : '?'}, REPORT.en says ${reportLoomTestsEn ? reportLoomTestsEn[1] : '?'})`,
);

const readmeCountsEn = readmeEn.match(/(\d+) language tests \+ (\d+) module tests \+ (\d+) CLI tests \+ (\d+) golden example outputs \+ (\d+) embedded playground examples/);
const reportCountsEn = reportEn.match(/(\d+) core tests \+ (\d+) module tests \+ (\d+) CLI tests \+ (\d+) golden examples \+ (\d+) playground examples/);
expect(
  readmeCountsEn !== null && reportCountsEn !== null &&
    readmeCountsEn.slice(1).every((value, index) => value === reportCountsEn[index + 1]),
  `README.en.md and REPORT.en.md agree on the headline counts (README.en: ${readmeCountsEn ? readmeCountsEn.slice(1).join('/') : '?'}, REPORT.en: ${reportCountsEn ? reportCountsEn.slice(1).join('/') : '?'})`,
);


// The English reference and internals must mention every builtin / opcode, and
// the English cookbook blocks must compile and run like the Chinese ones.
const languageEn = read('docs/language.en.md');
const missingBuiltinsEn = builtinNames.filter((name) => !languageEn.includes('`' + name));
expect(
  missingBuiltinsEn.length === 0,
  `every builtin is mentioned in docs/language.en.md${missingBuiltinsEn.length ? ` (missing: ${missingBuiltinsEn.join(', ')})` : ''}`,
);

const internalsEn = read('docs/internals.en.md');
const missingOpcodesEn = opcodeEntries.filter((e) => !internalsEn.includes('`' + e.name)).map((e) => e.name);
expect(
  missingOpcodesEn.length === 0,
  `every opcode is mentioned in docs/internals.en.md${missingOpcodesEn.length ? ` (missing: ${missingOpcodesEn.join(', ')})` : ''}`,
);

const cookbookEn = read('docs/cookbook.en.md');
const cookbookEnBlocks = [...cookbookEn.matchAll(/```loom\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
const cookbookEnFailures = [];
for (const [index, source] of cookbookEnBlocks.entries()) {
  const result = runCapture(source);
  if (result.error) cookbookEnFailures.push(`#${index + 1}: ${result.error.message}`);
}
expect(
  cookbookEnBlocks.length === cookbookBlocks.length && cookbookEnFailures.length === 0,
  `all ${cookbookEnBlocks.length} Loom blocks in docs/cookbook.en.md compile and run${cookbookEnFailures.length ? ` (${cookbookEnFailures.join('; ')})` : ''}`,
);


// The English changelog must mirror the Chinese one: same versions, same order.
const changelogZh = read('CHANGELOG.zh-CN.md');
const changelogZhVersions = [...changelogZh.matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((m) => m[1]);
expect(
  changelogZhVersions.join(',') === changelogVersions.join(','),
  `CHANGELOG.zh-CN.md has the same versions as CHANGELOG.md (${changelogZhVersions.length} vs ${changelogVersions.length})`,
);


// Every CHANGELOG version must also have a row in the English REPORT.
const missingRowsEn = changelogVersions.filter((version) => !reportEn.includes(`| ${version} |`));
expect(
  missingRowsEn.length === 0,
  `every CHANGELOG version has a REPORT.en.md version-table row${missingRowsEn.length ? ` (missing: ${missingRowsEn.join(', ')})` : ''}`,
);

// Every `| `name(...)` |` row of the standard-library tables must name a real
// builtin, so a renamed or removed builtin cannot leave a stale doc row behind.
for (const [label, text, heading, next] of [
  ['docs/language.md', language, '## 11. 标准库', '## 12.'],
  ['docs/language.en.md', languageEn, '## 11. Standard Library', '## 12.'],
]) {
  const from = text.indexOf(heading);
  const to = text.indexOf(next, from + 1);
  const section = from < 0 || to < 0 ? '' : text.slice(from, to);
  const documented = [...section.matchAll(/^\| `([a-zA-Z][a-zA-Z0-9]*)\s*\(/gm)].map((m) => m[1]);
  const unknown = [...new Set(documented.filter((name) => !builtinNames.includes(name)))];
  expect(
    documented.length > 50 && unknown.length === 0,
    `${label} standard-library rows name real builtins${unknown.length ? ` (unknown: ${unknown.join(', ')})` : ` (${documented.length} rows)`}`,
  );
}

// The self-test file count in README and REPORT must match tests/loom/.
const selfTestFiles = readdirSync(path.join(root, 'tests/loom')).filter((name) => name.endsWith('.loom')).length;
for (const [label, text] of [['README.md', readme], ['README.en.md', readmeEn], ['REPORT.md', report], ['REPORT.en.md', reportEn]]) {
  expect(
    text.includes(`${selfTestFiles} 个 Loom 自测文件`) || text.includes(`${selfTestFiles} 个用 Loom 自己写的自测文件`) ||
      text.includes(`${selfTestFiles} Loom self-test files`) || text.includes(`${selfTestFiles} self-test files`),
    `${label} states ${selfTestFiles} self-test files`,
  );
}

// The sample verification block in both REPORTs must show the current
// self-test file count and the playground total (both pages).
for (const [label, text] of [['REPORT.md', report], ['REPORT.en.md', reportEn]]) {
  expect(
    text.includes(`Loom self-tests: ${selfTestFiles} files passed, 0 failed`) &&
      text.includes(`Loom playground: ${playgroundOptions * 2}/${playgroundOptions * 2} embedded examples`),
    `${label} verification block shows ${selfTestFiles} self-test files and ${playgroundOptions * 2} playground examples`,
  );
}

// ---------------------------------------------------------------- summary

console.log(`\nAudit: ${passed} checks passed, ${failures.length} failed`);
for (const failure of failures) console.log(`  FAIL ${failure}`);
if (failures.length > 0) process.exitCode = 1;
