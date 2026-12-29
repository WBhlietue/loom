# Loom Cookbook

[简体中文](cookbook.md) | **English**

Quick reference for how to do common tasks. Each `loom` code block is a **complete,
runnable** program (it does not depend on files, input, or time, and its output is
deterministic) — `tools/audit.mjs` compiles and runs them one by one, so the examples
never go stale.

## 1. Collection pipelines: map / filter / reduce / groupBy

```loom
let orders = [
  {id: 1, total: 30, paid: true},
  {id: 2, total: 12, paid: false},
  {id: 3, total: 45, paid: true},
];
let paid = filter(orders, fn(o) { return o.paid; });
print(sumBy(paid, fn(o) { return o.total; }));
print(map(paid, fn(o) { return o.id; }));
print(sortBy(orders, fn(o) { return -o.total; })[0].id);
print(len(groupBy(orders, fn(o) { return o.paid; })));
print(reduce(paid, fn(acc, o) { return acc + o.total; }, 0));
```

## 2. String handling

```loom
let line = "  id=42; name=loom  ";
let fields = map(split(trim(line), ";"), fn(p) { return trim(p); });
let pairs = map(fields, fn(p) { return split(p, "="); });
for (pair in pairs) print(pair[0] + " -> " + pair[1]);
print(upper("loom"), count("banana", "an"), starts("loom", "lo"), ends("loom", "om"));
print(replace("a-b-c", "-", "+"), join(["x", "y", "z"], "|"));
```

## 3. Destructuring, defaults, and spread

```loom
fn greet({name, title = "user"}) { return title + " " + name; }
print(greet({name: "Ada", title: "Dr"}), greet({name: "Bob"}));
let [first, ...rest] = [1, 2, 3];
print(first, rest);
let merged = {...{a: 1}, b: 2};
print(keys(merged));
```

## 4. Classes: accessors, super, str(), iter()

```loom
class Point {
  init(x, y) { this.x = x; this.y = y; }
  get norm() { return sqrt(this.x * this.x + this.y * this.y); }
  str() { return format("({}, {})", this.x, this.y); }
  iter() { return [this.x, this.y]; }
}
class NamedPoint extends Point {
  init(x, y, name) { super(x, y); this.name = name; }
  get label() { return this.name + " " + str(this); }
  describe() { return super.norm > 5 ? "far" : "near"; }
}
let p = NamedPoint(3, 4, "P");
print(p, p.norm, p.label, p.describe());
let coords = [];
for (v in p) push(coords, v);
print(coords);
```

## 5. Error handling and cleanup

```loom
fn parseAge(text) {
  try {
    let n = num(text);
    if (n < 0) error("negative age");
    return n;
  } catch (e) {
    return nil;
  }
}
print(parseAge("21"), parseAge("x"), parseAge("-3"));
fn copy(src, dst) {
  defer print("close " + dst);
  print("copy " + src + " -> " + dst);
  throw "disk full";
}
try {
  copy("a.txt", "b.txt");
} catch (e) {
  print("failed:", e);
}
```

## 6. Recursion + memoization

```loom
let memo = {};
fn fib(n) {
  if (n < 2) return n;
  let key = str(n);
  if (has(memo, key)) return memo[key];
  let value = fib(n - 1) + fib(n - 2);
  memo[key] = value;
  return value;
}
print(fib(40), len(keys(memo)));
```

## 7. Reproducible randomness

```loom
seedRandom(42);
let rolls = [];
for (i in range(0, 5)) push(rolls, floor(random() * 6) + 1);
print(rolls);
seedRandom(42);
print(floor(random() * 6) + 1 == rolls[0]);
```

## 8. Control flow: switch guards and labeled blocks

```loom
fn bucket(n) {
  switch (n) {
    case 0: return "zero";
    case 1, 2 when n == 2: return "two";
    case 1, 2: return "small";
    default: return n < 0 ? "negative" : "big";
  }
}
print(map([0, 1, 2, 9, -1], bucket));
let hit = nil;
search: {
  for (i in range(0, 5)) {
    for (j in range(0, 5)) {
      if (i * j == 6) { hit = [i, j]; break search; }
    }
  }
}
print(hit);
```

## 9. Custom iterables (iter())

```loom
class Countdown {
  init(from) { this.from = from; }
  iter() {
    let out = [];
    let i = this.from;
    while (i > 0) { push(out, i); i -= 1; }
    return out;
  }
}
for (n in Countdown(3)) print(n);
```

## 10. Optional chaining and defaults

```loom
let cfg = {server: {host: "localhost"}, debug: true};
print(cfg?.server?.port ?? 8080, cfg?.missing?.deep ?? "none");
cfg.timeout ??= 30;
print(cfg.timeout, cfg.debug);
let nothing = nil;
print(nothing?.(1) ?? "not callable");
```

## 11. JSON round trip

```loom
let doc = {name: "loom", tags: ["lang", "vm"], meta: {v: 2, ok: true}};
let text = toJson(doc);
let back = parseJson(text);
print(text);
print(back.tags[1], back.meta.v, toJson(back) == text);
```

## 12. Formatted output

```loom
print("|" + format("{:<8}|{:>8}|{:^8}|", "left", "right", "mid"));
print(format("{:8.2}", 3.14159), format("{:08.2}", 3.14159));
print(format("{:x} {:X} {:b} {:o}", 255, 255, 5, 64));
print(format("{:.2f} {:.0f}", 1.234, 2.5));
```

## 13. Assertions and self-tests

```loom
assert(1 + 1 == 2);
assert(len([1, 2, 3]) == 3, "length");
fn double(x) { return x * 2; }
assert(double(21) == 42, "double");
print("all assertions passed");
```

## 14. Counting and lookup: using a map instead of a linear search

```loom
let text = "the quick brown fox jumps over the lazy dog";
let counts = {};
for (ch in chars(replace(text, " ", ""))) {
  counts[ch] = (counts[ch] ?? 0) + 1;
}
let top = sortBy(keys(counts), fn(ch) { return -counts[ch]; })[0];
print(top, counts[top], len(keys(counts)));
```

## 15. Modules (multiple files)

The module example needs two files, so it is shown here as a text block (only `loom` code blocks are executed by the audit script):

```text
// lib/math.loom
export fn square(x) { return x * x; }
export let NAME = "math";

// main.loom
import { square, NAME } from "./lib/math.loom";
print(square(7), NAME);
```

You can also use the namespace form `import * as math from "./lib/math.loom";`, or a default export `export default ...` + `import m from "./lib/math.loom";`.

## 16. Command-line scripts

```text
// greet.loom —— loom run greet.loom Ada Bob
let names = argv();
if (len(names) == 0) {
  print("usage: loom run greet.loom <name>...");
  exit(1);
}
for (name in names) print("hello, " + name);
```

`argv()` returns a copy of the extra arguments; `exit(code)` ends immediately and sets the exit code; `input()` reads standard input line by line (EOF returns `nil`). File I/O uses `readFile`/`writeFile`/`appendFile`/`exists`/`listDir`/`makeDir`; these are available in the CLI host, while in the sandbox host they report `... is not available in this host`.

## 17. Operator cheat sheet: exponentiation, chained comparison, not in, && / ||

```loom
print(2 ** 10, 2 ** 3 ** 2, -2 ** 2, (-2) ** 2);
let x = 3;
x **= 2;
print(x, 0 <= x <= 10, 1 < 2 < 1);
print(2 in [1, 2], 2 not in [1, 3], "a" not in "abc");
print(true && false, true || false, nil || "fallback");
```

## 18. Debugging: stack traces and assertions

```loom
fn parse(n) {
  if (n < 0) error("negative: " + str(n));
  return n * 2;
}
fn wrapper(n) {
  let value = parse(n);
  return value;
}
try {
  print(wrapper(4), wrapper(-1));
} catch (e) {
  print("caught: " + str(e));
  let frames = stackTrace();
  print("frames: " + str(len(frames)) + ", in main: " + str(starts(frames[0], "at <main>")));
}
assert(wrapper(4) == 8, "wrapper doubles");
print("ok");
```
## 19. Bitwise operations and unsigned values

```loom
fn popcount(n) {
  let count = 0;
  let x = n;
  while (x != 0) {
    count += x & 1;
    x = x >>> 1;
  }
  return count;
}

print(popcount(0b1011_0101));
print(0xFF >>> 4, -1 >>> 28);
print(format("{:08X}", (0x1234 << 16) | 0xABCD));
print(~0, 0xFF & 0x0F, 0b1100 ^ 0b1010);
```

Bitwise operations are computed on 32-bit integers: `>>` is an arithmetic right shift (`-1 >> 1` is still `-1`), while `>>>` is an unsigned right shift (`-1 >>> 28` is `15`), so use `>>>` when handling unsigned 32-bit values. The same applies to `~x`, `&`, `|`, `^`, and `<<`; when you need to print a value as unsigned hexadecimal, pair it with `format("{:08X}", v >>> 0)`.

## 20. Multi-key sorting, deduplication by key, and deep-key grouping

```loom
let people = [
  {last: "Li", first: "Bo", age: 31},
  {last: "Li", first: "An", age: 27},
  {last: "Ada", first: "Zed", age: 44},
];
let byName = sortBy(people, fn(p) { return [p.last, p.first]; });
print(join(map(byName, fn(p) { return p.last + " " + p.first; }), ", "));
let firstPerLast = unique(people, fn(p) { return p.last; });
print(len(firstPerLast), firstPerLast[0].first);
let groups = groupBy(people, fn(p) { return p.last; });
print(keys(groups), len(groups["Li"]));
```

`sortBy` keys can be lists (compared item by item → multi-key sorting); `unique(list, keyFn)` deduplicates by key and keeps the first element of each group; `groupBy` groups list/map keys by deep equality (the resulting map keeps the first key instance of each group).
## 21. Windows and transposition: windows / unzip

```loom
let xs = [3, 1, 4, 1, 5, 9, 2, 6];
print(windows(xs, 3));
print(windows(xs, 20));
let columns = unzip(windows(xs, 4));
print(columns);
print(map(columns, sum));
```

`windows(list, n)` yields consecutive sublists of length `n` (an empty list when `n` is
larger than the list); `unzip(rows)` transposes a list of rows into a list of columns,
the shortest row deciding the column count — so `unzip(zip(a, b))` gives `[a, b]`.

## 22. Radix parsing and formatting: parseInt / format

```loom
print(parseInt("ff", 16), parseInt("1010", 2), parseInt("-1f", 16));
print(format("{:+d} {:+06d} {:.2e} {:g} {:08X}", 42, 42, 12345.678, 12345.678, 255));
print(format("{:>8}|{:<8}|{:^8}", "a", "b", "c"));
```

`parseInt(text, radix = 10)` parses strictly in bases 2..36 (`num()` only parses decimal);
`format` specifiers support width/alignment/zero padding, precision, the types
`x`/`X`/`b`/`o`/`f`/`e`/`g`/`d`, and a sign flag `+` or space (in `{:+06d}` the zeros go
after the sign).
