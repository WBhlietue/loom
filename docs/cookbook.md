# Loom 食谱（Cookbook）

**简体中文** | [English](cookbook.en.md)

常见任务的做法速查。每个 `loom` 代码块都是一个**完整可运行**的程序（不依赖文件、
输入或时间，输出确定）——`tools/audit.mjs` 会逐个编译并运行它们，所以示例不会过期。

## 1. 集合管道：map / filter / reduce / groupBy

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

## 2. 字符串处理

```loom
let line = "  id=42; name=loom  ";
let fields = map(split(trim(line), ";"), fn(p) { return trim(p); });
let pairs = map(fields, fn(p) { return split(p, "="); });
for (pair in pairs) print(pair[0] + " -> " + pair[1]);
print(upper("loom"), count("banana", "an"), starts("loom", "lo"), ends("loom", "om"));
print(replace("a-b-c", "-", "+"), join(["x", "y", "z"], "|"));
```

## 3. 解构、默认值与展开

```loom
fn greet({name, title = "user"}) { return title + " " + name; }
print(greet({name: "Ada", title: "Dr"}), greet({name: "Bob"}));
let [first, ...rest] = [1, 2, 3];
print(first, rest);
let merged = {...{a: 1}, b: 2};
print(keys(merged));
```

## 4. 类：访问器、super、str()、iter()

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

## 5. 错误处理与清理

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

## 6. 递归 + 记忆化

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

## 7. 可复现的随机

```loom
seedRandom(42);
let rolls = [];
for (i in range(0, 5)) push(rolls, floor(random() * 6) + 1);
print(rolls);
seedRandom(42);
print(floor(random() * 6) + 1 == rolls[0]);
```

## 8. 控制流：switch 守卫与标签块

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

## 9. 自定义可迭代（iter()）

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

## 10. 可选链与默认值

```loom
let cfg = {server: {host: "localhost"}, debug: true};
print(cfg?.server?.port ?? 8080, cfg?.missing?.deep ?? "none");
cfg.timeout ??= 30;
print(cfg.timeout, cfg.debug);
let nothing = nil;
print(nothing?.(1) ?? "not callable");
```

## 11. JSON 往返

```loom
let doc = {name: "loom", tags: ["lang", "vm"], meta: {v: 2, ok: true}};
let text = toJson(doc);
let back = parseJson(text);
print(text);
print(back.tags[1], back.meta.v, toJson(back) == text);
```

## 12. 格式化输出

```loom
print("|" + format("{:<8}|{:>8}|{:^8}|", "left", "right", "mid"));
print(format("{:8.2}", 3.14159), format("{:08.2}", 3.14159));
print(format("{:x} {:X} {:b} {:o}", 255, 255, 5, 64));
print(format("{:.2f} {:.0f}", 1.234, 2.5));
```

## 13. 断言与自测

```loom
assert(1 + 1 == 2);
assert(len([1, 2, 3]) == 3, "length");
fn double(x) { return x * 2; }
assert(double(21) == 42, "double");
print("all assertions passed");
```

## 14. 计数与查找：用映射代替线性搜索

```loom
let text = "the quick brown fox jumps over the lazy dog";
let counts = {};
for (ch in chars(replace(text, " ", ""))) {
  counts[ch] = (counts[ch] ?? 0) + 1;
}
let top = sortBy(keys(counts), fn(ch) { return -counts[ch]; })[0];
print(top, counts[top], len(keys(counts)));
```

## 15. 模块（多文件）

模块示例需要两个文件，所以这里用文本块展示（`loom` 代码块才会被审计脚本执行）：

```text
// lib/math.loom
export fn square(x) { return x * x; }
export let NAME = "math";

// main.loom
import { square, NAME } from "./lib/math.loom";
print(square(7), NAME);
```

也可以用命名空间形式 `import * as math from "./lib/math.loom";`，或默认导出
`export default ...` + `import m from "./lib/math.loom";`。

## 16. 命令行脚本

```text
// greet.loom —— loom run greet.loom Ada Bob
let names = argv();
if (len(names) == 0) {
  print("usage: loom run greet.loom <name>...");
  exit(1);
}
for (name in names) print("hello, " + name);
```

`argv()` 返回额外参数的副本；`exit(code)` 立即结束并设置退出码；`input()` 按行读取
标准输入（EOF 返回 `nil`）。文件 I/O 用 `readFile`/`writeFile`/`appendFile`/`exists`/
`listDir`/`makeDir`，这些在 CLI 宿主里可用，在沙箱宿主里会报
`... is not available in this host`。

## 17. 运算符小抄：幂、链式比较、not in、&& / ||

```loom
print(2 ** 10, 2 ** 3 ** 2, -2 ** 2, (-2) ** 2);
let x = 3;
x **= 2;
print(x, 0 <= x <= 10, 1 < 2 < 1);
print(2 in [1, 2], 2 not in [1, 3], "a" not in "abc");
print(true && false, true || false, nil || "fallback");
```

## 18. 调试：栈回溯与断言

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
## 19. 位运算与无符号值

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

位运算按 32 位整数计算：`>>` 是算术右移（`-1 >> 1` 仍是 `-1`），`>>>` 是无符号右移
（`-1 >>> 28` 是 `15`），所以处理无符号 32 位值时用 `>>>`。`~x`、`&`、`|`、`^`、`<<` 同理；
需要打印成无符号十六进制时配合 `format("{:08X}", v >>> 0)`。

## 20. 多关键字排序、按键去重与深键分组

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

`sortBy` 的键可以是列表（逐项比较 → 多关键字排序）；`unique(list, keyFn)` 按键去重并保留
每组的第一个元素；`groupBy` 的列表/映射键按深相等分组（结果映射保留每组第一个键实例）。
## 21. 窗口与转置：windows / unzip

```loom
let xs = [3, 1, 4, 1, 5, 9, 2, 6];
print(windows(xs, 3));
print(windows(xs, 20));
let columns = unzip(windows(xs, 4));
print(columns);
print(map(columns, sum));
```

`windows(list, n)` 给出长度为 `n` 的连续子列表（`n` 大于列表长度时为空列表）；`unzip(rows)`
把「行的列表」转置成「列的列表」，列数取最短行——所以 `unzip(zip(a, b))` 得到 `[a, b]`。

## 22. 进制解析与格式化：parseInt / format

```loom
print(parseInt("ff", 16), parseInt("1010", 2), parseInt("-1f", 16));
print(format("{:+d} {:+06d} {:.2e} {:g} {:08X}", 42, 42, 12345.678, 12345.678, 255));
print(format("{:>8}|{:<8}|{:^8}", "a", "b", "c"));
```

`parseInt(text, radix = 10)` 严格按 2..36 进制解析（`num()` 只解析十进制）；`format` 的格式
说明支持宽度/对齐/补零、精度、类型 `x`/`X`/`b`/`o`/`f`/`e`/`g`/`d`，以及符号标志 `+`/空格
（`{:+06d}` 的 0 补在符号后面）。
