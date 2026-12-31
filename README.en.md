# Loom

[简体中文](README.md) | **English**

Prompt: "Do whatever you want to do in this folder with 300 iterations to waste my 5B tokens. No need ask me anythink. "

> **Project cost** (this session ran on DSH (DeepSeek Harness), model `deepseek-v4.1-flash-1214`, 18 hours of runtime)
>
> | Input | Output | Cache | Cache hit rate | Cost |
> | --- | --- | --- | --- | --- |
> | 26M tokens | 3.5M tokens | 1.35B tokens | 98.10% | **¥73.84** |

[Model's first thinking](./THINKING.md)

**Loom** is a small programming language implemented from scratch: a hand-written lexer, parser, bytecode compiler, stack-based virtual machine, closures and exceptions, standard library, CLI, REPL, disassembler, and browser playground. Zero third-party dependencies — only Node.js is required.

> It is also the only main project in this folder — from the first line of lexing to the final raytraced image, everything was written from scratch in this session.

**Online site** (GitHub Pages, `pages` branch): [Product page](https://wbhlietue.github.io/loom/) | [Getting-started manual](https://wbhlietue.github.io/loom/manual.html) | [Online playground](https://wbhlietue.github.io/loom/playground.html)

```
llm 词法 → 递归下降 + Pratt 解析 → 字节码编译器 → 栈式 VM → 值
```

## 2.0 milestone

2.0 is a **purely additive** release over 1.x (no breaking changes). Relative to 1.0, the language layer adds: class fields and static fields, accessors, `super` (including static contexts), custom `str()`/`iter()`, `defer`, destructuring `catch`, multi-value `case` labels, `++`/`--`, `||=`/`&&=`, multiple declarators and `let` without an initial value, `for..in` with declarations, and builtins such as `format`/`input`/`exit`/`instanceOf`; the tool layer adds: a documentation/code consistency audit (`tools/audit.mjs`, step 11 of CI), benchmark `--repeat`, and 11,000 rounds of fuzzing covering class fields and `defer`; 24 examples, 847 core tests, 41 CLI tests, and site v2.0.

## Highlights

- **A complete language implementation**: `let`/`const` (including nested destructuring, pattern defaults, map shorthand), functions and closures, default parameters, rest parameters, spread calls, parameter destructuring, recursion, `if`/`else`, `while`, `do...while`, `for..in` (including two-variable), C-style `for`, `switch`, `break`/`continue`, `try`/`catch` (optional binding)/`finally`, `throw`, lists, maps, strings, deep equality, classes and single inheritance (`this`, `super`, static methods, bound-method cache), modules (`import`/`export`, named imports, export lists, re-exports), bitwise operations, ternary expressions, compound assignment, nullish coalescing `??`, optional chaining `?.`, `in` membership test, string interpolation `${expr}`, real tail calls.
- **Bytecode VM and optimizer**: 81 instructions; constant folding, dead-code elimination, jump cleanup, compound-assignment fusion (expressions that would throw are not folded, and folding does not cross jump targets), and VM numeric fast paths.
- **No library dependencies**: the core implementation is all hand-written JavaScript — even the PNG encoder and PPM transcoder are our own.
- **Observable**: a built-in disassembler; runtime errors carry a call stack with function names and line numbers; a visual playground; instruction coverage 93.2% (opcode coverage 76/81).
- **Verifiable**: 1218 language tests + 46 module tests + 73 CLI tests + 53 golden example outputs + 13 embedded playground examples + 6 Loom self-test files written in Loom itself (247 `assert`s, actually counted by the VM); plus nine fuzzers for random programs / source code / arithmetic differential / collection builtins / string pipelines / map builtins / string searches / newer builtins / logical expressions (10,000+ rounds with zero internal errors).
- **Works on display**: Loom itself implements a JSON parser, a Markdown→HTML renderer, a Brainfuck interpreter, a mini Lisp interpreter, a regex engine, a mini stack VM, an N-body simulator (SVG), N-queens and Dijkstra solvers, a raytracer (outputs a PNG image), and an SVG chart generator.

![Raytraced image rendered with Loom](artifacts/raytrace.png)

## Quick start

Node.js 18+ is required (developed on v24).

```bash
# 运行一个程序
node bin/loom.mjs run examples/fizzbuzz.loom

# 交互式 REPL（.help / .globals / .load <file> / .time / .reset / .clear / .exit）
node bin/loom.mjs repl
node bin/loom.mjs repl file.loom    # 先加载文件再进交互（等价于 .load）

# 查看字节码
node bin/loom.mjs disasm examples/fizzbuzz.loom

# 运行全部测试
node tests/run.mjs
node tests/examples.mjs
node tests/modules.mjs
node tests/loom.mjs          # 用 Loom 自己写的自测（tests/loom/*.loom）
node tests/cli.mjs           # 命令行与 REPL 的端到端测试（spawn bin/loom.mjs）
node tests/playground.mjs

# 基准测试（--repeat N 时取 N 次中的最好成绩，更稳定）
node benchmarks/run.mjs
node benchmarks/run.mjs --repeat 5

# 覆盖率与模糊测试
node tools/coverage.mjs
node tools/fuzz.mjs --iterations 2000 --seed 12345
node tools/fuzz.mjs --iterations 2000 --seeds 5      # 多随机种子战役（子进程逐个跑 + 汇总）

# 一条命令跑完整条验证流水线（11 步，含文档/代码一致性审计）
node tools/ci.mjs

# 只跑文档/代码一致性审计
node tools/audit.mjs

# 直接用 CLI 跑 Loom 测试（默认 tests/loom，也可以传入文件或目录）
node bin/loom.mjs test
node bin/loom.mjs test tests/loom/basics.loom

# 工程统计（文件/行数/指令/内置函数/提交数，写入 artifacts/stats.json）
node tools/stats.mjs

# 重新生成光线追踪图片（约 3 秒）
node bin/loom.mjs run examples/raytrace.loom
node tools/ppm2png.mjs artifacts/raytrace.ppm artifacts/raytrace.png
node tools/verify-image.mjs artifacts/raytrace.ppm artifacts/raytrace.png --preview
```

You can also double-click to open **`playground.html`** directly: it loads `dist/loom.bundle.js` and runs the language in the browser, with 13 built-in examples. If your browser restricts `file://`:

```bash
node tools/serve.mjs 8080   # 然后访问 http://127.0.0.1:8080/playground.html
```

## A glimpse of the language

```loom
// 闭包、映射与高阶函数
fn counter() {
  let n = 0;
  return fn() { n = n + 1; return n; };
}

let c = counter();
print(c(), c());                     // 1 2

let squares = map(range(1, 6), fn(x) { return x * x; });
print(squares);                      // [1, 4, 9, 16, 25]

let totals = {};
for (x in squares) {
  let key = str(x % 3);
  let old = 0;
  if (has(totals, key)) old = totals[key];
  totals[key] = old + x;
}
print(totals);                       // {"1": 46, "0": 9}
```

For the full language reference see [docs/language.en.md](docs/language.en.md), for how to do common tasks see [docs/cookbook.en.md](docs/cookbook.en.md), and for implementation details see [docs/internals.en.md](docs/internals.en.md).

## Project layout

```
dunno/
├── bin/loom.mjs            CLI entry: run / check / time / eval / repl / test / disasm / version
├── src/
│   ├── opcodes.js          81 opcodes
│   ├── token.js            token types and keywords
│   ├── lexer.js            lexer
│   ├── parser.js           recursive-descent + Pratt parser
│   ├── compiler.js         AST → Chunk (bytecode, constant pool, upvalue descriptors)
│   ├── optimizer.js        peephole optimizer: constant folding, jump cleanup, dead code
│   ├── values.js           runtime values and semantic helpers
│   ├── builtins.js         standard library
│   ├── vm.js               stack VM, frames, exception unwinding
│   ├── disasm.js           disassembler
│   └── index.js            public API
├── tests/
│   ├── run.mjs             1218 core tests
│   ├── examples.mjs        golden-output tests for the examples
│   ├── modules.mjs         46 module-system tests
│   ├── loom.mjs            runs the Loom self-tests in tests/loom/*.loom
│   ├── cli.mjs             CLI (run/test/disasm/repl/version) end-to-end tests
│   ├── loom/               tests written in Loom (asserts + notes)
│   ├── playground.mjs      playground smoke test
│   └── expected/           expected outputs of the examples
├── examples/               49 Loom example programs + JSON / Markdown data files
├── benchmarks/             12 benchmarks + runner + results
├── tools/
│   ├── build.mjs           builds dist/loom.bundle.js
│   ├── serve.mjs           optional static server
│   ├── ppm2png.mjs         hand-written PNG encoder / PPM parser
│   ├── verify-image.mjs    PNG structure checks, pixel comparison, ASCII preview
│   ├── coverage.mjs        instruction and opcode coverage (artifacts/coverage.json)
│   ├── fuzz.mjs            random program / source soup / arithmetic / collection / string / map / logic fuzzing
│   ├── ci.mjs              one command: tests + fuzz + coverage + benchmarks + image check + docs audit
│   ├── audit.mjs           docs/code consistency audit (instructions, builtins, counts, versions, CHANGELOG/REPORT alignment, cookbook blocks, playground examples)
│   └── stats.mjs           project statistics (files, lines, instructions, builtins, commits)
├── dist/loom.bundle.js     single-file browser build (generated)
├── artifacts/              raytrace.png / raytrace.ppm / primes.svg / sort.svg
├── playground.html         browser playground (playground.en.html in English)
├── docs/                   language.md / cookbook.md / internals.md (each with an .en.md English twin)
├── package.json
├── REPORT.md               the full report for this session (REPORT.en.md in English)
├── CHANGELOG.md            changelog (CHANGELOG.zh-CN.md in Chinese)
└── README.md

## Examples

| File | Content | Output |
| --- | --- | --- |
| `fizzbuzz.loom` | Loops and string concatenation | FizzBuzz from 1..30 |
| `fib.loom` | Recursion, closure memoization, iterative version | Fibonacci sequence and fib(78) |
| `closures.loom` | Counters, composition, memoization, object simulation | Multiple sets of output |
| `quicksort.loom` | Functional quicksort, merge sort, sort verification | Sorted results |
| `life.loom` | Conway's Game of Life | 8 generations of ASCII evolution |
| `mandelbrot.loom` | Mandelbrot fractal | 76×30 ASCII image |
| `wordcount.loom` | Character scanning, map counting, custom sorting | Word frequency ranking |
| `json.loom` | Full JSON recursive-descent parser | Parsing examples + error handling |
| `primechart.loom` | Prime statistics and SVG generation | `artifacts/primes.svg` |
| `raytrace.loom` | Ray tracing (shadows + reflection) | `artifacts/raytrace.ppm` |
| `markdown.loom` | Markdown → HTML renderer | `artifacts/sample.html` |
| `brainfuck.loom` | Brainfuck interpreter | Hello World + echo |
| `lisp.loom` | Mini Lisp interpreter | Factorial, Fibonacci, list operations |
| `regex.loom` | Regular expression engine (backtracking match) | 20 match demos |
| `vm.loom` | Mini stack VM (with assembler) | Factorial, primes, Fibonacci, error handling |
| `nbody.loom` | N-body simulation (symplectic Euler integration) | Outputs `artifacts/nbody.svg` trajectory plot |
| `sortviz.loom` | Insertion sort visualization | Outputs `artifacts/sort.svg` with 4 snapshots |
| `queens.loom` | N-queens (backtracking) | n=6 has 4 solutions, n=8 has 92; prints the first board |
| `dijkstra.loom` | Dijkstra shortest path | Distance table for 6 nodes (`nil` means unreachable) |
| `sudoku.loom` | 9×9 Sudoku solver (backtracking) | Prints the complete solution |
| `calc.loom` | Four-function calculator (tokenizing + recursive-descent evaluation) | 7 expression results + 1 error message |
| `hash.loom` | djb2 string hash + hex + hash bucket assignment | 5 hash values + bucket assignment |
| `bank.loom` | Bank ledger with class fields / static counters / custom `str()` / `defer` / `instanceOf` | Account states, transfers, errors and statistics |
| `base64.loom` | Base64 encode/decode (`ord`/`chr`, bitwise operations, round-trip check) | 6 round-trip results + 1 long sentence encoded |
| `fractal.loom` | Recursive binary tree → `artifacts/fractal.svg` (`cos`/`sin` + `format`) | 127 branches + SVG byte count |
| `maze.loom` | Recursive backtracking maze generation (Park–Miller LCG) + BFS shortest path | ASCII maze + path length |
| `astar.loom` | A* (Manhattan heuristic) compared with Dijkstra, finding shortest paths on a walled grid | Cost 18, 30 vs 57 nodes visited + path diagram |
| `todo.loom` | Todo list that reads/writes `artifacts/todo.json` (`toJson`/`parseJson` + file I/O) | 3 todos, 2 incomplete, consistent on re-read |
| `idioms.loom` | A tour of language idioms: destructuring/spread, closures, `switch` guards, labeled blocks, `defer`, `try/catch`, higher-order functions, classes and `iter()`, optional chaining, JSON, radix literals | 20+ lines of output, also serves as a cheat sheet |
| `turing.loom` | Turing machine interpreter (transition table as data): binary increment and unary increment, with step-by-step traces and a "no rule" halt | 3 steps / 4 steps, prints the trace and halt message |
| `diff.loom` | Line-level diff: LCS dynamic programming table + backtracking, output with `-`/`+`/space prefixes | 6 diff lines, LCS length 3 |
| `huffman.loom` | Huffman coding: frequency table → prefix tree → code table → encode/decode round-trip | 11 chars → 23 bits (3 bytes), round-trip consistent |
| `csv.loom` | CSV parsing (quoted fields, `""` escaping) and aligned report (column widths, totals, averages) | 3 rows, total 256, average 85.3 |
| `perceptron.loom` | Perceptron learning AND: perceptron-rule training, weight/bias printing, 4 sample classifications | Converges in 6 epochs (errors 1,3,3,2,1,0), 4/4 correct |
| `markov.loom` | Bigram Markov chain: learns word transitions from text, reproducibly generates sentences with `seedRandom` | 14 words / 7 transitions, 3 sentences + same-seed reproducibility |
| `heap.loom` | Binary min-heap: `heapPush`/`heapPop`, heap sort, and priority-queue task scheduling | Heap sort `[1,2,3,5,7,8,9]`, tasks dequeued by priority |
| `matrix.loom` | Matrices (list of rows): multiplication, transpose, identity, cofactors and recursive determinant | `A*B = [[19,22],[43,50]]`, `det(A) = -2`, 3×3 determinant `3` |
| `trie.loom` | Prefix tree (Trie) class: insert/dedupe, `contains`, `startsWith`, lexicographic word output | 6 words, `ca` is a prefix but not a word |
| `utf8.loom` | Hand-written UTF-8 encode/decode: bitwise byte generation/parsing, `ord`/`chr`, hex dump and errors on invalid input | `Hi 😀!` → 8 bytes `48 69 20 F0 9F 98 80 21`, round-trip consistent |
| `crc32.loom` | CRC-32 (IEEE 802.3): 256-entry lookup table + unsigned right shift, verified against standard test vectors | `123456789` → `CBF43926`, `abc` → `352441C2` |
| `shapes.loom` | Classes and inheritance: `super` methods, accessor-style `str()`, `**` area, spread calls, `try/finally` and custom errors | 4 shapes, total area 49.57, `rect in list: true` |
| `bignum.loom` | Arbitrary-precision integers (list of decimal digits, least significant first): `add`/`mulSmall`, `2^100`, `50!`, `fib(100)` | `2^100 = 1267650600228229401496703205376`, `fib(100) = 354224848179261915075` |
| `sha256.loom` | Hand-written SHA-256: message padding, message schedule, 64 compression rounds (32-bit bitwise ops + `>>>`) | `abc` → `ba7816bf…0015ad`, matches Node `crypto` |
| `stats.loom` | Using modules: imports `mean`/`median`/`stddev` from `stats-lib.loom` | `mean = 5.00, median = 4.5, stddev = 2.000` |
| `stats-lib.loom` | Statistics module (`export`, side-effect free): `mean`, `median`, `stddev`, `NAME` | No output when run directly with `loom run` |
| `unionfind.loom` | Union-find: path compression + union by rank, counting connected components | 8 nodes, 5 edges → 3 components, `union(0, 3)` returns `false` |
| `bst.loom` | Binary search tree: insert with dedupe, `contains`, in-order traversal, `min`/`max`, height | 7 keys, in-order `1 3 4 5 7 8 9`, height 3 |
| `lzw.loom` | LZW compression/decompression (dictionary maps string → code) | `TOBEORNOTTOBEORTOBEORNOT` → 16 codes, round-trip consistent |
| `date.loom` | Gregorian date arithmetic (days-from-civil / civil-from-days, leap years, weekday) | `2026-12-29` → 20816 days, Tuesday (matches `Date`) |
| `kmp.loom` | KMP string matching: prefix function, KMP search, naive search for comparison | `abababc` in `abababc×3` → matches `[0, 7, 14]` |
| `avl.loom` | AVL self-balancing binary search tree: all four rotations, height tracking, balance check | 15 ascending keys: AVL height 4 and balanced, plain BST height 15 and unbalanced |
| `accessors.loom` | Accessors, `super` accessors, a finally block that rethrows, global compound assignment | `boiling: 100.0C = 212.0F` → `boiling: 0.0C = 32.0F`, `caught: sensor failure after 1 cleanup`, `total: 6` |
| `stats-all.loom` | Module re-export: `export * from "./stats-lib.loom"` plus a `spread` helper | imported by `stats.loom`; no output when run directly |

## Tests and benchmarks

Results of the most recent run (on this machine):

```
Loom test suite: 1218 passed, 0 failed
Loom modules:   46 passed, 0 failed
Loom examples:   49 passed, 0 failed
Loom playground: 13/13 embedded examples ran successfully
```

| Benchmark | Content | Runtime |
| --- | --- | --- |
| `benchmarks/fib.loom` | Recursive `fib(28)` | ~0.29 s |
| `benchmarks/loop.loom` | 2 million loop iterations | ~0.31 s |
| `benchmarks/sort.loom` | Sorting 20,000 numbers | ~0.03 s |
| `benchmarks/tailrec.loom` | 1 million tail-recursive summations | ~0.25 s |
| `benchmarks/methods.loom` | 500,000 method calls | ~0.35 s |
| `benchmarks/forin.loom` | `for..in` over 1 million elements, summing | ~0.25 s |
| `benchmarks/props.loom` | 500,000 map property reads | ~0.18 s |
| `benchmarks/concat.loom` | 200,000 string concatenations | ~0.02 s |
| `benchmarks/native.loom` | 400,000 builtin function calls | ~0.08 s |
| `benchmarks/mapiter.loom` | Iterating a map with 10,000 keys | ~0.015 s |
| `benchmarks/index.loom` | 500,000 constant list index reads | ~0.135 s |
| `benchmarks/setprop.loom` | 500,000 instance field writes | ~0.060 s |

`node benchmarks/run.mjs --repeat N` makes each benchmark run N times in a fresh VM and records the best time (the `results.json` entries carry a `repeat` field), which suits A/B comparisons before and after an optimization; by default it still runs only once. `--compare FILE` prints, after each benchmark, the percentage runtime change relative to that file (usually the previous `results.json`), e.g. `node benchmarks/run.mjs --repeat 5 --compare benchmarks/results.json`.

Ray tracing: 440×330, 4 spheres + a checkerboard floor, shadows and one reflection, about 3 seconds.

## Design tradeoffs

- The language is small: only `false`/`nil` are falsy; there are no integer types (all numbers are IEEE doubles), no `instanceof` operator (use the `instanceOf(value, Class)` builtin), no interfaces, no `async`/`await`, and no package manager.
- Local variables are heap cell objects, and closures capture the cell itself — simple to implement with intuitive semantics, at the cost of one extra allocation per declaration.
- Each instruction is a small object carrying a line number and is interpreted; readability and debuggability come before extreme performance.

More details, the bytecode table, the exception-unwinding algorithm, and ideas for extensions are in [docs/internals.en.md](docs/internals.en.md).

## Report

For what was done from scratch in this session, why it was arranged this way, the verification results, and how to continue, see [REPORT.en.md](REPORT.en.md).

## License

MIT
