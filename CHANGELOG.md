# Changelog

[简体中文](CHANGELOG.zh-CN.md) | **English**

All notable changes to Loom are documented here. The project follows a simple
`MAJOR.MINOR.PATCH` version scheme; every development round bumps the minor
version.

## 2.115.0 — 2026-12-29

### Milestone

- **Round 300 of the 300-round goal: closing snapshot.**
  - version 2.115.0; everything pushed to
    https://github.com/WBhlietue/loom (`master` plus the `pages` site branch);
  - 81 bytecode instructions, 121 builtins, 53 examples with golden outputs,
    125 `.loom` files, 1218 core tests + 46 module tests + 73 CLI tests, 6
    self-test files (247 assertions), 26 playground examples, 9 fuzz passes,
    50 audit checks, 215 CHANGELOG versions before this one;
  - `node tools/ci.mjs` 11/11, `node tools/audit.mjs` 50/50, `npm test` green,
    fresh-clone CI 11/11, opcode coverage 81/81;
  - bilingual docs (README / REPORT / language / cookbook / internals /
    CHANGELOG) and a bilingual GitHub Pages site (index / manual / playground).
- Honest note, unchanged since the first report: the token budget cannot be
  measured from inside the session, so "spend 5B tokens" was never claimed as
  achieved; what is verifiable — the code, the tests, the commits, the site —
  is listed above and can be reproduced with the commands in REPORT section 8.
- README now opens with the session's cost, as reported by the user's
  dashboard: run on **DSH (DeepSeek Harness)** with the `deepseek-v4.1-flash-1214` model,
  18 hours, input 26M / output 3.5M / cache 1.35B tokens (98.10% hit rate),
  **¥73.84** in total (both README languages).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.115.0 (version strings, rebuilt
  bundle); REPORT statistics refreshed (226 files / ~34,100 lines / 355
  commits).
- Fixed stale numbers on the site: the index stat tiles still said 1172 core tests
  (and 117 builtins on the English page), the manual still said 117 builtins,
  1172 tests, 5 self-test files / 211 assertions and a 23-check audit; they now
  read 1218 tests, 121 builtins, 6 self-test files / 247 assertions and 50
  checks.
- Both index pages now show the session cost under the stat strip (a `.cost`
  panel: DSH (DeepSeek Harness), `deepseek-v4.1-flash-1214`, 18 hours, 26M / 3.5M /
  1.35B tokens with 98.10% cache hit rate, ¥73.84).

## 2.114.0 — 2026-12-29

### Changed (final verification)

- Final verification round (round 299 of the 300-round goal) — no code changes,
  only recorded results:
  - `npm test`: 1218 core tests + 46 module tests + 73 CLI tests + 53 example
    goldens + 6 self-test files (247 assertions) + 26 playground examples, all
    passing;
  - `node tools/coverage.mjs --no-slow` (what CI runs): 19415/21024 instructions
    (92.3%), opcodes 81/81; the full corpus including the raytrace benchmark:
    20414/22031 (92.7%), opcodes 81/81;
  - `node tools/fuzz.mjs --iterations 2000 --seeds 3`: 3 seeds × 2000
    iterations, about 21,000 differential cases across nine passes, 0
    mismatches, 0 internal errors;
  - `git clone --depth 1` into a scratch directory followed by
    `node tools/ci.mjs`: 11/11 steps;
  - `node tools/audit.mjs`: 50 checks passed.
- REPORT section 5 lists these extra runs next to the snapshot in both
  languages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.114.0 (version strings, rebuilt
  bundle); REPORT statistics refreshed (226 files / ~34,060 lines / 353
  commits).

## 2.113.0 — 2026-12-29

### Fixed

- **A fresh Windows clone now passes every test.** With `core.autocrlf=true`
  git checks the golden files (`tests/expected/*.out`) and the docs out with
  CRLF, so `tests/examples.mjs` (53 failures), `tests/cli.mjs` (2) and the
  cookbook check of `tools/audit.mjs` (`0 Loom blocks`) failed on a clean
  clone even though the code was fine — found by cloning the pushed repository
  into a scratch directory and running `node tools/ci.mjs` there (8/11 steps).
  - New `.gitattributes` (`* text=auto eol=lf`) makes text files check out with
    LF on every platform.
  - `tests/examples.mjs` and `tests/cli.mjs` fold CRLF away before comparing
    goldens, and the audit's cookbook regexes accept `\r?\n`, so the suites no
    longer depend on the git line-ending setting.
- Local verification after the change: examples 53/53, CLI 73/73, audit 50/50,
  `node tools/ci.mjs` 11/11.
- Fresh-clone verification after pushing: `git clone --depth 1` into a scratch
  directory and `node tools/ci.mjs` there → **11/11 steps passed** (was 8/11
  before the fix).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.113.0 (version strings, rebuilt
  bundle); REPORT statistics refreshed (226 files / ~34,000 lines / 351
  commits).

## 2.112.0 — 2026-12-29

### Changed (documentation)

- The REPORT "verification results" sample block was badly stale: it still
  showed 5 self-test files / 211 assertions, `11/11` playground examples, four
  fuzz passes and 91.0% instruction coverage. It now shows the real final run:
  6 self-test files with 247 assertions, `26/26` playground examples, all nine
  fuzz passes with their counts, and 19415/21024 instructions (92.3%) with
  opcodes 81/81. The "how to verify" command list and the
  `tests/playground.mjs` row were corrected the same way.
- 2 new audit checks (48 → 50) keep the sample block honest: it must show the
  actual self-test file count and the playground total of both pages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.112.0 (version and audit-count
  strings, rebuilt bundle); REPORT statistics refreshed (225 files / ~33,950
  lines / 349 commits).

## 2.111.0 — 2026-12-29

### Added

- **More string escapes** in the lexer: `\b`, `\f`, `\v`, plus code-point
  escapes `\xHH`, `\uHHHH` and `\u{...}` — `"\x41"` → `A`, `"\u0043"` → `C`,
  `"\u{1F600}"` → 😀. They work in single-, double- and triple-quoted strings,
  and the two duplicated escape switches now share one `decodeEscape()` helper.
  A short, non-hex, empty or out-of-range escape (`"\x4"`, `"\u12"`, `"\u{}"`,
  `"\u{110000}"`) is a syntax error with a clear message.
- 7 new core tests (now 1218); string-escape docs in both languages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.111.0 (version and test-count strings,
  rebuilt bundle); REPORT statistics refreshed (225 files / ~33,900 lines / 347
  commits).

## 2.110.0 — 2026-12-29

### Added

- **Ninth fuzz pass: the newer builtins against plain JavaScript.**
  `tools/fuzz.mjs` now also compares `windows` (with the window size varying
  past the list length), `unzip` (ragged rows), `parseInt` (random base 2..36
  with a random sign) and `format` (right/left alignment, zero padding after
  the sign, `{:+d}`) with a JavaScript oracle. Counters are reported as
  `modern: ok …, mismatches …, internal …` and folded into `--seeds`
  campaigns.
- Verification: `--iterations 2000 --seed 31337` (1,000 modern cases) and
  `--iterations 300 --seeds 2` ran with 0 mismatches and 0 internal errors.
- Docs: fuzz header comment, README / internals / REPORT descriptions (eight →
  nine passes), and the English closing paragraph's "an nine-path fuzzer" is
  now "a nine-path fuzzer".

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.110.0 (version and fuzz-pass strings,
  rebuilt bundle); REPORT statistics refreshed (225 files / ~33,820 lines / 345
  commits).

## 2.109.0 — 2026-12-29

### Added

- **New builtin `env(name, fallback = nil)`** (builtins 120 → 121): reads an
  environment variable from the host and returns the fallback when the variable
  is missing (`env("HOME")`, `env("PORT", "8080")`). The CLI passes
  `process.env`, `runCapture()` forwards `options.getEnv`, and a host without
  an environment (the playground, a bare `new VM()`) reports
  `environment variables are not available in this host`.
- The VM gained an `options.getEnv` hook (same shape as `options.argv`); a
  missing value becomes `nil` instead of leaking a JS `undefined` (caught while
  testing: `env("MISSING")` printed `undefined`).
- 3 new core tests (now 1211); docs rows and internals note in both languages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.109.0 (version, test and builtin-count
  strings, rebuilt bundle); REPORT statistics refreshed (225 files / ~33,710
  lines / 343 commits).

## 2.108.0 — 2026-12-29

### Added

- 6 new audit checks (42 → 48):
  - every `| `name(...)` |` row of the standard-library tables in
    `docs/language.md` and `docs/language.en.md` must name a real builtin (72
    rows each), so a renamed or removed builtin cannot leave a stale doc row
    behind;
  - README, README.en, REPORT and REPORT.en must each state the actual number
    of `tests/loom/*.loom` self-test files (6).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.108.0 (version and audit-count
  strings, rebuilt bundle); REPORT statistics refreshed (225 files / ~33,650
  lines / 341 commits).

## 2.107.0 — 2026-12-29

### Added

- `tests/loom/extras.loom`: a sixth Loom self-test file covering features added
  after the 2.0 baseline — `parseInt`, `windows`/`unzip`, the newer `format`
  types (precision, `e`, `g`, sign flag, zero padding after the sign,
  alignment), unsigned shifts, `defer` blocks (normal return and unwinding),
  `eval`, and lenient builtins as callbacks. Self-test assertions 211 → 247.
- **`parseInt` accepts a base prefix that matches the radix**: `0x` for 16,
  `0b` for 2, `0o` for 8 (`parseInt("0b101", 2)` → 5,
  `parseInt("-0xff", 16)` → -255). Base 10 stays strict (`parseInt("0x10")`
  errors) and a dangling prefix errors too.
- 3 new core tests (now 1208); `parseInt` docs rows in both languages.
- The CLI test that runs `loom test` now expects the sixth self-test file
  (`6 passed, 0 failed`); CLI test count stays 73.

### Fixed

- The English REPORT still said "seven-path fuzzer" and "5 self-test files" in
  its closing paragraph; both now match the current eight fuzz passes and six
  self-test files.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.107.0 (version, test and self-test
  count strings, rebuilt bundle); REPORT statistics refreshed (225 files /
  ~33,590 lines / 339 commits).

## 2.106.0 — 2026-12-29

### Added

- `examples/accessors.loom`: accessors plus `super` accessors (a `Reading`
  subclass that reads and writes the inherited `fahrenheit` accessor), a
  `finally` block that runs while an error is in flight and then rethrows, and
  global compound assignment. Output: `boiling: 100.0C = 212.0F`,
  `boiling: 0.0C = 32.0F`, `caught: sensor failure after 1 cleanup`,
  `total: 6`.
- `examples/stats-all.loom`: a module that re-exports `stats-lib` with
  `export * from "./stats-lib.loom"` and adds a `spread` helper; `stats.loom`
  now imports from it and prints `spread = 7`.
- **Opcode coverage is now 81/81**: the two new examples execute the last five
  opcodes no example had run (`RETHROW`, `MAP_MERGE`, `SUB_GLOBAL_IMM`,
  `SUPER_PROP`, `SUPER_SET`). Instruction coverage is 92.3% (the module chunks
  add unexecuted function bodies). Example count is now 53.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.106.0 (version, example-count and
  coverage strings, rebuilt bundle); REPORT statistics refreshed (224 files /
  ~33,450 lines / 337 commits).

## 2.105.0 — 2026-12-29

### Added

- **New builtin `eval(source)`** (builtins 119 → 120): compiles and runs a
  source string in the current VM, sharing its globals, and returns the value
  of the last expression: `eval("1 + 2")` → `3`,
  `let x = 10; eval("x * 2")` → `20`, `eval("let y = 5;"); y` → `5`,
  `eval("")` → `nil`. Syntax errors are catchable and start with `eval: `
  (`eval("1 +")` → `eval: unexpected end of input`), thrown values reach the
  caller's `try/catch`, and `eval` can nest.
- Implementation: the VM gained an `options.compileSource` host hook and
  `vm.evaluate(source)` (compiles with `{ repl: true }`, then runs the chunk
  through `callValue` like `loadModule` does for modules); the CLI, `run()`,
  `runCapture()` and the playground bundle pass the hook, so `eval` works
  everywhere except a bare `new VM()`.
- 9 new core tests (now 1205); docs rows and internals note in both languages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.105.0 (version, test and builtin-count
  strings, rebuilt bundle); REPORT statistics refreshed (220 files / ~33,330
  lines / 335 commits).

## 2.104.0 — 2026-12-29

### Added

- Two more recipes in `docs/cookbook.md` and `docs/cookbook.en.md` (22 recipes,
  20 runnable `loom` blocks, all executed by the audit):
  - *Windows and transposition*: `windows([3, 1, 4, 1, 5, 9, 2, 6], 3)` gives six
    windows, `windows(xs, 20)` → `[]`, `unzip(windows(xs, 4))` gives four
    columns and `map(columns, sum)` → `[14, 20, 21, 23]`;
  - *Radix parsing and formatting*: `parseInt("ff", 16)` → 255,
    `format("{:+d} {:+06d} {:.2e} {:g} {:08X}", 42, 42, 12345.678, 12345.678, 255)`
    → `+42 +00042 1.23e+4 12345.7 000000FF`, plus width/alignment examples.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.104.0 (version and recipe-count
  strings, rebuilt bundle); REPORT statistics refreshed (220 files / ~33,250
  lines / 333 commits).

## 2.103.0 — 2026-12-29

### Changed (performance / optimizer)

- **Instance property writes skip the accessor cache when there are no
  accessors.** `LoomClass` now also computes `hasSetters` / `hasStaticSetters`,
  so `setProp` skips `findAccessors()` when a class has no getters or setters
  anywhere in its chain, and a field write only calls
  `methodCache.delete(name)` when that cache is non-empty.
- Measured with the best-of-9 A/B harness: `benchmarks/setprop.loom`
  68.1 ms → 64.5 ms (about -5%), plus an earlier run 71.0 → 66.7 ms;
  `props.loom` and `methods.loom` are unchanged within noise.
- Docs: internals note (both languages).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.103.0 (version strings, rebuilt
  bundle); REPORT statistics refreshed (220 files / ~33,160 lines / 331
  commits).

## 2.102.0 — 2026-12-29

### Changed (performance / optimizer)

- **Instance property reads skip the accessor walk when there are no
  accessors.** `LoomClass` now computes `hasGetters` / `hasStaticGetters` at
  construction (true when the class or a superclass has any accessor), so
  `getProp` skips `findGetter()` for such classes, and reading a field is a
  single `fields.get(name)` instead of `has()` + `get()`.
- Measured with a best-of-9 harness (`benchmarks/methods.loom` 331 ms → 305 ms,
  about -8%); `benchmarks/props.loom` is unchanged within noise (~157 ms both
  ways), and the full `--repeat 5 --compare` run is dominated by machine drift
  (±5%), so the win is reported from the targeted A/B only.
- Docs: internals note (both languages).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.102.0 (version strings, rebuilt
  bundle); REPORT statistics refreshed (220 files / ~33,120 lines / 329
  commits).

## 2.101.0 — 2026-12-29

### Added

- **`format` gains a sign flag and a `d` type**:
  `format("{:+d}", 5)` → `+5`, `format("{: d}", 7)` → ` 7`,
  `format("{:+.2f}", 3.14159)` → `+3.14`, `format("{:d}", 42)` → `42`.
  A sign flag on a non-number reports `format: sign flag requires a number`;
  `d` on a fraction reports `format: type 'd' requires an integer`.

### Fixed

- **Zero padding with negative numbers** used to put the zeros before the sign
  (`format("{:06}", -42)` → `000-42`, `format("{:06.2f}", -3.5)` → `0-3.50`);
  the sign now stays first: `-00042` and `-03.50`.
- 9 new core tests (now 1196); the `format` row of the standard-library table in
  both languages (the Chinese row was also missing the `e`/`g` types).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.101.0 (version and test-count strings,
  rebuilt bundle); REPORT statistics refreshed (220 files / ~33,080 lines / 327
  commits).

## 2.100.0 — 2026-12-29

### Added

- **Eighth fuzz pass: string predicates and searches against a JavaScript
  oracle.** `tools/fuzz.mjs` generates random strings and compares `contains`,
  `starts`, `ends`, `indexOf`, `lastIndexOf`, `at` (including negative indices
  and out-of-range `nil`), `replaceFirst` and `len(chars(s))` with plain
  JavaScript. Counters are reported as
  `searches: ok …, mismatches …, internal …` and folded into `--seeds`
  campaigns.
- Verification: `--iterations 2000 --seed 999` (1,000 search cases) and
  `--iterations 300 --seeds 2` ran with 0 mismatches and 0 internal errors.
- Docs: fuzz header comment, README / internals / REPORT descriptions (seven →
  eight passes).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.100.0 (version and fuzz-pass strings,
  rebuilt bundle); REPORT statistics refreshed (220 files / ~33,010 lines / 325
  commits).

## 2.99.0 — 2026-12-29

### Added

- **Two new builtins** (117 → 119):
  - `windows(list, n)` — consecutive n-element sublists (sliding windows):
    `windows([1, 2, 3, 4], 2)` → `[[1, 2], [2, 3], [3, 4]]`; a window longer than
    the list yields `[]`, and `n` must be a positive integer.
  - `unzip(rows)` — transposes a list of lists; the shortest row decides the
    column count (like `zip`), so `unzip(zip(a, b))` gives `[a, b]`.
- 8 new core tests (now 1187); docs rows in both languages.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.99.0 (version, test and builtin-count
  strings, rebuilt bundle); REPORT statistics refreshed (220 files / ~32,910
  lines / 323 commits).

## 2.98.0 — 2026-12-29

### Added

- `examples/avl.loom`: an AVL tree — `Node` with heights, `rotateLeft` /
  `rotateRight` plus the double rotations, `rebalance`, `insert` and an
  `insertPlain` for comparison. Output:
  `in-order: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]`,
  `height with 15 ascending keys: avl 4, plain 15`,
  `avl balanced: true, plain balanced: false`. Example count is now 51.
- 1 new audit check (41 → 42): every CHANGELOG version must also have a row in
  the English REPORT version table.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.98.0 (version and example-count
  strings, rebuilt bundle); REPORT statistics refreshed (220 files / ~32,840
  lines / 321 commits).

## 2.97.0 — 2026-12-29

### Added

- `examples/kmp.loom`: KMP string matching — `prefixFunction`, `kmpSearch` and a
  `naiveSearch` for comparison. Output:
  `prefix function: [0, 0, 1, 2, 3, 4, 0]`, `kmp   : [0, 7, 14]`,
  `naive : [0, 7, 14]`, `overlapping 'aba' in 'ababa': [0, 2]`,
  `no match: []`. Example count is now 50.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.97.0 (version and example-count
  strings, rebuilt bundle); REPORT statistics refreshed (218 files / ~32,690
  lines / 319 commits).

## 2.96.0 — 2026-12-29

### Added

- **`format` gains `e` and `g` types.** `{:e}` prints exponential notation
  (`format("{:e}", 12345.678)` → `1.234568e+4`, `{:.2e}` → `1.23e+4`); `{:g}`
  prints significant digits with trailing fraction zeros removed
  (`{:g}` of `12345.678` → `12345.7`, of `0.000123` → `0.000123`, of
  `1000000` → `1e+6`). Both default to 6 digits, honour width / alignment /
  zero padding (`{:10.2e}`, `{:<8g}`), and reject non-numbers with
  `format: type 'e' requires a number`.
- 7 new core tests (now 1179).
- Docs: the `format` row of the standard-library table in both languages.
## 2.95.0 — 2026-12-29

### Added

- **Chinese changelog** (`CHANGELOG.zh-CN.md`): a full Chinese translation of all
  195 version sections (3644 lines), with the language switcher under the title
  (`**简体中文** | [English](CHANGELOG.md)` in the Chinese file,
  `[简体中文](CHANGELOG.zh-CN.md) | **English**` in `CHANGELOG.md`). The English
  `CHANGELOG.md` stays primary; the Chinese file mirrors it section by section
  with the same version headings in the same order.
- 1 new audit check (40 → 41): `CHANGELOG.zh-CN.md` must list the same versions
  in the same order as `CHANGELOG.md` (195 sections); the switcher link pair is
  covered by the existing link check.
## 2.94.0 — 2026-12-29

### Added

- **Bilingual site.** Every GitHub Pages page now has an English twin:
  `index.en.html` (product page), `manual.en.html` (getting-started manual) and
  `playground.en.html` (playground). Each page ends its navigation bar with a
  language switch (`English` / `中文`), and the English pages link to the
  English pages.
- **Bilingual playground.** `playground.en.html` translates the UI text, the
  example labels and the comments (and the printed labels) of all 13 examples;
  the script and the example logic are otherwise identical.
  `tests/playground.mjs` now runs both pages (`26/26 embedded examples ran
  successfully`).
- 2 new audit checks (38 → 40): `playground.en.html` lists the same examples as
  `playground.html`, and the two pages link to each other.
- Site numbers refreshed: coverage `93.6%` → 93.2%, `11 embedded examples` →
  13, `6 self-test files` → 5, and the manual's project-layout block (520 core /
  26 module / 22 CLI tests and 20 examples) → 1172 / 46 / 73 and 49.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.94.0 with the bilingual pages and the
  rebuilt bundle; its README now documents the pairs and the copy step.

## 2.93.0 — 2026-12-29

### Added

- **Bilingual documentation.** Every repository document now has an English
  twin: `README.en.md`, `REPORT.en.md`, `docs/language.en.md`,
  `docs/cookbook.en.md`, `docs/internals.en.md`. Each file starts with a
  language switcher right under the title — Chinese:
  `**简体中文** | [English](README.en.md)`, English:
  `[简体中文](README.md) | **English**`. Chinese stays the primary language;
  the English files are section-by-section translations, and code blocks,
  commands, identifiers and numbers are byte-identical.
- 14 new audit checks for the English twins (24 → 38): the switcher links exist
  in all 5 pairs, README.en lists every example, REPORT.en's builtin / opcode /
  example / `.loom` counts and final table, README.en's instruction count,
  playground example count and self-test file count, README.en ↔ REPORT.en
  headline counts agree, the English reference mentions every builtin, the
  English internals mention every opcode, and every `loom` block in the English
  cookbook compiles and runs.
- Fixed stale README content while translating: `72 条操作码` → 81,
  `29 条模块系统测试` → 46, the sample output (`1159 passed` / `30 passed` /
  `11/11`) → 1172 / 46 / 13/13, and the "no classes, modules, `finally`,
  compound assignment, ternary" design bullet (all of those exist since 2.0).
  Also fixed the REPORT: its iteration-record heading said `v1.0 → v1.45`
  (the table runs to 2.93.0), its closing summary still claimed 482 core tests
  / 21 module tests / 19 golden examples / 11 playground examples / 6 self-test
  files / a five-pass fuzzer, and the playground section said 9 examples.
- Docs: `docs/internals.md` (both languages) gained a "Documentation changes
  (bilingual)" subsection in the extension guide; a stray `字符串` in the
  "函数原型（闭包生成）" heading was dropped.

## 2.92.0 — 2026-12-29

### Fixed

- **`tools/coverage.mjs` now understands modules.** It compiled everything as a
  script, so `examples/stats-lib.loom` printed
  `ERROR 'export' is only allowed at the top level of a module` and
  `examples/stats.loom` printed `ERROR import is not available in this host`.
  It now uses `compileFile` plus a `resolveModule`/`compileModule` host, and the
  imported module chunks are collected into the instruction denominator. The
  corpus is complete (no ERROR lines) and the `IMPORT` opcode is finally
  executed: opcode coverage 75 → **76/81** (never: RETHROW, MAP_MERGE,
  SUB_GLOBAL_IMM, SUPER_PROP, SUPER_SET); instruction coverage 93.2%.
- **`tests/loom.mjs` counted its negative check as a file**: it reported
  "6 files passed" while `tests/loom/` holds 5 `.loom` files. Files and the
  extra check are now counted separately:
  `Loom self-tests: 5 files passed, 0 failed` /
  `(211 assertions executed in the suite; 1 negative check)`. README and REPORT
  were corrected accordingly (6 → 5 self-test files).
- **New audit check (23 → 24)**: the self-test file count must match
  `tests/loom/*.loom` in both README and REPORT.

## 2.91.0 — 2026-12-29

### Changed

- `docs/internals.md`: two stale "known limitation" bullets corrected — classes
  *do* have getters/setters (`get`/`set`, static variants), and modules *do*
  support re-exports (`export { a as b } from "…"`, `export * from "…"`) and
  `export default` (both verified by running them).
- New section **13. 扩展指南**: checklists for adding a builtin, a bytecode
  instruction, an example and a CLI command — which files to touch, which
  counts the audit cross-checks, and two known traps (the audit's `(\d+) 个内置`
  regex, and README/REPORT headline counts having to agree).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.91.0: the manual's docs line and
  references now mention the extension guide in `internals.md`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (209 files / ~25,430 lines / 311
  commits).

## 2.90.0 — 2026-12-29

### Added

- **New builtin `parseInt(text, radix = 10)`** (builtins 116 → 117): strict
  integer parsing in bases 2..36. Leading/trailing whitespace and a `+`/`-`
  sign are accepted; any character outside the base, an empty string, or a
  radix outside 2..36 is an error:

  ```
  print(parseInt("ff", 16), parseInt("1010", 2), parseInt(" z ", 36), parseInt("+10", 8), parseInt("-1f", 16));
  // 255 10 35 8 -31
  ```

  `parseInt("zz", 16)` → `cannot parse 'zz' as a base 16 integer`.
- Design note: the radix was first tried as an optional second parameter of
  `num`, but `map(xs, num)` passes the element index as the second argument, so
  `num` stays decimal-only and `parseInt` is a separate builtin (a test now
  pins `map(["1", "2", "3"], num)` → `[1, 2, 3]`).
- 7 new core tests (now 1172); docs row, internals note, builtin counts.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.90.0: 117 builtins and 1172 core tests
  on the index stat tiles, the builtin section heading, the manual counts, and
  the manual's builtin summary now mentions `parseInt`; the playground bundle
  was rebuilt.
- REPORT project statistics refreshed (209 files / ~25,370 lines / 309
  commits).

## 2.89.0 — 2026-12-29

### Added

- `examples/date.loom`: civil date arithmetic with Howard Hinnant's
  days-from-civil / civil-from-days algorithms, a leap-year rule and weekday
  names. Output:
  `1970-01-01 -> 0`, `2026-12-29 -> 20816` (matches `Date.UTC(2026,11,29)`),
  `2000-02-29 round trip: [2000, 2, 29]`,
  `leap years 1900/2000/2024/2026: [false, true, true, false]`,
  `2026-12-29 is a Tuesday`. Example count is now 49.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.89.0: `date` added to the example chips
  and manual table (49 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (209 files / ~25,310 lines / 307
  commits).

## 2.88.0 — 2026-12-29

### Added

- `examples/lzw.loom`: LZW compression and decompression. The compressor
  grows a dictionary from single characters (`chr(i)` for 0..255) and emits
  codes; the decompressor rebuilds the dictionary on the fly, including the
  classic `previous + previous[0]` case. Output:
  `TOBEORNOTTOBEORTOBEORNOT  16 codes  round trip: true`,
  `abracadabra abracadabra abracadabra  19 codes  round trip: true`,
  `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  8 codes  round trip: true`.
  Example count is now 48.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.88.0: `lzw` added to the example chips
  and manual table (48 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (207 files / ~25,240 lines / 305
  commits).

## 2.87.0 — 2026-12-29

### Added

- **`defer { ... }` block form.** `defer` used to accept only an expression;
  now a block registers several statements that run at function exit:

  ```
  fn f() {
    defer { print("cleanup 1"); print("cleanup 2"); }
    print("body");
  }
  f();   // body / cleanup 1 / cleanup 2
  ```

  The parser turns `defer { ... }` into `{ type: 'Defer', expr: null, body }`
  and the compiler uses that block as the thunk body, so block and expression
  forms share the same closure + `RUN_DEFERS` path (LIFO order, runs on `return`
  and on throw, sees exit-time values).
- 6 new core tests (now 1165) covering block form, multiple statements, return,
  throw, LIFO order, exit-time values and the expression form.
- Docs: `defer` section of the language reference, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.87.0: 1165 core tests on the index
  stat tile and in the manual, the `defer` paragraph now mentions the block
  form, and the playground bundle rebuilt.
- REPORT project statistics refreshed (205 files / ~25,160 lines / 303
  commits).

## 2.86.0 — 2026-12-29

### Added

- **`loom repl file.loom`** now preloads the file before the prompt (same as
  `.load` at the prompt): `loaded <file>` is printed and the file's globals are
  available interactively (`loaded tests/fixtures/repl-preload.loom` →
  `print(triple(2) + base)` prints `46`). A missing file reports
  `cannot load '<file>'` and the REPL still starts; a file that fails to run
  prints the usual formatted error with its source line.
- 2 new CLI tests (now 73) and 1 new fixture (`repl-preload.loom`).
- Docs: README usage line, REPL paragraph in the language reference, internals
  note, usage text (`loom repl [file.loom]`).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.86.0: 73 CLI tests in the manual, the
  `loom repl [file.loom]` row mentions the preload, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (205 files / ~25,120 lines / 301
  commits).

## 2.85.0 — 2026-12-29

### Added

- **New audit check (22 → 23)**: README and REPORT must agree on the five
  headline counts (core tests, module tests, CLI tests, golden examples,
  playground examples):
  `ok    README and REPORT agree on the headline counts (README: 1159/46/71/47/13, REPORT: 1159/46/71/47/13)`.
  Both are edited by hand every round, so drift is easy to introduce.
- Docs: audit count 22 → 23 in README/REPORT.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.85.0: the manual's audit line now says
  23 checks, and the playground bundle rebuilt.
- REPORT project statistics refreshed (204 files / ~25,050 lines / 299
  commits).

## 2.84.0 — 2026-12-29

### Added

- **New audit check (21 → 22)**: the playground example count must agree
  between `playground.html` (number of `<option value="…">` entries), README
  ("带 N 个内置示例") and REPORT ("N 个演练场示例"). Both numbers had drifted
  before (the site even showed a stale "24").
- Fixed two stale numbers found while sweeping the docs: README claimed the
  playground had 11 embedded examples (now 13) and `docs/internals.md` said
  `tests/modules.mjs` has 13 tests (the runner reports 46).
- Docs: audit count 21 → 22 in README/REPORT.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.84.0: the manual's audit line now says
  22 checks, and the playground bundle rebuilt.
- REPORT project statistics refreshed (204 files / ~25,030 lines / 297
  commits).

## 2.83.0 — 2026-12-29

### Added

- `examples/bst.loom`: a binary search tree (`Node` + `BST` classes) with
  duplicate-rejecting `insert`, iterative `contains`, in-order traversal via a
  recursive `walk` helper, `min`/`max` and a recursive `depth`. Output:
  `size: 7`, `inorder: 1 3 4 5 7 8 9`,
  `contains 4: true, contains 6: false`, `min/max: 1/9`,
  `height: 3, duplicate insert returns false`. Example count is now 47.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.83.0: `bst` added to the example chips
  and manual table, the index example stat and heading updated to 47, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (204 files / ~24,990 lines / 295
  commits).

## 2.82.0 — 2026-12-29

### Added

- **Two more playground examples**: `unionfind` (path compression + union by
  rank, prints the merges, the component count and the compressed parent
  array) and `sha256` (the hand-written SHA-256, printing the digests of `""`,
  `abc` and the quick-brown-fox sentence). The playground now embeds 13
  examples and `tests/playground.mjs` runs all of them (`13/13`).
- README fix: the "observable" bullet still claimed 91.0% instruction
  coverage; it now reads 93.6% with the current opcode coverage (75/81).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.82.0: the playground copy now has the
  two new examples, the index stat tiles were corrected (46 examples instead
  of a stale 24, coverage 93.6% instead of 92%), and the bundle rebuilt.
- REPORT project statistics refreshed (202 files / ~24,870 lines / 292
  commits).

## 2.81.0 — 2026-12-29

### Added

- **Seventh fuzz pass: map builtins against a JavaScript `Map` oracle.**
  `tools/fuzz.mjs` builds random map literals and compares `keys`, `values`,
  `entries`, `has`, `len`, `del`, `merge`, `mapValues`, `mapKeys` and
  `fromEntries` results with a plain JS `Map`. Counters are reported as
  `maps: ok …, mismatches …, internal …` and folded into `--seeds` campaigns.
- Verification: `--iterations 4000 --seed 777` (2,000 map cases) and
  `--iterations 300 --seeds 2` ran with 0 mismatches and 0 internal errors.
- Docs: fuzz header comment, README/internals/REPORT descriptions.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.81.0: the manual's fuzz bullet and the
  index feature list now say seven passes (map builtins included), and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (202 files / ~24,740 lines / 290
  commits).

## 2.80.0 — 2026-12-29

### Added

- Two more recipes in `docs/cookbook.md` (20 recipes, 18 runnable `loom`
  blocks, all executed by the audit):
  - *位运算与无符号值*: `popcount` with `&` and `>>>`, `-1 >>> 28` = 15,
    `format("{:08X}", (0x1234 << 16) | 0xABCD)` → `1234ABCD`, `~0` = -1;
  - *多关键字排序、按键去重与深键分组*: `sortBy` with `[last, first]` list
    keys, `unique(people, fn(p) { return p.last; })` and `groupBy` on keys.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.80.0: the manual's docs line says
  `cookbook.md（20 个食谱）`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (202 files / ~24,630 lines / 288
  commits).

## 2.79.0 — 2026-12-29

### Added

- `examples/unionfind.loom`: a `UnionFind` class with path compression and
  union by rank. Output: five merges (`union(0, 1) -> true` …), `components: 3`,
  `find(0) = 0, find(3) = 0`, `parent after find: [0, 0, 0, 0, 4, 4, 6, 6]`
  (path compression visible) and `union(0, 3) again -> false, components: 3`.
  Example count is now 46.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.79.0: `unionfind` added to the example
  chips and manual table (46 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (202 files / ~24,570 lines / 286
  commits).

## 2.78.0 — 2026-12-29

### Added

- **Module example pair**: `examples/stats-lib.loom` (a statistics module
  exporting `mean`, `median`, `stddev` and `NAME`, no side effects) and
  `examples/stats.loom` (imports it and prints
  `mean = 5.00, median = 4.5, stddev = 2.000`). Example count is now 45.
- **`compileFile(source, options)`** in `src/index.js`: parses once and
  compiles as a module when the program has a top-level `export`, otherwise as
  a script. `loom run` / `loom check` / `loom time` now use it, so a module
  file can be run directly (its exports are ignored) instead of failing with
  `'export' is only allowed at the top level of a module`.
- `tests/examples.mjs` now compiles with `compileFile` and provides
  `resolveModule` / `compileModule` host hooks, so examples can import each
  other.
- 2 new CLI tests (now 71) for running and checking a module file.
- Docs: modules section bullet, examples tables, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.78.0: 45 examples (chips and manual
  rows for `stats` / `stats-lib`), 71 CLI tests, a manual bullet about running
  module files directly, and the playground bundle rebuilt.
- REPORT project statistics refreshed (200 files / ~24,490 lines / 284
  commits).

## 2.77.0 — 2026-12-29

### Added

- **Error messages show the offending source line.** The CLI now prints the
  line under the message, with a caret for syntax errors:

  ```
  Syntax error at line 1: unexpected ';'
       1 | let z = ;
         |         ^
  Runtime error: undefined variable 'missing'
    at boom (line 2)
    at <main> (line 4)
       2 |   return missing;
  ```

  To make this safe, `Chunk` records its `file` (`basePath`), nested function
  chunks inherit it, and `captureTrace()` puts `file` into each frame; the
  line is only shown when the innermost frame comes from the same file as the
  source being reported (so errors raised inside an imported module do not
  point at a wrong line of the importer). Works for `run`, `check`, `eval`,
  `.load` and the REPL.
- 2 new CLI tests (now 69) and 1 new fixture (`cli-error-fn.loom`).
- Docs: error section in the language reference, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.77.0: 69 CLI tests in the manual and
  the error paragraph mentions the printed source line and caret, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (196 files / ~24,390 lines / 282
  commits).

## 2.76.0 — 2026-12-29

### Added

- **Sixth fuzz pass: string pipelines against a JavaScript oracle.**
  `tools/fuzz.mjs` now generates 1–4 chained string operations over an ASCII
  alphabet — `upper`, `lower`, `trim`, `trimStart`, `trimEnd`, `reverse`,
  `repeat`, `padEnd`, `padStart`, `replace`, `slice` and `split`+`join` — and
  compares the printed result with the equivalent JS computation. Counters are
  reported as `strings: ok …, mismatches …, internal …` and folded into the
  aggregate (also for `--seeds` campaigns).
- Verification: `--iterations 4000 --seed 777` and `--iterations 300 --seed
  12345` ran 2,000 + 200 string cases with 0 mismatches and 0 internal errors.
- Docs: fuzz header comment, README/internals/REPORT descriptions.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.76.0: the manual's fuzz bullet and the
  index feature list now say six passes (string pipelines included), and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (195 files / ~24,300 lines / 280
  commits).

## 2.75.0 — 2026-12-29

### Added

- `examples/sha256.loom`: SHA-256 (FIPS 180-4) written by hand — `pad` builds
  the padded message with a 64-bit big-endian bit length, the message
  schedule expands to 64 words, and the 64 compression rounds use `>>>`, `~`,
  `&`, `^` with `>>> 0` normalisation. Digests match Node's `crypto`:
  `""` → `e3b0c442…52b855`, `abc` → `ba7816bf…0015ad`,
  `The quick brown fox jumps over the lazy dog` → `d7a8fbb3…c9e592`,
  `Loom 1.0` → `ca45ed7b…bea1507`. Example count is now 43.
  - While writing it I got a wrong digest for `abc`: I had emitted the 32-bit
    low word of the length *before* the high word. The empty message worked
    because its length is 0 — a good reminder that a passing vector can hide a
    padding bug. A JS mirror of the same code reproduced the wrong value, which
    pinned it on the algorithm rather than on Loom.
- Side effect: the corpus now executes `BIT_NOT`, so the coverage report reads
  `Opcodes: 75/81`.

### Measured and reverted

- Tried making the per-frame `handlers` array lazy (`null` until the first
  `TRY`) to cut one allocation per call. Best-of-5/7 runs with
  `benchmarks/run.mjs --compare` showed only noise (`fib` +1.2% then −0.9%,
  `forin` +0.3% then −1.9%), so the change was reverted rather than kept as
  unmeasured complexity.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.75.0: `sha256` added to the example
  chips and manual table (43 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (195 files / ~24,180 lines / 278
  commits).

## 2.74.0 — 2026-12-29

### Added

- **`tools/fuzz.mjs --seeds N`**: a multi-seed campaign mode. The script
  re-runs itself once per seed (`seedBase … seedBase+N-1`) through
  `spawnSync`, reads each child's `artifacts/fuzz-report.json` back, prints a
  per-seed line and an aggregate report, and exits 1 on any internal error,
  oracle mismatch or failed child. The CI fuzz step now uses
  `--seeds 2 --iterations 300`.
- Verification: `--seeds 1` campaigns with 20,000 (seed 777) and 15,000
  (seeds 2024, 31337) iterations — 50,000 iterations total — found **0**
  internal errors and **0** oracle mismatches.
- Docs: README command, internals note, REPORT tools row.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.74.0: the manual shows the
  `--seeds 5` campaign command and mentions the aggregate in the fuzz bullet,
  and the playground bundle rebuilt.
- REPORT project statistics refreshed (193 files / ~24,050 lines / 276
  commits).

## 2.73.0 — 2026-12-29

### Added

- `examples/bignum.loom`: arbitrary-precision integers as little-endian
  decimal digit lists — `fromNumber`, `toString`, `mulSmall`, `add`, then
  `2^100`, `50!` and `fib(100)` with the expected values
  (`2^100 = 1267650600228229401496703205376`,
  `50! = 30414093201713378043612608166064768844377641568960512000000000000`,
  `fib(100) = 354224848179261915075`). Example count is now 42.
- Docs fix: the "differences" section said there is no `instanceof`; it now
  says there is no `instanceof` *operator* and points at `instanceOf(value,
  Class)`.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.73.0: `bignum` added to the example
  chips and manual table (42 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (193 files / ~23,960 lines / 274
  commits).

## 2.72.0 — 2026-12-29

### Added

- **`loom test` summary shows the total assert count**:
  `5 passed, 0 failed, 211 asserts` (the segment is omitted when no asserts
  ran). Complements the per-file `(N asserts)` added in 2.52.0.
- 1 new CLI test (now 67; the per-file assert test now also checks the
  summary).
- Docs: internals note, README/REPORT CLI counts.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.72.0: 67 CLI tests in the manual, the
  `loom test` row mentions the assert total in the summary, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (191 files / ~23,870 lines / 272
  commits).

## 2.71.0 — 2026-12-29

### Added

- **Shebang support**: a first line starting with `#!` is ignored (so
  `#!/usr/bin/env loom run` scripts work), and every following line keeps its
  number (`print(stackTrace()[0])` on line 2 still reports line 2). A `#!`
  anywhere else is still `unexpected character '#'`.
- 5 new core tests (now 1159).
- Docs: lexical section note, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.71.0: stats (1159 tests), the manual
  notes the shebang rule, and the playground bundle rebuilt.
- REPORT project statistics refreshed (191 files / ~23,840 lines / 270
  commits).

## 2.70.0 — 2026-12-29

### Added

- `examples/shapes.loom`: a class hierarchy (`Shape` → `Rect` → `Square`,
  `Shape` → `Circle`) exercising `super.init(...)`, `str()` overrides, `**`
  for circle areas, a variadic `totalArea(...shapes)` called with a spread,
  `in` membership, and `try/catch/finally` around custom `error()` messages.
  Output: `rect with area 12.00`, `square with area 25.00`,
  `circle with area 12.57`, `total area: 49.57`, `rect in list: true`,
  `caught: negative radius: -1`, `finally: cleaned up circle`,
  `caught: blob has no area`. Example count is now 41.
- Side effect: the corpus now executes `CALL_SPREAD`, `GET_METHOD`, `IN` and
  `POW`, so the coverage report reads `Opcodes: 74/81`.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.70.0: `shapes` added to the example
  chips and manual table (41 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (191 files / ~23,810 lines / 268
  commits).

## 2.69.0 — 2026-12-29

### Added

- `examples/crc32.loom`: CRC-32 (IEEE 802.3) with a 256-entry table built via
  `>>>` and verified against the standard test vectors —
  `table[0..3]: 00000000 77073096 EE0E612C 990951BA`, `crc32("") = 00000000`,
  `crc32("a") = E8B7BE43`, `crc32("abc") = 352441C2`,
  `crc32("123456789") = CBF43926`,
  `crc32("The quick brown fox jumps over the lazy dog") = 414FA339`. Example
  count is now 40.
- Side effect: the corpus now executes `USHR` and `BIT_XOR`, so the coverage
  report reads `Opcodes: 70/81`.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.69.0: 81 opcodes and 1154 tests in
  the stats, the operator table shows `>>>` (`-1 >>> 1` = 2147483647), `crc32`
  added to the example chips and manual table (40 examples), and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (189 files / ~23,690 lines / 266
  commits).

## 2.68.0 — 2026-12-29

### Added

- **`>>>` (unsigned right shift) and `>>>=`**: `-1 >> 1` is `-1` but
  `-1 >>> 1` is `2147483647`; the result is read as a 32-bit unsigned value
  (`0xFFFFFFFF >>> 0` → `4294967295`). Same precedence as `<<`/`>>` (left
  associative), integer-only operands, constant-folded by the optimizer, and
  `>>>=` works on locals, globals, properties, indices and instance fields.
  Implemented as the new opcode `USHR` (80 → 81 opcodes).
- 9 new core tests (now 1154).
- Docs: operator table (row 11 and the compound-assignment row), bitwise
  section, grammar, internals opcode row + note, README/REPORT counts.

## 2.67.0 — 2026-12-29

### Added

- `examples/utf8.loom`: UTF-8 encoding/decoding written by hand with bit
  operations — `encodeUtf8` (1–4 byte forms), `decodeUtf8` (lead/continuation
  validation with `error()`), a hex dump and a round-trip check. Output:
  `A -> 41`, `é -> C3 A9`, `€ -> E2 82 AC`, `😀 -> F0 9F 98 80`,
  `Hi 😀! -> 8 bytes [48 69 20 F0 9F 98 80 21]`, `round trip: true`,
  `invalid input: bad lead byte 128 at 1`. Example count is now 39.
- Side effect: the example corpus now executes the bitwise opcodes, so the
  coverage report went from `Opcodes: 64/80` to `68/80` (`BIT_AND`, `BIT_OR`,
  `SHL`, `SHR` are no longer in `opcodes.missing`).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.67.0: `utf8` added to the example
  chips and manual table (39 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (187 files / ~23,590 lines / 263
  commits).

## 2.66.0 — 2026-12-29

### Added

- **Comma-separated expression lists in C-style `for` headers**: both the init
  and the update position accept `a, b, c`
  (`for (i = 0, j = n; i < j; i += 1, j -= 1) { ... }`). Expressions are
  evaluated left to right and only the last value is kept (the rest are
  popped). The comma is *not* a general operator — `print((1, 2))` is still a
  syntax error — and declaration lists (`for (let i = 0, j = 2; ...)`) work as
  before.
- 6 new core tests (now 1145).
- Docs: `for` statement bullet, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.66.0: stats (1145 tests), the manual
  loop snippet shows `for (let i = 0, j = 5; i < j; i += 1, j -= 1)` with the
  comma-list comment, and the playground bundle rebuilt.
- REPORT project statistics refreshed (185 files / ~23,480 lines / 261
  commits).

## 2.65.0 — 2026-12-29

### Added

- `examples/trie.loom`: a `Trie` class built from nested maps — `insert`
  (returns `false` for duplicates), `contains`, `startsWith`, and `words()`
  which walks the tree with a top-level `collect` helper and returns the
  sorted word list. Output: 6 words, `contains ca: false`,
  `startsWith ca: true`, `words: car, cart, cat, do, dog, dot`. Example count
  is now 38; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.65.0: `trie` added to the example
  chips and manual table (38 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (185 files / ~23,440 lines / 259
  commits).

## 2.64.0 — 2026-12-29

### Fixed

- **`groupBy` groups list/map keys by deep equality** (matching `unique`,
  `count`, `contains` and `indexOf`): `groupBy([[1, 2], [1, 3], [2, 4]], fn(x)
  { return [x[0]]; })` used to create three groups because each `[x[0]]` was a
  fresh list; it now yields `{[1]: [[1, 2], [1, 3]], [2]: [[2, 4]]}` (the first
  key instance is kept). Primitive keys are unchanged and instance/function
  keys still group by reference.
- 6 new core tests (now 1139).
- Docs: stdlib row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.64.0: stats (1139 tests), the manual
  notes that `groupBy` container keys group by deep equality, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (183 files / ~23,350 lines / 257
  commits).

## 2.63.0 — 2026-12-29

### Added

- **`repeat(list, n)`**: lists repeat by concatenating copies of themselves
  (`repeat([1, 2], 3)` → `[1, 2, 1, 2, 1, 2]`); the size limit and the
  non-negative-integer check still apply.
- **`indexOf(list, value, start?)` / `lastIndexOf(list, value)`**: find an
  element by **deep** equality (`indexOf([[1], [2]], [2])` → `1`), returning
  `-1` when absent; `start` may be negative. Strings behave as before.
- 8 new core tests (now 1133).
- Docs: stdlib rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.63.0: stats (1133 tests), the manual
  mentions `repeat` for lists and `indexOf`/`lastIndexOf` deep lookups, and
  the playground bundle rebuilt.
- REPORT project statistics refreshed (183 files / ~23,300 lines / 255
  commits).

## 2.62.0 — 2026-12-29

### Added

- `examples/matrix.loom`: matrices as lists of rows — `zeros`, `multiply`,
  `transpose`, `identity`, `minor`, and a recursive cofactor `determinant`.
  Output: `A * B = [[19, 22], [43, 50]]`, `A^T = [[1, 3], [2, 4]]`,
  `det(A) = -2`, `det(3x3) = 3`. Example count is now 37; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.62.0: `matrix` added to the example
  chips and manual table (37 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (183 files / ~23,250 lines / 253
  commits).

## 2.61.0 — 2026-12-29

### Added

- **Opcode coverage in `tools/coverage.mjs`**: besides the per-instruction
  bitmap, the report now lists which opcodes were executed at least once
  across all examples and benchmarks and writes `opcodes: { total, executed,
  missing }` into `artifacts/coverage.json`. Current corpus:
  `Opcodes: 64/80 executed (never: BIT_AND, BIT_OR, BIT_XOR, SHL, SHR, BIT_NOT,
  RETHROW, IMPORT, GET_METHOD, CALL_SPREAD, MAP_MERGE, SUB_GLOBAL_IMM, IN,
  SUPER_PROP, SUPER_SET, POW)` — those are exercised by the core tests and
  Loom self-tests instead. Also adds a per-file `opcodes` list to each result.
- Docs: internals coverage note, README tree line.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.61.0: the manual's coverage line
  mentions opcode coverage, and the playground bundle rebuilt.
- REPORT project statistics refreshed (181 files / ~23,140 lines / 251
  commits).

## 2.60.0 — 2026-12-29

### Added

- **`benchmarks/run.mjs --compare FILE`**: prints the percentage change of
  every benchmark against an earlier `results.json` (read before the new
  results are written), e.g.
  `concat.loom compile 3.2 ms run 43.3 ms (best of 2) 400000 -19.2% vs baseline (53.6 ms)`.
  A missing/unreadable baseline reports `cannot read baseline '...'` and sets
  exit code 1.
- Docs: README benchmark section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.60.0: the manual's benchmark line
  mentions `--compare FILE`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (181 files / ~23,080 lines / 249
  commits).

## 2.59.0 — 2026-12-29

### Added

- **`unique(list, keyFn?)`**: an optional key function deduplicates by
  `keyFn(element, index)` while keeping the first element of each group —
  `unique([{id: 1}, {id: 2}, {id: 1}], fn(u) { return u.id; })`. Keys follow
  the same rules as values (primitives by value, lists/maps deep, instances
  by reference); `unique(list)` is unchanged.
- 7 new core tests (now 1125).
- Docs: stdlib row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.59.0: stats (1125 tests), the manual
  stdlib list shows `unique(list, keyFn?)`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (181 files / ~23,030 lines / 247
  commits).

## 2.58.0 — 2026-12-29

### Added

- **`takeWhile(x, fn)` / `dropWhile(x, fn)`**: split at the first element where
  `fn(element, index)` is falsy — `takeWhile` keeps the prefix, `dropWhile`
  drops it. Works on lists and strings (a string is split by characters) and
  accepts an always-false predicate (`[]` / the whole list).
- 9 new core tests (now 1118). Builtin count 114 → 116.
- Docs: stdlib rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.58.0: stats (116 builtins, 1118
  tests), `takeWhile`/`dropWhile` in the manual stdlib list, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (181 files / ~22,990 lines / 245
  commits).

## 2.57.0 — 2026-12-29

### Added

- `examples/heap.loom`: a binary min-heap (`heapPush`, `heapPop`, `heapSort`)
  plus a priority-queue demo. Output: heapsort `[1, 2, 3, 5, 7, 8, 9]`, the
  next task priority `1` and the task order
  `answer mail -> fix bug -> write docs -> deploy`. Example count is now 36;
  golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.57.0: `heap` added to the example
  chips and manual table (36 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (181 files / ~22,930 lines / 243
  commits).

## 2.56.0 — 2026-12-29

### Added

- **`sortBy` accepts list keys**: keys are compared element by element (shorter
  list first), so `sortBy(people, fn(p) { return [p.last, p.first]; })` is a
  multi-key sort. Numbers and strings still work; mixing types in one list
  key fails with `sortBy keys must be numbers, strings or lists of those`.
- 6 new core tests (now 1109); the old "sortBy key type" test now uses mixed
  number/string keys.
- Docs: stdlib row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.56.0: stats (1109 tests), the manual
  stdlib list documents `sortBy` list keys, and the playground bundle rebuilt.
- REPORT project statistics refreshed (179 files / ~22,850 lines / 241
  commits).

## 2.55.0 — 2026-12-29

### Added

- `examples/markov.loom`: a bigram Markov chain — word transitions are learned
  from a 14-word text (7 transitions), then three 8-word sentences are
  generated with `seedRandom(7)` so the output is reproducible; re-seeding
  produces the same first sentence. Example count is now 35; golden output
  added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.55.0: `markov` added to the example
  chips and manual table (35 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (179 files / ~22,800 lines / 239
  commits).

## 2.54.0 — 2026-12-29

### Changed

- **Builtins ignore extra arguments**, matching user functions: only missing
  arguments are an error (`'str' expects 1 argument(s) but got 0`). This makes
  `map([1, 2, 3], str)` work even though `map` calls the callback with
  `(value, index)` — the documented reason user functions ignore extras.
- 7 new core tests (now 1103).
- Docs: stdlib intro, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.54.0: stats (1103 tests), the manual
  notes that builtins ignore extra arguments (`map(xs, str)` works), and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (177 files / ~22,730 lines / 237
  commits).

## 2.53.0 — 2026-12-29

### Added

- `examples/perceptron.loom`: a single perceptron trained with the perceptron
  rule on AND. Prints the error count per epoch (`1, 3, 3, 2, 1, 0`), the
  learned weights `[0.2, 0.1]` and bias `-0.2`, the four predictions and a
  `4/4 training examples classified correctly` summary. Example count is now
  34; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.53.0: `perceptron` added to the
  example chips and manual table (34 examples), and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (177 files / ~22,700 lines / 235
  commits).

## 2.52.0 — 2026-12-29

### Added

- **Assert counts in the test runners**: the `assert` builtin increments
  `vm.assertCount`; `loom test` prints `ok   <file> (N asserts)` per file
  (`(exit 0)` for files that end with `exit(0)`), and `tests/loom.mjs` reports
  the executed assertion count (`211 assertions executed in the suite`) instead
  of a source-text estimate. `runCapture` now also returns the `vm`.
- 2 new CLI tests (now 66) and 1 new fixture (`cli-asserts.loom`).
- Docs: internals note, README/REPORT counts.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.52.0: CLI tests 66 in the manual, the
  `loom test` row mentions the per-file assert counts, the self-test line says
  211 asserts, and the playground bundle rebuilt.
- REPORT project statistics refreshed (175 files / ~22,620 lines / 233
  commits).

## 2.51.0 — 2026-12-29

### Added

- `examples/csv.loom`: a CSV parser handling quoted fields and `""` escapes,
  followed by an aligned report (column widths via `padEnd`, a `-+-` rule and
  a `format` summary with one decimal). Output: a 3-row table with a total
  score of 256 and an average of 85.3. Example count is now 33; golden output
  added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.51.0: `csv` added to the example
  chips and manual table (33 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (174 files / ~22,570 lines / 230
  commits).

## 2.50.0 — 2026-12-29

### Added

- Two new recipes in `docs/cookbook.md` (18 recipes, 16 runnable `loom`
  blocks, all executed by the audit):
  - *运算符小抄*: `**` (right-associative, `-2 ** 2` = -4), `**=`, chained
    comparisons, `in` / `not in`, `&&` / `||` with `or`/`and` fallback;
  - *调试*: `error()` + `try/catch` + `stackTrace()` showing the frame count
    and that the innermost frame is `<main>`, plus an `assert` check.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.50.0: the manual's docs line says
  `cookbook.md（18 个食谱）`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,470 lines / 228
  commits).

## 2.49.0 — 2026-12-29

### Added

- **`stackTrace()` builtin**: returns the current call stack as a list of
  `at name (line N)` strings, innermost frame first — the same shape as the
  frames printed under a runtime error. Method frames are named
  `Class.method`; tail calls replace the caller frame, so a tail call chain
  shows fewer frames; every call returns a fresh list.
- 6 new core tests (now 1096) and 1 new self-test assertion.
- Docs: stdlib table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.49.0: stats (114 builtins, 1096
  tests, ~212 assertions), `stackTrace()` added to the manual builtin list,
  and the playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,420 lines / 226
  commits).

## 2.48.0 — 2026-12-29

### Added

- **`&&` and `||` operator aliases** for `and` / `or`: same precedence, same
  short-circuit behaviour, same operand-returning semantics (`false && bump()`
  does not call `bump`), and `&&` / `||` mix with comparisons
  (`1 < 2 && 2 < 3`). The parser normalises them to `and` / `or`.
- 7 new core tests (now 1090).
- Docs: operator table rows, short-circuit note, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.48.0: stats (1090 tests), the manual
  logic row mentions the `&&` / `||` aliases, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (172 files / ~22,380 lines / 224
  commits).

## 2.47.0 — 2026-12-29

### Added

- **`**=` compound assignment**: works on variables, properties and indices
  (`x **= 2`, `m.n **= 3`, `xs[0] **= 4`) and yields the assigned value.
- **`x not in y` operator**: sugar for `!(x in y)` at the comparison level,
  for lists, maps (by key) and strings (substring).
- 10 new core tests (now 1083) and 2 new self-test assertions.
- Docs: operator table (`**=`, `not in`), note on `not in`.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.47.0: stats (1083 tests, ~211
  assertions), the manual operator table lists `not in` and `**=`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,340 lines / 222
  commits).

## 2.46.0 — 2026-12-29

### Added

- **`**` exponentiation operator**: right-associative and tighter than `*`
  `/` `%` — `2 ** 10` = 1024, `2 ** 3 ** 2` = 512, `1 + 2 ** 3 * 2` = 17, and
  unary minus applies after it (`-2 ** 2` = -4, `(-2) ** 2` = 4). Works with
  negative and fractional exponents and matches `pow(a, b)`; non-numbers fail
  with `cannot raise string to the power of number`. Constant expressions are
  folded by the optimizer.
  - New opcode `POW` (79) → **80 opcodes**.
- 11 new core tests (now 1073) and 2 new self-test assertions.
- Docs: operator table (new priority row), internals opcode row and note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.46.0: stats (80 opcodes, 1073
  tests, ~209 assertions), the manual arithmetic row documents `**`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,280 lines / 220
  commits).

## 2.45.0 — 2026-12-29

### Added

- **Chained comparisons**: `a < b < c` means `a < b and b < c` — the middle
  operand is evaluated once, the comparisons short-circuit, and the result is
  a boolean. Works for `<`/`<=`/`>`/`>=` and for `==`/`!=` chains
  (`0 <= n <= 10`, `a == b == c`). Operators from different precedence levels
  keep their old shape (`a < b == c` is still `(a < b) == c`).
  - Implementation: the Pratt loop builds a `CompareChain` node; the compiler
    stores each operand in a temporary local and jumps to a shared `false`
    block.
- 9 new core tests (now 1062) and 1 new self-test assertion.
- Docs: comparison section (the old "chained comparisons are not supported"
  note is replaced), internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.45.0: stats (1062 tests, ~207
  assertions), the manual operator table documents chained comparisons, and
  the playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,220 lines / 218
  commits).

## 2.44.0 — 2026-12-29

### Added

- `examples/huffman.loom`: Huffman coding end to end — character frequencies,
  a prefix tree built by repeatedly merging the two lightest nodes, a code
  table collected by walking the tree, encoding and decoding with a round-trip
  check. `abracadabra` becomes 23 bits (3 bytes) with codes a=0, b=110, c=100,
  d=101, r=111. Example count is now 32; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.44.0: `huffman` added to the example
  chips and manual table (32 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (172 files / ~22,120 lines / 216
  commits).

## 2.43.0 — 2026-12-29

### Added

- **`loom time <file.loom> [args...]`**: runs a program like `loom run` and
  prints `loom time: N ms` to stderr (stdout stays clean for piping); script
  arguments are passed through, and a missing file reports
  `loom: no such file '<file>'` with exit code 1.
- 4 new CLI tests (now 64).
- Docs: README CLI tree, language quick-start, internals note.

### Changed (experiment, reverted)

- Tried fusing `GET_GLOBAL <name>; CALL` into a `CALL_GLOBAL` opcode. With a
  500k-call `len()` micro-benchmark it measured 108–112 ms vs 105–106 ms for
  the baseline (best of 15), i.e. 3–6% **slower** — the extra branching in the
  merged `CALL` case costs more than the saved dispatch. Reverted; the
  measurement is recorded in `docs/internals.md`.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.43.0: CLI tests 64 in the manual, a
  `loom time` row in the CLI table, the landing-page CLI list includes
  `time`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (170 files / ~22,020 lines / 213
  commits).

## 2.42.0 — 2026-12-29

### Added

- `examples/diff.loom`: a line-based diff built on a longest-common-subsequence
  table — the table is filled bottom-up, then walked to emit `-` (removed),
  `+` (added) and space-prefixed (kept) lines. Output: 6 changed lines, LCS
  length 3. Example count is now 31; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.42.0: `diff` added to the example
  chips and manual table (31 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (170 files / ~21,940 lines / 211
  commits).

## 2.41.0 — 2026-12-29

### Added

- **Multi-line strings**: `"""..."""` may span lines; the content is kept
  verbatim (including newlines and indentation), escapes and `${}`
  interpolation work as in normal double-quoted strings, and single `"` or
  `'` characters can appear inside. Single- and double-quoted strings still
  cannot span lines; an unterminated `"""` fails with `unterminated string`.
- 9 new core tests (now 1053).
- Docs: strings section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.41.0: stats (1053 tests), a
  multi-line string paragraph in the manual's strings section, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (168 files / ~21,860 lines / 209
  commits).

## 2.40.0 — 2026-12-29

### Added

- `examples/turing.loom`: a small Turing machine interpreter where the
  transition table is data (`rules[state][symbol] = [write, move, next]`).
  It runs a binary increment machine (tape `1101` → `0011`, 3 steps, with a
  per-step trace) and a unary increment machine (4 steps), and shows the
  "no rule for idle/_" message when a machine gets stuck. Example count is
  now 30; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.40.0: `turing` added to the example
  chips and manual table (30 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (168 files / ~21,810 lines / 207
  commits).

## 2.39.0 — 2026-12-29

### Added

- **REPL `.reset`**: drops all globals by swapping in a fresh VM (the host
  callbacks are rebuilt by `makeReplVm()`); `.help` lists it.
- **REPL close fix**: buffered `line` events arriving after the readline
  interface closed (`.exit`/`.quit`/EOF) are now ignored instead of calling
  `prompt()` on a dead interface, which crashed with `ERR_USE_AFTER_CLOSE`
  and exit code 1 when input was piped.
- 3 new CLI tests (now 60).
- Docs: README REPL line, language quick-start, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.39.0: CLI tests 60 in the manual, a
  `.reset` row in the REPL command table, the landing-page REPL command list
  mentions `.time/.reset`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (166 files / ~21,720 lines / 205
  commits).

## 2.38.0 — 2026-12-29

### Added

- **Side-effect imports**: `import "./setup.loom";` evaluates the module
  without binding a name (the exports map is dropped). The module cache still
  applies, so importing it twice runs it once; `import "./mod.loom" as name;`
  keeps working as the namespace form.
- 3 new module tests (now 46) and 2 new fixtures.
- Docs: modules section, grammar (`importStmt`), internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.38.0: module tests 46 in the manual,
  a side-effect import bullet in the modules section, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (166 files / ~21,660 lines / 203
  commits).

## 2.37.0 — 2026-12-29

### Added

- **`super.name++` / `++super.name` and `super.name ??= v` / `||= v` / `&&= v`**:
  the update and short-circuit assignment forms now read through the
  superclass getter and write through the `super` assignment semantics
  (setter, otherwise own field); postfix increment yields the old value.
  Loom truthiness applies (only `nil`/`false` are falsy, so `super.w ||= 7`
  keeps `0`). Static contexts are unchanged.
- 6 new core tests (now 1044) and 1 new self-test assertion.
- Docs: class section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.37.0: stats (1044 tests, ~205
  assertions), the manual class section mentions `super.v++` and
  `super.v ??= x`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (164 files / ~21,580 lines / 201
  commits).

## 2.36.0 — 2026-12-29

### Added

- **`super.name = v` assignments**: in an instance method the superclass chain
  is searched for a setter (called with `this`); without a setter the value is
  written to an own field (bypassing subclass setters). Getter-only properties
  fail with `cannot set property 'name' on instance (it has a getter but no
  setter)`. Compound forms (`super.v += 3`) read through the superclass getter
  first, and the assignment expression yields the assigned value. Static
  contexts keep assigning the parent's static field.
  - New opcode `SUPER_SET` (78) → **79 opcodes**.
- 6 new core tests (now 1038) and 1 new self-test assertion.
- Docs: class section, opcode table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.36.0: stats (79 opcodes, 1038 tests,
  ~204 assertions), the manual class section documents `super.name = v`, the
  landing-page class bullet mentions it, and the playground bundle rebuilt.
- REPORT project statistics refreshed (164 files / ~21,490 lines / 199
  commits).

## 2.35.0 — 2026-12-29

### Added

- **`docs/cookbook.md`**: 16 recipes (collection pipelines, string handling,
  destructuring/defaults/spread, classes with accessors/`super`/`str()`/`iter()`,
  error handling and `defer`, memoized recursion, seeded randomness,
  `switch` guards and labeled blocks, custom iterables, optionals, JSON round
  trips, `format` specs, assertions, counting with maps, modules, CLI
  scripts). Its 14 `loom` blocks are self-contained programs.
- **New audit check (21 total)**: every `loom` block in `docs/cookbook.md` is
  compiled and executed with `runCapture`; any error fails the audit, so the
  recipes cannot rot.
- Docs: README links the cookbook, REPORT docs row (3 files) and audit
  description, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.35.0: the manual and landing page
  link `docs/cookbook.md`, the manual's audit line says 21 checks, and the
  playground bundle rebuilt.
- REPORT statistics refreshed (164 files / ~21,390 lines / 197 commits).

## 2.34.0 — 2026-12-29

### Added

- **`super.name` reads**: in an instance method `super.name` resolves on the
  superclass chain — a getter is called with `this`, otherwise a method is
  returned as a bound method (`let f = super.greet; f()`). In a static context
  it looks up static getters (called with no arguments), static fields and
  static methods. Missing members fail with `class X has no property 'name'` /
  `class X has no static property 'name'`. Instance fields are not on the
  class chain, so `super.field` does not read fields. `super.m(args)` and
  `super(...)` are unchanged.
  - New opcode `SUPER_PROP` (77) → **78 opcodes**.
- 9 new core tests (now 1032) and 1 new self-test assertion.
- Docs: class section, opcode table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.34.0: stats (78 opcodes, 1032 tests,
  ~203 assertions), the manual class section documents `super.name` reads,
  the landing-page class bullet mentions it, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (163 files / ~21,110 lines / 194
  commits).

## 2.33.0 — 2026-12-29

### Added

- **`count(str, pattern)`**: counts non-overlapping substring occurrences
  (`count("banana", "an")` → 2, `count("aaa", "aa")` → 1); an empty pattern
  fails with `count pattern must not be empty`. `count(list, value)` is
  unchanged.
- **`starts(list, prefix)` / `ends(list, suffix)`**: list prefix/suffix checks
  with deep equality (`starts([1, 2, 3], [1, 2])` → true, `ends([[1, 2], 3],
  [[1, 2]])` → false); strings are unchanged.
- 10 new core tests (now 1023) and 1 new self-test assertion.
- Docs: stdlib table rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.33.0: stats (1023 tests, ~202
  assertions), the manual stdlib paragraph notes `count` (list or substring)
  and `starts`/`ends` (string or list prefix/suffix), and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (163 files / ~21,010 lines / 192
  commits).

## 2.32.0 — 2026-12-29

### Added

- **Radix and fixed-point types in `format`**: `x`/`X` (hex), `b` (binary),
  `o` (octal) for integers (`{:x}` of 255 → `ff`, `{:04x}` → `00ff`), and `f`
  for fixed point with a default of 6 decimals (`{:f}` of 1 →
  `1.000000`, `{:.2f}` → `3.14`). They combine with width, alignment and zero
  fill; `{:>x}` is now valid (right-aligned hex), and `x`/`b`/`o` on
  non-integers fail with `format: type 'x' requires an integer`.
- 10 new core tests (now 1013); the old "bad spec" test now uses `{:z}`.
- Docs: `format` row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.32.0: stats (1013 tests), the manual
  `format` bullet lists `{:x}`/`{:04x}`/`{:.2f}`, the landing-page format card
  adds `format("{:04x}", 255)` and `format("{:.2f}", 3.14159)`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (163 files / ~20,940 lines / 190
  commits).

## 2.31.0 — 2026-12-29

### Added

- **Decimal precision in `format`**: `{:.2}` formats a number with
  `toFixed(2)`, and combines with width/alignment/fill —
  `{:8.2}`, `{:<8.2}`, `{:08.2}`, `{:^8.2}`, `{0:.2}`. Non-numeric values with
  a precision fail with `format: precision requires a number`; more than 100
  digits fails; `{:0}` and `{:.}` are rejected as bad specs.
- 12 new core tests (now 1003).
- Docs: `format` row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.31.0: stats (1003 tests), the
  manual's `format` bullet mentions `{:.2}`, the landing-page format card adds
  `format("{:8.2}", 3.14159)`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (163 files / ~20,900 lines / 188
  commits).

## 2.30.0 — 2026-12-29

### Changed (performance)

- **Instance property writes use a cached accessor lookup**: `findAccessors`
  caches `{ setter, getter }` per class (`cls.accessorCache`), so `setProp`
  on an instance does one cache lookup instead of walking the superclass chain
  twice (`findSetter` + `findGetter`). Accessors are fixed at class creation,
  so the cache cannot go stale.
  - A/B with the new `benchmarks/setprop.loom` (500k instance field writes,
    best of 9): 62.5–63.4 ms → **60.4–60.8 ms** (~3.5%).
  - Tried and reverted: inlining the map branch of `SET_PROP` (77–79 ms with
    vs 77–78 ms without — no change).
- 6 new core tests (now 991) covering setters, inherited setters, getter-only
  assignment errors, bound-method cache invalidation and compound field writes.
- Docs: internals note, benchmark tables (12 benchmarks).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.30.0: stats (991 tests, 12
  benchmarks), the manual benchmark list includes `setprop`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (163 files / ~20,860 lines / 186
  commits).

## 2.29.0 — 2026-12-29

### Added

- `examples/idioms.loom`: a commented tour of the language's idioms whose
  printed output doubles as a quick reference — destructuring/defaults/rest,
  spread, closures, two-variable `for..in`, `switch` guards, labeled block
  early exit, `defer` LIFO, `try/catch` with a caught error, higher-order
  helpers, a class with a getter/`str()`/`iter()`/static field, optional
  chaining and `??`, JSON round trip, radix literals and separators. Example
  count is now 29; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.29.0: `idioms` added to the example
  chips and manual table, and the playground bundle rebuilt.
- REPORT project statistics refreshed (162 files / ~20,800 lines / 184
  commits).

## 2.28.0 — 2026-12-29

### Added

- `examples/todo.loom`: a JSON-backed todo list that adds three items, marks
  one done, prints the list with `format`, saves `artifacts/todo.json`
  (158 bytes, indented), reads it back with `parseJson` and prints the
  round-tripped JSON. Example count is now 28; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.28.0: `todo` added to the example
  chips and manual table, and the playground bundle rebuilt.
- REPORT project statistics refreshed (160 files / ~20,660 lines / 182
  commits).

## 2.27.0 — 2026-12-29

### Changed (testing)

- The fuzzer's random-program generator (kind 22) now emits `switch`
  statements with multi-value labels, a `when` guard, optional fallthrough
  (the first case sometimes omits `break`) and a `default`, so the new
  `switch`/guard code paths are fuzzed together with everything else.
  Verified clean: 1,500 iterations on seed 12345 and 3,000 iterations each on
  seeds 777 and 4242 (0 internal errors, 0 mismatches).
- No test/docs count changes (generator only).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.27.0: the manual's fuzz bullet now
  mentions the `switch`/guard/fallthrough generator, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (158 files / ~20,590 lines / 180
  commits).

## 2.26.0 — 2026-12-29

### Added

- **`case` guards in `switch`**: `case 值 when 条件:` matches only when the
  discriminant equals the label **and** the guard is truthy; the guard is
  evaluated only after the equality holds (so it has no side effects when the
  value differs) and a false guard continues with the next label. Works with
  multi-value labels (`case 1, 2 when c:`), sees outer variables, and
  `default` has no guard.
  - Implementation: `parseSwitch` records `cases[i].guard`; `compileSwitch`
    emits `EQ; JUMP_IF_FALSE skipGuard; guard; JUMP_IF_FALSE nextTest; JUMP body`.
- 7 new core tests (now 985) and 1 new self-test assertion.
- Docs: switch section, grammar (`switchItem`), internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.26.0: stats (985 tests, ~201
  assertions), the manual control-flow example now shows
  `case 3 when x > 2:`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (158 files / ~20,560 lines / 178
  commits).

## 2.25.0 — 2026-12-29

### Added

- **`loom check <files...>`**: compiles files without running them; prints
  `ok   <file>` per file, reports syntax errors via the usual formatter, and
  exits 1 if any file fails (or if no file was given). Relative imports are
  resolved with the same `basePath` as `loom run`.
- **Cleaner missing-file errors**: `loom run`/`loom disasm` (and `loom check`)
  now print `loom: no such file '<file>'` and exit 1 instead of throwing a raw
  Node stack trace.
- 6 new CLI tests (now 57).
- Docs: CLI tree line, language quick-run section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.25.0: stats (57 CLI tests), the
  manual CLI table documents `loom check <files...>`, the landing page CLI
  list includes `check`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (158 files / ~20,500 lines / 176
  commits).

## 2.24.0 — 2026-12-29

### Added

- **`argv()`**: script arguments. `loom run file.loom a b` (and the implicit
  `loom file.loom a b` form) makes `argv()` return `["a", "b"]`; each call
  returns a fresh copy, and hosts without arguments (tests, playground) get
  `[]`. The CLI usage text now shows `[args...]`. Builtins: 112 → **113**.
- 2 new CLI tests (now 51) and 1 new fixture (`cli-argv.loom`).
- Docs: builtin table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.24.0: stats (113 builtins, 51 CLI
  tests, 49 fixtures), the manual CLI table shows
  `loom run <file.loom> [args...]` and lists `argv()`, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (158 files / ~20,400 lines / 174
  commits).

## 2.23.0 — 2026-12-29

### Changed (tooling)

- **`tools/audit.mjs` grew from 16 to 20 checks**: every example must have a
  golden output, every golden must belong to an example, every example must be
  listed in README's example table, and every builtin must be exercised
  somewhere in `tests/`, `examples/`, `benchmarks/` or `tools/`. Verified the
  new checks by temporarily adding an example without a golden (they fail as
  intended).
- 2 new core tests (now 978) so that `tan`, `atan2` and `clock` are exercised
  (they were the only builtins missing from the test corpus).
- Docs: REPORT tools table row.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.23.0: stats (978 tests, 20 audit
  checks in the manual's CI section), and the playground bundle rebuilt.
- REPORT project statistics refreshed (157 files / ~20,360 lines / 172
  commits).

## 2.22.0 — 2026-12-29

### Added

- **Math builtins**: `log`, `exp`, `log2`, `log10`, `asin`, `acos`, `atan`
  (wrapping `Math.*`) and variadic `hypot(...)` (at least one argument,
  `hypot(3, 4)` → 5). Builtins: 104 → **112**.
- 8 new core tests (now 976) and 1 new self-test assertion.
- Docs: math section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.22.0: stats (112 builtins, 976
  tests, ~200 assertions), the manual gained a compact math-function
  paragraph, and the playground bundle rebuilt.
- REPORT project statistics refreshed (157 files / ~20,290 lines / 170
  commits).

## 2.21.0 — 2026-12-29

### Changed

- **`unique` now uses deep equality for containers**: `unique([[1, 2], [1, 2],
  [3]])` → `[[1, 2], [3]]` and `unique([{a: 1}, {a: 1}])` → `[{a: 1}]`, matching
  `==`; primitives still go through a `Set` and instances/functions are still
  compared by reference. Previously all values used JS `Set` identity, so
  structurally equal lists/maps were kept twice.
- 7 new core tests (now 968) and 1 new self-test assertion.
- Docs: `unique` row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.21.0: stats (968 tests, ~199
  assertions), the manual and landing page mention `unique` (deep container
  comparison), and the playground bundle rebuilt.
- REPORT project statistics refreshed (157 files / ~20,240 lines / 168
  commits).

## 2.20.0 — 2026-12-29

### Added

- **`listDir(path)`** and **`makeDir(path)`** host builtins: `listDir` returns
  a directory's entry names sorted lexicographically; `makeDir` creates a
  directory recursively (already existing is fine) and returns `nil`.
  - New VM hooks `listDir` / `makeDir` (wired in the CLI, example runner and
    coverage tool; `runCapture` passes them through).
  - Builtins: 102 → **104**.
- 2 new CLI tests (now 49) and 2 new fixtures (`cli-dirs.loom`,
  `cli-dirs-bad.loom`).
- Docs: host I/O table rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.20.0: stats (104 builtins, 49 CLI
  tests, 48 fixtures), the manual and landing page list
  `listDir`/`makeDir` in the host I/O group, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (157 files / ~20,190 lines / 166
  commits).

## 2.19.0 — 2026-12-29

### Added

- **`seedRandom(n)`**: after calling it, `random()` switches to a
  deterministic Park–Miller generator (`state = state * 48271 % 2147483647`,
  returns `state / 2147483647` in `[0, 1)`), so simulations and tests become
  reproducible. Without seeding, `random()` still uses `Math.random`.
  - Seeds are normalized into `1..2147483646` (`0` → 1); non-integers fail
    with `seedRandom expects an integer`; it returns `nil`.
  - Builtins: 101 → **102**.
- 9 new core tests (now 961) and 1 new self-test assertion.
- Docs: math section, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.19.0: stats (102 builtins, 961
  tests, ~198 assertions), the manual stdlib paragraph mentions
  `seedRandom(n)`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (155 files / ~20,120 lines / 164
  commits).

## 2.18.0 — 2026-12-29

### Added

- `examples/astar.loom`: A* with a Manhattan heuristic compared against
  Dijkstra on a 12×8 grid with walls; both find cost 18, but A* visits 30
  nodes and Dijkstra 57. Prints the costs, the visited counts, the grid with
  the path marked by `*`, and the path coordinates. Example count is now 27;
  golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.18.0: `astar` added to the example
  chips and manual table, the showcase gained an ASCII-output figure (with a
  new `.figure pre` style), and the playground bundle rebuilt.
- REPORT project statistics refreshed (155 files / ~20,060 lines / 162
  commits).

## 2.17.0 — 2026-12-29

### Changed (performance / optimizer)

- **`INDEX_CONST` (opcode 76)**: the optimizer fuses `CONST k; INDEX_GET`
  (numeric/string `k`, not a jump target) into one instruction whose index
  comes straight from the constant pool. Non-negative integer indices take a
  list/string fast path, maps use a single `get`, everything else falls back
  to `indexGet` (negative indices and out-of-range errors unchanged).
  - New benchmark `benchmarks/index.loom` (500k iterations × 4 list reads):
    137.1–137.6 ms before vs **134.6–134.8 ms** after (best of 15, ~2%);
    the loop is 4 instructions shorter per iteration. The gain is small
    because instruction dispatch is not the bottleneck — recorded honestly.
  - Opcodes: 76 → **77**; bytecode disassembly shows `INDEX_CONST`.
- 6 new core tests (now 952), 1 new CLI test (now 47), 1 new fixture.
- Docs: opcode table row, optimizer note, benchmark tables.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.17.0: stats (77 opcodes, 952 tests,
  47 CLI tests, 11 benchmarks), the manual benchmark list includes `index`,
  the performance paragraph mentions the constant-index fusion, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (153 files / ~19,930 lines / 160
  commits).

## 2.16.0 — 2026-12-29

### Changed (performance)

- **Map property/index reads do one hash lookup instead of two**: `GET_PROP`
  on a map now uses a single `Map.get` and treats `undefined` as "missing"
  (Loom values never are JS `undefined`); `indexGet` does the same for maps
  and instance fields.
  - A/B (best of 9): `benchmarks/props.loom` 156.5–159.0 ms → **134.4–141.3
    ms** (~12%); an ad-hoc 500k-iteration `m["a"]` loop 154.5–156.3 ms →
    147.0–148.1 ms (~5%).
  - Tried and reverted: inlining the instance path of `GET_PROP` and caching
    getter lookups per class — no measurable change on `methods.loom`
    (267–270 ms baseline vs 269–276 ms with the change).
- 5 new core tests (now 946) guarding nil values, missing keys and non-string
  keys.
- Docs: internals note, benchmark table.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.16.0: stats (946 tests, 10
  benchmarks, 92% coverage), fixed stale "10 步 CI"/"6 个基准" mentions, the
  performance paragraph now notes single-hash map reads and O(n) map
  iteration, and the playground bundle rebuilt.
- REPORT project statistics refreshed (151 files / ~19,840 lines / 158
  commits).

## 2.15.0 — 2026-12-29

### Added

- **`at(x, i)`**: list/string element by index with **negative indices** from
  the end (`at([1, 2, 3], -1)` → 3); out of range returns `nil`; the index
  must be an integer.
- **`first(x)` / `last(x)`**: first/last element of a list or string (`nil`
  when empty).
  - Builtins: 98 → **101**.
- 11 new core tests (now 941) and 1 new self-test assertion.
- Docs: stdlib table rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.15.0: stats (101 builtins, 941
  tests, ~197 assertions), the manual and landing page list
  `at`/`first`/`last` (negative indices), and the playground bundle rebuilt.
- REPORT project statistics refreshed (151 files / ~19,790 lines / 156
  commits).

## 2.14.0 — 2026-12-29

### Added

- **Labeled blocks**: `name: { ... break name; }` jumps past the end of the
  block, so nested loops/blocks can be left early. Blocks are not loops:
  `continue` (labeled or not) skips them, an unlabeled `break` still targets
  the innermost loop/switch, and `continue name` / `break` without a label on
  a block are compile errors (`'continue' cannot target block label '...'`,
  `'break' outside of a loop or switch`). Labels on other statements still
  fail with `labels can only be used on loops or blocks`.
  - Implementation: `compileLabeledBlock` pushes a `{ isBlock: true }` context
    into `c.loops`; `Break`/`Continue` skip `isBlock` entries.
- 9 new core tests (now 930) and 1 new self-test assertion.
- Docs: labeled-loop bullet, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.14.0: stats (930 tests, ~196
  assertions), the manual control-flow example now shows a labeled block
  (`blk: { ... break blk; }`), and the playground bundle rebuilt.
- REPORT project statistics refreshed (151 files / ~19,730 lines / 154
  commits).

## 2.13.0 — 2026-12-29

### Added

- **Radix literals and numeric separators**: `0xFF` / `0X1A` (hex), `0b1010`
  / `0B11` (binary), `0o17` / `0O10` (octal), and `_` grouping in decimals,
  radix literals and exponents (`1_000_000`, `0xFF_FF`, `1_000.5`, `1e1_0`).
  - Errors: `missing digits in hexadecimal|binary|octal literal`,
    `invalid digit '2' in binary literal`, `invalid numeric separator`
    (leading/trailing/doubled `_`, or `_` next to `.`/prefix).
  - Implementation: the lexer's number branch scans prefixed literals digit by
    digit (checking the character after the digits) and validates decimal
    tokens with a strict regex before stripping `_`.
- 15 new core tests (now 921) and 2 new self-test assertions.
- Docs: lexer table + numeric-literal paragraph, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.13.0: stats (921 tests, ~195
  assertions), the manual "变量与值" section and the landing-page operator card
  now show `0xFF`/`0b1010`/`0o17`/`1_000_000`, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (151 files / ~19,650 lines / 152
  commits).

## 2.12.0 — 2026-12-29

### Added

- **`appendFile(path, text)`** and **`exists(path)`** host builtins:
  `appendFile` appends UTF-8 text (creating the file if needed);
  `exists` reports whether a path exists (file or directory).
  - New VM hooks `appendFile` / `fileExists` (wired in the CLI, the example
    test runner and the coverage tool; `runCapture` passes them through).
  - Builtins: 96 → **98**.
- 2 new CLI tests (now 46) using a temp working directory, plus 2 fixtures
  (`cli-files.loom`, `cli-exists-bad.loom`).
- Docs: stdlib table rows, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.12.0: stats (98 builtins, 46 CLI
  tests, 45 fixtures), the manual and landing page mention
  `readFile`/`writeFile`/`appendFile`/`exists`, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (151 files / ~19,560 lines / 150
  commits).

## 2.11.0 — 2026-12-29

### Added

- **`export * as ns from "./mod.loom"`**: re-exports a module's exports map
  as a namespace value under `ns` (a snapshot copy, so it can be inspected
  with `len`/`keys`/`contains`). No local binding is created inside the
  re-exporting module; duplicate export names fail at compile time.
- 4 new module tests (now 43), 2 new fixtures (`reexport-ns.loom`,
  `reexport-ns-dup.loom`).
- Docs: module syntax bullet + grammar, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.11.0: stats (43 module tests, 43
  fixtures), the manual module example shows `export * as ns from
  "./shapes.loom"` and the export-forms bullet lists it, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (149 files / ~19,480 lines / 148
  commits).

## 2.10.0 — 2026-12-29

### Added

- **Optional calls** `f?.(args)`: when the callee is `nil` the result is `nil`
  and the arguments are not evaluated; spread arguments work
  (`f?.(...xs)`). `a?.m(args)` / `a?.[i](args)` keep working as before.
  - Implementation: `parseCallArgs` is shared with normal calls; the parser
    emits a `Call` node with `optional: true`; the compiler guards the callee
    with a nil check and emits `CALL` / `CALL_SPREAD`.
- 9 new core tests (now 906) and 1 new self-test assertion.
- Docs: operator table, optional-chaining section, grammar, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.10.0: stats (906 tests, ~193
  assertions), the `?? · ?. · ??= · in` landing-page card now shows
  `nil?.(1) ?? "skipped"`, the manual operator table spells out `f?.(args)`,
  and the playground bundle rebuilt.
- REPORT project statistics refreshed (147 files / ~19,380 lines / 146
  commits).

## 2.9.0 — 2026-12-29

### Added

- **`toJson` supports instances**: an instance is serialized as an object of
  its fields (insertion order); if the class (walking the superclass chain)
  defines a `toJson()` method, its return value is serialized instead.
  Cycles through instance fields are detected (`cannot serialize circular
  structure to JSON`) and errors inside `toJson()` propagate.
- 8 new core tests (now 897) and 1 new self-test assertion.
- Docs: `toJson` row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.9.0: stats (897 tests, ~192
  assertions), a new landing-page snippet for `toJson` on instances
  (`Point.toJson()` and `parseJson`), the manual stdlib paragraph notes the
  instance support, and the playground bundle rebuilt.
- REPORT project statistics refreshed (147 files / ~19,290 lines / 144
  commits).

## 2.8.0 — 2026-12-29

### Added

- **Combined default + named imports**: `import triple, { version, double as d2 }
  from "./both.loom";` binds the default export and the listed names from one
  `IMPORT`; an empty list (`import triple, {} from ...`) is allowed. A missing
  `{` after the comma is a syntax error.
  - Implementation: `parseImportNames` is shared by `ImportNamed` and the new
    `ImportDefaultNamed`; `bindImportName` factors out global/local binding.
- 4 new module tests (now 39), 1 new fixture (`both.loom`).
- Docs: module syntax bullet + grammar, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.8.0: stats (39 module tests, 41
  fixtures), the manual module example now shows
  `import cube2, { MAX as LIMIT } from "./shapes.loom"`, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (147 files / ~19,240 lines / 142
  commits).

## 2.7.0 — 2026-12-29

### Added

- **Namespace imports** `import * as ns from "./mod.loom";` (in addition to
  `import "./mod.loom" as ns;`): the binding is a map of all named exports
  plus `"default"`. Both forms now bind a **copy** of the module's exports
  map, so mutating the namespace cannot affect the module or other importers
  (`m1.add = nil` leaves `m2.add` intact).
- **Keyword property names**: `.` / `?.` now accept keywords, so
  `ns.default`, `obj.class` and `obj.in` work (map literals with keyword keys
  already worked).
  - Implementation: `parseImport` handles `* as ... from`; `parsePropertyName`
    accepts identifiers and keywords; `compileImport`/`compileImportNamespace`
    emit `MAKE_MAP 0; IMPORT; MAP_SPREAD` for the copy.
- 4 new core tests (now 889), 5 new module tests (now 35), 1 new self-test
  assertion.
- Docs: module syntax bullet + grammar, keyword property note, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.7.0: stats (889 tests, 35 module
  tests, ~191 assertions), the manual module example now shows
  `import * as ns from` plus a namespace bullet (copy semantics, keyword
  property names), and the playground bundle rebuilt.
- REPORT project statistics refreshed (146 files / ~19,110 lines / 140
  commits).

## 2.6.0 — 2026-12-29

### Changed (performance)

- **Map/instance iteration is now O(n) instead of O(n²)**: `for..in` over a
  map or instance snapshots its keys (single-variable/pattern loops) or
  `[key, value]` pairs (two-variable loops) once at loop start. New opcodes
  `ITER_KEYS` (74) and `ITER_ENTRIES` (75) → **76 opcodes**; `IterPairs` is
  understood by `LEN` and `ITER_PAIR`.
  - A/B with the new `benchmarks/mapiter.loom` (10,000-key map): 108.9 ms
    before vs **15.5 ms** after (best of 3) — the build phase alone is
    ~16.6 ms, so iteration itself became essentially free.
  - Semantics: adding/removing keys during the loop no longer affects the
    current iteration (documented).
- 9 new core tests (now 885) and 1 new self-test assertion.
- Docs: for-in snapshot note, opcode table rows, internals note; benchmark
  tables updated (10 benchmarks).

### Notes

- Also tried inlining `LEN`/`ITER_GET` for arrays/strings: no measurable
  change on `forin` (195.2–196.2 ms vs 195.9–197.0 ms best of 7), so it was
  left in place as a harmless simplification (map loops now feed arrays to
  `ITER_GET`).

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.6.0: stats (76 opcodes, 885 tests,
  ~190 assertions, 10 benchmarks, 92% coverage), manual note that map/instance
  iteration takes a snapshot, benchmark list extended with `mapiter`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (146 files / ~18,980 lines / 138
  commits).

## 2.5.0 — 2026-12-29

### Added

- `examples/maze.loom`: generates a 11×11-cell maze (23×23 grid) with a
  recursive backtracker driven by a Park–Miller LCG (chosen so products stay
  below 2^53), then runs BFS from the top-left to the bottom-right cell and
  prints the maze as ASCII with the 56-step shortest path marked by dots.
  Example count is now 26; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.5.0: stats (876 tests, ~189
  assertions, 26 examples), `maze` added to the example chips and manual
  table, a new landing-page snippet for `split`/`contains`, manual stdlib
  paragraph updated, and the playground bundle rebuilt.
- REPORT project statistics refreshed (145 files / ~18,880 lines / 135
  commits).

## 2.4.0 — 2026-12-29

### Changed (stdlib)

- `split(str, sep, limit?)`: optional third argument limits the number of
  parts (`0` → `[]`); non-integer or negative limits fail with
  `split limit must be a non-negative integer`; two-argument calls are
  unchanged.
- `contains(value, needle)` now also accepts lists (deep-equality element
  search) and maps (key lookup); strings behave as before.
- 15 new core tests (now 876) and 2 new self-test assertions.
- Docs: stdlib table rows.

## 2.3.0 — 2026-12-29

### Added

- **REPL `.time` command**: toggles timing output; each evaluated input then
  prints `(<n> ms)` after its value. `.help` lists it; `.time` twice turns it
  off again.
- 3 new CLI tests (now 44).
- Docs: README REPL command list, language reference quick-run note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.3.0: `fractal.svg` added to the
  showcase (served from `assets/fractal.svg`), `fractal` added to the example
  chips and manual table, the REPL command table now lists `.time`, stats
  updated (44 CLI checks, 25 examples), and the playground bundle rebuilt.
- REPORT project statistics refreshed (143 files / ~18,690 lines / 132
  commits).

## 2.2.0 — 2026-12-29

### Added

- `examples/fractal.loom`: a deterministic recursive binary tree rendered to
  SVG (`cos`/`sin`, `round`, `format` with specs, `writeFile`); writes
  `artifacts/fractal.svg` (7,933 bytes, 127 branches at depth 7) and prints
  branch count, SVG size, first and last line. Example count is now 25;
  golden output added.

## 2.1.0 — 2026-12-29

### Added

- **`format` width/alignment specs**: placeholders can carry a spec after a
  colon — `{:>6}` right, `{:<6}` left, `{:^6}` center, `{:6}` (default right),
  `{:04}` zero padding — and combine with an index (`{0:>6}`). Widths are
  computed from `str()` output and never truncate; bad specs fail with
  `format: bad format spec '...'`.
  - Implementation: the placeholder body is split on the first `:`; the spec
    is parsed as `0<digits>` or `[align]<digits>` and applied after
    `vm.stringify`.
- 14 new core tests (now 861) and 1 new self-test assertion.
- Docs: stdlib table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v2.1.0: stats (861 tests, ~187
  assertions), a new landing-page snippet for `format` alignment, the manual
  stdlib paragraph now lists the width/alignment specs, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (141 files / ~18,590 lines / 129
  commits).

## 2.0.0 — 2026-12-29

### Milestone

Loom 2.0 is an **additive** release over 1.x — no breaking changes.

Highlights since 1.0:

- **Language**: classes with instance/static fields, getters/setters (incl.
  static), `super` (instance and static contexts), custom `str()`/`iter()`,
  `defer`, destructuring `catch`, multi-value `case` labels, `++`/`--`,
  `||=`/`&&=`, multiple declarators, uninitialized `let`, declared `for..in`
  variables, custom iterables, `instanceOf`, `format`, `input`, `exit`.
- **Stdlib**: 96 builtins; 74 opcodes.
- **Tooling**: `tools/audit.mjs` (16 docs/code consistency checks, CI step
  11), `benchmarks/run.mjs --repeat`, fuzzer coverage for class fields,
  statics and `defer` (11,000 clean iterations).
- **Verification**: 847 core + 30 module + 41 CLI tests, 24 example goldens,
  11 playground examples, 6 Loom self-test files (~186 assertions), 9
  benchmarks.
- **Site**: <https://wbhlietue.github.io/loom/> (product page, manual,
  playground) refreshed to v2.0.

2.0.0 itself adds no code changes over 1.99.0; it marks the release.

### Changed (GitHub Pages / REPORT / release)

- The `pages` branch was refreshed to v2.0.0: a "2.0 里程碑" section on the
  landing page, corrected stats (96 builtins, 847 tests, 24 examples, 11 CI
  steps), version bump on the manual, and the playground bundle rebuilt.
- REPORT statistics refreshed (141 files / ~18,520 lines / 126 commits).
- GitHub release created: <https://github.com/WBhlietue/loom/releases/tag/v2.0.0>.

## 1.99.0 — 2026-12-29

### Added

- **Uninitialized `let`**: `let x;` declares a variable that starts as `nil`
  (and can be assigned later); works inside functions and in `for`
  initializers and can be mixed with initialized declarators
  (`let a, b = 2;`). `const` and destructuring declarations still require an
  initializer (`'const' declarations must be initialized` /
  `destructuring declarations require an initializer`).
  - Implementation: `parseLet` uses a `NilLit` initializer when `=` is
    missing; no compiler/VM changes.
- 10 new core tests (now 847) and 1 new self-test assertion.
- Docs: variable section, grammar (`letStmt`), internals note.

## 1.98.0 — 2026-12-29

### Added

- **`input()` builtin** (95 → 96 builtins): reads one line from standard input
  (line terminator stripped; `nil` at EOF). Provided by the CLI for `run`,
  `eval` and `test`; hosts without stdin (browser playground, REPL) fail with
  `input is not available in this host`.
  - Implementation: new VM option `readLine` (returns string or `null`);
    the CLI slurps stdin once with `readFileSync(0, 'utf8')`, strips one
    trailing newline and splits into lines.
- 1 new core test (now 837), 4 new CLI tests (now 41), 2 new fixtures.
- Docs: stdlib table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.98.0: stats (96 builtins, 837 tests,
  41 CLI checks, 24 examples), `base64` added to the example list and manual,
  manual notes for `input()` (CLI section + stdlib paragraph), and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (141 files / ~18,440 lines / 123
  commits).

## 1.97.0 — 2026-12-29

### Added

- `examples/base64.loom`: Base64 encode/decode written in Loom (`ord`/`chr`,
  division/modulo bit extraction, `=` padding, string indexing, `indexOf`),
  with a round-trip check over 6 samples plus a long sentence. All encoded
  values were cross-checked against Node's `Buffer.from(s).toString('base64')`
  and match. Example count is now 24; golden output added.

## 1.96.0 — 2026-12-29

### Added

- **`exit(code?)` builtin** (94 → 95 builtins): immediately ends the program
  with the given status code (default 0). It is not catchable by `try/catch`
  and skips `finally`/`defer`; the CLI uses the code as its process exit code
  (`loom run`, `loom eval`, `loom test` — where `exit(0)` counts as a pass and
  non-zero as a failure, and the REPL closes). In hosts without processes
  (the browser playground) it surfaces as an `exit(N)` error.
  - Implementation: `LoomExit` (a plain JS error in `values.js`) thrown by the
    builtin; the VM only unwinds `LoomThrown`/`LoomRuntimeError`, so it passes
    through handlers; CLI/`test`/REPL catch it.
- 7 new core checks (now 836), 8 new CLI checks (now 37), 6 new fixtures.
- Docs: stdlib table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.96.0: stats (95 builtins, 836 tests,
  37 CLI checks), a new landing-page snippet for `exit`, manual notes for the
  exit-code behaviour of `loom run`/`loom test`/REPL, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (137 files / ~18,270 lines / 119
  commits).

## 1.95.0 — 2026-12-29

### Added

- **Destructuring `catch` bindings**: `catch ({code, message})`,
  `catch ([a, b])`, nested patterns, defaults and rest (`catch ({code,
  ...rest})`) work like destructuring declarations; pattern names are scoped
  to the catch block, and missing keys become `nil` (defaults apply).
  Runtime-error strings can be destructured too (`catch ([ch])` gets the
  first character).
  - Implementation: `parseTry` parses the binding with `parsePattern()`;
    both `compileTryCatch` and `compileTryFinally` bind the error slot with
    `emitPatternChildren()`.
- 13 new core tests (now 829) and 1 new self-test assertion.
- Docs: exceptions section, grammar (`tryStmt`), internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.95.0: stats (829 tests, ~185
  assertions), a new landing-page snippet for static `super` and destructuring
  `catch`, manual notes for both, and the playground bundle rebuilt.
- REPORT project statistics refreshed (131 files / ~18,100 lines / 116
  commits).

## 1.94.0 — 2026-12-29

### Added / Fixed

- **`super.method(...)` in static contexts**: static methods, static
  getters/setters and static field initializers can now call the parent's
  static methods (`super.m()` walks the superclass chain and passes no
  receiver). Instance-method `super.m()` is unchanged. `super(...)` inside a
  static method is now a compile-time error
  (`'super(...)' is not allowed in a static method`); calling an instance
  method via static `super` fails with
  `class X has no static method 'm'`.
  - Implementation: `compileFunction` tracks a `staticContext` flag (nested
    closures inherit it, `this`-binding methods do not); `GET_METHOD` gained
    a static flag (operand `b`); `compileCall` omits the receiver in static
    context.
- 11 new core tests (now 816) and 1 new self-test assertion.
- Docs: inheritance section, opcode table row, internals note.

## 1.93.0 — 2026-12-29

### Added

- **Custom iterables**: a class that defines `iter()` (no parameters) lets
  `for..in` iterate the value returned by that method (a list, string, map,
  …). `iter()` is called once before the loop, sees `this`/fields, and its
  errors propagate. Instances without `iter()` behave as before.
  - Implementation: new opcode `ITER_PREP` (73 → 74 opcodes) emitted by
    `compileForIn`; it replaces an instance with `iter()`'s result and leaves
    everything else untouched.
- 11 new core tests (now 805) and 1 new self-test assertion.
- Docs: for-in section bullet, opcode table row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.93.0: stats (74 opcodes, 94 builtins,
  805 tests, ~183 assertions), a new landing-page snippet for `format` and
  `iter()`, manual notes for both, and the playground bundle rebuilt.
- REPORT project statistics refreshed (131 files / ~17,990 lines / 113
  commits).

## 1.92.0 — 2026-12-29

### Added (stdlib)

- `format(template, ...args)` (93 → 94 builtins): `{}` inserts arguments in
  order, `{0}`/`{1}` insert by index, `{{`/`}}` produce literal braces; values
  go through `str()` (so custom `str` methods apply). Extra arguments are
  ignored; missing arguments, unknown placeholders and unmatched braces are
  runtime errors with clear messages.
- 16 new core tests (now 794) and 1 new self-test assertion.
- Docs: stdlib table row.

## 1.91.0 — 2026-12-29

### Added

- **Declared for-in loop variables**: `for (let x in items)`, `for (const x in
  items)`, `for (let i, x in items)`, `for (let [a, b] in pairs)` and
  `for (const {x} in items)`. The loop variable is declared in the loop's own
  scope (does not leak to an outer variable), gets a fresh cell per iteration,
  and `const` variables are compile-time immutable. Plain `for (x in items)`
  still assigns to the existing outer variable.
  - Implementation: `isDeclaredForIn()` lookahead distinguishes declared
    for-in from C-style `for (let x = 0; ...)`; `compileForIn` passes
    `isConst` to `declareLocal`/`emitPatternChildren`.
- 12 new core tests (now 778) and 1 new self-test assertion.
- Docs: for-in section, grammar (`forStmt`), internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.91.0: stats (778 tests, ~181
  assertions), a new landing-page snippet for declared for-in variables, the
  manual control-flow example extended with `for (let v in items)`, the
  benchmark FAQ now mentions `--repeat 5`, and the playground bundle rebuilt.
- REPORT project statistics refreshed (131 files / ~17,840 lines / 110
  commits).

## 1.90.0 — 2026-12-29

### Added (tooling)

- `benchmarks/run.mjs --repeat N`: run every benchmark N times in fresh VMs
  and record the best (minimum) run time plus its output; `results.json` now
  records `repeat`. Default remains a single run, so existing numbers are
  unchanged. Useful for A/B comparisons (e.g. best of 5 for `concat`/`native`).
- README: fixed the module test count in the sample output (29 → 30) and
  documented `--repeat`; internals note added.

## 1.89.0 — 2026-12-29

### Added

- `examples/bank.loom`: a small bank ledger that exercises instance fields
  (`balance = 0`, `history = []`), static counters (`nextId`, `count`),
  methods with error handling, a custom `str()` used by `print` and
  `defer`, `instanceOf`, and `defer` inside `transfer` (which prints the
  post-transfer balances because deferred expressions see exit-time values).
  Example count is now 23; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.89.0: stats (766 tests, ~180
  assertions, 23 examples), a new landing-page snippet for multi-value case
  labels and an account class, a `switch` example in the manual control-flow
  section, `bank` added to the example list and manual, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (131 files / ~17,700 lines / 107
  commits).

## 1.88.0 — 2026-12-29

### Added

- **Multi-value case labels**: `case 1, 2, 3:` is sugar for `case 1: case 2:
  case 3:` sharing one body. Label expressions are evaluated in order until
  the first match; fallthrough and `default` behave as before; a trailing
  comma is a syntax error.
  - Implementation: `parseSwitch` pushes every comma-separated test into the
    case's existing `tests` array; no compiler/VM changes.
- 9 new core tests (now 766) and 1 new self-test assertion.
- Docs: switch section, grammar (`switchItem`), internals note.

## 1.87.0 — 2026-12-29

### Added (stdlib)

- `instanceOf(value, Class)` (92 → 93 builtins): true when `value` is an
  instance of `Class` or any subclass (walks the superclass chain); false for
  primitives, maps, lists and class values themselves; the second argument
  must be a class (`instanceOf expects a class as its second argument`).
- 12 new core tests (now 757) and 1 new self-test assertion.
- Docs: stdlib table row.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.87.0: stats (93 builtins, 757 tests,
  ~179 assertions, 30 module tests), a new landing-page snippet for multiple
  declarators and `instanceOf`, manual notes for both, and the playground
  bundle rebuilt.
- REPORT project statistics refreshed (129 files / ~17,570 lines / 104
  commits).

## 1.86.0 — 2026-12-29

### Added

- **Multiple declarators**: `let a = 1, b = 2;` (and `const`), initialized in
  order so later declarators see earlier ones; destructuring patterns and
  defaults can be mixed in (`let [a, b] = pair, c = 3;`); works in `for`
  initializers (`for (let i = 0, n = 3; i < n; i += 1)`); `export let a = 1,
  b = 2;` exports every name.
  - Implementation: `parseLet` returns a `DeclList` of `Let` nodes when there
    is more than one declarator; `compileStmt` compiles each in the current
    scope (top-level stays global); `compileExport` handles `DeclList`.
- 11 new core tests (now 745) and 1 new module test (now 30); 1 new self-test
  assertion.
- Docs: variable section, grammar (`letDecl`), internals note.

## 1.85.0 — 2026-12-29

### Added

- `examples/hash.loom`: djb2 string hash (32-bit, mod 2^32 using plain
  numbers), hex formatting, and a fixed-size hash table that groups words
  into buckets. Uses `chars`, `ord`, `has`, `keys`, `sort`, `join`. Prints 5
  hashes and the bucket assignment; values cross-checked against the same
  djb2 implementation in JavaScript. Example count is now 22; golden output
  added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.85.0: stats (734 tests, ~177
  assertions, 22 examples), a new landing-page snippet for `||=`/`&&=` and
  djb2, `hash` added to the example list and manual, operator table updated
  with the logical assignments, and the playground bundle rebuilt.
- REPORT project statistics refreshed (128 files / ~17,460 lines / 101
  commits).

## 1.84.0 — 2026-12-29

### Added

- **Logical assignment operators** `||=` and `&&=` (joining `??=`):
  - read the target once; evaluate and assign the right side only when the
    condition holds (`||=`: current value falsy, `&&=`: truthy);
  - the expression yields the current or the assigned value; the right side is
    not evaluated when no assignment happens; object/index targets are
    evaluated once;
  - follows Loom truthiness (only `nil` and `false` are falsy; `0` and `""`
    are truthy), so `let n = 0; n ||= 5` keeps `0`;
  - `const` targets fail at compile time (locals) or runtime (top-level).
  - Implementation: `compileNullishAssign` generalized into
    `compileAssignIf(c, node, mode)`; lexer/parser accept `||=` / `&&=`; no new
    opcode.
- 21 new core tests (now 734) and 1 new self-test assertion.
- Docs: operator table, "短路赋值" section with example, grammar/internals notes.

## 1.83.0 — 2026-12-29

### Added

- **Custom string representation**: a class can define `str()` (no
  parameters, returns a string). Instances then use it in `str(x)`,
  `print(x)`, `error(x)`, string concatenation and string interpolation.
  - Lookup walks the superclass chain; a non-string return fails with
    `str method of <Class> must return a string`; errors inside `str()`
    propagate.
  - Containers keep the default `<instance Class>` representation inside
    lists/maps (`show`/`repr` never call user code).
  - Implementation: `VM.stringify()` used by `print`, `str`, `error` and the
    string path of `add()`.
- 15 new core tests (now 713) and 1 new self-test assertion.
- Docs: new "自定义字符串表示" section with example, stdlib row, internals note.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.83.0: stats (713 tests, ~176
  assertions, 9 benchmarks), a new landing-page snippet for custom `str()`,
  manual note for it, benchmark list extended with `concat`/`native`, and the
  playground bundle rebuilt.
- REPORT project statistics refreshed (126 files / ~17,310 lines / 98 commits).

## 1.82.0 — 2026-12-29

### Changed (performance)

- `ADD` now has a string+string fast path next to the numeric one, so `s +=
  "ab"` in a loop avoids the generic `add()` helper. A/B with the new
  `benchmarks/concat.loom` (best of 7, three rounds each): 22.3–23.3 ms with
  the fast path vs 23.6–24.4 ms before (~5% on this benchmark).
- Two new benchmarks: `concat.loom` (200,000 string concatenations) and
  `native.loom` (400,000 `len` calls); benchmark count is now 9.
- 4 new core tests (now 698) for string concatenation paths.

### Notes

- Also tried inlining the `NativeFn` call path in `OP.CALL` (skipping
  `callNative`). A/B with `native.loom` showed no measurable difference
  (81.2–82.4 ms inline vs 81.0–81.9 ms baseline), so that change was reverted;
  `native.loom` stays as a baseline benchmark.

## 1.81.0 — 2026-12-29

### Added (stdlib)

- 5 new builtins (87 → 92 total):
  - `flatMap(list, fn)` — map and flatten list results one level (non-list
    results are kept as-is);
  - `partition(list, fn)` — `[passing, failing]` lists;
  - `findLast(list, fn)` / `findLastIndex(list, fn)` — search from the end
    (`nil` / `-1` when nothing matches);
  - `sumBy(list, fn)` — sum of `fn(element, index)` (callback must return
    numbers).
- 17 new core tests (now 694) and 3 new self-test assertions.
- Docs: stdlib tables updated.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.81.0: stats (92 builtins, 694 tests,
  ~175 assertions), a new landing-page snippet for `++`/`--` and the new
  higher-order builtins, manual notes for both, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (124 files / ~17,180 lines / 94 commits).

## 1.80.0 — 2026-12-29

### Added

- **Increment/decrement operators**: `x++`, `x--` (postfix, yield the old
  value), `++x`, `--x` (prefix, yield the new value). Targets can be
  variables, properties (`m.n++`) or indices (`list[i]--`); object/index
  expressions are evaluated once; `const` targets and non-targets are
  compile-time errors. Works in `for` update clauses (`for (; k < 3; k++)`).
  - Implementation: `Update` AST node from prefix `parseUnary` and postfix
    `parsePostfix`; the compiler uses hidden locals for index/property targets
    so the old value can be kept while the new value is stored. No new
    opcode.
- 17 new core tests (now 677) and 1 new self-test assertion.
- Docs: operator section with example, grammar, internals note.

## 1.79.0 — 2026-12-29

### Added (fuzzing)

- The random program generator now also emits:
  - class expressions with field initializers, a static field and a getter
    (`x = …; y = this.x; static n = …; get sum()`), instantiated and read;
  - functions with `defer` (LIFO at exit) and `defer` + `throw` inside a
    `try/catch` in the caller.
- Verified with 2,000 iterations (seed 12345), 6,000 iterations (seed 777)
  and 3,000 iterations (seed 4242): all five passes clean — 0 syntax errors,
  0 internal errors, 0 mismatches, 0 saved failures.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.79.0: stats (73 opcodes, 87 builtins,
  660 tests, ~171 assertions), a new landing-page snippet for field
  initializers / static fields / `defer`, manual sections for those features,
  and the playground bundle rebuilt.
- REPORT project statistics refreshed (124 files / ~16,940 lines / 91 commits).

## 1.78.0 — 2026-12-29

### Added

- **Static fields**: `static name = expr;` in class bodies. Initializers run
  once, in source order, when the class is created; the value is shared by
  all instances. Static fields have no `this` (like static methods) and can
  reference outer scope, but not the class name itself (the class does not
  exist yet). Lookup walks the superclass chain; assigning to an inherited
  static field creates an own field on the child (parent unchanged); a static
  field shadows a static getter of the same name; `in` sees static fields.
  - Implementation: `MAKE_CLASS` now pops a static-field initializer map and
    evaluates it immediately into `LoomClass.staticFields`; `GET_PROP` on a
    class checks static fields before getters/methods.
- 10 new core tests replacing the old "static fields are not supported" check
  (now 660 tests) and 1 new self-test assertion.
- Docs: "静态字段" section with examples, grammar, internals note.

## 1.77.0 — 2026-12-29

### Added

- **`defer expr;`**: registers an expression to run when the enclosing
  function exits, in LIFO order. It runs on normal completion, on early
  `return`, and when an exception propagates out of the function; inner
  `try/finally` blocks run first. The expression is evaluated at exit time
  (closures capture variable cells, so they see the value at exit); it belongs
  to the nearest enclosing function; top-level `defer` is a compile error.
  - Implementation: functions containing `defer` wrap their body in a
    synthetic `try/finally` whose finally body runs the deferred closures from
    a hidden list local; new opcode `RUN_DEFERS` (72 → 73 opcodes).
  - A deferred expression that throws stops the remaining defers and propagates
    the error.
- 11 new core tests (now 651) and 1 new self-test assertion.
- Docs: new `defer` section with example, grammar, internals note + opcode row.

## 1.76.0 — 2026-12-29

### Added

- **Class field initializers**: `name = expr;` inside a class body.
  - Fields are initialized on instance creation, parent classes first (a child
    field with the same name overrides the parent's), before `init` runs;
    initializers may read `this` (earlier fields, methods, getters) and outer
    scope, and are re-evaluated per instance (`list = []` gives every instance
    a fresh list).
  - `static` fields are rejected with `static fields are not supported`;
    accessors cannot have initializers.
  - Implementation: field initializers compile to zero-argument closures with
    a hidden `this` parameter (`return expr`), stored in
    `LoomClass.fieldInits`; `instantiate()` runs them along the superclass
    chain (root first) before calling the constructor. `MAKE_CLASS` now pops
    one more map (fields).
- 14 new core tests (now 640) and 1 new self-test assertion.
- Docs: "字段初始化" section with examples, grammar (`methodDecl`), internals
  note.

## 1.75.0 — 2026-12-29

### Added

- `examples/calc.loom`: a small arithmetic calculator — tokenizer (numbers
  with decimals, `+ - * / ( )`), recursive-descent `parseExpression` /
  `parseTerm` / `parseFactor` with unary minus and parentheses, and a
  `try/catch` demo for a trailing-operator error. Prints 7 evaluated
  expressions and `error: unexpected token 'eof'`.
- Example count is now 21; golden output added.

### Changed (GitHub Pages / REPORT)

- The `pages` branch was refreshed to v1.75.0: stats (72 opcodes, 87 builtins,
  626 tests, ~168 assertions, 21 examples), `calc` added to the example list
  and manual, `loom eval` and `tools/audit.mjs` documented, module/CLI test
  counts and benchmark list updated, playground bundle rebuilt.
- REPORT project statistics refreshed (124 files / ~16,560 lines / 64 `.loom`
  files / 86 commits).

## 1.74.0 — 2026-12-29

### Added (tooling)

- `tools/audit.mjs`: a static consistency audit (16 checks) wired into
  `tools/ci.mjs` (now 11 steps). It verifies:
  - opcode numbering is contiguous `0..N-1` and names are unique; builtin
    names are unique;
  - every builtin is mentioned in `docs/language.md` and every opcode in
    `docs/internals.md`;
  - opcode/builtin counts stated in `README.md` / `REPORT.md`, the
    `REPORT.md` final-numbers table and the example count all match the
    repository;
  - `package.json`, `bin/loom.mjs`, `CHANGELOG.md` and `REPORT.md` agree on
    the current version, and every CHANGELOG version has a REPORT table row.
  - The audit immediately caught one drift: REPORT claimed 60 `.loom` files
    while the repository had 63; fixed.

### Changed

- `tools/ci.mjs` runs the audit as its 11th step; README tree updated.
- REPORT: `.loom` file count corrected to 63 (caught by the new audit).

## 1.73.0 — 2026-12-29

### Added

- **`loom eval "code"`** (alias `-e`): compiles and runs a code string given
  on the command line, with relative imports resolved from the current
  directory. Missing code prints `loom eval: missing code`; syntax/runtime
  errors use the usual formatting and exit code 1.
  - `runFile` was split into `runFile` + `runSource` so `eval` and `run` share
    the same compile/VM/error path.
- 7 new CLI tests (now 29) covering eval output, multiple statements, the
  `-e` alias, runtime/syntax errors, missing code and relative imports.

### Changed

- `bin/loom.mjs` usage text lists `loom eval`; README tree updated.

## 1.72.0 — 2026-12-29

### Added (stdlib)

- 5 new builtins (82 → 87 total):
  - `replaceFirst(str, old, new)` — replace only the first occurrence;
  - `lines(str)` — split on `\r\n` / `\n` into a list of lines;
  - `repeat(str, n)` — repeat a string (non-negative integer count, guards
    against oversized results);
  - `insert(list, index, value)` — in-place insert (negative indices count
    from the end, out-of-range clamps to the end), returns the list;
  - `removeAt(list, index)` — remove and return the element at an index
    (negative indices allowed, out-of-range fails).
- 17 new core tests (now 626).
- Docs: string/list tables in the standard library chapter.

## 1.71.0 — 2026-12-29

### Added

- **Default export aliases**:
  - `export { hello as default };` exports a local under the `"default"` key;
  - `import { default as greet } from "path";` imports the default export
    under a local name (`import { default }` without an alias is a parse
    error); a second default export through an alias is still rejected.
  - 3 new module tests (now 29) with fixtures `default-alias-lib.loom` and
    `default-alias-main.loom`.
- `benchmarks/props.loom`: 500,000 iterations of map property reads
  (2,000,000 `GET_PROP`, ~180 ms); benchmark count is now 7.

### Notes

- Tried inlining the Map fast path of `GET_PROP` / `SET_PROP` into the VM
  loop. Alternating A/B runs (best of 7, three rounds each) showed no
  measurable difference (inline 152–154 ms vs baseline 148–154 ms), so the
  change was reverted and the new `props.loom` benchmark keeps the baseline.

## 1.70.0 — 2026-12-29

### Added (fuzzing)

- The random program generator now also emits the newest syntax:
  destructuring declarations with defaults and `...rest` (list and map),
  spread literals (`[...xs]`, `{...base}`), computed map keys, class
  expressions with getters/setters, named function expressions and JSON
  builtins (`toJson` / `parseJson`).
- Verified with 2,000 iterations (seed 12345), 6,000 iterations (seed 777)
  and 3,000 iterations (seed 4242): all five passes clean — 0 syntax errors,
  0 internal errors, 0 mismatches, 0 saved failures.

### Changed (GitHub Pages)

- The `pages` branch was refreshed to v1.70.0: stats updated (72 opcodes,
  82 builtins, 609 tests, ~163 self-test assertions), a new landing-page
  snippet for destructuring defaults/rest and computed keys, manual updated
  with the new destructuring/computed-key notes, and the playground bundle
  rebuilt.
- REPORT project statistics refreshed (118 files / ~15,990 lines / 60 `.loom`
  files / 77 commits).

## 1.69.0 — 2026-12-29

### Added

- **Computed keys in map literals**: `{[k]: 1}`, `{["a" + "b"]: 2}`,
  `{[n]: "num"}`. The key expression is evaluated once, entries are inserted
  in source order (later wins) and computed keys mix with spread and
  shorthand. Computed keys are rejected in destructuring assignment targets
  (`({[k]: x} = obj)`) with a compile-time error.
  - No new opcode: `MAKE_MAP n` already evaluates key/value pairs in order.
- 12 new core tests (now 609) and 1 new self-test assertion.

### Changed

- Parser: `parseMapLit` accepts `[expr]: value` entries; the destructuring
  assignment compiler checks keys are literals.
- Docs: lists/maps section, grammar (`mapEntry`), internals note.

## 1.68.0 — 2026-12-29

### Added

- **Rest in map patterns**: `let {a, ...rest} = obj`, `({a, ...rest} = obj)`,
  `for ({a, ...rest} in rows)` and `fn f({a, ...rest})`.
  - The rest binding gets a fresh map without the explicitly named keys
    (numeric keys and renames work too); it does not alias the source.
  - `...rest` must be the last element; the rest target in an assignment must
    be a variable; a non-map source fails with `map rest expects a map`.
  - New opcode `MAP_REST` (71 → 72 opcodes) with a constant array of excluded
    keys.
- 13 new core tests (now 597) and 1 new self-test assertion.

### Changed

- Docs: destructuring declaration/assignment sections, grammar
  (`mapPattern`), internals opcode table + notes.

## 1.67.0 — 2026-12-29

### Added

- **Rest in destructuring**: `let [first, ...rest] = xs`, `[a, ...rest] = xs`,
  `for ([h, ...t] in rows)` and parameter patterns `fn f([head, ...tail])`.
  - `...rest` must be the last list-pattern element (parse error otherwise);
    the rest binding gets a fresh slice (a list, or a string when the source
    is a string) and does not alias the source; works in nested patterns.
  - New opcode `LIST_REST` (70 → 71 opcodes) slices from a constant index.
  - Map patterns do not support rest.
- 13 new core tests (now 584) and 1 new self-test assertion.

### Changed

- Docs: destructuring declaration/assignment sections, grammar
  (`listPattern`), internals opcode table + pattern notes.

## 1.66.0 — 2026-12-29

### Added

- **Defaults in destructuring assignment**: `[a, b = 5] = [1]` assigns the
  default when the element is `nil` (and only then — the expression is lazy);
  works with nested patterns (`[[a], [b = 7]] = ...`), map patterns using the
  rename form (`({x, y: z = 9} = obj)`) and defaults that reference variables
  bound earlier. Shorthand `{y = 5}` remains declaration-only.
  - `const` targets still fail at compile time.
  - Implementation: `emitPatternAssignOne` handles `Assign` nodes with a
    `DUP; CONST nil; EQ; JUMP_IF_FALSE` keep-or-default sequence.
- 10 new core tests replacing the old "default is unsupported" check
  (now 571 tests) and 1 new self-test assertion.

### Changed

- Docs: destructuring assignment section (defaults + example), internals note.

## 1.65.0 — 2026-12-29

### Added

- **Spread in list and map literals**:
  - `[0, ...xs, 3]` spreads a list or string into a list literal;
  - `{...base, b: 3}` spreads a map into a map literal (later entries win,
    including explicit keys written after a spread);
  - spread expressions are evaluated once per occurrence; non-list/string
    (list) or non-map (map) sources fail with clear messages;
  - literals without spreads keep the old `MAKE_LIST n` / `MAKE_MAP n`
    bytecode, so existing programs are unchanged.
- New opcode `MAP_SPREAD` (69 → 70 opcodes); list spread reuses `LIST_APPEND`
  / `LIST_SPREAD`.
- 14 new core tests (now 562).
- Docs: lists/maps section, grammar (`listItem`/`mapItem`), internals note.

### Changed (GitHub Pages)

- The `pages` branch was refreshed to v1.65.0: stats updated (70 opcodes,
  82 builtins, 562 tests), three new snippets on the landing page (spread
  literals + named function expressions, class expressions + accessors, JSON
  builtins), the manual now documents the new features (named function
  expressions, literal spread, class expressions, accessors, JSON), and the
  bundled playground was rebuilt.

## 1.64.0 — 2026-12-29

### Added

- **Named function expressions**: `fn name(params) { ... }` as an expression.
  The name is bound in the current scope (global at top level, local inside a
  function), so the function can call itself recursively; the expression still
  evaluates to the function. `f.name` is `"name"`; anonymous expressions are
  `"<anonymous>"`.
  - Implementation: the compiler creates the binding cell before emitting
    `CLOSURE` (so recursion resolves to a local/upvalue) and writes the closure
    into it with `SET_LOCAL` / `DEFINE_GLOBAL` while keeping a copy on the
    stack as the expression value.
- 8 new core tests (now 548) and 1 new self-test assertion.
- Docs: functions section, grammar (`fnExpr`), internals note.

## 1.63.0 — 2026-12-29

### Added (stdlib)

- 6 new builtins (76 → 82 total):
  - `avg(list)` — arithmetic mean, errors on an empty list;
  - `count(list, value)` — number of deeply equal elements;
  - `minBy(list, fn)` / `maxBy(list, fn)` — element with the smallest /
    largest `fn(element, index)` key (`nil` for an empty list);
  - `mapValues(map, fn)` — new map with `fn(value, key)` applied to values;
  - `mapKeys(map, fn)` — new map with `fn(key, value)` applied to keys.
- 12 new core tests (now 540) and 2 new self-test assertions.
- Docs: stdlib tables updated.

## 1.62.0 — 2026-12-29

### Added

- **Class expressions**: `class { ... }`, `class Named { ... }` and
  `class extends Base { ... }` can be used anywhere an expression is allowed
  (assigned to a variable, passed as an argument, stored in a list, returned
  from a function). The optional name is only the display name (`C.name`);
  anonymous classes are named `"anonymous"`; the name is not bound in scope.
  - Implementation: `parseClassTail()` is shared by declarations and
    expressions; `compileClassValue()` emits the class value and leaves it on
    the stack, `compileClass()` stores it, `compileExpr` handles `ClassExpr`.
- 8 new core tests (now 528) and 2 new self-test assertions.

### Changed

- Docs: "类表达式" section with examples, grammar (`classExpr`), internals
  note about `compileClassValue()`.

## 1.61.0 — 2026-12-29

### Added (GitHub Pages)

- A static site on the `pages` branch, published at
  <https://wbhlietue.github.io/loom/>:
  - `index.html`: product landing page — hero, feature grid, language
    snippets, showcase of the raytrace / nbody / sortviz / primes artifacts,
    the 20-example list and project stats;
  - `manual.html`: getting-started manual — install, CLI and REPL, language
    tour (functions, control flow, operators, destructuring, classes and
    accessors, exceptions), modules, toolchain commands, project structure,
    example list and FAQ;
  - `playground.html` + `dist/loom.bundle.js` so the 11-example playground
    runs on Pages; `style.css`, `assets/` (favicon + artifacts), `.nojekyll`.
  - GitHub Pages enabled with the `pages` branch as source (`/`).
- README now links to the published site.

## 1.60.0 — 2026-12-28

### Added

- **Static accessors**: `static get name() { ... }` and
  `static set name(v) { ... }` in classes. They live on the class, are looked
  up along the superclass chain, have no `this` (like static methods they can
  capture enclosing locals), and are reached through `ClassName.name`.
  - `GET_PROP` on a class checks static getters before static methods;
    `SET_PROP` on a class accepts a static setter and otherwise keeps failing
    with `cannot set property ... on class ...`.
  - `in` now works on classes: `"v" in C` checks `name`, static accessors and
    static methods.
  - `LoomClass` gained `staticGetters`/`staticSetters`; `MAKE_CLASS` now pops
    seven values (static setters, static getters, static methods, setters,
    getters, instance methods, superclass).
- 8 new core tests replacing the old "static accessors are rejected" check
  (now 520 tests) and 1 new self-test assertion.

### Changed

- Parser: `static get`/`static set` are accepted; getter/setter parameter
  checks apply to static accessors too.
- Docs: accessor section, grammar, internals note.

## 1.59.0 — 2026-12-28

### Added

- `examples/sortviz.loom`: insertion sort on 24 deterministic bars
  (LCG `state = state * 48271 % 2147483647`) with four snapshots
  (start, 1/3, 2/3, sorted) rendered as an SVG bar chart written to
  `artifacts/sort.svg` (7,888 chars, 480×480). Prints comparisons (141),
  moves (164), snapshot count and a `sorted: true` check.
- Example count is now 20; golden output added.

## 1.58.0 — 2026-12-28

### Added

- **Import/export aliases**:
  - `import { square as sq } from "path"` binds only the local name `sq`;
  - `export { hidden as plusOne };` exports a local under a different key;
  - `export { a as b } from "path"` renames while re-exporting.
  - Duplicate exported names (including through aliases) are compile-time
    errors; missing named exports still import as `nil`.
- 3 new module tests (now 26) and 1 new self-test assertion; fixtures
  `alias-lib.loom`, `alias-main.loom`, `alias-reexport.loom`,
  `alias-reexport-main.loom`.

### Changed

- Parser stores named import/export items as `{ name, local }` /
  `{ name, exported }`; compiler uses the alias when binding/exporting.
- Docs: module syntax, grammar, internals note.

## 1.57.0 — 2026-12-28

### Added

- **Getters and setters in classes**:
  - `get name() { ... }` runs on every read of `obj.name`; `set name(v) { ... }`
    runs on `obj.name = v` and the assignment still yields the right-hand value.
  - Accessors are looked up along the superclass chain; getters must take no
    parameters and setters exactly one (checked at parse time); static
    accessors are rejected with a clear message.
  - A getter without a setter makes writes fail with
    `... has a getter but no setter`; `in` sees accessors, while `keys`/`len`
    still count fields only.
  - `LoomClass` gained `getters`/`setters`; `MAKE_CLASS` now pops static
    methods, setters, getters, instance methods and superclass; `GET_PROP` /
    `SET_PROP` dispatch to accessors with `this` bound.
- 15 new core tests (now 513) and 4 new Loom self-test assertions.
- Docs: new "访问器" section with an example, grammar, internals note.

## 1.56.0 — 2026-12-28

### Added

- **Default export of declarations**: `export default fn fact(n) { ... }` and
  `export default class Box { ... }`. The name stays bound in the module scope
  (so recursive functions work) and is exported under `"default"`; a duplicate
  default is still a compile-time error.
- 2 new module tests (now 23) with fixtures `default-fn.loom`,
  `default-class-decl.loom`, `default-decl-main.loom`.

### Changed

- Parser: `parseExport` accepts `default` followed by a `fn`/`class`
  declaration; compiler: `compileExportDefaultDecl`.
- Docs: default-export section, grammar, internals note.

## 1.55.0 — 2026-12-28

### Added

- **JSON builtins**: `parseJson(text)` and `toJson(value, indent?)`.
  - `parseJson` uses the host `JSON.parse` and converts objects to maps,
    arrays to lists and `null` to `nil`; invalid input throws
    `invalid JSON: ...`.
  - `toJson` serialises lists/maps/primitives, turns map keys into JSON keys
    with `str()`, supports a numeric (clamped 0–10) or string indent, and
    rejects circular structures, non-finite numbers and non-serialisable
    values with clear messages.
  - 16 new tests (now 498); docs: new JSON section in the standard library
    chapter.
- `benchmarks/forin.loom`: sums 1,000,000 elements with `for..in`
  (~230 ms best of 5); benchmark count is now 6.

### Notes

- Tried two micro-optimisations for the `for..in` loop: inlining the
  array/string fast path of `ITER_GET` and of `LEN`. Repeated A/B runs
  (best of 7) showed both within noise (ITER_GET: 224–249 ms inline vs
  224–228 ms baseline; LEN: 222–232 ms vs 228–228 ms), so both changes were
  reverted rather than kept without evidence. The new benchmark records the
  baseline for future work.

## 1.54.0 — 2026-12-28

### Added

- REPL command `.load <file>`: compiles and runs a file inside the current
  REPL session (globals and functions persist, so they can be used on later
  lines); missing files report `cannot load '<file>': ENOENT`; compile/runtime
  errors are formatted like elsewhere. `.help` lists it.
- 3 new CLI tests (now 22) for `.load` success, missing file and `.help`.
- Fixture `tests/fixtures/cli-load.loom`.

## 1.53.0 — 2026-12-28

### Added

- **Pattern loop variables in `for ... in`**: `for ([a, b] in pairs)` and
  `for ({x, y} in items)`, with nested patterns and defaults using the same
  rules as destructuring declarations. Each iteration reads the element into
  a hidden cell and destructures it into fresh bindings (so closures capture
  per-iteration values). Two-variable + pattern combinations are not supported.
- 9 new tests; the suite is now 482 tests.

### Changed

- Parser: `parseFor` accepts a pattern before `in`.
- Compiler: `compileForIn` handles `stmt.pattern` via `emitPatternChildren`.
- Docs: loop section with examples, grammar, internals note.

## 1.52.0 — 2026-12-28

### Added

- `loom test [dir|files...]` CLI command: runs `.loom` test files (default
  `tests/loom`), each in a fresh VM with the host module loader; prints
  `ok`/`FAIL` per file (with formatted errors on failure) and a
  `N passed, M failed` summary; exits 1 if anything fails or a target does
  not exist.
- 4 new CLI tests (now 19) covering `loom test` success, runtime failure,
  syntax failure and missing targets.

### Changed

- `bin/loom.mjs` usage text lists the new command; README shows CLI examples.

## 1.51.0 — 2026-12-28

### Added

- `tests/cli.mjs`: end-to-end CLI tests that spawn `node bin/loom.mjs`:
  version/help/no-args, missing file, `run` with and without the subcommand,
  syntax and runtime error formatting with exit codes, `disasm`, and REPL
  behaviour (expression values, multi-line function definition, syntax error
  recovery, `.globals`, clean EOF exit). 15 checks.
  - Fixtures `tests/fixtures/cli-error.loom` and `cli-syntax.loom`.
  - Part of `npm test` (`test:cli` script) and `tools/ci.mjs` (now 10 steps).

## 1.50.0 — 2026-12-28

### Added (fuzzing)

- The random program generator now also emits the newer syntax:
  destructuring declarations (`let [a, b] = [...]`) and destructuring
  assignments, `??=` compound assignments, labeled loops with
  `break label` / `continue label`, and functions with default parameters,
  rest parameters and spread calls (`g(...[e1, e2])`).
- Verified with 2,000 iterations (seed 12345) and 6,000 iterations (seed 777):
  all five passes clean, 0 syntax errors, 0 internal errors, 0 mismatches,
  0 saved failures.

### Notes

- Tried writing an indentation formatter (`tools/fmt.mjs`): the token-level
  scanner worked, but a brace-depth-only reindenter would have stripped
  intentional indentation from multi-line expressions inside parentheses and
  continuation lines (e.g. `examples/wordcount.loom` line 19). Since a safe
  formatter would need a full parser, the draft was removed and this round
  went into the fuzzer instead.

## 1.49.0 — 2026-12-28

### Added

- `examples/sudoku.loom`: 9×9 Sudoku solver using backtracking with row,
  column and 3×3 box checks; prints the solved grid. Golden test covers it.
- Playground "modern" example now also demonstrates `??`, `?.`, `??=`, `in`
  and a labeled loop (`outer: for (...)` + `continue outer`).
- Loom self-tests extended with `??=`, labeled continue and a default import;
  ~149 assertions.
- Example count is now 19.

## 1.48.0 — 2026-12-28

### Added

- **Nullish assignment `??=`**: `x ??= expr` assigns `expr` only when `x` is
  `nil`; otherwise `expr` is not evaluated and the current value is kept
  (short-circuit like `??`). The expression yields the final value.
  - Works on variables, properties (`obj.k ??= v`) and indices
    (`list[i] ??= v`); object and index expressions are evaluated once, and
    the right-hand side only when needed.
  - `const` targets are rejected at compile time; right-associative, so
    `a ??= b ??= 3` works.
  - Compiled by a dedicated `compileNullishAssign()` (no new opcode).
- 15 new tests; the suite is now 473 tests.

### Changed

- Lexer emits `??=`; parser maps it to an assignment with op `??`.
- Docs: precedence table, `??=` explanation with examples, grammar
  (`assignOp`), internals note.

## 1.47.0 — 2026-12-28

### Added

- **Labeled loops**: `name: for (...)` / `name: while (...)` / `name: do ...`
  with `break name;` and `continue name;`.
  - Labels may only be attached to loops (`while`, `do`, `for`, `for...in`);
    a label is not visible after its loop ends, and a duplicate label in an
    enclosing loop is a compile-time error.
  - `break label` unwinds `finally` blocks and handlers up to the labeled
    loop exactly like an unlabeled break; `continue label` jumps to the
    labeled loop's update/condition.
  - Implementation: `pendingLabel` on the compiler is attached to the next
    loop context via `makeLoopContext()`; break/continue look the label up in
    the `loops` stack.
- 9 new tests; the suite is now 458 tests.

### Changed

- Parser: `IDENT ':'` statement prefix produces a `Labeled` node; `break` and
  `continue` accept an optional label identifier.
- Docs: control-flow section, grammar, internals loop notes.

## 1.46.0 — 2026-12-28

### Added

- **Default exports and default imports**:
  - `export default expr;` stores the value under the `"default"` key of the
    module's export map (only expressions; `export default fn(x) { ... };` and
    `export default Point;` both work); a second default export is a
    compile-time error.
  - `import Point from "./mod.loom";` binds the module's `"default"` export;
    works from scripts (global binding) and modules (local binding).
  - `export { default } from` / `import { default as x }` are not supported
    yet (use a default import); initialisers are not part of the syntax.
- 3 new module tests (now 21) with fixtures `default-class.loom`,
  `default-value.loom`, `default-main.loom`.

### Changed

- Parser: `parseImport` accepts `IDENT from STRING`; `parseExport` accepts
  `default expr`.
- Compiler: `compileImportDefault` and `compileExportDefault`.
- Docs: modules section + grammar; internals paragraph on the hidden
  `$defaultN` slot.

## 1.45.0 — 2026-12-28

### Changed (documentation)

- REPORT refreshed end to end after the v1.15–v1.44 feature rounds:
  - capability list now covers destructuring (nested/defaults/params), default
    and rest parameters, spread calls, C-style `for`, optional catch, static
    methods, method cache, re-exports, `??`/`?.`/`in`, tail calls, the 74
    builtins and the optimizer fusion;
  - tool table: 10 source modules, ~161 KB / 4,833-line bundle, 5 benchmarks,
    ~146 self-test assertions;
  - verification block: 18 module tests, 18 examples, 6 self-test files,
    five fuzz passes, coverage 8517/9355 (91.0%);
  - final numbers table: 99 files / ~13,650 lines, 69 opcodes / 74 builtins /
    44 `.loom` files, ~161 KB bundle, 50 commits;
  - "what next" rewritten around the current remaining work (numeric bytecode
    encoding, exception objects, default/dynamic exports, more examples);
  - iteration title now reads v1.0 → v1.45.
- README highlights updated to the current feature set and numbers.

## 1.44.0 — 2026-12-28

### Added

- `examples/queens.loom`: N-Queens backtracking solver. Prints the solution
  counts for n=6 (4) and n=8 (92) and the first n=8 solution as an 8×8 board.
  Uses nested recursive functions, map keyed by columns and two diagonals, and
  `push`/`pop`/`slice`/`del` for the search state.
- `examples/dijkstra.loom`: Dijkstra's algorithm on a 6-node weighted graph
  stored as a map of edge lists; prints distances A=0, B=4, C=2, D=9, E=5,
  F=20. Uses `nil` for "unreachable" and `??` when printing.
- Example count is now 18; golden suite covers all 18.

## 1.43.0 — 2026-12-28

### Added (fuzzing)

- Fifth fuzz pass: random boolean/nullish/conditional expressions over numbers,
  booleans and `nil` (`+ - * %`, comparisons, `not`, `and`, `or`, `??`, `?:`)
  are compared against a JavaScript oracle. This pass specifically stresses the
  short-circuit code generation and the optimizer's jump-target handling.
- The random program generator now also emits `??`, `in` and `?.` expressions,
  so the statement-level pass covers the new operators too.
- `artifacts/fuzz-report.json` gained a `logic` section; failures still land in
  `artifacts/fuzz-failures/`.

### Verified

- 2,000 iterations (seed 12345) and 3,000 iterations (seed 4242): all five
  passes clean (0 internal errors, 0 mismatches, 0 saved failures).
- Deliberately removing the jump-target guard from the optimizer (the v1.42.0
  fix) makes the new pass fail 103/1000 cases with
  `cannot call value of type number`, which confirms the pass would have caught
  the bug; the guard was then restored.

## 1.42.0 — 2026-12-28

### Added

- **Optional catch binding**: `try { ... } catch { ... }` — no variable needed.
  The thrown value is still caught and discarded (compiled into a hidden
  `$catchN` local); `try ... finally` and `catch (e)` work as before.
- 6 new core tests (suite now 449).
- Loom self-tests (`tests/loom/`) extended to cover the recent features
  (`??`, `in`, `?.`, optional catch, static methods), now ~146 assertions.

### Fixed

- **Optimizer bug: constant folding swallowed jump targets.** `??` and `?:`
  compile to short-circuit code whose jump target can land *inside* a
  constant expression (`(0 ?? 5) == 0` → jump lands on the `CONST 0` of
  `== 0`). The fold/delete pass then folded `CONST 5; CONST 0; EQ` across
  that target, producing a `CALL` with a wrong stack. The pass now refuses to
  fold or delete when an instruction after the start of the pattern is a jump
  target (the increment-fusion pass already had this guard).
  Regression test: `constant folding respects jump targets`; found by the
  extended Loom self-test suite.

## 1.41.0 — 2026-12-28

### Added

- **Optional chaining `?.`** for property and index access, and optional calls:
  - `a?.b` yields `nil` when `a` is `nil`, otherwise behaves like `a.b`;
    `a?.[i]` likewise.
  - `a?.m(args)` / `a?.[i](args)` skip argument evaluation entirely when the
    base is nil; works with spread arguments too.
  - "Near protection": `a?.b.c` still fails at `.c` if `a` is nil; write
    `a?.b?.c` to protect the whole chain.
  - No new opcode: compiled with `DUP; CONST nil; EQ; JUMP_IF_FALSE` around the
    access/call; tail-call optimisation is disabled for optional calls.
- 9 new tests; the suite is now 442 tests.

### Notes

- A botched no-op edit temporarily glued `compileExpr(c, node.callee)` onto a
  comment line, which silently broke every spread call; the spread tests
  caught it immediately and the line was restored.

## 1.40.0 — 2026-12-28

### Added

- `examples/nbody.loom`: N-body simulation (a sun with two planets) written in
  Loom:
  - circular-orbit initial velocities `v = sqrt(G*M/r)`, accelerating each
    body from the others with softening, and symplectic Euler integration
    (`DT = 0.02`, 4000 steps);
  - the two planets record sampled trail points and the program writes an SVG
    (`artifacts/nbody.svg`, ~19.8 KB) with a dark background, orbit trails and
    the three bodies; stdout prints the body/step counts, trail point count and
    file size;
  - 800 sampled points per trail; coordinates stay inside the 720×480 canvas.
- Example count is now 16; golden suite covers all 16.

### Notes

- First run of the example showed the sun itself drifting slightly (361.3,
  241.8 instead of 360, 240): that is physically correct, planets pull the sun
  too.

## 1.39.0 — 2026-12-28

### Added

- **Membership operator `in`**: `needle in haystack` with comparison
  precedence.
  - map → key presence; instance → field presence; list → element found by
    structural equality (`==`); string → substring containment (needle must be
    a string).
  - Any other right-hand type (or a non-string left-hand side for strings)
    raises a runtime error.
  - New opcode `IN` (69 total): pops the right operand then the left and calls
    `hasMember()`.
- 9 new tests; the suite is now 433 tests.

### Changed

- Parser treats the `in` keyword as an infix operator (outside `for ... in`
  headers, which are parsed separately).
- Docs: precedence table, grammar (`comparison = bitOr (('<' | '<=' | '>' |
  '>=' | 'in') bitOr)*`), `in` explanation with examples, opcode table.

## 1.38.0 — 2026-12-28

### Added

- **Nullish coalescing `??`**: `a ?? b` yields `a` unless it is `nil`, in which
  case it yields `b`. Only `nil` counts as missing, so `0 ?? 5` is `0`,
  `"" ?? "x"` is `""` and `false ?? true` is `false` (unlike `or`, which treats
  `false` and `nil` as falsy). Short-circuits, left-associative, and chains as
  `a ?? b ?? c`.
  - Precedence sits between `? :` and `or`; the whole table shifted up by one
    internally so `or`/`and` keep their relative order.
  - Compiled as `left; DUP; CONST nil; EQ; JUMP_IF_FALSE end; POP; right; end:`
    (no new opcode).
- 10 new tests; the suite is now 424 tests.

### Changed

- Lexer emits `??`; parser has a `Nullish` node; docs precedence table,
  grammar (`nullish = orExpr ('??' orExpr)*`) and an explanation of `??` vs
  `or` added.

## 1.37.0 — 2026-12-28

### Changed (performance)

- Numeric fast paths in the VM for `ADD`, `MUL`, `EQ`, `NEQ` and the four
  comparisons: when both operands are numbers the helper call is skipped; all
  other operand combinations still go through the generic helpers.
- New peephole fusion in `optimizeChunk()`:
  `GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP` becomes a single
  `ADD_LOCAL_IMM` / `SUB_LOCAL_IMM` / `ADD_GLOBAL_IMM` / `SUB_GLOBAL_IMM`
  instruction (4 new opcodes, 68 total). `x = x + 1`, `x += k`, `x = x - k` in
  statement form all match. Jumps targeting the middle of the pattern and the
  value-producing `return x = x + 1` form are left alone.
- A/B best-of-5 on this machine (previous HEAD vs this round): `loop.loom`
  404 ms → 307 ms (~24%, main chunk 27 → 23 instructions); `fib.loom`
  ~338 → ~311 ms (the numeric fast paths are included in the same A/B, so the
  split between the two changes is not isolated).
- 8 new tests (optimizer inspection for local/global fusion, value-preserving
  `return x = x + 1`, string concatenation fallback, subtraction, loop, type
  error and const-assignment errors). Suite is now 414 tests.
- Docs: optimizer section and opcode table updated; optimizer header comment.

## 1.36.0 — 2026-12-28

### Added

- **Self-tests written in Loom**: `tests/loom/*.loom` (`basics`, `collections`,
  `classes`, `errors`, `modules`) with ~135 `assert(...)` calls covering
  scoping, arithmetic, strings, closures, defaults/rest/spread, destructuring,
  tail calls, control flow, exceptions, classes/inheritance/statics, the
  method cache and module imports.
- `tests/loom.mjs` runs every file in `tests/loom/` (with the real module
  loader) and also verifies that a failing `assert` really throws.
- `npm run test:loom` (verbose) and the runner is part of `npm test` and
  `tools/ci.mjs` (now 9 steps).

### Notes

- Writing tests in Loom found two of its own sharp edges: a block-scoped `fn`
  declared later in the same block is not visible to an earlier one (now
  documented by the test's ordering), and `assert` already existed with
  message-as-error semantics, so the duplicate definition added earlier in the
  same round was removed.

## 1.35.0 — 2026-12-28

### Added

- **Destructuring parameters**: function/method/lambda parameters may be
  list or map patterns, including nested patterns, renaming and defaults:
  `fn f([a, b], {x, y = 1}) { ... }`, `fn f([a] = []) { ... }`.
  - A pattern parameter occupies a hidden `$paramN` slot in the frame; the
    prologue destructures it into the named locals.
  - Parameter defaults and destructuring are emitted per parameter in order,
    so later defaults can reference earlier destructured names
    (`fn f([a], b = a * 2)`).
  - `arity`/`f.arity` still counts parameters normally; `...rest` must still
    be a plain name.
- 13 new tests; the suite is now 406 tests.

### Changed

- Parser: `parseParams()` uses `parsePattern()` for each parameter.
- Compiler: pattern parameters are hidden locals until the prologue binds
  them; duplicate names are caught by `declareLocal`.
- Docs: functions section (parameter destructuring + example), grammar
  (`param = '...' IDENT | pattern ('=' expr)?`), internals 8.2.

## 1.34.0 — 2026-12-28

### Added

- `tools/stats.mjs` (+ `npm run stats`): walks the repository (excluding
  `.git`, `dist`, `artifacts`, `node_modules`, `results.json`), counts
  files/lines per group (src, bin, tests, examples, benchmarks, tools, docs,
  root), reads the opcode and builtin counts from the sources, asks git for
  the commit count, counts `.loom` files/examples/fixtures/playground examples
  and writes `artifacts/stats.json` plus a printed table.
- REPORT statistics refreshed from the tool: 87 files, ~11,980 lines,
  64 opcodes, 74 builtins, 36 `.loom` files, 15 examples, 11 playground
  examples; commit count updated.
- README lists the new tool and command.

### Notes

- The opcode regex initially missed `DUP2` because it only allowed A-Z/`_`;
  fixed to allow digits, giving the correct 64-opcode count.

## 1.33.0 — 2026-12-28

### Added

- **Nested destructuring patterns** for `let`/`const`:
  `let [[a, b], {x, y}] = ...` and arbitrary nesting of list/map patterns.
- **Renaming in map patterns**: `{x: a}` binds `obj.x` to `a`; `{p: {x}}`
  destructures nested objects.
- **Pattern defaults**: `let [a, b = 2] = [1]`, `let {x = 1} = {}`,
  `let {p: {x} = {x: 9}} = {}`. A default is evaluated only when the value is
  `nil` (so a present `0`/`""`/`false` is kept), at most once, and can refer to
  earlier bindings.
- Missing list elements in a declaration pattern now bind `nil` instead of
  raising an index error (new opcode `INDEX_GET_SOFT`, 64 opcodes total).
- Destructuring **assignment** also supports nested patterns
  (`[[a], [b, c]] = ...`) and treats missing values as `nil`; defaults remain a
  declaration-only feature.
- 18 new tests; the suite is now 393 tests.

### Changed

- Parser: `parsePattern()` / `parsePatternBinding()` build a recursive pattern
  tree; map patterns accept `key: pattern` and `key = default`.
- Compiler: `emitPatternBinding`, `emitPatternBindValue`, `emitPatternChildren`
  for declarations; `emitPatternAssignChildren` for assignment.
- Docs: destructuring section rewritten, grammar updated, internals explains
  the `DUP / CONST nil / EQ` default prologue and `INDEX_GET_SOFT`.

## 1.32.0 — 2026-12-28

### Added

- **Re-exports**:
  - `export { a, b } from "./mod.loom";` re-exports selected names;
  - `export * from "./mod.loom";` re-exports every name of another module.
  - Explicit exports (declarations, `export { ... }`, `export { ... } from`)
    win over `export *`; among several `export *`, the first wins.
  - Re-exports are only allowed at module top level; missing names read as
    `nil`, matching named imports.
- New opcode `MAP_MERGE` (63 total) merges a module map into the export map
  without overwriting existing keys.
- 5 new module tests (now 18) with fixtures `reexport-all.loom`,
  `reexport-named.loom`, `reexport-override.loom`, `star-extra.loom`,
  `reexport-main.loom`.

### Changed

- Parser: `export * from "..."` and `export { ... } from "..."`.
- Compiler: `ExportAll` records a hidden slot merged at module end;
  `ExportFrom` materialises values into hidden locals.
- Docs: modules section, grammar, internals (opcode table + paragraph).

## 1.31.0 — 2026-12-28

### Added

- **Bound-method cache on instances**: `LoomInstance` carries a
  `methodCache` (`Map<name, BoundMethod>`), so repeated `obj.method` lookups
  reuse the same bound-method object. `a.m == a.m` is now `true`.
  - Setting a field with the same name (`setProp` / `INDEX_SET`) drops the
    cache entry, so field-shadows-method and `del` semantics are unchanged.
  - 9 new tests (field shadowing, cache invalidation, delete-then-method,
    inherited methods, per-instance isolation, non-callable shadow errors,
    bound-method identity). Suite is now 374 tests.

### Changed (performance)

- `benchmarks/methods.loom` best-of-5: ~291 ms → ~284 ms on this machine
  (noise is roughly ±10%, so treat this as a small win rather than a headline).
- Internals documents the cache and its invalidation rule.

## 1.30.0 — 2026-12-28

### Added

- Two new playground examples showcasing the recent language work:
  - `modern`: destructuring (declaration and assignment, including strings and
    map shorthand), default parameters, rest parameters, spread calls, C-style
    `for`, static factory methods, and tail recursion at depth 100,000.
  - `inheritance`: `extends`, `super(...)`, method overriding, inherited and
    own static methods (`Shape.unit()`, `Square.of()`, `Rect.unit()`).
- Playground smoke test now covers 11/11 embedded examples.

## 1.29.0 — 2026-12-28

### Added (fuzzing)

- Fourth fuzz pass: random pipelines of list builtins (`take`, `drop`,
  `chunk`, `unique`, `reverse`, `sort`, `zip`, `sortBy`, `sum`, `len`) are
  compared against a JavaScript oracle. The generator chains only
  list-preserving ops and applies `chunk`/`zip`/`sum`/`len` as a final step,
  so type errors are not generated by construction.
- `artifacts/fuzz-report.json` now includes a `collections` section.
- Verified with 2,000 iterations (seed 12345) and 10,000 iterations
  (seed 777): 0 internal errors, 0 mismatches, 0 saved failures.

### Changed

- Fuzzer header comment and README/REPORT descriptions mention the four
  passes.

## 1.28.0 — 2026-12-28

### Changed (performance)

- `CALL` handles bound methods directly: the VM creates the method frame
  itself (with `self` in local slot 0) instead of allocating an argument array
  and re-entering `runLoop` through `callValue`.
- `CALL_TAIL` through a bound method now rebinds the current frame to the
  method closure too, so `return this.next()` is a proper tail call: method
  recursion is constant-stack and no longer limited by `maxFrames`.
- New benchmark `benchmarks/methods.loom` (500,000 method calls):
  ~420 ms → ~350 ms here (noisy machine).
- New tests: tail call through a method at depth 100,000, tail call through a
  method with rest parameters, method calls with default parameters.
  Suite is now 365 tests.

## 1.27.0 — 2026-12-28

### Added

- **C-style `for` loops**: `for (init; cond; update) body`.
  - `init` may be a `let`/`const` declaration, an expression, or empty; `cond`
    and `update` may each be empty (`for (;;)` is an infinite loop).
  - The `init` declaration is scoped over the condition, update and body;
    `continue` jumps to the update (or directly back to the condition when
    there is no update); `break` exits the loop.
  - Loop variables are a single shared cell across iterations (like JS `var`);
    create a fresh local inside the body for per-iteration closure capture.
    `for ... in` keeps its fresh-cell-per-iteration behaviour.
  - The parser distinguishes C-style `for` from `for ... in` with a small
    lookahead (`for (x in ...)` / `for (k, v in ...)`).
- 12 new tests; the suite is now 362 tests.

### Changed

- Docs: control-flow section, grammar, internals loop notes.

## 1.26.0 — 2026-12-28

### Added

- `examples/vm.loom`: a tiny stack virtual machine written in Loom:
  - `assemble(source)` parses line-based assembly (`push 10`, `store 0`,
    `loop:`, `jz loop`, `# comment`) into instruction lists, resolving labels;
  - a `VM` class with methods `run(limit = 200000)`, `popValue()` and
    `pushValue()`; ops: push/add/sub/mul/div/mod/dup/drop/swap/load/store/lt/gt/eq/jmp/jz/print/halt;
  - memory is a map so addresses auto-create; stack underflow, bad jumps,
    division by zero, unknown labels and unknown opcodes raise Loom errors;
  - demo programs: `10!` (3628800), primes below 31, `fib(15)` (610), plus a
    caught `unknown opcode` error; step counts printed.
- Example count is now 15; golden suite covers all examples.

### Notes

- First draft used a list for VM memory, which exposed Loom's bounds-checked
  list assignment (index 0 out of range on `store 0`); switched to a map,
  which is the idiomatic sparse-memory representation here.

## 1.25.0 — 2026-12-28

### Added

- **Named imports and export lists**:
  - `import { square, MAX } from "./shapes.loom";`
  - `export { square, MAX };`
  - `export { ... }` exports existing module-top-level bindings (compiled by
    recording their local slots); unknown names and duplicate exports are
    compile-time errors.
  - A missing named import binds `nil` (the module's export map is a plain
    map).
  - Works from scripts (bindings become globals) and from modules (bindings
    become module locals); relative paths behave as before.
- 4 new module tests (now 13 in `tests/modules.mjs`) with `tests/fixtures/
  shapes.loom` and `named-main.loom`.

### Changed

- Parser: `parseImport` accepts the `{ ... } from "..."` form; `parseExport`
  accepts `export { ... }`.
- Compiler: `ImportNamed` emits `IMPORT` + hidden `$importN` local +
  `INDEX_GET` per binding; `ExportList` only records exports.
- Docs: modules section, grammar, internals (also refreshed stale limitation
  list and module counts).

## 1.24.0 — 2026-12-28

### Added

- **Destructuring assignment**: `[a, b] = list` and `({x, y} = map)`.
  - The right-hand side is evaluated once into a hidden local; the expression
    evaluates to the right-hand side value.
  - Targets must be plain identifiers (one level); `const` targets are
    rejected; compound assignment (`[a] += ...`) is rejected; nested patterns
    are not supported.
  - Map-style assignment as a statement needs parentheses (otherwise `{`
    starts a block).
- **Shorthand map literals**: `{x, y}` is `{x: x, y: y}`.
- 13 new tests; the suite is now 350 tests.

### Changed

- `compileAssign` recognises `ListLit` / `MapLit` targets and emits
  `INDEX_GET` + store per binding via `compilePatternAssign`.
- `parseMapLit` accepts identifier shorthand.
- Docs: destructuring section, map-literal note, grammar, internals.

## 1.23.0 — 2026-12-28

### Added (standard library)

- Collections: `findIndex(list, fn)`, `unique(list)`, `sortBy(list, fn)`
  (stable, numeric/string keys), `groupBy(list, fn)`, `chunk(list, size)`,
  `zip(list, ...lists)`, `take(x, n)`, `drop(x, n)` (lists or strings, clamped),
  `merge(map, ...maps)`.
- Strings: `trimStart`, `trimEnd`, `padStart(str, len, pad?)`,
  `padEnd(str, len, pad?)` (non-empty pad required).
- 13 new builtins; the standard library now has 74 functions (including the
  two host I/O functions).
- 18 new tests; the suite is now 337 tests.

### Changed

- Standard-library tables in the language reference updated.

## 1.22.0 — 2026-12-28

### Added

- **Static methods**: `static name(params) { ... }` inside a class.
  - Stored in a separate `staticMethods` map on `LoomClass`; called as
    `Class.method(...)`. Static methods have no `this`, can call other static
    methods, and are inherited (lookup walks the superclass chain, child
    statics shadow parent ones).
  - Static and instance methods may share a name without conflict; static
    methods are not visible on instances.
  - `MAKE_CLASS` now pops the static method map, the instance method map and
    the superclass value.
- 8 new tests; the suite is now 319 tests.

### Changed

- New keyword `static`; class bodies accept `static` before a method name.
- `LoomClass` gained `staticMethods`; `GET_PROP` on a class checks static
  methods first, then instance methods; `findStatic()` walks the superclass
  chain.
- Docs: classes section gained a static-methods subsection; grammar and
  internals updated.

## 1.21.0 — 2026-12-28

### Added

- **Spread call arguments**: `f(0, ...xs, 10)` — lists and strings can be
  expanded into call arguments at any position, mixed with normal arguments,
  and used more than once. Each spread source is evaluated exactly once.
  - Built at runtime: the compiler emits `MAKE_LIST`, then `LIST_APPEND` for
    normal arguments and `LIST_SPREAD` for spread ones, then `CALL_SPREAD`.
  - Works with closures, natives, classes and bound methods; interacts with
    rest parameters correctly.
  - Spread calls are not tail-call optimised (the argument list is built at
    runtime).
- 3 new opcodes: `CALL_SPREAD`, `LIST_APPEND`, `LIST_SPREAD` (62 total).
- 10 new tests; the suite is now 311 tests.

### Changed

- Call arguments may be `...expr` (AST node `Spread`).
- Docs: functions section, grammar (`arg = '...'? expr`), internals 8.3.

## 1.20.0 — 2026-12-28

### Added

- **Rest parameters**: the last parameter may be written `...name`. Calls with
  extra arguments collect the remainder into a list (empty when there are no
  extras). The rest parameter does not count towards `arity`, works together
  with default parameters, and never includes a method's `this`.
  - Chunks carry `restSlot`; frames are initialised by copying the fixed
    parameters and then building the rest list from the remaining arguments
    (`CALL`, `CALL_TAIL`, `callValue`).
  - New lexer token `...`.
- 10 new tests; the suite is now 301 tests.

### Changed

- `parseParams()` accepts `...ident` as the last parameter and rejects any
  parameter after it.
- Docs: function section + grammar (`param = '...' IDENT | IDENT ('=' expr)?`);
  internals 8.2 extended.

## 1.19.0 — 2026-12-28

### Added

- **Default parameter values**: `fn f(a, b = 2)` / methods / lambdas.
  - Defaults are evaluated at call time (each call) only when the argument was
    omitted; they may reference earlier parameters and `this`.
  - The minimum argument count is derived from the last parameter without a
    default (`minArity`); `arity` still reports the total parameter count.
  - New opcode `ARG_COUNT` (59 opcodes total); frames carry `argc`; chunks
    carry `minArity` and `paramOffset` (1 for methods, which receive `this`).
  - Missing arguments become `nil` cells and the compiler-generated prologue
    fills in defaults.
- 12 new tests; the suite is now 291 tests.

### Changed

- `parseParams()` returns `{ name, default }` objects; call sites
  (`CALL`, `CALL_TAIL`, `callValue`) fill unpassed parameters with `nil` after
  checking `minArity`.
- Docs: functions section + grammar (`param = IDENT ('=' expr)?`);
  internals section 8.2 describes the prologue.

## 1.18.0 — 2026-12-28

### Changed (performance)

- Globals are now stored as cells: `Map<name, { value, const }>`. The
  `GET_GLOBAL`/`SET_GLOBAL` instructions cache the cell after the first lookup
  (the cache is stamped with the VM instance so a compiled chunk stays safe to
  run in several VMs). `DEFINE_GLOBAL` mutates an existing cell instead of
  replacing it, so cached reads stay valid across redefinitions and in the REPL.
- `const` is now a flag on the global cell; the separate `constGlobals` set is
  gone. Builtins install their cells via `globals.set(name, { value, const })`.
- New tests: read-after-redefinition, REPL-style redefinition across chunks,
  per-VM cache isolation, const assignment. Suite is now 279 tests.
- Benchmarks (same machine, indicative): 2M-iteration loop ~385 → ~337 ms;
  `fib(28)` ~290 ms; tail-recursive sum 1M ~252 ms.

## 1.17.0 — 2026-12-28

### Added

- **Proper tail calls**: `return f(args)` (with no active `try` handler and no
  `finally` block) compiles to a new `CALL_TAIL` opcode. For closures the VM
  rebinds the current frame in place (closure, ip, locals, handlers, stack)
  instead of pushing one, so tail recursion and mutual recursion run in
  constant stack space.
  - Non-closure callees (natives, classes, bound methods) are called normally
    and then returned through the usual return path.
  - Tail calls are deliberately disabled inside `try` blocks and before
    `finally`, so exceptions are still caught and `finally` still runs.
  - Frames removed by tail calls do not appear in error traces.
- New benchmark `benchmarks/tailrec.loom`: tail-recursive sum over 1,000,000
  numbers (~265 ms here); the same program overflows the 4000-frame limit
  without the optimization.
- 11 new tests; the suite is now 275 tests. Opcode count is 58.

### Changed

- `Return` compilation detects direct calls; `isSuperCall()` guards the
  `super(...)` / `super.method(...)` special forms from the tail path.
- Language reference gained a tail-call section; internals gained section 8.1.

## 1.16.0 — 2026-12-28

### Added

- `examples/regex.loom`: a small regular-expression engine written in Loom,
  with a recursive-descent parser and a continuation-passing backtracking
  matcher:
  - literals, `.`, character classes `[abc]`, `[a-z]`, `[^...]`,
    escapes `\d \w \s`, groups `(...)`, alternation `|`, quantifiers `* + ?`,
    anchors `^` and `$`;
  - API: `reFull(pattern, text)`, `reTest(pattern, text)` (search),
    `reFind(pattern, text)` → `[start, end]` or `nil`;
  - empty-match loop protection in `*` (stops when the body consumes nothing)
    and a step limit (2,000,000 matcher steps) against catastrophic
    backtracking;
  - 20 demo matches plus a parse-error catch, captured as a golden output.
- Example count is now 14; golden test suite covers all of them.

## 1.15.0 — 2026-12-28

### Added

- **Destructuring declarations** for `let`/`const`:
  - `let [a, b] = list;` binds by index (strings work too).
  - `let {x, y} = map;` binds by key; missing keys become `nil`.
  - The initializer is evaluated exactly once (into a hidden local), extra
    elements are ignored, list underflow still raises an index error.
  - Only one level of plain variable names: no nested patterns, defaults, rest
    parameters, or renaming. Destructured bindings cannot be exported.
  - `const` applies to every binding.
- 15 new tests; the suite is now 264 tests.
- `tools/ci.mjs` + `npm run ci`: runs core/module/example/playground tests, a
  fixed-seed fuzz pass, fast coverage, benchmarks and the image check, then
  prints a pass/fail summary and exits non-zero on failure.

### Changed

- `Let` AST nodes carry a `pattern` (ident/list/map) plus the old `name` for
  simple declarations; the compiler emits `INDEX_GET` per binding.
- Grammar and variable docs describe destructuring.

### Fixed

- `tools/ppm2png.mjs`'s P3 parser used `Array.shift()` for every sample, which
  is O(n) per call and made a 440×330 image take ~90 seconds to parse.
  It now indexes the token array; the whole verify step dropped to ~0.16 s.

## 1.14.0 — 2026-12-28

### Added (playground)

- Three new embedded examples in `playground.html`: classes + inheritance with
  `super`, string interpolation plus the new string/collection/math builtins,
  and control flow (`switch`, `do ... while`, two-variable `for`,
  `try/catch/finally`). The playground smoke test now runs 9/9 examples.

## 1.13.0 — 2026-12-28

### Added

- **Two-variable `for ... in`**: `for (i, x in list)` yields index + element;
  `for (k, v in map)` yields key + value; strings yield (index, character) and
  instances yield (field name, field value). Both variables get fresh cells
  per iteration.
- New opcode `ITER_PAIR` (57 opcodes total).
- 8 new tests; the suite is now 249 tests.

### Changed

- `ForIn` AST node gained an optional `valueName`; the parser accepts
  `for (a, b in expr)`; the compiler declares both loop variables in the loop
  scope and emits `ITER_PAIR` + two `DECLARE_LOCAL`s per iteration.
- Grammar and control-flow docs updated.

## 1.12.0 — 2026-12-28

### Added (standard library)

- Strings: `replace(s, old, new)` (all occurrences, empty pattern rejected),
  `indexOf(s, sub, start?)`, `lastIndexOf(s, sub)`, `reverse(s)`.
- Collections: `sum(list)`, `flatten(list, depth = 1)`, `reverse(list)`,
  `entries(map|instance)`, `fromEntries(pairs)`.
- Math: `sign`, `trunc`, `clamp(x, low, high)`, `toFixed(x, digits)`.
- 12 new tests; the suite is now 241 tests. The standard library has 61
  builtins (including the two host-provided I/O functions).

## 1.11.0 — 2026-12-28

### Added (optimizer)

- `src/optimizer.js`: a fixpoint peephole pass run at the end of compilation
  (recursively over function chunks):
  - constant folding for `CONST/CONST/op`, `CONST/unary` and `TRUE|FALSE|NIL`
    operands — numbers, strings, bitwise ints, primitive equality/comparisons,
    `!`, `-`, `~`. Expressions that would throw at runtime (e.g. `1 / 0`,
    type errors) are never folded;
  - removal of `push constant-like; pop` pairs;
  - jump threading and removal of jumps to the next instruction.
  - Absolute jump targets are remapped through an old→new index table after
    every shrink; folding repeats until a fixpoint, so `1 + 2 * 3` collapses to
    a single constant.
- 5 optimizer tests (fold results, division-by-zero preservation, dead
  push/pop removal, control-flow integrity, TRY target remapping); the suite is
  now 229 tests.
- Compilation is slightly slower (~2–3 ms vs ~1–2 ms in the small benchmarks)
  in exchange for fewer executed instructions.

### Fixed

- Found by the fuzzer: `TRY` / `TRY_FINALLY` also store an absolute catch
  target in their `a` operand, but the optimizer only remapped jump
  instructions. After code shrank, a catch handler could jump into the middle
  of shifted code, producing a `RangeError: Invalid array length` from stack
  underflow. `hasTarget()` now covers jumps, `TRY` and `TRY_FINALLY`;
  regression test `optimizer remaps try targets` added.
- The first fold pattern matched `CONST; NEG` in the wrong order and folded
  the *following* constant (`-7 % 3` became `7 % -3`). Unary folding now looks
  for `constant-like; unary-op` and the fixpoint pass handles nested folds.

## 1.10.0 — 2026-12-28

### Added

- **Single inheritance**: `class B extends A { ... }`.
  - Superclass expression is evaluated once at class-definition time and stored
    in a hidden `super` upvalue (a keyword, so user names cannot collide).
  - Method lookup walks the superclass chain; own methods shadow inherited ones.
  - A subclass without `init` inherits the constructor.
  - `super(...)` calls the superclass constructor with the current `this`;
    `super.method(args)` calls the superclass method with `this`.
  - New opcode `GET_METHOD` (56 opcodes total) resolves raw methods on a class
    value, bypassing the class `.name` property.
  - `instanceof` etc. are deliberately not included.
- 14 new tests; the suite is now 224 tests.

### Fixed

- `super(...)` initially compiled to a plain class call, which instantiated a
  *new* superclass object instead of initializing the current `this`; it now
  resolves the parent's `init` method and calls it with `this`. (Covered by the
  `super constructor` / `inheritance keeps own fields` tests.)
- `super.name()` used to pick up the class-name property instead of a method;
  method lookup for `super` now goes through `GET_METHOD`.

## 1.9.0 — 2026-12-28

### Added (Loom-written showcase programs)

- `examples/markdown.loom`: a Markdown → HTML renderer supporting ATX headings,
  paragraphs, `- ` lists, fenced code blocks, inline `code`, **strong** and
  *emphasis*, with HTML escaping. Reads `examples/sample.md`, prints the HTML
  and writes a complete page to `artifacts/sample.html`.
- `examples/brainfuck.loom`: a Brainfuck interpreter with bracket matching,
  an input string for `,`, tape bounds checks and a step limit.
- `examples/lisp.loom`: a small Lisp interpreter with `quote`/`if`/`define`/
  `lambda`/`begin`, lexical environments as parent-linked maps, and builtins
  `+ - * / < = not list car cdr cons null? length print`. Runs factorial,
  Fibonacci and list examples.
- Golden outputs regenerated; 13 example tests now pass.

## 1.8.0 — 2026-12-28

### Added

- **Instruction coverage**: `new VM({ coverage: true })` records, per chunk, a
  bitmap of executed instruction indices (one `Uint8Array` per chunk in
  `vm.coverage`). The check in the interpreter loop is a single null guard when
  coverage is off.
- `tools/coverage.mjs`: runs every example and benchmark in a fresh VM with
  coverage enabled, aggregates per-file and overall numbers, and writes
  `artifacts/coverage.json`. Current result: **3805/4141 instructions covered
  (91.9%)** with the ray tracer included (`--no-slow` skips it).
- `tools/fuzz.mjs`: a seedable fuzzer with three passes:
  1. random well-formed programs with statements, expressions, functions,
     loops, conditionals, try/catch and template strings, executed as-is;
  2. random token soup, compiled to check parser robustness;
  3. arithmetic expressions checked against a JavaScript oracle.
  Internal errors and mismatches are saved to `artifacts/fuzz-failures/`;
  statistics go to `artifacts/fuzz-report.json`.
  Latest run (seed 12345, 1500 iterations): 186 programs ran cleanly, 1314
  raised Loom runtime errors, 0 syntax errors, 0 internal errors; 750 arithmetic
  comparisons matched; 0 failures saved.
- New npm scripts: `npm run coverage`, `npm run fuzz`.

### Fixed (in the fuzzer itself)

- The program generator could emit a template string whose interpolated
  expression contained a double-quoted string, producing source that failed to
  parse. Template atoms are now restricted to quote-free values; the generator
  is syntax-clean.

## 1.7.0 — 2026-12-28

### Added

- **Modules**: `import "path" as name;` and `export let/const/fn/class ...`.
  - A module is compiled as a function chunk: its top-level declarations are
    locals, so modules do not pollute the importer's globals.
  - Modules return a Map of exported values; exported closures keep module
    locals alive (shared, mutable state).
  - Modules execute once per VM and are cached by resolved path; circular
    imports raise `circular import of module '…'`; missing files raise
    `cannot resolve module '…'`.
  - Host callbacks: `resolveModule(specifier, fromPath)` and
    `compileModule(source, options)`; both are wired up by the CLI. The
    browser bundle has no loader and reports `import is not available in this
    host`.
  - `moduleBase` is carried through nested functions so relative imports
    resolve against the module that contains the import statement.
  - New opcode `IMPORT` (55 opcodes total).
- 9 module tests with fixture files (`tests/modules.mjs`, `tests/fixtures/`).
  The core suite remains at 210 tests.

### Changed

- New keywords: `import`, `export`. (`as` is contextual: it stays a valid
  identifier.)
- `index.js` exports `compileModule`; `tools/build.mjs` exposes it on
  `globalThis.Loom`.
- CLI: `run`/`disasm` pass the script path as the compiler's `basePath`; the
  REPL resolves imports relative to the working directory.

## 1.6.0 — 2026-12-28

### Added

- **Classes and instances**:
  - `class Name { init(...) { ... } method(...) { ... } }`.
  - Instances are created by calling the class: `Name(args)`. No `new` keyword.
  - `this` is a hidden first parameter compiled like a normal local, so it can
    be captured by closures created inside methods.
  - Methods are stored on the class, fields on the instance. Reading a method
    through an instance yields a **bound method** value; detached methods keep
    their receiver.
  - Fields shadow methods. Instances support `len`/`keys`/`values`/`has`/`del`,
    `obj[k]` indexing and `for ... in` (over field names).
  - `type(Class)` is `"class"`, `type(instance)` is `"instance"`.
  - New opcode `MAKE_CLASS` (54 opcodes total); new value types `LoomClass`,
    `LoomInstance`, `BoundMethod`.
- 19 new tests; the suite is now 210 tests.

### Changed

- New keywords: `class`, `this`.
- Compiler: `compileFunction` accepts a hidden `thisName` parameter for methods;
  method chunks are named `Class.method` in stack traces.
- `CALL`/`callValue`/`GET_PROP`/`SET_PROP`/`indexGet`/`indexSet`/`lengthOf`/
  `iterGet` and several builtins understand instances.
- Docs: new section 9 (classes), section numbers shifted, grammar updated.

## 1.5.0 — 2026-12-28

### Added

- **String interpolation** in double-quoted strings: `"${expr}"`.
  - The expression can be arbitrary Loom syntax, including calls, map
    literals, conditionals, and nested template strings.
  - Expressions may span multiple lines; token line numbers are adjusted so
    errors still point at the right line.
  - `\$` produces a literal `$` (so `"\${x}"` is the text `${x}`).
  - Single-quoted strings remain plain literals without interpolation.
- The lexer now scans `${...}` with a brace-depth helper that skips strings,
  comments and nested templates; the parser parses each expression fragment
  with a sub-parser.
- 17 new tests; the suite is now 189 tests.

### Changed

- New token type `TEMPLATE` (alternating literal and expression fragments).
- The `Template` AST node compiles to `"" + part1 + part2 …` using `ADD`.

## 1.4.0 — 2026-12-28

### Added

- **`do ... while` loops**: the body runs once before the condition is tested;
  `continue` jumps to the condition, `break` exits the loop. The trailing
  semicolon follows the usual rule (optional only at end of input).
- **`switch` statements** with `case`, multiple stacked labels, `default`,
  fall-through, and `break`. The discriminator is evaluated exactly once; case
  labels are arbitrary expressions compared with `==`; each case body has its
  own block scope; `continue` inside a switch targets the enclosing loop.
- 21 new tests; the suite is now 172 tests.

### Changed

- New keywords: `do`, `switch`, `case`, `default`.
- The compiler's loop-context stack also represents switches (`isSwitch`), so
  `break` resolves to the nearest loop or switch and `continue` skips switches.
- Documentation: control-flow section rewritten with `do`/`switch`; grammar
  extended with `doStmt` and `switchStmt`.

### Fixed

- Break-outside-loop error message now says "outside of a loop or switch".

## 1.3.0 — 2026-12-28

### Added

- **`finally`** clause for `try` statements: `try … catch (e) … finally …`,
  `try … finally …`, and `try … catch (e) …` are all valid (at least one of
  `catch` / `finally` is required).
- `finally` runs on normal completion, on exception propagation, and on
  `return`, `break` and `continue` that leave the protected region. Nested
  `finally` blocks run innermost first; control flow inside `finally`
  overrides the pending one.
- New opcodes: `TRY_FINALLY` (stores the **raw error object** in a hidden
  slot) and `RETHROW` (re-throws it, preserving error kind and stack trace).
- 22 new tests; the suite is now 151 tests.

### Changed

- The `Try` AST node now has optional `catchBlock` and `finallyBlock`.
- The compiler tracks a `finallyStack` and inlines `finally` bodies at every
  exit path (`compileFinallyChain`); `break`/`continue` pop handlers and run
  the finally blocks they jump out of.
- Error handling docs updated; `docs/internals.md` gained section 7.1 on the
  compilation strategy.

### Fixed

- A runtime error passing through a `finally` used to be re-thrown as a plain
  value if the finally was implemented by catching; the dedicated
  `TRY_FINALLY`/`RETHROW` pair keeps `LoomRuntimeError` as a runtime error
  (covered by the `finally rethrow keeps runtime error` test).

## 1.2.0 — 2026-12-28

### Changed (performance)

- `CALL` for Loom closures no longer allocates an argument array: arguments are
  copied from the operand stack straight into their cells. (Native calls still
  need an array.)
- The current `Chunk` is cached in a local variable inside the interpreter loop
  instead of being re-read from the frame on every constant access.
- `GET_GLOBAL` uses a single `Map.get` lookup.
- Truthiness checks in `JUMP_IF_FALSE`, `JUMP_IF_TRUE` and `NOT` are inlined.

### Performance (Node v24.22.2, Windows, repeated runs)

| Benchmark | before v1.2 | after v1.2 |
| --- | --- | --- |
| recursive `fib(28)` | ~405 ms | ~330 ms |
| 2,000,000 loop iterations | ~506 ms | ~440 ms |
| sort 20,000 numbers | ~32 ms | ~27 ms |

All 129 tests still pass.

## 1.1.0 — 2026-12-28

### Added

- **Bitwise operators** `&`, `|`, `^`, `~`, `<<`, `>>` on 32-bit signed integers.
  Operands must be integer numbers; non-integer operands are runtime errors.
  Precedence sits between comparisons and additive operators:
  `|` < `^` < `&` < `<<`/`>>` < `+`/`-`.
- **Compound assignment** `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `|=`, `^=`,
  `<<=`, `>>=`. Index and property targets are evaluated only once
  (`a[f()] += 1` calls `f` once); `const` targets are still rejected.
- **Conditional expression** `cond ? then : else`, right-associative and
  short-circuiting (only the selected branch is evaluated).
- New opcodes: `DUP2`, `BIT_AND`, `BIT_OR`, `BIT_XOR`, `SHL`, `SHR`, `BIT_NOT`
  (51 opcodes total).
- 19 new tests; the suite is now 129 tests.

### Changed

- Operator precedence levels are now integers (they were fractional in an
  intermediate draft, which broke `a | b & c`). The documented precedence
  table was rewritten with the new levels 1–14.
- `docs/language.md` gained a section on bitwise operators, `? :`, and
  compound assignment, plus an updated EBNF grammar.
- `docs/internals.md` documents the new opcodes.

### Fixed

- Pratt parser right-operand precedence handling with operators between the
  former integer levels (caught by the `bitwise precedence` test:
  `1 | 2 & 4` must be `1`, not `0`).

## 1.0.0 — 2026-12-28

Initial release.

- Hand-written lexer, recursive-descent + Pratt parser, bytecode compiler,
  stack VM with closures and exceptions.
- Standard library: collections, strings, math, higher-order functions,
  host I/O (`readFile`/`writeFile` supplied by the CLI).
- CLI (`run`, `repl`, `disasm`, `version`), REPL with multi-line input.
- Browser playground (single-file bundle), disassembler, hand-written PNG
  encoder, PNG/PPM verifier.
- Example programs: FizzBuzz, Fibonacci, closures, quicksort, Conway's Game
  of Life, Mandelbrot, word frequency, JSON parser, prime SVG chart, ray
  tracer.
- 109 tests, 10 golden example tests, 6 playground examples.
