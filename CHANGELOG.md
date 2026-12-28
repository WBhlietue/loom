# Changelog

All notable changes to Loom are documented here. The project follows a simple
`MAJOR.MINOR.PATCH` version scheme; every development round bumps the minor
version.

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
