# The Loom Language

[简体中文](language.md) | **English**

Loom is a small programming language implemented from scratch: a hand-written lexer, a recursive descent + Pratt parser, a bytecode compiler, a stack-based virtual machine, closures and exception handling, a standard library, a CLI and a REPL. The whole implementation depends on no third-party libraries — only Node.js.

```loom
// 斐波那契
fn fib(n) {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}
print(fib(10));           // 55

// 闭包
fn counter() {
  let n = 0;
  return fn() { n = n + 1; return n; };
}
let c = counter();
print(c(), c());          // 1 2
```

This document is the language reference. For implementation details see [internals.md](internals.md).

## Design Goals

- **Small**: few rules, syntax close to C/JavaScript, the implementation can be read in an hour.
- **Complete**: closures, recursion, exceptions, lists, maps and higher-order functions are not afterthoughts but native support at the bytecode level.
- **Explainable**: every instruction carries a line number and runtime errors come with a call stack; a disassembler and a browser playground are included.
- **Verifiable**: the core, the examples and the playground all have automated tests.

## Running Quickly

```bash
node bin/loom.mjs run examples/fizzbuzz.loom   # 运行程序
node bin/loom.mjs repl                         # 交互式 REPL
node bin/loom.mjs disasm examples/fizzbuzz.loom # 查看字节码
node bin/loom.mjs check examples/*.loom        # 只编译不运行（语法检查）
node bin/loom.mjs time examples/fib.loom       # 运行并把耗时打印到 stderr
node tests/run.mjs                             # 运行测试
```

REPL commands: `.help`, `.globals`, `.load FILE`, `.time` (toggle timing output for each evaluation), `.reset` (discard all globals and switch to a fresh VM), `.clear` (clear the multi-line input buffer), `.exit`. `loom repl FILE` loads and runs that file before entering the interactive session (the same as `.load FILE`, and afterwards you can keep using the globals it defined).

---

## 1. Lexical Structure

| Category | Form | Examples |
| --- | --- | --- |
| Number | integers, decimals, exponents, `0x`/`0b`/`0o` radix prefixes, underscore separators | `42`、`3.14`、`.5`、`1e9`、`2.5e-3`、`0xFF`、`0b1010`、`0o17`、`1_000_000` |
| String | single or double quotes; double quotes support interpolation; `"""..."""` is a multi-line string | `"hi"`、`'hi'`、`"n = ${n}"`、`"""a\nb"""` |
| Comment | line comments and block comments | `// ...`、`/* ... */` |
| Identifier | starts with a letter or underscore | `x`、`make_counter`、`_tmp` |
| Operator | see below | `+ - * / % == != < <= > >= = !` |
| Punctuation | | `( ) { } [ ] , ; : . ?` |

A **first line** beginning with `#!` is ignored as a shebang (for example `#!/usr/bin/env loom run`), and the line numbers of the following lines stay unchanged; `#` anywhere else is still an illegal character.

String escapes: `\n`, `\t`, `\r`, `\b`, `\f`, `\v`, `\\`, `\"`, `\'`, `\$`, `\0`, plus code-point escapes `\xHH` (two hex digits), `\uHHHH` (four) and `\u{...}` (1..6 digits, at most `10FFFF`); `"\x41"` → `A`, `"\u{1F600}"` → 😀, and an invalid or out-of-range code point is a syntax error. Single-quoted and double-quoted strings cannot span lines (an interpolation expression inside them may); a **multi-line string** `"""..."""` can span lines, its content is kept verbatim (including newlines and indentation), escapes and `${}` interpolation work as usual, and a lone `"` or `'` can be written directly inside it.

**Number literals**: `0x` hexadecimal, `0b` binary, `0o` octal (the prefix may be upper or lower case, as in `0X1A`, `0B11`, `0O10`); `_` can be used for grouping in decimal, radix and exponent literals (`1_000_000`, `0xFF_FF`, `1_000.5`, `1e1_0`). `_` may only appear between digits: `1_`, `1__0`, `1_.5`, `0x_1` are all lexical errors (`invalid numeric separator`); `0x` and `0b` with no digits after them report `missing digits in ... literal`, and illegal digits such as `0b2` or `0o18` report `invalid digit '...' in ... literal`.

**String interpolation**: `${表达式}` inside a double-quoted string is evaluated and converted to a string, similar to JavaScript template strings:

```loom
let name = "Loom";
print("hello ${name}, 1 + 2 = ${1 + 2}");   // hello Loom, 1 + 2 = 3
print("nested: ${"inner ${name}"}");        // nested: inner Loom
print("\${literal}");                        // ${literal}（用 \$ 转义）
```

- Interpolation always produces a string; values are converted by the rules of `str()` (lists, maps and nil all work).
- Expressions inside interpolation can contain arbitrary syntax: function calls, map literals, conditional expressions, even nested template strings.
- Single-quoted strings do not interpolate. A `"$"` not followed by `{` is an ordinary character.
- Expressions inside interpolation can span lines; newlines still count towards line numbers, so error positions stay accurate.

Newlines are lexically just whitespace. Statements are separated by semicolons, **but the last statement at the end of the input may omit its semicolon** (this makes the REPL more pleasant):

```loom
let a = 1; let b = 2; print(a + b);   // 正常写法
print(a + b)                           // 位于文件/输入末尾时合法
```

Omitting the semicolon only works at the very end of the input; it cannot be used to separate two statements.

## 2. Types

| Type | `type()` returns | Description |
| --- | --- | --- |
| Number | `number` | double-precision float; integers are represented with it too |
| String | `string` | immutable, indexed by character |
| Boolean | `bool` | `true`, `false` |
| Nil | `nil` | the only nil value |
| List | `list` | mutable ordered array, indexed from 0, supports negative indices |
| Map | `map` | hash table whose keys can be any value; dot access is equivalent to a string key; the property name after the dot may be a keyword (`obj.default`, `obj.class`) |
| Function | `function` | user closures, native functions and bound methods |
| Class | `class` | a collection of methods, callable to create instances |
| Instance | `instance` | created by a class, with fields stored in its own map |

**Truthiness**: only `false` and `nil` are falsy; `0`, `""`, `[]` and `{}` are all truthy (the same as Lua, unlike JavaScript).

**Equality**: `==` performs **structural comparison** on lists and maps (element by element, key and value by key and value) with protection against cycles; map keys use SameValueZero (object keys are compared by reference). `nil == nil` is true. Comparing values of different types is allowed (they simply yield `false`).

## 3. Variables and Scope

```loom
let x = 1;        // 可变
const y = 2;      // 不可变：赋值会在编译期被拒绝
x = x + 1;

let [a, b] = [10, 20];        // 列表解构：a = 10, b = 20
let {name, age} = {name: "Loom", age: 1};   // 映射解构
```

- `let` may omit its initializer (the variable starts as `nil` and can be assigned later): `let x;`, `let a, b = 2;`. `const` and destructuring declarations must have an initializer (`const k;` and `let [a, b];` are compile errors). Scope is block-level; an inner block may shadow a variable of the same name from an outer block, and declaring the same name twice in one scope is an error.
- A single declaration may list several declarators: `let a = 1, b = 2;` (likewise for `const`), initialized in written order, so later declarators can see earlier variables; destructuring patterns may be mixed in (`let [a, b] = pair, c = 3;`). `export let a = 1, b = 2;` exports every name. The initializer of `for (let i = 0, n = 3; i < n; i += 1)` supports multiple declarators too.
- Top-level declarations (the outermost level of a script) are **globals**. To keep the REPL convenient, redefining a top-level name is allowed (it overwrites the old value).
- Local variables live in runtime "cells", and closures capture the cell itself, so sharing between closures and capturing an independent cell on each loop iteration are both natural.
- `const` assignment checking: locals and closure variables are rejected at compile time; globals are checked at runtime.

### Destructuring Declarations

The left side of `let` / `const` can be a list pattern `[a, b, c]` or a map pattern `{x, y}` (where the key and the variable have the same name):

- The initializer expression is evaluated only once.
- A list pattern reads by index `0, 1, 2, ...`; strings work too (by character).
- A map pattern reads by key name; a missing key binds to `nil`.
- **Missing list elements also bind to `nil`** (no error); extra items are ignored.
- **Default values**: a pattern element may be written `= expr`; the expression is evaluated when the value obtained is `nil` (once per element, and only when needed). A default expression can see variables already bound before it.
- **Nested patterns**: a pattern element may itself be a list/map pattern, for example `[[a, b], {x, y}]`; the whole nested pattern can have a default value too.
- **Renaming**: map patterns support the `key: pattern` form (for example `{x: a}` binds `x` to `a`; `{p: {x}}` performs nested destructuring).
- **Rest collection**: a list pattern may end with `...rest` (`let [first, ...rest] = [1, 2, 3]`), collecting the remaining elements from that position into a new list (into a string when the source is a string); a map pattern may end with `...rest` (`let {a, ...rest} = obj`), producing a new map without the explicitly named keys. `...rest` must be the last element of the pattern.
- Every binding in `const [a] = [1];` is a constant.
- Destructuring declarations cannot be `export`ed (`export` accepts simple names only).

```loom
let [[a, b], c] = [[1, 2], 3];
let {x, y = 10} = {x: 1};
let {name: n, meta: {age}} = person;
```

**Destructuring assignment**: the same patterns may appear on the left side of an assignment. The right side is evaluated only once, and the value of the assignment expression is the right-hand value. When used as a statement, a map pattern must be parenthesized (otherwise `{` would be taken as the start of a block).

```loom
let a = 0;
let b = 0;
[a, b] = [1, 2];                 // a = 1, b = 2
({x, y} = {x: 3, y: 4});         // x = 3, y = 4
[a, b = 9] = [1];                // a = 1, b = 9（nil 时求值默认值）

let r = ([a, b] = [7, 8]);       // r = [7, 8]
```

- Assignment targets may be list/map patterns nested one or more levels deep (`[[a], [b, c]] = ...`); the elements (leaves) must be variable names.
- Default values are supported: `[a, b = 5] = [1]` (the default expression is evaluated when the value obtained is `nil`, and only when needed); defaults inside nested patterns work the same way: `[[a], [b = 7]] = [[3], []]`. In map patterns defaults are written with the renaming form: `({x, y: z = 9} = obj)` (the shorthand `{y = 5}` is for declarations only).
- Rest collection is supported: `[a, ...rest] = [1, 2, 3]` and `({a, ...rest} = obj)` (the same rules as in declarations: it must be last; a map rest is a new map without the explicitly named keys). `const` variables cannot be assigned to; compound assignment is not supported (`[a] += ...` is an error).
- When the right side is neither a list nor a map, the ordinary indexing rules apply and an error is raised; missing list elements bind to `nil`; strings can be destructured by character too.

```loom
let [first, second] = [1, 2];
let {x, y} = point;          // x = point.x, y = point.y (nil if missing)
const [head] = parts;
```

## 4. Operators

Precedence from low to high:

| Precedence | Operators | Associativity | Description |
| --- | --- | --- | --- |
| 1 | `=` and compound assignment `+=` `-=` `*=` `/=` `%=` `**=` `&=` `\|=` `^=` `<<=` `>>=` `>>>=`、`??=`、`\|\|=`、`&&=` | right-associative | assignment expression, returns the assigned value (for short-circuit assignment see below) |
| 2 | `? :` | right-associative | conditional expression (ternary), evaluates only one branch |
| 3 | `??` | left-associative | nullish coalescing: the right side is taken when the left is `nil`, otherwise the left (short-circuit, only one side is evaluated) |
| 4 | `or` `\|\|` | left-associative | logical or, short-circuit, returns the operand itself (`\|\|` is an alias for `or`) |
| 5 | `and` `&&` | left-associative | logical and, short-circuit, returns the operand itself (`&&` is an alias for `and`) |
| 6 | `==` `!=` | left-associative | equality / inequality |
| 7 | `<` `<=` `>` `>=` `in` `not in` | left-associative | comparison, only number with number and string with string; `in` is a membership test (list/map/string) and `not in` is its negation (see below) |
| 8 | `\|` | left-associative | bitwise or |
| 9 | `^` | left-associative | bitwise xor |
| 10 | `&` | left-associative | bitwise and |
| 11 | `<<` `>>` `>>>` | left-associative | left shift / arithmetic right shift / unsigned right shift |
| 12 | `+` `-` | left-associative | addition / string concatenation / list concatenation; subtraction is for numbers only |
| 13 | `*` `/` `%` | left-associative | multiplication / string repetition / division / modulo |
| 14 | `**` | right-associative | exponentiation: `2 ** 10` is 1024, `2 ** 3 ** 2` is `2 ** (3 ** 2) = 512`; unary minus binds after it, so `-2 ** 2` is `-4` (only `(-2) ** 2` is 4). Equivalent to `pow(a, b)`; constant expressions are constant-folded |
| 15 | unary `-` `!` `~` `not` | right-associative | negation / logical not / bitwise not |
| 16 | `f(...)` `a[i]` `a.b` `a?.b` `a?.[i]` `f?.(...)` | left-associative | call, index, property access; `?.` is optional access and `f?.(...)` is an optional call |

`??` treats only `nil` as "missing", so `0 ?? 5` is `0`, `"" ?? "x"` is `""` and `false ?? true` is `false`; `or` treats both `false` and `nil` as falsy. Both short-circuit, and the chained form `a ?? b ?? c` evaluates from left to right.

**Nullish assignment `??=`**: `x ??= expr` evaluates `expr` and assigns it when `x` is `nil`, otherwise it **does not evaluate the right side** and simply yields `x` (the same short-circuit semantics as `??`); the value of the expression is the final value. The target can be a variable, a property or an index: in `obj.k ??= v` / `list[i] ??= v` the object and the index are evaluated only once. A `const` target is a compile-time error.

```loom
let name = nil;
name ??= "anonymous";        // 求值右边
print(name);                 // anonymous
name ??= "other";            // 不求值右边
print(name);                 // anonymous
let settings = {theme: nil};
settings.theme ??= "dark";
print(settings.theme);       // dark
```

`in` is a membership test with the same precedence as comparisons: `needle in haystack`. When the right side is a map it checks whether the key exists, when it is an instance it checks whether the field exists, when it is a list it searches for the element by structural equality (`==`), and when it is a string it searches for a substring (`needle` must be a string). If the right side is none of these four, or the left side of a string membership test is not a string, a runtime error is thrown.

```loom
print("a" in {a: 1});          // true
print([1, 2] in [[1, 2]]);     // true（结构相等）
print("ell" in "hello");       // true
print("z" in "hello");         // false
```

The polymorphic rules of `+`: two numbers add; if either side is a string both sides are converted to strings and concatenated; two lists add to a new list. `*` allows a string multiplied by a non-negative integer (`"ab" * 3`). `/` and `%` work on numbers; division by zero is a runtime error.

**Optional chaining**: `a?.b` yields `nil` when `a` is `nil` and is otherwise equivalent to `a.b`; likewise for `a?.[i]`. Calls support it too: `a?.m(args)` / `a?.[i](args)` / `f?.(args)` **do not even evaluate the arguments** when the target is `nil`, and yield `nil` directly (this combines naturally with `??`: `a?.name ?? "anonymous"`). Optional chaining protects only the immediate step: in `a?.b.c` with `a` equal to `nil`, the inner step yields `nil` and then `.c` still raises an error; to protect the whole chain, write `?.` at every position that might be nil (`a?.b?.c`).

```loom
let user = {profile: {name: "Loom"}};
print(user?.profile?.name);          // Loom
print({}?.profile?.name ?? "none");  // none
let empty = nil;
print(empty?.profile?.name);         // nil
print(empty?.greet("hi") ?? "?");    // ? （实参不求值）
```

Bitwise operations accept **integer** operands only and compute on 32-bit signed integers (the same as JavaScript): `&` `|` `^` `~`, `<<` left shift, `>>` arithmetic right shift, `>>>` unsigned right shift (the result is interpreted as a 32-bit unsigned value: `-1 >> 1` is `-1`, `-1 >>> 1` is `2147483647`). A non-integer or non-number operand is a runtime error. Bitwise operators sit between comparison and addition in precedence (tighter than comparison, looser than addition).

Conditional expressions:

```loom
let label = n % 2 == 0 ? "even" : "odd";
print(a > b ? a : b);
```

`? :` is right-associative and can be nested: `a ? b : c ? d : e` parses as `a ? b : (c ? d : e)`. Only the selected branch is evaluated.

**Short-circuit assignment** `??=` / `||=` / `&&=`: the target is read once, the right side is evaluated and written back only when the condition holds (`??=`: the current value is `nil`; `||=`: the current value is falsy; `&&=`: the current value is truthy), and the value of the expression is the current value or the newly assigned one. `&&` / `||` and `and` / `or` are completely equivalent (same precedence, short-circuiting and return values), and `&&=` / `||=` accept either spelling. Note Loom's truthiness rules: only `nil` and `false` are falsy (`0` and the empty string are truthy), so `let n = 0; n ||= 5` keeps `0`. When the target is an index or a property, the object and the index are evaluated only once, and the right side is not evaluated when the condition does not hold.

```loom
let name = nil;
name ||= "anonymous";     // 赋值
let count = 0;
count ||= 10;             // 保持 0（0 在 Loom 里为真）
let m = {tag: nil};
m.tag &&= "x";            // 不赋值，保持 nil
m.tag ||= "x";            // 现在赋值为 "x"
```

**Increment/decrement**: `++x` / `--x` adds or subtracts first and returns the **new value**; `x++` / `x--` returns the **old value** and then adds or subtracts. The target can be a variable, an index or a property (`m.n++`, `list[i]--`); a `const` target is a compile-time error; any other target reports `invalid update target`. `x++` is equivalent to `x += 1` except that the expression value is the old value; an index/property target is evaluated only once.

```loom
let i = 0;
while (i < 3) { print(i++); }   // 0 1 2（打印旧值）
print(i);                       // 3
let m = {n: 1};
print(m.n++, m.n, ++m.n);       // 1 2 3
```

The target of an assignment can only be a variable, an index or a property; compound assignment is shorthand for `目标 op= 值`, equivalent to `目标 = 目标 op 值`, except that an index/property target is evaluated only once:

```loom
x = 1;
a[i] = 2;
m.key = 3;

x += 10;        // x = x + 10
l[0] *= 2;      // 列表元素
m.count -= 1;   // 映射属性
```

Assignments to a `const` variable with `+=`, `-=` and so on are likewise rejected at compile time or runtime.

**Chained comparison**: comparisons at the same precedence can be chained: `a < b < c` is equivalent to `a < b and b < c` (the middle operand is evaluated only once, the comparison short-circuits, and the result is a boolean). Chaining `<`/`<=`/`>`/`>=` and chaining `==`/`!=` are both supported: `0 <= n <= 10`, `a == b == c`. Mixing different precedences keeps its original meaning: `a < b == c` is still `(a < b) == c`, and `a == b < c` is still `a == (b < c)`.

**`not in`**: `x not in y` is shorthand for `!(x in y)` (same precedence as `in`, with the right operand parsed by the arithmetic/postfix rules), and works for lists, maps (by key) and strings (substring).

## 5. Control Flow

```loom
if (cond) { ... } else if (cond2) { ... } else { ... }
while (cond) { ... }
do { ... } while (cond);
for (x in iterable) { ... }
for (let i = 0; i < n; i += 1) { ... }   // C 风格：init; cond; update
for (;;) { ... if (done) break; }        // 三段都可以省略
switch (value) {
  case 1:
  case 2:
    print("one or two");
    break;
  default:
    print("other");
}
break;
continue;
return value;
```

- The body of `if`, `while`, `do` and `for` can be a brace-delimited block or a single statement; a single statement is treated as an implicit block and has its own scope.
- `for ... in` iterates over the elements of a list or string, and over the keys of a map (in insertion order). When iterating a map or an instance, a **snapshot** of the keys (or key/value pairs) is taken at the start of the loop: adding or removing keys inside the loop body does not affect this iteration.
- Two loop variables may be written: in `for (i, x in list)` `i` is the index and `x` the element; in `for (k, v in map)` `k` is the key and `v` the value; for strings it is `(下标, 字符)`, and for instances `(字段名, 字段值)`.
- Each loop iteration gets a **fresh cell** for the loop variables, so closures created in a `for` loop capture their own copy (the same holds for both loop variables).
- **Pattern loop variables**: the single-variable form may use a destructuring pattern directly: `for ([a, b] in pairs)`, `for ({x, y} in items)`, with nesting and defaults supported (the same rules as destructuring declarations). Each element is first placed in a hidden cell and then destructured, and every name in the pattern gets a fresh cell on each iteration; the two-variable + pattern combination `for (i, [a, b] in ...)` is not supported yet.
- **Loop variables with a declaration**: `for (let x in items)` and `for (const x in items)` declare the loop variable (scoped to the loop only, so it neither overwrites nor leaks into the outer scope); assigning to a `const` variable inside the loop body is a compile error. `for (let i, x in items)`, `for (let [a, b] in pairs)` and `for (const {x} in items)` are supported too. `for (x in items)` (without a declaration) still writes to an existing outer variable.
- **Custom iterables**: if the value being iterated is an instance whose class defines an `iter()` method (no parameters), `for..in` calls it **once** before the loop starts and iterates the returned value (a list, string, map and so on); instances without an `iter` method still report an error. `iter()` can read `this` and fields, and errors it throws propagate outward as usual.
- **Comma lists**: the init and update parts of a C-style `for` accept comma-separated expression lists: `for (i = 0, j = n; i < j; i += 1, j -= 1) { ... }`, evaluated from left to right, keeping only the last value. A comma is valid **only** in this position — it is not a general operator, and `print((1, 2))` is still a syntax error.

```loom
for ([a, b] in [[1, 2], [3, 4]]) {
  print(a + b);
}
for ({name, tag = "?"} in [{name: "a"}, {name: "b", tag: "x"}]) {
  print(name + ":" + tag);
}
```
- **C-style `for`**: `for (init; cond; update) body`. `init` can be a `let`/`const` declaration or an expression (or omitted); `cond` is evaluated before each iteration (omitted means always true); `update` is evaluated after each iteration (omitted means nothing is done). Variables declared in `init` are in scope for `cond`, `update` and the loop body. `continue` jumps to `update` and `break` leaves the loop. Note that the loop variable of a C-style `for` **shares the same cell** across iterations (like `var` in JS); to make closures created on each iteration capture different values, write `let x = i;` inside the loop body.
- `do { ... } while (cond);` runs the loop body once before testing the condition; `continue` inside the body jumps to the condition test and `break` ends the loop immediately.
- `break`/`continue` act on the innermost loop; jumping out of a `try` inside a loop correctly pops the exception handler and runs the relevant `finally`.
- **Labeled loops and blocks**: `name: for (...) { ... }` labels a loop, after which `break name;` can jump straight out of several nested levels, or `continue name;` can jump to the next iteration of an outer loop. A label can also be attached to a block: `name: { ... break name; }` jumps to the end of the block (a block is not a loop, so `continue` cannot target it; an unlabeled `break` also skips blocks while looking for a loop or a `switch`). Labels can only be attached to loops (`while`/`do`/`for`/`for...in`) or blocks, and after the loop or block ends the label is no longer visible; `finally` inside the loop body still runs as required. The same function cannot have nested labels with the same name.

```loom
let out = [];
outer: for (let i = 0; i < 3; i += 1) {
  for (let j = 0; j < 3; j += 1) {
    if (j == 1) continue outer;   // 直接跳到外层循环的 update
    push(out, [i, j]);
  }
}
print(out);                        // [[0, 0], [1, 0], [2, 0]]
```
- `return` without a value is equivalent to `return nil;`. A top-level `return` ends the whole program.

### switch

- The discriminant is evaluated only once, and compared against each `case` label in turn using `==` (structural equality).
- Fallthrough is allowed: after a `case` matches, the statements of subsequent `case`s run in order until a `break` is hit or the `switch` ends.
- Several adjacent `case` labels may share the same statements (`case 1: case 2: ...`), and a comma-separated list may be written instead: `case 1, 2: ...` (equivalent to several labels; the label expressions are evaluated in written order and evaluation stops at the first match). `default` may appear anywhere, and execution starts there when nothing matches.
- `break` only leaves the `switch` (or loop); `continue` always targets an enclosing loop, so writing `continue` directly in a `switch` with no enclosing loop is a compile error.
- Each `case`'s statements have their own block scope.
- The `switch` discriminant and the `case` labels may be arbitrary expressions (they need not be constants).
- **`case` guards**: `case 值 when 条件:` — the case matches only when the discriminant equals the `case` value **and** the guard expression is truthy; the guard is evaluated only after equality holds (it is not evaluated and has no side effects when the values differ), and if the guard is falsy the next label is compared. Guards work with multi-value `case 1, 2 when 条件:` and may reference outer variables; `default` does not take a guard.

## 6. Functions and Closures

```loom
fn add(a, b) { return a + b; }          // 声明
let inc = fn(x) { return x + 1; };      // 匿名函数
let compose = fn(f, g) { return fn(x) { return f(g(x)); }; };
```

- Functions are first-class values: they can be stored in variables, lists and maps, and passed as arguments and returned.
- **Named function expressions**: `fn 名字(参数) { ... }` is the same as an anonymous expression, but additionally binds the function to that name in the **current scope** (global at top level, local inside a function), so it can call itself recursively; the value of the expression itself is still this function. After `let f = fn fact(n) { ... fact(n - 1) ... };`, `f` and `fact` point to the same function (`f.name` is `"fact"`); an anonymous expression's `name` is `"<anonymous>"`.

```loom
let f = fn fact(n) {
  if (n <= 1) return 1;
  return n * fact(n - 1);
};
print(f(5), fact(5));                          // 120 120
print((fn add(a, b) { return a + b; })(2, 3));  // 5
```
- `let`/`const` in the function body scope are at the same level as the parameters.
- **Extra arguments beyond the parameters are ignored** (this lets a higher-order function pass `(元素, 下标)` to a function that declares only one parameter); fewer arguments than parameters is a runtime error.
- **Default parameters**: a parameter may be written `name = expr`. When the corresponding argument is not supplied at the call, the default expression is evaluated (freshly on every call), otherwise it is not evaluated. A default expression can reference earlier parameters, and inside methods it can reference `this`. The number of required parameters determines the minimum number of arguments; when a required parameter follows a default parameter, the preceding default parameter can no longer be omitted (calls still need enough arguments). `f.arity` returns the total number of parameters (including those with defaults).

```loom
fn greet(name, greeting = "Hello", suffix = "!") {
  return greeting + ", " + name + suffix;
}
print(greet("Loom"));                 // Hello, Loom!
print(greet("Loom", "Hi"));           // Hi, Loom!

class Box {
  init(size, label = "box") { this.size = size; this.label = label; }
}
```

- **Rest parameters**: the last parameter may be written `...name`, collecting all extra arguments at the call (as a list; an empty list when there are none). It does not count towards `arity` and can be combined with default parameters; `this` does not enter this list in methods.

```loom
fn sum(...xs) {
  let total = 0;
  for (x in xs) total += x;
  return total;
}
print(sum(1, 2, 3));                  // 6
print(sum());                         // 0

fn f(a, b = 2, ...rest) { return [a, b, rest]; }
print(f(1, 3, 4, 5));                 // [1, 3, [4, 5]]
```

- **Spread arguments**: a call argument may be written `...expr` (a list or a string), spreading its elements into multiple arguments. It can be mixed with ordinary arguments and may appear several times in any position; the spread source is evaluated only once. A spread call is not tail-call optimized.

```loom
fn sum(...xs) { let t = 0; for (x in xs) t += x; return t; }
let nums = [1, 2, 3];
print(sum(...nums));                  // 6
print(sum(0, ...nums, 10));           // 16
print(max(...nums), min(...nums));    // 3 1
```

- **Parameter destructuring**: a parameter may also be a list/map pattern (including nested patterns and defaults), for example `fn f([a, b], {x, y = 1}) { ... }`. The default of a pattern parameter (`fn f([a] = [])`) applies to the whole pattern; parameter destructuring happens at function entry, and later default parameters can reference variables destructured earlier. `...rest` must still be a plain name.

```loom
fn dist([x1, y1], [x2, y2]) { return abs(x1 - x2) + abs(y1 - y2); }
fn label({name, tag = "?"}) { return name + ":" + tag; }
print(dist([0, 0], [3, 4]));       // 7
print(label({name: "Loom"}));      // Loom:?
```
- Recursion: both top-level `fn` and local `fn` support self-recursion, as well as mutual recursion between functions already declared in the same scope.
- Anonymous recursion can be written as `let f = fn(n) { ... f(n - 1) ... };`, because the local variable cell is created before the initializer expression is evaluated.
- A closure's `name` and `arity` properties are readable, for example `f.arity`.

Key points of closure semantics: variables live in cells on the heap, and what is captured is the cell rather than a copy of the value. So two closures can share and modify the same counter variable; and because a `for` loop variable gets a fresh cell on each iteration, closures created in the loop are independent of one another.

**Tail calls**: the form `return f(args)` (a direct function call, and not currently inside a `try` or `finally` block) is compiled into a tail call that reuses the current stack frame instead of pushing a new one, so tail recursion can run to any depth without a stack overflow:

```loom
fn sum(n, acc) {
  if (n == 0) return acc;
  return sum(n - 1, acc + n);   // 尾调用：不增长调用栈
}
print(sum(100000, 0));          // 5000050000
```

- Only a `return` that directly calls a function is optimized; `return 1 + f(x)` still pushes a frame. Tail calls work for mutual recursion too.
- No tail-call optimization inside a `try` block (with a catch handler) or before a `finally` — exceptions must be catchable by outer handlers and `finally` must run.
- A tail call discards the replaced stack frame, so functions that were optimized away by a tail call do not appear in error stack traces.

## 7. Lists and Maps

```loom
let l = [1, "two", true, nil];   // 列表字面量，允许尾逗号
let m = {a: 1, "b c": 2, 3: "x"}; // 映射字面量：标识符键会变成字符串键
```

- List indexing takes integers and supports negatives (`-1` is the last element). An out-of-range index or a non-integer is a runtime error. `l.length` reads the length.
- Maps have no fixed structure: `m.key` reads and `m.key = v` writes; a missing key reads as `nil`. `m["key"]` is equivalent.
- Keys can be numbers, strings, booleans, `nil`, lists or maps (the last two compared by reference).
- `has(m, k)` tests a key; `del(m, k)` deletes it and returns whether it existed; `keys(m)` / `values(m)` return lists.
- Strings support `s[i]` (returning a one-character string), negative indices and `s.length`.
- Lists and maps have reference semantics: assigning to another variable does not copy, and `sort(list)` returns a new list without modifying the original.
- Map literals support shorthand: `{x, y}` is equivalent to `{x: x, y: y}` (when the key is an identifier and no `:` follows). The shorthand also works with destructuring assignment: `({x, y} = point);`.
- **Computed keys**: a map literal may use `[表达式]: 值` for a computed key: `{[k]: 1}`, `{["a" + "b"]: 2}`, `{[n]: "num"}`. The key expression is evaluated only once, and entries are inserted in written order (a later entry overwrites an earlier one); computed keys can be mixed with spreads and shorthand. Computed keys are for map literals only and cannot be used as destructuring assignment targets (`({[k]: x} = obj)` is a compile-time error).
- **Literal spread**: a list may contain `...expr` (a list or a string) and a map may contain `...expr` (a map). `[0, ...xs, 9]` places the elements of `xs` into the new list in order; `{...base, b: 3}` first copies all keys of `base` and then overwrites in written order — later entries (including later spreads and explicit keys) win. Each occurrence of a spread source is evaluated only once; a non-list/string (for list spread) or non-map (for map spread) raises an error.

```loom
let xs = [1, 2];
print([0, ...xs, 3]);              // [0, 1, 2, 3]
print([..."ab"]);                  // ["a", "b"]
let base = {a: 1, b: 2};
print({...base, b: 3, c: 4});      // {"a": 1, "b": 3, "c": 4}
```

## 8. Exceptions

```loom
try {
  risky();
} catch (e) {
  print("failed: " + e);
} finally {
  print("done");     // 正常完成、抛错、return、break、continue 都会执行
}
throw "something went wrong";   // 可以抛出任意值
```

- `throw expr;` throws any value. When uncaught, the error message is `uncaught exception: <值的字符串形式>`.
- `catch` variable binding: an explicit `throw` yields the thrown **value**; a runtime error (division by zero, undefined variable, out of range and so on) yields the error's **message string**. The binding position may also be a destructuring pattern (the same rules as destructuring declarations, with nesting, defaults and rest): `catch ({code, message})`, `catch ([a, b])`, `catch ({items: [first]})`; names in the pattern are visible only inside the `catch` block. When the thrown value does not match, missing keys yield `nil` (a default can fill them in).
- `catch` may omit the variable: `try { ... } catch { ... }` (useful when the error value is not needed or only whether an error occurred matters); the error value is still caught but discarded. At least one of `catch` and `finally` must be present; `try ... finally` alone is also allowed.
- `finally` runs on normal completion, on an exception propagating outward, and on `return`, `break` and `continue`. Nested `finally` blocks run from the inside out.
- Executing `return` / `break` / `continue` / `throw` inside `finally` overrides the control flow already in progress (the same as JavaScript).
- On the exception path, after `finally` finishes the original error is rethrown with its original error type and call stack (a runtime error stays a runtime error, and the `throw` value stays that value). A new error thrown by `finally` itself replaces the old one.
- Handlers can be nested and can span function calls.
- `break` / `continue` crossing a `try` first pop the corresponding handler and run the relevant `finally`; `return` runs `finally` before returning. The `catch` variable is visible only inside the `catch` block.
- Without `catch`, once `finally` has run the error keeps propagating outward.

### defer

`defer expr;` registers an expression to run on exit in a function body, and `defer { 语句; ... }` registers a **statement block**: when the function returns (normally or through an early `return`) and when an exception propagates outward, the registered expressions/blocks run in **last-in-first-out** order. Internally the function body is wrapped in a synthetic `try/finally`, `defer` wraps the expression (or block) into a closure stored in a hidden list, and `finally` calls them in reverse order.

- It can only be written inside a function (a top-level `defer` is a compile error); a `defer` belongs to the **nearest enclosing function**, and a `defer` inside a nested function belongs to that function.
- The expression is **not** evaluated at the `defer` site but at exit; closures capture the variable cells, so they see the values at exit time (use `let` first to save a snapshot if you need a fixed value).
- Each time a `defer` is reached in a loop it registers another one (`for..in` gives a fresh cell per iteration, so the closures see their own values).
- Ordering with `finally`: the `finally` of an inner `try/finally` runs first, then the outer function's `defer`s (`defer`s themselves run last-in-first-out).
- If one deferred expression throws, the remaining deferred expressions do not run and the error propagates outward.

```loom
fn readConfig() {
  defer print("cleanup");       // 最后执行
  let handle = openHandle();
  defer closeHandle(handle);    // 先执行
  if (!valid(handle)) return nil;
  return parse(handle);
}
```

## 9. Classes and Instances

```loom
class Point {
  init(x, y) {          // 构造器（可选），首参是隐藏的 this
    this.x = x;
    this.y = y;
  }
  length() {
    return sqrt(this.x * this.x + this.y * this.y);
  }
}

let p = Point(3, 4);
print(p.x, p.y);        // 3 4
print(p.length());      // 5
```

- `class Name { 方法... }` declares a class. A class must be called as `Name(args...)` (there is no `new` keyword); the result of the call is a new instance.
- `init` is the constructor: after the instance is created it is called automatically with `this` plus the arguments. It may be omitted. The constructor's return value is ignored.
- `this` inside a method body is the hidden first parameter (an ordinary local variable). It can be captured and used by closures nested inside the method.
- **Fields** belong to the instance itself: `this.x = ...` creates or overwrites a field on that instance. Fields of different instances do not affect one another.
- **Methods** live on the class: reading `p.length` when the instance has no field of that name yields a method value bound to `p`; it can be stored in a variable or passed as an argument, and `this` is still `p`.
- A field shadows a method of the same name (after `p.length = 5`, `p.length` is 5). Lookup order: fields → class methods.
- Instances support `len`, `keys`, `values`, `has`, `del` and `obj["key"]` indexing with the same behavior as maps; `for ... in 实例` iterates field names.
- `type(SomeClass)` is `"class"` and `type(instance)` is `"instance"`. `print` shows an instance as `<instance Point>`.
- Classes are first-class values: they can be assigned to variables, stored in lists and passed as arguments.
- A class can be declared at top level or in a local scope; a local class can be captured by its method closures.

### Inheritance

```loom
class Shape {
  init(name) { this.name = name; }
  describe() { return this.name + " with area " + this.area(); }
  area() { return 0; }
}

class Rect extends Shape {
  init(w, h) { super("rect"); this.w = w; this.h = h; }
  area() { return this.w * this.h; }
}

print(Rect(3, 4).describe());   // rect with area 12
```

- `class B extends A { ... }` establishes single inheritance. The parent expression is evaluated once when the class is defined and must be a class (or `nil` — though that is rarely written explicitly).
- Method lookup follows the inheritance chain: the instance's own fields → its own class's methods → parent methods → further up. A subclass method shadows a parent method of the same name.
- **Constructors**: when a subclass has no `init`, creating an instance calls the inherited `init`. When a subclass defines its own `init`, it must explicitly call `super(...)` to run the parent constructor (otherwise the parent fields are not initialized).
- `super(...)` calls the parent's `init`, automatically passing the current `this`; it is a no-op when the parent has no `init`.
- `super.method(args)` looks up `method` on the parent chain and calls it with the current `this`. Only the method-call form is supported; `super` cannot be used outside a class method (outside one it reports an undefined variable). In `static` methods/accessors/static field initializers there is no `this`: `super.method(args)` looks up a **static method** on the parent chain and passes no receiver (reporting `class X has no static method 'm'` when not found); writing `super(...)` in a static method is a compile error.
- **`super.name` reads**: property reads without a call are supported too — in an instance method a getter on the parent chain is looked up first (called with the current `this`), otherwise a method is looked up and a bound method returned (so `let f = super.greet; f()` works), and when neither exists it reports `class X has no property 'name'`; in a `static` context static getters (called with no arguments), static fields and static methods are checked in that order, reporting `class X has no static property 'name'` when none exists. Instance fields are not on the parent chain (fields belong to the instance), so `super.field` never reads a field.
- **`super.name = v` writes**: in an instance method a setter on the parent chain is looked up first (called with the current `this`); when there is no setter, a field of the same name is created/assigned on the instance (`super.x` assignment does not go through the subclass's setter); when the parent only has a getter it reports `cannot set property 'name' on instance (it has a getter but no setter)`. Compound assignment `super.name += v` reads through the parent getter first and then writes back; the value of the assignment expression is the assigned value. `super.name++` / `++super.name` and the short-circuit assignments `super.name ??= v` / `||= v` / `&&= v` likewise read through the parent getter first and write back with the `super` write semantics (truthiness rules are the same as for ordinary variables: only `nil` and `false` are falsy). In a `static` context `super.name = v` is still an assignment to a parent static field.
- A class's `.name` property comes from the class itself; method access on a class value (for example `A.area`) returns the unbound method closure and is usually only used for `super` calls.
- There is no multiple inheritance, interfaces, abstract classes or `instanceof` operator; `type(instance)` is still `"instance"` for subclass instances.

### Static Methods

```loom
class Vec {
  init(x, y) { this.x = x; this.y = y; }
  static zero() { return Vec(0, 0); }
  static fromList(xs) { return Vec(xs[0], xs[1]); }
}

let v = Vec.fromList([3, 4]);
print(v.x + v.y);          // 7
print(Vec.zero().x);       // 0
```

- Putting `static` in front of a method makes it a static method: it lives on the class rather than the instance and is called as `类名.方法(...)`.
- Static methods have no `this` (writing `this` in a static method yields an undefined variable error), but they can capture local variables from the scope where they are defined and call other static methods normally.
- Static methods are looked up along the inheritance chain (with `B extends A`, `B.s()` finds `A`'s static method `s`); a subclass static method of the same name shadows the parent's.
- Static methods cannot be accessed on an instance (`A().s()` reports that there is no such property). A static method and an instance method may share a name without affecting each other.
- The constructor `init` is always an instance method; a static method may call `A(...)` to create instances.

### Field Initialization

A class body may contain `名字 = 表达式;` to declare the initial value of an instance field: when an instance is created, all field initializers run first in **parent-to-child** order (a subclass overrides the parent for the same name), and then `init` runs. Each instance evaluates them afresh, so expressions such as `list = []` yield a new, independent value. An initializer expression can read `this` (already-initialized fields, methods and getters are available) and can reference the outer scope. Accessors cannot have initializers. For static fields see the next section.

```loom
class Point {
  x = 0;
  y = 0;
  label = "point";
  sum() { return this.x + this.y; }
}
let p = Point();
p.x = 2;
p.y = 3;
print(p.label, p.sum());        // point 5

class Counter {
  n = 0;
  step = this.n + 1;
}
print(Counter().step);          // 1
```

### Static Fields

`static 名字 = 表达式;` declares a shared static field on the class: it is evaluated **when the class is created** (in written order), and afterwards read/written via `类名.名字`; all instances share the same value (`static items = []` is one and the same list). Static fields have no `this` (consistent with static methods) and can reference the outer scope; they cannot reference the class name itself (the class is not finished being created). Static fields are looked up along the inheritance chain, and assigning to a subclass creates the subclass's own field (the parent's stays unchanged); a static getter of the same name is shadowed by the static field. `in` can see static fields too.

```loom
class Counter {
  static total = 0;
  static inc() { Counter.total += 1; return Counter.total; }
}
print(Counter.inc(), Counter.inc(), Counter.total);   // 1 2 2

class Base { static tag = "base"; }
class Child extends Base { }
print(Child.tag);            // base
Child.tag = "child";
print(Base.tag, Child.tag);  // base child
```

### Class Expressions

A class can also be written as an expression: `class { ... }`, `class 名字 { ... }`, `class extends 父类 { ... }`. It returns a class value that can be assigned to a variable, passed as an argument, put in a list or returned from a function. A name in the expression is only used as the class's display name (`C.name`) and is not bound in the scope (assign the class to a variable if you need to refer to it); an anonymous class's `name` is `"anonymous"`.

```loom
let Shape = class {
  init(name) { this.name = name; }
  area() { return 0; }
};

fn makeCounterClass() {
  return class {
    init() { this.n = 0; }
    bump() { this.n += 1; return this.n; }
  };
}

let Counter = makeCounterClass();
print(Counter().bump(), Shape("s").name);  // 1 s
print((class Named { }).name);              // Named
```

### Accessors (getter / setter)

- A class body may contain `get 名字() { ... }` and `set 名字(值) { ... }`. Reading `obj.名字` calls the getter (`this` is bound to that instance), and writing `obj.名字 = v` calls the setter.
- Putting `static` in front makes it a static accessor: `static get`/`static set` live on the class and are read/written via `类名.名字`; static accessors have no `this` (like static methods, they can capture local variables from where they are defined); writing `类名.名字 = v` calls the static setter, and writing a class property that has no static setter still raises an error.
- A getter must take no parameters and a setter exactly one parameter; instance and static accessors are both looked up along the inheritance chain, and a subclass accessor of the same name shadows the parent's.
- Each read recomputes the value; nothing is cached.
- With only a getter and no setter, writing raises an error (`... has a getter but no setter` on instances); with a setter, the value of the assignment expression is still the right-hand value (the setter's return value is ignored).
- `in` sees accessors too (`"x" in obj` and `"v" in ClassName` are true), but `keys(obj)`/`len(obj)` still only count fields.
- An accessor's body can use methods, `this` (for instance accessors) and a `this` captured by a closure.

```loom
class Temperature {
  init(c) { this._c = c; }
  get celsius() { return this._c; }
  set celsius(v) { this._c = v; }
  get fahrenheit() { return this._c * 9 / 5 + 32; }
}
let t = Temperature(100);
print(t.fahrenheit);      // 212
t.celsius = 0;
print(t.fahrenheit);      // 32

let unit = "C";
class Scale {
  static get unit() { return unit; }
  static set unit(v) { unit = v; }
}
Scale.unit = "F";
print(Scale.unit);        // F
```

### Custom String Representation (the `str` method)

When a class defines a `str()` method (no parameters, returning a string), instances of that class use it in `str(x)`, `print(x)`, `error(x)`, string concatenation and string interpolation (looked up along the inheritance chain; returning a non-string reports `str method of <类名> must return a string`). The method body can use `this`, fields and other methods. Note that **inside containers** (`[实例]`, `{k: 实例}`) the display still uses the default `<instance 类名>` representation and does not call `str`.

```loom
class Point {
  init(x, y) { this.x = x; this.y = y; }
  str() { return "(" + str(this.x) + ", " + str(this.y) + ")"; }
}
let p = Point(1, 2);
print(p);                  // (1, 2)
print("point = " + p);     // point = (1, 2)
print("${p}!");            // (1, 2)!
print([p]);                // [<instance Point>]
```

## 10. Modules

```loom
// math.loom
export const PI = 3.14159;
export let counter = 0;
export fn add(a, b) { return a + b; }
export fn bump() { counter += 1; return counter; }
fn helper() { return "private"; }     // 未导出

// main.loom
import "./math.loom" as math;          // 路径相对当前文件
print(math.add(2, 3));                 // 5
print(math.PI);                        // 3.14159
print(math.bump());                    // 1
print(math.counter);                   // 0（导出的是模块结束时的值快照）
print(math.helper);                    // nil（未导出）
```

Named imports and export lists are supported as well:

```loom
// shapes.loom
fn square(x) { return x * x; }
const MAX = 100;
export { square, MAX };

// use.loom
import { square, MAX } from "./shapes.loom";
print(square(4));                      // 16
print(MAX);                            // 100
```

- Syntax: `import "路径" as 名字;`, `import "路径";` (side-effect import: evaluates the module without binding a name), `import * as 名字 from "路径";` (namespace import), `import { 名字, ... } from "路径";`, `import { 名字 as 别名 } from "路径";` (named import with an alias), `import 名字 from "路径";` (default import), `import 名字, { 名字, ... } from "路径";` (default plus named imports together); `export let/const/fn/class ...`, `export { 名字, ... };`, `export { 名字 as 别名 };`, `export default 表达式;`, `export * as 名字 from "路径";` (namespace re-export).
- Paths are relative to the **current file**; the `.loom` extension may be omitted on the command line. An import binding is just an ordinary map, so `math.add(...)` is a map property access. `import "路径" as 名字` and `import * as 名字 from "路径"` bind a **copy** of the exports map (modifying it affects neither the module itself nor other importers); the default export is under the `"default"` key of the copy and can be read as `名字.default`.
- A module runs in **its own local scope**: top-level `let`/`fn`/`class` in a module are module locals, which neither pollute the importer nor conflict with other modules. A module can import other modules in turn.
- `export` may only appear at the top level of a module. Declaration exports can only export `let`/`const`/`fn`/`class` declarations; `export { 名字, ... }` can export module-top-level locals declared earlier, and exporting a nonexistent name or exporting the same name twice is a compile-time error. In `import { 名字 } from ...`, if the module does not export that name the binding is `nil`.
- Re-export: `export { a, b } from "路径";` re-exports the specified exports of another module; `export * from "路径";` re-exports all exports of another module. Explicit exports in the same module (declaration exports, list exports, `export { ... } from`) take priority over same-named items brought in by `export *`; among several `export *` statements the earlier one wins.
- Aliases: both named imports and list exports support `as`: `import { square as sq } from "路径";` binds `square` only under the local name `sq`; `export { hidden as plusOne };` exports the module's `hidden` as `plusOne`; `export { a as b } from "路径";` renames when re-exporting. An alias only affects the bound name / exported key, not the value.
- Default exports: `export default 表达式;` puts the value under the `"default"` key of the exports map; `import 名字 from "路径";` takes it out. A default export can be an arbitrary expression (`export default fn(x) { ... };`, `export default Point;`), or it can be a **named declaration** directly: `export default fn fact(n) { ... }` or `export default class Box { ... }` — in that case the name is also bound inside the module (so a recursive function can call itself) and exported as `"default"`. A default value can also be exported through the alias form: `export { hello as default };`, and taken with `import { default as greet } from "路径";` (`import { default }` must use an alias, otherwise it is a compile-time error). Each module has at most one default export (duplicates are a compile-time error). `export { default } from "路径"` is not supported yet.

```loom
// shapes.loom
export default fn(x) { return x * x; };

// main.loom
import square from "./shapes.loom";
print(square(5));              // 25
```
- What is exported is a snapshot of the values **at the end of module execution** (put into the returned map). Exported functions are closures that still share and can modify the module's locals: for example `math.counter` is the snapshot `0`, while `math.bump()` returns the incremented value each time.
- Within one VM each module is **executed only once** (cached by resolved file path). Circular imports (A → B → A) report `circular import`.
- Runtime errors inside a module carry the module function's call stack; a file that cannot be found reports `cannot resolve module`.
- `import` is only available when the host provides a module loader: the command line and `run()` support it; the browser playground has no loader and reports `import is not available in this host`.
- When importing in the REPL, relative paths are based on the current working directory.
- Running a module file directly works too: `loom run examples/stats-lib.loom` compiles and executes a file with top-level `export` as a module and ignores the exports (the same for `loom check`); files without `export` are still compiled as scripts.

## 11. Standard Library

All builtins are global variables. Unless stated otherwise, a wrong argument type throws a runtime error. Too few arguments is likewise an error; **extra arguments are ignored** (consistent with user functions), so single-parameter builtins such as `str` and `upper` can be passed directly to `map` (`map([1, 2], str)` calls it as `(值, 下标)`, and the index is ignored).

### Core

| Name | Description |
| --- | --- |
| `print(...)` | converts the arguments to strings, prints them separated by spaces followed by a newline, and returns `nil` |
| `len(x)` | list/string length or map size |
| `str(x)` | converts to a string (lists and maps yield a quoted element representation; an instance's `str` method is called if it has one) |
| `format(template, ...args)` | `{}` inserts arguments in order, `{0}`/`{1}` insert by index, `{{`/`}}` output literal braces; values are converted by the `str()` rules. Optional format specifiers go after a colon: `{:>6}` right-aligned, `{:<6}` left-aligned, `{:^6}` centered, `{:6}` right-aligned by default, `{:04}` zero-padded (numbers); you can also add a **decimal precision** `{:.2}` (using `toFixed`, requires a number) and a **type** `x`/`X` (hexadecimal), `b` (binary), `o` (octal), `f` (fixed-point, 6 decimals by default, as in `{:f}`, `{:.2f}`), `e` (exponential, 6 fraction digits by default, as in `{:e}`, `{:.2e}`), `g` (significant digits, 6 by default with trailing fraction zeros removed, as in `{:g}`, `{:.3g}`), `d` (decimal integer, requires an integer value); a **sign flag** `+` or a space may come first (for numbers): `{:+d}` → `+5`, `{: d}` → ` 7`, and zero padding goes after the sign (`{:+06d}` → `+00042`, `{:06}` of `-42` → `-00042`), combined with width/alignment/zero padding: `{:8.2}`, `{:<8.2}`, `{:08.2}`, `{:04x}`, `{:^8.2}`. A width that is too small does not truncate; it can also be combined with an index: `{0:>6}`. An illegal specifier reports `format: bad format spec`, precision on a non-number reports `format: precision requires a number`, and `x`/`b`/`o` on a non-integer reports `format: type 'x' requires an integer` |
| `num(x)` | numbers are returned as-is; booleans convert to 0/1; strings are parsed with JS number syntax, and failure raises an error |
| `parseInt(text, radix = 10)` | parses an integer strictly in the given radix (2..36): leading and trailing whitespace and a `+`/`-` sign are allowed, a base prefix matching the radix is accepted (`0x` for 16, `0b` for 2, `0o` for 8; base 10 stays strict), and a character outside the radix or an empty string raises an error; `parseInt("ff", 16)` → 255 |
| `type(x)` | the type name as a string |
| `eval(source)` | compiles and runs a source string in the **current VM** (sharing its globals) and returns the value of the last expression; `eval("let y = 5;")` defines `y` for the caller. Syntax and runtime errors are catchable with `try/catch` (syntax errors start with `eval: `); the host must provide a compiler (the CLI, `run()` and the playground do, a bare `new VM()` does not) |
| `instanceOf(value, Class)` | whether the value is an instance of that class (or a subclass), searched along the inheritance chain; an error if the second argument is not a class |
| `assert(cond, msg?)` | returns `nil` when the condition is truthy, otherwise raises an error |
| `error(msg)` | throws a runtime error |
| `stackTrace()` | a list of strings for the current call stack (innermost first), each of the form `at name (line N)`, matching the frames printed under a runtime error; each call returns a new list |
| `exit(code?)` | ends the program immediately (exit code 0 by default); the CLI uses it as the process exit code. It cannot be caught by `try/catch` and does not run `finally`/`defer`; in a host without a process (such as the browser playground) it manifests as an `exit(N)` error |
| `clock()` | seconds since the VM was created (a float) |
| `argv()` | the extra arguments passed to the program on the command line: `loom run file.loom a b` → `["a", "b"]` (likewise `loom file.loom a b`); each call returns a **copy**, and with no arguments or in other hosts it returns `[]` |
| `env(name, fallback = nil)` | reads an environment variable from the host; a missing variable yields `fallback` (`nil` by default); a host without an environment (the playground, a bare `new VM()`) reports `environment variables are not available in this host` |

### JSON

| Name | Description |
| --- | --- |
| `parseJson(text)` | parses a JSON string: object→map, array→list, `null`→`nil`; invalid JSON throws (`invalid JSON: ...`) |
| `toJson(value, indent?)` | serializes to a JSON string; `nil`→`null`, list→array, map→object (non-string keys are converted to key names with `str()`); **instances** are serialized as objects by their fields (if the class defines a `toJson()` method, its return value is used instead); `indent` may be a number (at most 10 spaces) or a string; cycles, functions and non-finite numbers throw |

```loom
let config = parseJson("{\"name\": \"loom\", \"tags\": [\"small\", \"fast\"]}");
print(config.name, len(config.tags));
print(toJson({ok: true, items: [1, 2]}, 2));
```

### Collections and Higher-Order Functions

| Name | Description |
| --- | --- |
| `push(list, ...values)` | appends in place and returns the list |
| `insert(list, index, value)` | inserts in place (a negative index counts from the end, and an out-of-range index is clamped to the end) and returns the list |
| `removeAt(list, index)` | removes and returns the element at the given index (a negative index counts from the end; out of range raises an error) |
| `pop(list)` | removes and returns the last element |
| `keys(map)` / `values(map)` | list of keys / list of values |
| `has(container, key)` | membership test for maps, lists and strings |
| `del(map, key)` | deletes a key and returns a boolean |
| `range(n)` / `range(a, b)` / `range(a, b, step)` | a list of numbers, excluding the end value; `step` cannot be 0 |
| `slice(x, start, end?)` | slices a list or a string, supporting negative indices |
| `sort(list, cmp?)` | returns a new list. The default compares numbers or strings; `cmp(a, b)` returns a negative number/0/positive number |
| `map(list, fn)` | calls `fn(元素, 下标)` on each element and returns a new list |
| `filter(list, fn)` | keeps the elements for which `fn(元素, 下标)` is truthy |
| `reduce(list, fn, init?)` | `fn(累加值, 元素, 下标)`; uses the first element when `init` is missing |
| `find(list, fn)` / `findIndex(list, fn)` / `any(list, fn)` / `all(list, fn)` | find the first match (the value or the index) / any / all |
| `findLast(list, fn)` / `findLastIndex(list, fn)` | searches from the end (returns `nil` / `-1` when nothing matches) |
| `flatMap(list, fn)` | calls `fn(元素, 下标)` on each element and flattens the returned lists one level (non-list results are kept as they are) |
| `partition(list, fn)` | splits into two lists `[通过, 未通过]` by `fn(元素, 下标)` |
| `unique(list)` / `unique(list, keyFn)` | removes duplicates, keeping the order of first appearance; lists and maps are compared by **deep equality** (consistent with `==`), instances and functions by reference. When `keyFn(元素, 下标)` is given, deduplication uses its return value (the first element of each group is kept; keys are compared by deep equality too) |
| `count(list, value)` | counts the elements deeply equal to `value`; when the first argument is a string it instead counts substring occurrences (non-overlapping; `count("banana", "an")` → 2; the pattern cannot be empty) |
| `minBy(list, fn)` / `maxBy(list, fn)` | picks the minimum/maximum element by the key `fn(元素, 下标)` (returns `nil` for an empty list) |
| `sortBy(list, fn)` | sorts by the key computed by `fn(元素, 下标)` and returns a new list (stable). Keys may be numbers, strings, or **lists** of them (compared item by item, shorter first; `fn(x) { return [x.last, x.first]; }` is a multi-key sort); mixing key types raises an error |
| `groupBy(list, fn)` | groups by key and returns a `键 -> 列表` map. Primitive keys are grouped by value and **list/map keys by deep equality** (consistent with `unique`, and the first key instance of each group is kept in the resulting map); instance/function keys by reference |
| `chunk(list, size)` | splits a list into fixed-size smaller lists |
| `zip(list, list, ...)` | pairs multiple lists by the shortest length into a list of `[元素...]` |
| `windows(list, n)` | consecutive sublists of length `n` (sliding windows); `n` must be a positive integer, and a window longer than the list yields an empty list |
| `unzip(rows)` | transposes a list of rows into a list of columns (the shortest row decides the column count, like `zip`); `unzip(zip(a, b))` gives `[a, b]` |
| `take(x, n)` / `drop(x, n)` | takes the first n / drops the first n (list or string; n is clamped into range) |
| `takeWhile(x, fn)` / `dropWhile(x, fn)` | splits at the first element where `fn(元素, 下标)` is falsy: `takeWhile` takes the prefix, `dropWhile` drops it (list or string; strings are tested by character) |
| `at(x, i)` | the i-th element of a list/string; **a negative index counts from the end** (`at(xs, -1)` is the last one), and out of range returns `nil` |
| `first(x)` / `last(x)` | the first/last element of a list/string; `nil` for an empty value |
| `merge(map, map, ...)` | merges several maps into a new map (later ones overwrite earlier ones) |
| `sum(list)` | sums a list of numbers (0 for an empty list) |
| `avg(list)` | the average of a list of numbers (an empty list raises an error) |
| `sumBy(list, fn)` | calls `fn(元素, 下标)` on each element and sums the results (the callback must return a number) |
| `mapValues(map, fn)` | calls `fn(值, 键)` on each value and returns a new map (keys unchanged) |
| `mapKeys(map, fn)` | calls `fn(键, 值)` on each key and returns a new map (values unchanged) |
| `flatten(list, depth?)` | flattens nested lists, one level by default |
| `entries(map)` / `fromEntries(pairs)` | map ↔ list of `[键, 值]` |
| `reverse(list\|string)` | returns a new reversed list/string |
| `join(list, sep?)` | converts each element with `str()` and joins them |
| `split(str, sep, limit?)` | splits by a separator; an empty separator splits by character; `limit` caps how many segments are returned (a non-negative integer, 0 yields an empty list) |
| `upper` `lower` `trim` `trimStart` `trimEnd` `chars` | string processing; `chars` returns a list of characters |
| `padStart(str, len, pad?)` / `padEnd(str, len, pad?)` | pads to the given length with `pad` (a space by default); pad cannot be empty |
| `ord(s)` / `chr(n)` | convert between code points and characters |
| `starts` `ends` `contains` | prefix/suffix/substring tests; `contains` also supports lists (elements searched by deep equality) and maps (keys searched); `starts`/`ends` on lists compare by **prefix/suffix list** (deep equality, `starts([1, 2, 3], [1, 2])` → true) |
| `replace(str, old, new)` | replaces all matches; `old` cannot be empty |
| `replaceFirst(str, old, new)` | replaces only the first match (returns the string unchanged when there is no match) |
| `lines(str)` | splits by newline (`\r\n` and `\n`) and returns a list of lines; a trailing newline produces an empty line |
| `repeat(x, n)` | repeats `n` times (`n` is a non-negative integer, and an excessively large result raises an error). Strings repeat characters, **lists** repeat elements and return a new list |
| `indexOf(x, value, start?)` / `lastIndexOf(x, value)` | substring position, `-1` when not found; when `x` is a **list** the element is searched by deep equality (`start` is the starting index, negatives count from the end) |

### Math

`abs` `floor` `ceil` `round` `sqrt` `pow` `sin` `cos` `tan` `atan2` `asin` `acos` `atan` `log` `exp` `log2` `log10` `hypot(...)` `random` `seedRandom(n)` `sign` `trunc`,
`clamp(x, low, high)` (`low <= high`), `toFixed(x, digits)` (returns a fixed-point decimal string),
and the variadic `min` / `max` (they also accept a single list argument). The global constant `PI`.

`random()` uses the host's random source by default (`Math.random`); after calling `seedRandom(n)` (an integer seed), `random()` switches to a deterministic Park–Miller generator (`state = state * 48271 % 2147483647`), giving the same sequence for the same seed within one VM, and returns a float in `[0, 1)`; `seedRandom` returns `nil`, and `n` is taken modulo into `1..2147483646` (0 is normalized to 1).

### Host I/O

Present only when the host (the CLI) provides them:

| Name | Description |
| --- | --- |
| `readFile(path)` | reads a UTF-8 text file |
| `writeFile(path, text)` | writes a text file (overwriting) |
| `appendFile(path, text)` | appends to a text file (creating it if it does not exist) |
| `exists(path)` | whether the path exists (file or directory); requires the host to provide a file system |
| `listDir(path)` | a list of names in the directory (sorted lexicographically) |
| `makeDir(path)` | creates a directory (recursively, without error if it already exists); returns `nil` |
| `input()` | reads one line from standard input (without the trailing newline; returns `nil` at EOF). The CLI's `run`/`eval`/`test` provide it; hosts without standard input (the browser playground, the REPL) report `input is not available in this host` |

In the CLI, relative paths are relative to the **current working directory**. The browser playground does not provide these functions.

## 12. Errors

Two kinds of language errors:

```
Syntax error at line 3: expected ';' but found 'print'
     3 | let x = 1
       |         ^
Runtime error: division by zero
  at inner (line 2)
  at outer (line 5)
  at <main> (line 7)
     2 |   return a / b;
```

- Syntax errors carry a line and column (the REPL shows only the line), and the command line prints the offending line underneath with a `^` marking the column.
- Runtime errors carry a call stack, innermost first; the command line also prints the line in the source file of the innermost frame (across modules only frames of this file are printed, to avoid pointing at the wrong line).
- An uncaught value from `throw` becomes `Runtime error: uncaught exception: ...` and carries the call stack of the throw site.

## 13. Grammar Summary

```ebnf
program    = statement* EOF ;
statement  = letStmt | fnDecl | classDecl | ifStmt | whileStmt | doStmt | switchStmt
           | forStmt | returnStmt | breakStmt | continueStmt | tryStmt | 'defer' expr ';'
           | IDENT ':' (whileStmt | doStmt | forStmt) ;
           | throwStmt | importStmt | exportStmt | block | exprStmt | ';' ;
letStmt    = ('let' | 'const') pattern ('=' expr)? (',' pattern ('=' expr)?)* ';' ;
pattern    = IDENT | listPattern | mapPattern ;
patternBinding = pattern ('=' expr)? ;
listPattern = '[' (patternBinding (',' patternBinding)* (',' '...' IDENT)? ','?)? ']' ;
mapPattern  = '{' (mapEntry (',' mapEntry)* (',' '...' IDENT)? ','?)? '}' ;
mapEntry   = IDENT (':' patternBinding | ('=' expr)?) ;
fnDecl     = 'fn' IDENT params block ;
classDecl  = 'class' IDENT ('extends' expr)? '{' methodDecl* '}' ;
methodDecl = 'static'? IDENT params block
           | 'static'? 'get' IDENT '(' ')' block
           | 'static'? 'set' IDENT '(' IDENT ')' block
           | 'static'? IDENT '=' expr ';' ;
importStmt = 'import' STRING 'as' IDENT ';'
           | 'import' STRING ';'
           | 'import' '*' 'as' IDENT 'from' STRING ';'
           | 'import' '{' ((IDENT | 'default') ('as' IDENT)? (',' (IDENT | 'default') ('as' IDENT)?)* ','?)? '}' 'from' STRING ';'
           | 'import' IDENT 'from' STRING ';'
           | 'import' IDENT ',' '{' ((IDENT | 'default') ('as' IDENT)? (',' (IDENT | 'default') ('as' IDENT)?)* ','?)? '}' 'from' STRING ';' ;
exportStmt = 'export' (letStmt | fnDecl | classDecl)
           | 'export' '{' (IDENT ('as' (IDENT | 'default'))? (',' IDENT ('as' (IDENT | 'default'))?)* ','?)? '}' ';'
           | 'export' '{' (IDENT ('as' (IDENT | 'default'))? (',' IDENT ('as' (IDENT | 'default'))?)* ','?)? '}' 'from' STRING ';'
           | 'export' '*' 'from' STRING ';'
           | 'export' '*' 'as' IDENT 'from' STRING ';'
           | 'export' 'default' expr ';'
           | 'export' 'default' (fnDecl | classDecl) ;
params     = '(' (param (',' param)* ','?)? ')' ;
param      = '...' IDENT | pattern ('=' expr)? ;
block      = '{' statement* '}' ;
ifStmt     = 'if' '(' expr ')' body ('else' body)? ;
body       = block | statement ;
whileStmt  = 'while' '(' expr ')' body ;
doStmt     = 'do' body 'while' '(' expr ')' ';' ;
switchStmt = 'switch' '(' expr ')' '{' switchItem* '}' ;
switchItem = 'case' expr (',' expr)* ('when' expr)? ':' statement* | 'default' ':' statement* ;
forStmt    = 'for' '(' IDENT (',' IDENT)? 'in' expr ')' body
           | 'for' '(' pattern 'in' expr ')' body
           | 'for' '(' ('let' | 'const') pattern (',' IDENT)? 'in' expr ')' body
           | 'for' '(' (letStmt | exprStmt | ';') expr? ';' expr? ')' body ;
returnStmt = 'return' expr? ';' ;
breakStmt  = 'break' IDENT? ';' ;
continueStmt = 'continue' IDENT? ';' ;
tryStmt    = 'try' block ('catch' ('(' pattern ')')? block)? ('finally' block)? ;
throwStmt  = 'throw' expr ';' ;
exprStmt   = expr ';' ;

expr       = assign ;
assign     = (cond | listPattern | mapPattern) (assignOp assign)? ;
cond       = nullish ('?' expr ':' expr)? ;
nullish    = orExpr ('??' orExpr)* ;
orExpr     = andExpr ('or' andExpr)* ;
andExpr    = equality ('and' equality)* ;
equality   = comparison (('==' | '!=') comparison)* ;
comparison = bitOr (('<' | '<=' | '>' | '>=' | 'in') bitOr)* ;
bitOr      = bitXor ('|' bitXor)* ;
bitXor     = bitAnd ('^' bitAnd)* ;
bitAnd     = shift ('&' shift)* ;
shift      = term (('<<' | '>>' | '>>>') term)* ;
term       = factor (('+' | '-') factor)* ;
factor     = unary (('*' | '/' | '%') unary)* ;
unary      = ('-' | '!' | '~' | 'not' | '++' | '--') unary | postfix ;
postfix    = primary ( '(' args ')' | '[' expr ']' | '.' IDENT | '?.' IDENT | '?.' '[' expr ']' | '?.' '(' args ')' | '++' | '--' )* ;
assignOp   = '=' | '+=' | '-=' | '*=' | '/=' | '%=' | '&=' | '|=' | '^=' | '<<=' | '>>=' | '>>>=' | '??=' ;
args       = (arg (',' arg)* ','?)? ;
arg        = '...'? expr ;
primary    = NUMBER | STRING | TEMPLATE | 'true' | 'false' | 'nil' | 'this' | 'super' | IDENT
           | '(' expr ')' | listLit | mapLit | fnExpr | classExpr ;
listLit    = '[' (listItem (',' listItem)* ','?)? ']' ;
listItem   = expr | '...' expr ;
mapLit     = '{' (mapItem (',' mapItem)* ','?)? '}' ;
mapItem    = '...' expr | mapEntry ;
mapEntry   = IDENT (':' expr)? | (KEYWORD | STRING | NUMBER) ':' expr
           | '[' expr ']' ':' expr ;
fnExpr     = 'fn' IDENT? params block ;
classExpr  = 'class' IDENT? ('extends' expr)? '{' methodDecl* '}' ;
```

(The statement semicolon may be omitted at the end of the input in this grammar; that convenience rule is left out here.)

## 14. Differences from Common Languages

- String concatenation uses `+`, not `..`; double quotes support `${expr}` interpolation and single quotes are plain strings.
- Only `false` and `nil` are falsy.
- Classes support single inheritance only: no interfaces, multiple inheritance or abstract classes; there is no `instanceof` operator either (use the `instanceOf(value, Class)` builtin to test the inheritance chain); constructor return values are ignored.
- There is no `new` keyword: call the class directly as `Name(...)` to create an instance.
- Top-level declarations of a script are all globals; modules are isolated through `import`/`export`, but there is no package manager, version resolution or search path configuration.
- There is no garbage collector (values are managed by the JavaScript runtime; Loom's cells are ordinary objects).
- Out-of-range indexing on lists and strings is an error rather than returning `nil`.

## 15. Example Programs

| File | Content |
| --- | --- |
| `examples/fizzbuzz.loom` | loops, conditionals, string concatenation |
| `examples/fib.loom` | recursion, closure memoization, large-integer float precision |
| `examples/closures.loom` | closures, composition, memoization, object emulation |
| `examples/quicksort.loom` | functional quicksort, merge, large-list sort verification |
| `examples/life.loom` | Conway's Game of Life (ASCII) |
| `examples/mandelbrot.loom` | the Mandelbrot fractal (ASCII) |
| `examples/wordcount.loom` | character processing, map counting, custom sorting |
| `examples/json.loom` | a complete recursive descent JSON parser |
| `examples/primechart.loom` | computes a prime distribution and generates an SVG chart |
| `examples/raytrace.loom` | a ray tracer that outputs a PPM image |
| `examples/markdown.loom` | a Markdown → HTML renderer (headings, lists, code blocks, inline styles, escapes) |
| `examples/brainfuck.loom` | a Brainfuck interpreter (supports input characters and a step limit) |
| `examples/lisp.loom` | a mini Lisp interpreter (quote/if/define/lambda/begin + builtins) |
| `examples/regex.loom` | a regular expression engine (backtracking match, character classes, groups, quantifiers, anchors) |
| `examples/vm.loom` | a mini stack-based virtual machine: assembler + `VM` class, running factorial, primes and Fibonacci |
| `examples/nbody.loom` | an N-body simulation (the sun + two planets, symplectic Euler integration) that outputs SVG trajectories to `artifacts/nbody.svg` |
| `examples/queens.loom` | an N-queens backtracking solver (n=6 and n=8, printing the first 8-queens board) |
| `examples/dijkstra.loom` | Dijkstra shortest paths on a weighted graph (maps + lists + priority selection) |
| `examples/sudoku.loom` | a 9×9 sudoku solver (backtracking + row/column/box checks) |
| `examples/sortviz.loom` | insertion sort visualization: records 4 snapshots and writes `artifacts/sort.svg` |
| `examples/calc.loom` | a four-operation calculator: tokenizer + recursive descent parsing/evaluation (parentheses, unary minus, decimals) |
| `examples/hash.loom` | djb2 string hashing: `chars`/`ord`, hexadecimal formatting, hash-bucket grouping |
| `examples/bank.loom` | a bank ledger: instance fields, a static counter, a custom `str()`, `defer`, `instanceOf` |
| `examples/base64.loom` | Base64 encoding/decoding: `ord`/`chr`, division to extract bits, padding and round-trip verification (results match Node's `Buffer`) |
| `examples/fractal.loom` | a recursive binary tree in SVG: `cos`/`sin`, `round`, `format` and `writeFile` (127 branches) |
| `examples/maze.loom` | maze generation (recursive backtracking + a deterministic LCG) and BFS shortest paths, printing an ASCII maze |
| `examples/astar.loom` | A* (Manhattan heuristic) versus Dijkstra on the same grid, printing the path and the number of visited nodes |
| `examples/todo.loom` | a to-do list persisted in a JSON file: `toJson`/`parseJson`, `writeFile`/`readFile` round-trip |
| `examples/idioms.loom` | a quick reference of language idioms: destructuring and spread, closures, `switch` guards, labeled blocks, `defer`, `try/catch`, higher-order functions, classes/`iter()`, optional chaining, JSON, radix literals |
| `examples/turing.loom` | a Turing machine interpreter: transition tables as nested maps, driving binary-increment and unary-increment machines |
| `examples/diff.loom` | line-level diff: an LCS table + backtracking, outputting differences with `-`/`+`/` ` prefixes |
| `examples/huffman.loom` | Huffman coding: frequency table → prefix tree → code table → encode/decode round-trip |
| `examples/csv.loom` | CSV parsing (quoted fields, `""` escaping) and aligned report output |
| `examples/perceptron.loom` | a perceptron learning AND: training, weight printing and classification of 4 samples |
| `examples/markov.loom` | a bigram Markov chain: learns word transitions and uses `seedRandom` to generate reproducible sentences |
| `examples/heap.loom` | a binary min-heap: push/pop, heap sort and priority-queue task scheduling |
| `examples/matrix.loom` | matrix operations: multiplication, transpose, identity, minors and a recursive determinant |
| `examples/trie.loom` | a prefix tree class: insert/deduplicate, `contains`, `startsWith` and lexicographic output |
| `examples/utf8.loom` | a hand-written UTF-8 codec (bitwise operations, `ord`/`chr`, hexadecimal dumps) |
| `examples/crc32.loom` | a table-driven CRC-32 implementation (`>>>` unsigned right shift, standard test vectors) |
| `examples/shapes.loom` | classes and inheritance (`super` methods, `str()`, `**`, spread calls, `try/finally`) |
| `examples/bignum.loom` | arbitrary-precision integers (lists of decimal digits, `add`/`mulSmall`, `2^100`/`50!`/`fib(100)`) |
| `examples/sha256.loom` | a hand-written SHA-256 (padding, message schedule, 64 rounds of compression; `>>>`/`~`/`&`/`^`) |
| `examples/stats.loom` | using modules: imports the statistics functions of `stats-lib.loom` |
| `examples/stats-lib.loom` | a statistics module (`export`, no side effects): `mean`/`median`/`stddev` |
| `examples/unionfind.loom` | union-find (path compression, union by rank, connected component count) |
| `examples/bst.loom` | a binary search tree (deduplicating insertion, `contains`, in-order traversal, `min`/`max`, height) |
| `examples/lzw.loom` | LZW compression/decompression (a string dictionary, `chr`/`chars`, round-trip verification) |
| `examples/date.loom` | Gregorian calendar arithmetic (days-from-civil, civil-from-days, leap years, weekdays) |
| `examples/kmp.loom` | KMP string matching (prefix function, KMP search, naive search for comparison) |
| `examples/avl.loom` | AVL self-balancing binary search tree (rotations, heights, balance check) |
| `examples/accessors.loom` | Accessors and `super` accessors, rethrow from `finally`, global compound assignment |
| `examples/stats-all.loom` | Module re-export (`export * from`) and a re-exported helper |
