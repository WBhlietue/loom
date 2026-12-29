# Loom 语言

**简体中文** | [English](language.en.md)

Loom 是一个从零实现的小型编程语言：手写词法分析器、递归下降 + Pratt 解析器、字节码编译器、栈式虚拟机、闭包与异常处理、标准库、CLI 与 REPL。整个实现不依赖任何第三方库，只需 Node.js。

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

本文档是语言参考。实现细节见 [internals.md](internals.md)。

## 设计目标

- **小**：规则少，语法接近 C/JavaScript，一小时可以读完实现。
- **完整**：闭包、递归、异常、列表、映射、高阶函数都不是事后补丁，而是字节码层面的原生支持。
- **可解释**：每条指令有行号，运行时错误带调用栈；附带反汇编器与浏览器演练场。
- **可验证**：核心、示例、演练场都有自动化测试。

## 快速运行

```bash
node bin/loom.mjs run examples/fizzbuzz.loom   # 运行程序
node bin/loom.mjs repl                         # 交互式 REPL
node bin/loom.mjs disasm examples/fizzbuzz.loom # 查看字节码
node bin/loom.mjs check examples/*.loom        # 只编译不运行（语法检查）
node bin/loom.mjs time examples/fib.loom       # 运行并把耗时打印到 stderr
node tests/run.mjs                             # 运行测试
```

REPL 命令：`.help`、`.globals`、`.load FILE`、`.time`（切换每次求值的计时输出）、`.reset`（丢弃所有全局变量，换一个全新的 VM）、`.clear`（清空多行输入缓冲）、`.exit`。`loom repl FILE` 会在进入交互前先加载并运行该文件（与 `.load FILE` 相同，之后可以继续使用它定义的全局变量）。

---

## 1. 词法

| 类别 | 形式 | 示例 |
| --- | --- | --- |
| 数字 | 整数、小数、指数、`0x`/`0b`/`0o` 进制前缀、下划线分隔符 | `42`、`3.14`、`.5`、`1e9`、`2.5e-3`、`0xFF`、`0b1010`、`0o17`、`1_000_000` |
| 字符串 | 单引号或双引号；双引号支持插值；`"""..."""` 是多行字符串 | `"hi"`、`'hi'`、`"n = ${n}"`、`"""a\nb"""` |
| 注释 | 行注释与块注释 | `// ...`、`/* ... */` |
| 标识符 | 字母、下划线开头 | `x`、`make_counter`、`_tmp` |
| 运算符 | 见下文 | `+ - * / % == != < <= > >= = !` |
| 标点 | | `( ) { } [ ] , ; : . ?` |

以 `#!` 开头的**第一行**会被当作 shebang 忽略（例如 `#!/usr/bin/env loom run`），后面的行号保持不变；`#` 在其它位置仍是非法字符。

字符串转义：`\n`、`\t`、`\r`、`\b`、`\f`、`\v`、`\\`、`\"`、`\'`、`\$`、`\0`，以及用码位写字符的 `\xHH`（两位十六进制）、`\uHHHH`（四位）与 `\u{...}`（1..6 位，上限 `10FFFF`）；`"\x41"` → `A`、`"\u{1F600}"` → 😀，非法或越界的码位是语法错误。单引号与双引号字符串都不能跨行（插值表达式内部可以换行）；**多行字符串** `"""..."""` 可以跨行，内容原样保留（包括换行与缩进），转义与 `${}` 插值照常工作，单独的 `"`、`'` 可以直接写在里面。

**数字字面量**：`0x` 十六进制、`0b` 二进制、`0o` 八进制（大小写前缀都行，如 `0X1A`、`0B11`、`0O10`）；十进制、进制字面量与指数里都可以用 `_` 分组（`1_000_000`、`0xFF_FF`、`1_000.5`、`1e1_0`）。`_` 只能夹在数字之间：`1_`、`1__0`、`1_.5`、`0x_1` 都是词法错误（`invalid numeric separator`）；`0x`、`0b` 后没有数字报 `missing digits in ... literal`，`0b2`、`0o18` 这类非法数字报 `invalid digit '...' in ... literal`。

**字符串插值**：双引号字符串中的 `${表达式}` 会被求值并转成字符串，类似 JavaScript 模板字符串：

```loom
let name = "Loom";
print("hello ${name}, 1 + 2 = ${1 + 2}");   // hello Loom, 1 + 2 = 3
print("nested: ${"inner ${name}"}");        // nested: inner Loom
print("\${literal}");                        // ${literal}（用 \$ 转义）
```

- 插值总是产生字符串，值按 `str()` 规则转换（列表、映射、nil 都适用）。
- 表达式内可以包含任意语法：函数调用、映射字面量、三目运算，甚至嵌套的模板字符串。
- 单引号字符串不插值。`"$"` 后面不是 `{` 时也是普通字符。
- 表达式内部可以跨行；换行会计入行号，错误位置仍然准确。

新行在词法上只是空白。语句由分号分隔，**但输入末尾的最后一条语句可以省略分号**（这让 REPL 更顺手）：

```loom
let a = 1; let b = 2; print(a + b);   // 正常写法
print(a + b)                           // 位于文件/输入末尾时合法
```

分号省略只发生在输入的最末，不能用来分隔两条语句。

## 2. 类型

| 类型 | `type()` 返回值 | 说明 |
| --- | --- | --- |
| 数字 | `number` | 双精度浮点，整数也用它表示 |
| 字符串 | `string` | 不可变，按字符索引 |
| 布尔 | `bool` | `true`、`false` |
| 空 | `nil` | 唯一的空值 |
| 列表 | `list` | 可变有序数组，索引从 0 开始，支持负索引 |
| 映射 | `map` | 哈希表，键可以是任意值；点号访问等价于字符串键；点号后的属性名可以是关键字（`obj.default`、`obj.class`） |
| 函数 | `function` | 用户闭包、原生函数与绑定方法 |
| 类 | `class` | 方法表的集合，可调用以创建实例 |
| 实例 | `instance` | 由类创建，字段存在自己的映射里 |

**真值规则**：只有 `false` 和 `nil` 为假；`0`、`""`、`[]`、`{}` 都为真（和 Lua 相同，与 JavaScript 不同）。

**相等**：`==` 对列表和映射做**结构比较**（逐元素、逐键值），带循环引用保护；对映射的键使用 SameValueZero（对象键按引用比较）。`nil == nil` 为真。不要求两边类型相同也能比较（类型不同直接为 `false`）。

## 3. 变量与作用域

```loom
let x = 1;        // 可变
const y = 2;      // 不可变：赋值会在编译期被拒绝
x = x + 1;

let [a, b] = [10, 20];        // 列表解构：a = 10, b = 20
let {name, age} = {name: "Loom", age: 1};   // 映射解构
```

- `let` 可以不带初值（初始为 `nil`，之后可以赋值）：`let x;`、`let a, b = 2;`。`const` 与解构声明必须带初值（`const k;`、`let [a, b];` 是编译错误）。块级作用域，内层块可遮蔽外层同名变量，同一作用域内重复声明会报错。
- 一条声明可以写多个声明符：`let a = 1, b = 2;`（`const` 同理），按书写顺序依次初始化，后面的声明符能看到前面的变量；解构模式也可以混在其中（`let [a, b] = pair, c = 3;`）。`export let a = 1, b = 2;` 会导出每个名字。`for (let i = 0, n = 3; i < n; i += 1)` 的初始化也支持多个声明符。
- 顶层声明（脚本最外层）是**全局变量**。为了让 REPL 好用，顶层允许重复定义同名变量（覆盖旧值）。
- 局部变量存放在运行时"单元"（cell）里，闭包捕获的是单元本身，所以闭包之间的共享与每次循环的独立捕获都很自然。
- `const` 的赋值检查：局部与闭包变量在编译期报错；全局变量在运行时检查。

### 解构声明

`let` / `const` 的左边可以是列表模式 `[a, b, c]` 或映射模式 `{x, y}`（键与变量同名）：

- 初始化表达式只求值一次。
- 列表模式按索引 `0, 1, 2, ...` 取值；字符串也可以（按字符）。
- 映射模式按键名取值，缺失的键绑定为 `nil`。
- **缺失的列表元素也绑定为 `nil`**（不报错）；多余的项被忽略。
- **默认值**：模式元素可以写 `= expr`，当取到的值为 `nil` 时求值该表达式（每次只求值一次，且只在需要时求值）。默认表达式可以看到前面已经绑定的变量。
- **嵌套模式**：模式元素本身还可以是列表/映射模式，例如 `[[a, b], {x, y}]`；整个嵌套模式也可以用默认值。
- **重命名**：映射模式支持 `key: pattern` 形式（例如 `{x: a}` 把 `x` 绑定到 `a`；`{p: {x}}` 做嵌套解构）。
- **剩余收集**：列表模式末尾可以写 `...rest`（`let [first, ...rest] = [1, 2, 3]`），把从该位置起的剩余元素收进一个新列表（源是字符串时收成一个字符串）；映射模式末尾可以写 `...rest`（`let {a, ...rest} = obj`），得到一个不包含显式命名的键的新映射。`...rest` 必须是模式的最后一个元素。
- `const [a] = [1];` 的每个绑定都是常量。
- 解构声明不能被 `export`（`export` 只接受简单名字）。

```loom
let [[a, b], c] = [[1, 2], 3];
let {x, y = 10} = {x: 1};
let {name: n, meta: {age}} = person;
```

**解构赋值**：同样的模式也可以出现在赋值左边。右侧只求值一次，赋值表达式的结果就是右侧的值。作为语句时，映射模式需要用括号括起来（否则 `{` 会被当成块的开头）。

```loom
let a = 0;
let b = 0;
[a, b] = [1, 2];                 // a = 1, b = 2
({x, y} = {x: 3, y: 4});         // x = 3, y = 4
[a, b = 9] = [1];                // a = 1, b = 9（nil 时求值默认值）

let r = ([a, b] = [7, 8]);       // r = [7, 8]
```

- 赋值目标支持一层或多层嵌套的列表/映射模式（`[[a], [b, c]] = ...`）；元素（叶子）只能是变量名。
- 支持默认值：`[a, b = 5] = [1]`（取到的值为 `nil` 时求值默认表达式，且只在需要时求值）；嵌套模式里的默认值同样可用：`[[a], [b = 7]] = [[3], []]`。映射模式里用重命名形式写默认值：`({x, y: z = 9} = obj)`（简写 `{y = 5}` 只用于声明）。
- 支持剩余收集：`[a, ...rest] = [1, 2, 3]` 与 `({a, ...rest} = obj)`（与声明同样的规则：必须在末尾；映射剩余是新映射，不含显式命名的键）。`const` 变量不能被赋值；不支持复合赋值（`[a] += ...` 会报错）。
- 右侧不是列表/映射时按普通下标规则报错；缺失的列表元素绑定为 `nil`；字符串也可以按字符解构。

```loom
let [first, second] = [1, 2];
let {x, y} = point;          // x = point.x, y = point.y (nil if missing)
const [head] = parts;
```

## 4. 运算符

优先级从低到高：

| 优先级 | 运算符 | 结合性 | 说明 |
| --- | --- | --- | --- |
| 1 | `=` 与复合赋值 `+=` `-=` `*=` `/=` `%=` `**=` `&=` `\|=` `^=` `<<=` `>>=` `>>>=`、`??=`、`\|\|=`、`&&=` | 右结合 | 赋值表达式，返回被赋的值（短路赋值见下） |
| 2 | `? :` | 右结合 | 条件表达式（三目），只求值一个分支 |
| 3 | `??` | 左结合 | 空值合并：左边是 `nil` 时取右边，否则取左边（短路，只求值一边） |
| 4 | `or` `\|\|` | 左结合 | 逻辑或，短路，返回操作数本身（`\|\|` 是 `or` 的别名） |
| 5 | `and` `&&` | 左结合 | 逻辑与，短路，返回操作数本身（`&&` 是 `and` 的别名） |
| 6 | `==` `!=` | 左结合 | 相等／不等 |
| 7 | `<` `<=` `>` `>=` `in` `not in` | 左结合 | 比较，仅支持数字与数字、字符串与字符串；`in` 是成员测试（列表/映射/字符串），`not in` 是它的否定（见下） |
| 8 | `\|` | 左结合 | 按位或 |
| 9 | `^` | 左结合 | 按位异或 |
| 10 | `&` | 左结合 | 按位与 |
| 11 | `<<` `>>` `>>>` | 左结合 | 左移／算术右移／无符号右移 |
| 12 | `+` `-` | 左结合 | 加法／字符串拼接／列表拼接；减法仅数字 |
| 13 | `*` `/` `%` | 左结合 | 乘法／字符串重复／除法／取模 |
| 14 | `**` | 右结合 | 幂运算：`2 ** 10` 是 1024，`2 ** 3 ** 2` 是 `2 ** (3 ** 2) = 512`；一元负号在它之后生效，`-2 ** 2` 是 `-4`（`(-2) ** 2` 才是 4）。等价于 `pow(a, b)`；常量表达式会被常量折叠 |
| 15 | 一元 `-` `!` `~` `not` | 右结合 | 取负／逻辑非／按位取反 |
| 16 | `f(...)` `a[i]` `a.b` `a?.b` `a?.[i]` `f?.(...)` | 左结合 | 调用、索引、取属性；`?.` 是可选访问，`f?.(...)` 是可选调用 |

`??` 只把 `nil` 当作“缺失”，因此 `0 ?? 5` 是 `0`、`"" ?? "x"` 是 `""`、`false ?? true` 是 `false`；`or` 则把 `false` 与 `nil` 都当作假。二者都短路，链式写法 `a ?? b ?? c` 从左到右求值。

**空值赋值 `??=`**：`x ??= expr` 在 `x` 是 `nil` 时求值 `expr` 并赋值，否则**不求值右边**、直接得到 `x`（与 `??` 相同的短路语义）；表达式的结果是最终值。目标可以是变量、属性或下标：`obj.k ??= v` / `list[i] ??= v` 里对象和下标只求值一次。`const` 目标在编译期报错。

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

`in` 是成员测试，优先级与比较运算相同：`needle in haystack`。右边是映射时查键是否存在，是实例时查字段是否存在，是列表时按结构相等（`==`）查找元素，是字符串时查找子串（`needle` 必须是字符串）。右边不是这四种之一、或字符串成员测试的左边不是字符串时，抛出运行时错误。

```loom
print("a" in {a: 1});          // true
print([1, 2] in [[1, 2]]);     // true（结构相等）
print("ell" in "hello");       // true
print("z" in "hello");         // false
```

`+` 的多态规则：两个数字相加；只要有一边是字符串就把两边都转成字符串拼接；两个列表相加得到新列表。`*` 允许字符串乘以非负整数（`"ab" * 3`）。`/` 和 `%` 对数字工作，除数为 0 是运行时错误。

**可选链**：`a?.b` 在 `a` 是 `nil` 时得到 `nil`，否则等价于 `a.b`；`a?.[i]` 同理。调用也支持可选：`a?.m(args)` / `a?.[i](args)` / `f?.(args)` 在目标为 `nil` 时**连实参都不求值**，直接得到 `nil`（与 `??` 搭配很自然：`a?.name ?? "anonymous"`）。可选链是“就近保护”的：`a?.b.c` 在 `a` 为 `nil` 时，内层得到 `nil`，随后 `.c` 仍会报错；要把整条链都保护起来，每个可能为空的位置都写 `?.`（`a?.b?.c`）。

```loom
let user = {profile: {name: "Loom"}};
print(user?.profile?.name);          // Loom
print({}?.profile?.name ?? "none");  // none
let empty = nil;
print(empty?.profile?.name);         // nil
print(empty?.greet("hi") ?? "?");    // ? （实参不求值）
```

位运算只接受**整数**操作数，按 32 位有符号整数计算（与 JavaScript 相同）：`&` `|` `^` `~`、`<<` 左移、`>>` 算术右移、`>>>` 无符号右移（结果按 32 位无符号解释：`-1 >> 1` 是 `-1`，`-1 >>> 1` 是 `2147483647`）。非整数或非数字操作数是运行时错误。位运算的优先级介于比较与加减之间（比比较紧、比加减松）。

条件表达式：

```loom
let label = n % 2 == 0 ? "even" : "odd";
print(a > b ? a : b);
```

`? :` 是右结合的，可以嵌套：`a ? b : c ? d : e` 解析为 `a ? b : (c ? d : e)`。只求值被选中的分支。

**短路赋值** `??=` / `||=` / `&&=`：先读一次目标，满足条件才求值右侧并写回（`??=`：当前为 `nil`；`||=`：当前为假；`&&=`：当前为真），表达式结果是当前值或被赋的新值。`&&` / `||` 与 `and` / `or` 完全等价（同样的优先级、短路与返回值），`&&=` / `||=` 也接受这两种写法。注意 Loom 的真值规则：只有 `nil` 与 `false` 为假（`0`、空字符串为真），所以 `let n = 0; n ||= 5` 保持 `0`。目标为索引/属性时对象与下标只求值一次，右侧不满足条件时不会被求值。

```loom
let name = nil;
name ||= "anonymous";     // 赋值
let count = 0;
count ||= 10;             // 保持 0（0 在 Loom 里为真）
let m = {tag: nil};
m.tag &&= "x";            // 不赋值，保持 nil
m.tag ||= "x";            // 现在赋值为 "x"
```

**自增/自减**：`++x` / `--x` 先加减再返回**新值**；`x++` / `x--` 返回**旧值**再加减。目标是变量、索引或属性（`m.n++`、`list[i]--`）；`const` 目标编译期报错；其他目标报 `invalid update target`。`x++` 等价于 `x += 1` 但表达式值是旧值；索引/属性目标只求值一次。

```loom
let i = 0;
while (i < 3) { print(i++); }   // 0 1 2（打印旧值）
print(i);                       // 3
let m = {n: 1};
print(m.n++, m.n, ++m.n);       // 1 2 3
```

赋值的目标只能是变量、索引或属性；复合赋值是 `目标 op= 值` 的简写，等价于 `目标 = 目标 op 值`，但索引/属性目标只求值一次：

```loom
x = 1;
a[i] = 2;
m.key = 3;

x += 10;        // x = x + 10
l[0] *= 2;      // 列表元素
m.count -= 1;   // 映射属性
```

`+=`、`-=` 等对 `const` 变量的赋值同样在编译期/运行时被拒绝。

**链式比较**：同一优先级上的比较可以连写，`a < b < c` 等价于 `a < b and b < c`（中间操作数只求值一次，比较短路，结果是布尔值）。`<`/`<=`/`>`/`>=` 连写、`==`/`!=` 连写都支持：`0 <= n <= 10`、`a == b == c`。不同优先级的混写保持原语义：`a < b == c` 仍是 `(a < b) == c`，`a == b < c` 仍是 `a == (b < c)`。

**`not in`**：`x not in y` 就是 `!(x in y)` 的简写（与 `in` 同优先级，右操作数按算术/后缀规则解析），适用于列表、映射（按键）与字符串（子串）。

## 5. 控制流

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

- `if`、`while`、`do`、`for` 的主体可以是花括号块，也可以是单条语句；单条语句会被当作隐式块处理，拥有自己的作用域。
- `for ... in` 对列表和字符串迭代元素，对映射迭代键（顺序为插入顺序）。对映射/实例迭代时会在循环开始处取一份键（或键值对）的**快照**：循环体内增删键不会影响本轮迭代。
- 也可以写两个循环变量：`for (i, x in list)` 中 `i` 是下标、`x` 是元素；`for (k, v in map)` 中 `k` 是键、`v` 是值；对字符串是 `(下标, 字符)`，对实例是 `(字段名, 字段值)`。
- 循环变量每次迭代都是**新的单元**，因此 `for` 循环里创建的闭包各自捕获自己的那一份（两个循环变量也一样）。
- **模式循环变量**：单变量形式可以直接写解构模式：`for ([a, b] in pairs)`、`for ({x, y} in items)`，支持嵌套与默认值（与解构声明同样的规则）。每个元素先放进隐藏单元再解构，模式里的每个名字在每轮迭代都会得到新的单元；`for (i, [a, b] in ...)` 这种双变量+模式组合暂不支持。
- **带声明的循环变量**：`for (let x in items)`、`for (const x in items)` 会声明循环变量（作用域仅在循环内，不会覆盖/泄露到外层）；`const` 变量在循环体里赋值是编译错误。也支持 `for (let i, x in items)` 与 `for (let [a, b] in pairs)` / `for (const {x} in items)`。`for (x in items)`（不带声明）仍会写入已有的外层变量。
- **自定义可迭代对象**：如果被迭代的值是实例、且它的类定义了 `iter()` 方法（无参数），`for..in` 会在循环开始前调用它**一次**，用返回值（列表、字符串、映射等）来迭代；没有 `iter` 方法的实例照旧报错。`iter()` 里可以读 `this` 与字段，抛出的错误照常向外传播。
- **逗号列表**：C 风格 `for` 的 init 与 update 可以写逗号分隔的表达式列表：`for (i = 0, j = n; i < j; i += 1, j -= 1) { ... }`，从左到右求值，只保留最后一个的值。逗号**只**在这个位置合法——它不是通用运算符，`print((1, 2))` 仍然是语法错误。

```loom
for ([a, b] in [[1, 2], [3, 4]]) {
  print(a + b);
}
for ({name, tag = "?"} in [{name: "a"}, {name: "b", tag: "x"}]) {
  print(name + ":" + tag);
}
```
- **C 风格 `for`**：`for (init; cond; update) body`。`init` 可以是 `let`/`const` 声明或表达式（也可以省略）；`cond` 在每轮开始前求值（省略表示永远为真）；`update` 在每轮结束后求值（省略则不执行）。`init` 里声明的变量作用域覆盖 `cond`、`update` 和循环体。`continue` 跳到 `update`，`break` 跳出循环。注意 C 风格 `for` 的循环变量在迭代之间**共享同一个单元**（类似 JS 的 `var`）；若想让每轮闭包捕获不同的值，在循环体里再写 `let x = i;`。
- `do { ... } while (cond);` 先执行一次循环体再判断条件；循环体中的 `continue` 跳到条件判断处，`break` 直接结束循环。
- `break`/`continue` 作用于最近的一层循环；在循环内的 `try` 中跳出时会正确弹出异常处理器并执行相关的 `finally`。
- **带标签的循环与块**：`name: for (...) { ... }` 可以给循环起标签，然后用 `break name;` 从多层嵌套中直接跳出，或 `continue name;` 跳到外层循环的下一轮。标签也可以加在块上：`name: { ... break name; }` 会跳到块结束处（块不是循环，`continue` 不能以它为标签；不带标签的 `break` 也会跳过块去找循环或 `switch`）。标签只能加在循环（`while`/`do`/`for`/`for...in`）或块上，循环/块结束后标签不再可见；循环体内的 `finally` 仍会按需执行。同一函数里不能有同名标签处于嵌套关系。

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
- `return` 不带值相当于 `return nil;`。顶层 `return` 会结束整个程序。

### switch

- 判别式只求值一次，与每个 `case` 标签按 `==`（结构相等）依次比较。
- 允许贯穿（fallthrough）：匹配到某个 `case` 后会顺序执行后续 `case` 的语句，直到遇到 `break` 或 `switch` 结束。
- 多个相邻的 `case` 标签可以共享同一段语句（`case 1: case 2: ...`），也可以写成逗号分隔的列表 `case 1, 2: ...`（等价于多个标签；标签表达式按书写顺序求值，遇到第一个匹配就停止）。`default` 可以放在任意位置，没有匹配时从它开始执行。
- `break` 只跳出 `switch`（或循环）；`continue` 总是针对外层的循环，在 `switch` 里直接写 `continue` 而外层没有循环是编译错误。
- 每个 `case` 的语句有自己的块级作用域。
- `switch` 的判别式、`case` 标签可以是任意表达式（不要求是常量）。
- **`case` 守卫**：`case 值 when 条件:` —— 只有当判别式与某个 `case` 值相等**并且**守卫表达式为真时才匹配；守卫只在相等成立之后才求值（不相等时不会求值，也不会有副作用），守卫为假则继续比较下一个标签。守卫可以跟多值 `case 1, 2 when 条件:` 一起用，也可以引用外层变量；`default` 不带守卫。

## 6. 函数与闭包

```loom
fn add(a, b) { return a + b; }          // 声明
let inc = fn(x) { return x + 1; };      // 匿名函数
let compose = fn(f, g) { return fn(x) { return f(g(x)); }; };
```

- 函数是一等值，可以存进变量、列表、映射，可以作为参数与返回值。
- **命名函数表达式**：`fn 名字(参数) { ... }` 与匿名表达式相同，但额外把函数绑定到**当前作用域**的名字上（顶层就是全局，函数里就是局部），因此可以递归调用自己；表达式本身的值仍然是这个函数。`let f = fn fact(n) { ... fact(n - 1) ... };` 之后 `f` 与 `fact` 指向同一个函数（`f.name` 是 `"fact"`）；匿名表达式的 `name` 是 `"<anonymous>"`。

```loom
let f = fn fact(n) {
  if (n <= 1) return 1;
  return n * fact(n - 1);
};
print(f(5), fact(5));                          // 120 120
print((fn add(a, b) { return a + b; })(2, 3));  // 5
```
- 函数体作用域中的 `let`/`const` 与参数同级。
- **实参多于形参时多余的实参被忽略**（这让高阶函数可以把 `(元素, 下标)` 一起传给只声明了一个参数的函数）；实参少于形参是运行时错误。
- **默认参数**：形参可以写成 `name = expr`。调用时没有提供该实参就求值默认表达式（每次调用都重新求值），否则不求值。默认表达式可以引用更靠前的形参，方法里也可以引用 `this`。必需参数的数量决定了最少实参个数；必需参数写在默认参数后面时，前面的默认参数就无法省略（调用仍要求足够实参）。`f.arity` 返回形参总数（含带默认值的）。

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

- **剩余参数**：最后一个形参可以写成 `...name`，它收集调用时多出来的所有实参（一个列表；没有多余实参时是空列表）。它不计入 `arity`，可以与默认参数一起使用；方法里的 `this` 不会进入这个列表。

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

- **展开实参**：调用参数里可以写 `...expr`（列表或字符串），把元素展开成多个实参。可以和普通实参混用、也可以出现多次，位置不限；展开源只求值一次。展开调用不会走尾调用优化。

```loom
fn sum(...xs) { let t = 0; for (x in xs) t += x; return t; }
let nums = [1, 2, 3];
print(sum(...nums));                  // 6
print(sum(0, ...nums, 10));           // 16
print(max(...nums), min(...nums));    // 3 1
```

- **参数解构**：形参也可以是列表/映射模式（以及嵌套模式和默认值），例如 `fn f([a, b], {x, y = 1}) { ... }`。模式参数的默认值（`fn f([a] = [])`）作用于整个模式；参数解构在函数入口执行，后面的参数默认值可以引用前面解构出来的变量。`...rest` 仍然只能是普通名字。

```loom
fn dist([x1, y1], [x2, y2]) { return abs(x1 - x2) + abs(y1 - y2); }
fn label({name, tag = "?"}) { return name + ":" + tag; }
print(dist([0, 0], [3, 4]));       // 7
print(label({name: "Loom"}));      // Loom:?
```
- 递归：顶层 `fn` 与局部 `fn` 都支持自递归，也支持同一作用域内已声明函数的相互递归。
- 匿名递归可以写成 `let f = fn(n) { ... f(n - 1) ... };`，因为局部变量单元在初始化表达式求值前就已创建。
- 闭包指向函数的 `name` 和 `arity` 属性可读，例如 `f.arity`。

闭包语义要点：变量存放在堆上的单元里，捕获的是单元而不是值的拷贝。所以两个闭包可以共享并修改同一个计数变量；而 `for` 循环变量因为每轮新建单元，循环中生成的闭包互相独立。

**尾调用**：`return f(args)` 形式（直接的函数调用，且当前不在 `try` 块或 `finally` 块内）会被编译成尾调用，直接复用当前栈帧而不是压入新帧，因此尾递归可以跑任意深度而不触发栈溢出：

```loom
fn sum(n, acc) {
  if (n == 0) return acc;
  return sum(n - 1, acc + n);   // 尾调用：不增长调用栈
}
print(sum(100000, 0));          // 5000050000
```

- 只有 `return` 直接调用函数时才会优化；`return 1 + f(x)` 仍然会压栈。尾调用同样适用于互递归。
- 在 `try` 块里（有捕获处理器）或在 `finally` 之前不会做尾调用优化——异常需要能被外层接住，`finally` 必须执行。
- 尾调用会丢弃被替换的栈帧，因此错误调用栈里不会出现被尾调用优化掉的函数。

## 7. 列表与映射

```loom
let l = [1, "two", true, nil];   // 列表字面量，允许尾逗号
let m = {a: 1, "b c": 2, 3: "x"}; // 映射字面量：标识符键会变成字符串键
```

- 列表索引：整数，支持负数（`-1` 是最后一个）。越界或非整数报运行时错误。`l.length` 读取长度。
- 映射没有固定结构：`m.key` 读取，`m.key = v` 写入；不存在的键读到 `nil`。`m["key"]` 等价。
- 键可以是数字、字符串、布尔、`nil`、列表、映射（后两者按引用比较）。
- `has(m, k)` 检查键；`del(m, k)` 删除并返回是否存在；`keys(m)` / `values(m)` 返回列表。
- 字符串支持 `s[i]`（返回单字符字符串）、负索引与 `s.length`。
- 列表与映射是引用语义：赋值给另一个变量不会复制，`sort(list)` 返回新列表而不修改原列表。
- 映射字面量支持简写：`{x, y}` 等价于 `{x: x, y: y}`（键是标识符且后面没有 `:` 时）。简写也配合解构赋值使用：`({x, y} = point);`。
- **计算键**：映射字面量里可以用 `[表达式]: 值` 写计算键：`{[k]: 1}`、`{["a" + "b"]: 2}`、`{[n]: "num"}`。键表达式只求值一次，按书写顺序插入（后写的覆盖先写的），可以和展开、简写混用。计算键只用于映射字面量，不能用作解构赋值目标（`({[k]: x} = obj)` 会在编译期报错）。
- **字面量展开**：列表里可以写 `...expr`（列表或字符串），映射里可以写 `...expr`（映射）。`[0, ...xs, 9]` 把 `xs` 的元素依次放进新列表；`{...base, b: 3}` 先复制 `base` 的所有键，再按书写顺序覆盖——后面的项（包括后面的展开与显式键）优先。展开源每次出现只求值一次；非列表/字符串（列表展开）或非映射（映射展开）会报错。

```loom
let xs = [1, 2];
print([0, ...xs, 3]);              // [0, 1, 2, 3]
print([..."ab"]);                  // ["a", "b"]
let base = {a: 1, b: 2};
print({...base, b: 3, c: 4});      // {"a": 1, "b": 3, "c": 4}
```

## 8. 异常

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

- `throw expr;` 抛出任意值。未捕获时错误消息为 `uncaught exception: <值的字符串形式>`。
- `catch` 变量绑定：显式 `throw` 得到抛出的**值**；运行时错误（除零、未定义变量、越界等）得到错误的**消息字符串**。绑定位置也可以写解构模式（与解构声明同样的规则，支持嵌套、默认值与剩余）：`catch ({code, message})`、`catch ([a, b])`、`catch ({items: [first]})`；模式里的名字只在 `catch` 块内可见。抛出的值不匹配时缺失的键得到 `nil`（可用默认值补上）。
- `catch` 可以省略变量：`try { ... } catch { ... }`（不需要错误值或只关心是否出错时很有用）；此时错误值仍然被捕获但丢弃。`catch` 与 `finally` 至少出现一个；也可以只写 `try ... finally`。
- `finally` 在正常完成、异常向外传播、`return`、`break`、`continue` 时都会执行。嵌套的 `finally` 由内向外执行。
- 在 `finally` 里执行 `return` / `break` / `continue` / `throw` 会覆盖正在进行中的控制流（与 JavaScript 相同）。
- 异常路径上，`finally` 完成后会重新抛出原来的错误，保留原来的错误类型与调用栈（运行时错误仍是运行时错误，`throw` 的值仍是那个值）。`finally` 自己抛出的新错误会取代旧错误。
- 处理器可以嵌套，可以跨函数调用。
- `break` / `continue` 穿过 `try` 时会先弹出对应的处理器、执行相关的 `finally`；`return` 会在返回前执行 `finally`。`catch` 变量只在 `catch` 块内可见。
- 没有 `catch` 时，`finally` 跑完错误会继续向外传播。

### defer

`defer expr;` 在函数体里注册一个“退出时执行”的表达式，`defer { 语句; ... }` 则注册一段**语句块**：函数返回（正常返回或提前 `return`）以及异常向外传播时，已注册的表达式/块按**后进先出**顺序执行。实现上函数体被包进一个合成的 `try/finally`，`defer` 把表达式（或块）包成闭包存进隐藏列表，`finally` 里倒序调用。

- 只能写在函数里（顶层写 `defer` 是编译错误）；`defer` 属于**最近的外层函数**，嵌套函数里的 `defer` 归那个函数。
- 表达式**不是**在 `defer` 处求值，而是在退出时求值；闭包捕获的是变量单元，所以看到的是退出时的值（要固定值请先用 `let` 保存快照）。
- 循环里每次执行到 `defer` 就注册一个（`for..in` 每轮新单元，因此闭包看到各自的值）。
- 与 `finally` 的顺序：内层 `try/finally` 的 `finally` 先执行，然后才是外层函数的 `defer`（`defer` 自己按后进先出）。
- 如果某个延迟表达式抛出错误，剩下的延迟表达式不会执行，错误向外传播。

```loom
fn readConfig() {
  defer print("cleanup");       // 最后执行
  let handle = openHandle();
  defer closeHandle(handle);    // 先执行
  if (!valid(handle)) return nil;
  return parse(handle);
}
```

## 9. 类与实例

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

- `class Name { 方法... }` 声明一个类。类必须用 `Name(args...)` 调用（没有 `new` 关键字）；调用的结果是新实例。
- `init` 是构造器：创建实例后自动以 `this` + 参数调用。它没有声明也可以。构造器的返回值被忽略。
- 方法体里的 `this` 是隐藏的第一个参数（一个普通局部变量）。它可以在方法内嵌套的闭包里被捕获并使用。
- **字段**是实例自己的：`this.x = ...` 会在该实例上新建/覆盖字段。不同实例的字段互不影响。
- **方法**存在类上：读取 `p.length` 时如果实例上没有同名字段，会得到一个绑定到 `p` 的方法值；它可以被存进变量、作为参数传递，`this` 仍然是 `p`。
- 字段会遮蔽同名方法（`p.length = 5` 之后 `p.length` 是 5）。查找顺序：字段 → 类方法。
- 实例支持 `len`、`keys`、`values`、`has`、`del` 以及 `obj["key"]` 下标访问，行为与映射一致；`for ... in 实例` 迭代字段名。
- `type(SomeClass)` 是 `"class"`，`type(instance)` 是 `"instance"`。`print` 实例显示为 `<instance Point>`。
- 类是一等值：可以赋给变量、存进列表、作为参数传递。
- 类可以在顶层或局部作用域声明；局部类可以被它的方法闭包捕获。

### 继承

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

- `class B extends A { ... }` 建立单继承关系。父类表达式在类定义时求值一次，必须是类（或 `nil`——但通常不会显式写）。
- 方法查找沿继承链进行：实例自己的字段 → 自己的类方法 → 父类方法 → 更上层。子类方法会遮蔽同名父类方法。
- **结构器**：子类没有 `init` 时，创建实例会调用继承来的 `init`。子类定义了自己的 `init` 时，需要显式调用 `super(...)` 才会执行父类构造器（否则父类字段不会被初始化）。
- `super(...)` 调用父类的 `init`，自动传入当前 `this`；父类没有 `init` 时这是空操作。
- `super.method(args)` 在父类链上查找 `method` 并用当前 `this` 调用。它只支持方法调用形式；`super` 不能脱离类方法使用（在类方法之外会报未定义变量）。在 `static` 方法/访问器/静态字段初始化器里没有 `this`：`super.method(args)` 查找父类链上的**静态方法**并且不传接收者（找不到时报 `class X has no static method 'm'`）；在静态方法里写 `super(...)` 是编译错误。
- **`super.name` 读取**：不带调用的属性读取也支持 —— 在实例方法里先在父类链上找 getter（用当前 `this` 调用），否则找方法并返回绑定方法（所以 `let f = super.greet; f()` 可用），都没有时报 `class X has no property 'name'`；在 `static` 上下文里依次查静态 getter（无参数调用）、静态字段、静态方法，都没有时报 `class X has no static property 'name'`。实例字段不在父类链上（字段属于实例），所以 `super.field` 不会读到字段。
- **`super.name = v` 写入**：在实例方法里先找父类链上的 setter（用当前 `this` 调用），没有 setter 时在实例上创建/赋值同名字段（`super.x` 赋值不经过子类的 setter）；父类只有 getter 时报 `cannot set property 'name' on instance (it has a getter but no setter)`。复合赋值 `super.name += v` 先经父类 getter 读取再写回；赋值表达式的结果是赋入的值。`super.name++` / `++super.name` 以及短路赋值 `super.name ??= v` / `||= v` / `&&= v` 同样先经父类 getter 读取、再用 `super` 写入语义写回（真值规则与普通变量一致：只有 `nil` 与 `false` 为假）。`static` 上下文里的 `super.name = v` 仍是对父类静态字段的赋值。
- 类的 `.name` 属性来自类本身；类值上的方法访问（例如 `A.area`）返回未绑定的方法闭包，通常只用于 `super` 调用。
- 没有多继承、接口、抽象类或 `instanceof` 运算符；`type(instance)` 对子类实例仍然是 `"instance"`。

### 静态方法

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

- 方法前加 `static` 就变成静态方法：它存放在类上而不是实例上，用 `类名.方法(...)` 调用。
- 静态方法没有 `this`（在静态方法里写 `this` 会得到未定义变量错误），但可以正常捕获定义处作用域里的局部变量，也可以调用其他静态方法。
- 静态方法会沿继承链查找（`B extends A` 时 `B.s()` 能找到 `A` 的静态方法 `s`）；子类的同名静态方法会遮蔽父类的。
- 实例上不能访问静态方法（`A().s()` 会报没有这个属性）。静态方法和实例方法可以同名，互不影响。
- 构造器 `init` 始终是实例方法；静态方法里可以调用 `A(...)` 创建实例。

### 字段初始化

类体里可以写 `名字 = 表达式;` 声明实例字段的初始值：创建实例时，先按**父类到子类**的顺序执行所有字段初始化（同名时子类覆盖父类），再执行 `init`。每个实例都会重新求值，所以 `list = []` 之类的表达式会得到独立的新值。初始化表达式里可以读 `this`（前面已初始化的字段、方法、getter 都可用），也可以引用外层作用域。访问器不能带初始化器。静态字段见下一节。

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

### 静态字段

`static 名字 = 表达式;` 在类上声明一个共享的静态字段：它在**类创建时**求值一次（按书写顺序），之后通过 `类名.名字` 读取/写入；所有实例共享同一个值（`static items = []` 是同一份列表）。静态字段没有 `this`（与静态方法一致），可以引用外层作用域；不能引用类名自身（类还没创建完）。静态字段沿继承链查找，赋值到子类会创建子类自己的字段（父类的保持不变）；同名的静态 getter 会被静态字段遮蔽。`in` 也能看到静态字段。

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

### 类表达式

类也可以写成表达式：`class { ... }`、`class 名字 { ... }`、`class extends 父类 { ... }`。它返回一个类值，可以赋给变量、作为参数传递、放进列表，或从函数里返回。表达式里的名字只用作类的显示名（`C.name`），不会在作用域里绑定（要引用它就把类赋给变量）；匿名类的 `name` 是 `"anonymous"`。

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

### 访问器（getter / setter）

- 类体里可以写 `get 名字() { ... }` 和 `set 名字(值) { ... }`。读取 `obj.名字` 时调用 getter（`this` 绑定到该实例），写入 `obj.名字 = v` 时调用 setter。
- 前面加 `static` 就是静态访问器：`static get`/`static set` 放在类上，通过 `类名.名字` 读写；静态访问器没有 `this`（和静态方法一样，可以捕获定义处的局部变量）；写入 `类名.名字 = v` 时调用静态 setter，没有静态 setter 的类属性写入仍然报错。
- getter 必须没有参数，setter 必须恰好一个参数；实例与静态访问器都沿继承链查找，子类同名访问器遮蔽父类的。
- 每次读取都会重新计算，不缓存。
- 只有 getter 没有 setter 时写入会报错（实例上是 `... has a getter but no setter`）；有 setter 时赋值表达式的值仍然是右侧的值（setter 的返回值被忽略）。
- `in` 也能看到访问器（`"x" in obj`、`"v" in ClassName` 为真），但 `keys(obj)`/`len(obj)` 仍然只统计字段。
- 访问器的方法体里可以使用方法、`this`（实例访问器）和闭包捕获的 `this`。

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

### 自定义字符串表示（`str` 方法）

类里定义一个 `str()` 方法（无参数，返回字符串）后，该类的实例在 `str(x)`、`print(x)`、`error(x)`、字符串拼接与字符串插值中都会使用它（沿继承链查找；返回非字符串时报 `str method of <类名> must return a string`）。实例的方法体里可以用 `this`、字段和其他方法。注意：**容器内部**（`[实例]`、`{k: 实例}`）的显示仍使用默认的 `<instance 类名>` 表示，不会调用 `str`。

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

## 10. 模块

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

也支持命名导入和导出列表：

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

- 语法：`import "路径" as 名字;`、`import "路径";`（副作用导入：只求值模块、不绑定名字）、`import * as 名字 from "路径";`（命名空间导入）、`import { 名字, ... } from "路径";`、`import { 名字 as 别名 } from "路径";`（命名导入别名）、`import 名字 from "路径";`（默认导入）、`import 名字, { 名字, ... } from "路径";`（默认 + 命名一起导入）；`export let/const/fn/class ...`、`export { 名字, ... };`、`export { 名字 as 别名 };`、`export default 表达式;`、`export * as 名字 from "路径";`（重导出命名空间）。
- 路径相对于**当前文件**；命令行里可以省略 `.loom` 扩展名。导入绑定就是一个普通的映射（map），因此 `math.add(...)` 就是映射属性访问。`import "路径" as 名字` 与 `import * as 名字 from "路径"` 绑定的是导出映射的**副本**（修改它不会影响模块本身或其他导入者）；默认导出在副本的 `"default"` 键下，可以用 `名字.default` 读取。
- 模块在**自己的局部作用域**里执行：模块顶层的 `let`/`fn`/`class` 是模块的局部变量，不会污染导入者，也不会与其他模块冲突。模块可以继续导入其他模块。
- `export` 只能出现在模块顶层。声明式导出只能导出 `let`/`const`/`fn`/`class` 声明；`export { 名字, ... }` 可以导出之前已经声明的模块顶层局部变量，导出不存在的名字或重复导出会在编译期报错。`import { 名字 } from ...` 中如果模块没有导出这个名字，绑定为 `nil`。
- 重导出：`export { a, b } from "路径";` 把另一个模块的指定导出重新导出；`export * from "路径";` 重新导出另一个模块的全部导出。同一模块里显式导出（声明导出、列表导出、`export { ... } from`）优先于 `export *` 带来的同名项；多个 `export *` 之间先出现的优先。
- 别名：命名导入和列表导出都支持 `as`：`import { square as sq } from "路径";` 只把 `square` 绑定成本地名字 `sq`；`export { hidden as plusOne };` 把模块内的 `hidden` 以 `plusOne` 导出；`export { a as b } from "路径";` 重导出时改名。别名只影响绑定的名字/导出的键，不影响值。
- 默认导出：`export default 表达式;` 把值放在导出映射的 `"default"` 键下；`import 名字 from "路径";` 取出它。默认导出可以写任意表达式（`export default fn(x) { ... };`、`export default Point;`），也可以直接写**带名字的声明**：`export default fn fact(n) { ... }` 或 `export default class Box { ... }`——此时名字同时绑定在模块内部（所以递归函数可以调用自己），并以 `"default"` 导出。也可以用别名形式导出默认值：`export { hello as default };`，并用 `import { default as greet } from "路径";` 取它（`import { default }` 必须带别名，否则编译期报错）。每个模块最多一个默认导出（重复会在编译期报错）。`export { default } from "路径"` 暂不支持。

```loom
// shapes.loom
export default fn(x) { return x * x; };

// main.loom
import square from "./shapes.loom";
print(square(5));              // 25
```
- 导出的是**模块执行结束时**的值快照（放进返回的映射里）。导出的函数是闭包，仍然共享并可以修改模块内部的局部变量：例如 `math.counter` 是快照 `0`，而 `math.bump()` 每次都返回递增后的值。
- 同一个 VM 内每个模块**只执行一次**（按解析后的文件路径缓存）。循环导入（A → B → A）会报错 `circular import`。
- 模块里的运行时错误会带上模块函数的调用栈；找不到文件时报告 `cannot resolve module`。
- 只有宿主提供模块加载器时 `import` 才可用：命令行与 `run()` 支持；浏览器演练场没有加载器，会报 `import is not available in this host`。
- 在 REPL 中导入时，相对路径基于当前工作目录。
- 直接运行一个模块文件也可以：`loom run examples/stats-lib.loom` 会把带顶层 `export` 的文件当作模块编译执行，导出被忽略（`loom check` 同理）；没有 `export` 的文件仍按脚本编译。

## 11. 标准库

所有内置函数都是全局变量。除特别说明外，参数类型不对会抛出运行时错误。实参不足同样报错；**多余的实参被忽略**（与用户函数一致），所以可以把 `str`、`upper` 这类单参数内置函数直接传给 `map`（`map([1, 2], str)` 会以 `(值, 下标)` 调用它，下标被忽略）。

### 核心

| 名称 | 说明 |
| --- | --- |
| `print(...)` | 把参数转成字符串，用空格分隔后输出并换行，返回 `nil` |
| `len(x)` | 列表／字符串长度或映射大小 |
| `str(x)` | 转成字符串（列表、映射会得到带引号的元素表示；实例若有 `str` 方法则调用它） |
| `format(template, ...args)` | `{}` 按顺序插入参数、`{0}`/`{1}` 按索引插入，`{{`/`}}` 输出字面花括号；值按 `str()` 规则转换。可选格式说明写在冒号后：`{:>6}` 右对齐、`{:<6}` 左对齐、`{:^6}` 居中、`{:6}` 默认右对齐、`{:04}` 用 0 填充（数字）；还可以加**小数精度** `{:.2}`（用 `toFixed`，要求值是数字）与**类型** `x`/`X`（十六进制）、`b`（二进制）、`o`（八进制）、`f`（定点，默认 6 位小数，如 `{:f}`、`{:.2f}`）、`e`（指数，默认 6 位小数，如 `1.234568e+4`）、`g`（有效数字，默认 6 位并去掉小数尾零，如 `12345.7`）、`d`（十进制整数，要求值是整数）；说明最前面可以加**符号标志** `+` 或空格（数字）：`{:+d}` → `+5`、`{: d}` → ` 7`，补零时符号在前（`{:+06d}` → `+00042`，`{:06}` 对 `-42` → `-00042`），并与宽度/对齐/0 填充组合：`{:8.2}`、`{:<8.2}`、`{:08.2}`、`{:04x}`、`{:^8.2}`。宽度不足时不截断；也可以与索引组合：`{0:>6}`。非法说明报 `format: bad format spec`，精度用在非数字上报 `format: precision requires a number`，`x`/`b`/`o` 用在非整数上报 `format: type 'x' requires an integer` |
| `num(x)` | 数字直接返回；布尔转 0/1；字符串按 JS 数字语法解析，失败报错 |
| `parseInt(text, radix = 10)` | 严格按进制（2..36）解析整数：允许首尾空白、`+`/`-` 号，进制外的字符或空串报错；与进制匹配的前缀也可以（`0x` 对 16、`0b` 对 2、`0o` 对 8，十进制仍然严格）；`parseInt("ff", 16)` → 255、`parseInt("0b101", 2)` → 5 |
| `type(x)` | 类型名字符串 |
| `eval(source)` | 在**当前 VM** 里编译并运行一段源码（共享全局变量），返回最后一个表达式的值；`eval("let y = 5;")` 会给调用者定义 `y`。语法/运行时错误可被 `try/catch` 捕获（语法错误信息以 `eval: ` 开头）；需要宿主提供编译器（命令行、`run()` 与演练场都提供，裸 `new VM()` 没有） |
| `instanceOf(value, Class)` | 值是否为该类（或子类）的实例（沿继承链查找）；第二个参数不是类时报错 |
| `assert(cond, msg?)` | 条件为真时返回 `nil`，否则报错 |
| `error(msg)` | 抛出运行时错误 |
| `stackTrace()` | 当前调用栈（最内层在前）的字符串列表，每项形如 `at name (line N)`，与运行时错误下面打印的帧一致；每次调用返回新列表 |
| `exit(code?)` | 立即结束程序（默认退出码 0）；CLI 用它作为进程退出码。它不能被 `try/catch` 捕获，也不会执行 `finally`/`defer`；在没有进程的宿主（如浏览器演练场）里表现为 `exit(N)` 错误 |
| `clock()` | 自 VM 创建起的秒数（浮点） |
| `argv()` | 命令行传给程序的额外参数：`loom run file.loom a b` → `["a", "b"]`（`loom file.loom a b` 同）；每次返回**副本**，没有参数或其他宿主返回 `[]` |
| `env(name, fallback = nil)` | 读宿主的环境变量；变量不存在（或为空）时返回 `fallback`（默认 `nil`）；宿主没提供环境时（演练场、裸 `new VM()`）报 `environment variables are not available in this host` |

### JSON

| 名称 | 说明 |
| --- | --- |
| `parseJson(text)` | 解析 JSON 字符串：对象→映射、数组→列表、`null`→`nil`；无效 JSON 抛错（`invalid JSON: ...`） |
| `toJson(value, indent?)` | 序列化为 JSON 字符串；`nil`→`null`，列表→数组，映射→对象（非字符串键用 `str()` 转成键名）；**实例**按字段序列化为对象（类里定义了 `toJson()` 方法时改用它的返回值）；`indent` 可为数字（最多 10 个空格）或字符串；循环引用、函数、非有限数字会抛错 |

```loom
let config = parseJson("{\"name\": \"loom\", \"tags\": [\"small\", \"fast\"]}");
print(config.name, len(config.tags));
print(toJson({ok: true, items: [1, 2]}, 2));
```

### 集合与高阶函数

| 名称 | 说明 |
| --- | --- |
| `push(list, ...values)` | 原地追加，返回该列表 |
| `insert(list, index, value)` | 原地插入（负索引从末尾算，越界夹到末尾），返回该列表 |
| `removeAt(list, index)` | 删除并返回指定下标的元素（负索引从末尾算；越界报错） |
| `pop(list)` | 删除并返回最后一个元素 |
| `keys(map)` / `values(map)` | 键／值列表 |
| `has(container, key)` | 映射、列表、字符串成员测试 |
| `del(map, key)` | 删除键，返回布尔 |
| `range(n)` / `range(a, b)` / `range(a, b, step)` | 数字列表，结束值不含；`step` 不能为 0 |
| `slice(x, start, end?)` | 列表或字符串切片，支持负索引 |
| `sort(list, cmp?)` | 返回新列表。默认比较数字或字符串；`cmp(a, b)` 返回负数/0/正数 |
| `map(list, fn)` | 对每个元素调用 `fn(元素, 下标)`，返回新列表 |
| `filter(list, fn)` | 保留 `fn(元素, 下标)` 为真的元素 |
| `reduce(list, fn, init?)` | `fn(累加值, 元素, 下标)`，缺少 `init` 时使用第一个元素 |
| `find(list, fn)` / `findIndex(list, fn)` / `any(list, fn)` / `all(list, fn)` | 查找第一个匹配项（值或下标）／任一／全部 |
| `findLast(list, fn)` / `findLastIndex(list, fn)` | 从后往前查找（没有匹配时返回 `nil` / `-1`） |
| `flatMap(list, fn)` | 对每个元素调用 `fn(元素, 下标)`，把返回的列表摊平一层（非列表结果原样保留） |
| `partition(list, fn)` | 按 `fn(元素, 下标)` 分成 `[通过, 未通过]` 两个列表 |
| `unique(list)` / `unique(list, keyFn)` | 去重，保留首次出现的顺序；列表/映射按**深相等**比较（与 `==` 一致），实例/函数按引用比较。给了 `keyFn(元素, 下标)` 时按它的返回值去重（每组保留第一个元素；键同样按深相等比较） |
| `count(list, value)` | 统计与 `value` 深度相等的元素个数；第一个参数是字符串时改为统计子串出现次数（不重叠，`count("banana", "an")` → 2；模式不能为空） |
| `minBy(list, fn)` / `maxBy(list, fn)` | 按 `fn(元素, 下标)` 的键取最小/最大元素（空列表返回 `nil`） |
| `sortBy(list, fn)` | 按 `fn(元素, 下标)` 计算出的键排序，返回新列表（稳定）。键可以是数字、字符串，或由它们组成的**列表**（逐项比较，长度短的在前；`fn(x) { return [x.last, x.first]; }` 就是多关键字排序）；键类型混用会报错 |
| `groupBy(list, fn)` | 按键分组，返回 `键 -> 列表` 的映射。原始值键按值分组，**列表/映射键按深相等分组**（与 `unique` 一致，结果映射里保留每组第一个键实例）；实例/函数键按引用 |
| `chunk(list, size)` | 把列表切成大小固定的小列表 |
| `zip(list, list, ...)` | 把多个列表按最短长度配对成 `[元素...]` 列表 |
| `windows(list, n)` | 长度为 `n` 的连续子列表（滑动窗口）；`n` 必须是正整数，`n` 大于列表长度时返回空列表 |
| `unzip(rows)` | 把「行的列表」转置成「列的列表」（列数取最短行，与 `zip` 一致）；`unzip(zip(a, b))` 得到 `[a, b]` |
| `take(x, n)` / `drop(x, n)` | 取前 n 个／去掉前 n 个（列表或字符串；n 会被夹在范围内） |
| `takeWhile(x, fn)` / `dropWhile(x, fn)` | 在 `fn(元素, 下标)` 第一次为假处切开：`takeWhile` 取前缀，`dropWhile` 丢掉前缀（列表或字符串；字符串按字符判断） |
| `at(x, i)` | 列表/字符串的第 i 个元素；**负下标从末尾数**（`at(xs, -1)` 是最后一个），越界返回 `nil` |
| `first(x)` / `last(x)` | 列表/字符串的第一个／最后一个元素；空值返回 `nil` |
| `merge(map, map, ...)` | 合并多个映射为新映射（后者覆盖前者） |
| `sum(list)` | 数字列表求和（空列表为 0） |
| `avg(list)` | 数字列表平均值（空列表报错） |
| `sumBy(list, fn)` | 对每个元素调用 `fn(元素, 下标)` 并求和（回调必须返回数字） |
| `mapValues(map, fn)` | 对每个值调用 `fn(值, 键)`，返回新映射（键不变） |
| `mapKeys(map, fn)` | 对每个键调用 `fn(键, 值)`，返回新映射（值不变） |
| `flatten(list, depth?)` | 展平嵌套列表，默认展开一层 |
| `entries(map)` / `fromEntries(pairs)` | 映射 ↔ `[键, 值]` 列表 |
| `reverse(list\|string)` | 返回反转后的新列表／字符串 |
| `join(list, sep?)` | 用 `str()` 转换每个元素并拼接 |
| `split(str, sep, limit?)` | 按分隔符拆分；空分隔符按字符拆分；`limit` 限制最多返回多少段（非负整数，0 得到空列表） |
| `upper` `lower` `trim` `trimStart` `trimEnd` `chars` | 字符串处理；`chars` 返回字符列表 |
| `padStart(str, len, pad?)` / `padEnd(str, len, pad?)` | 用 `pad`（默认空格）补到指定长度；pad 不能为空 |
| `ord(s)` / `chr(n)` | 码点与字符互转 |
| `starts` `ends` `contains` | 前缀／后缀／子串测试；`contains` 也支持列表（深相等查找元素）与映射（按键查找）；`starts`/`ends` 对列表按**前缀/后缀列表**比较（深相等，`starts([1, 2, 3], [1, 2])` → true） |
| `replace(str, old, new)` | 替换所有匹配；`old` 不能为空 |
| `replaceFirst(str, old, new)` | 只替换第一次出现的匹配（没有匹配时原样返回） |
| `lines(str)` | 按换行拆分（`\r\n` 与 `\n`），返回行列表；末尾换行会产生一个空行 |
| `repeat(x, n)` | 重复 `n` 次（`n` 是非负整数，结果过大时报错）。字符串重复字符，**列表**重复元素并返回新列表 |
| `indexOf(x, value, start?)` / `lastIndexOf(x, value)` | 子串位置，找不到返回 `-1`；`x` 是**列表**时按深相等查找元素（`start` 为起始下标，负数从末尾数） |

### 数学

`abs` `floor` `ceil` `round` `sqrt` `pow` `sin` `cos` `tan` `atan2` `asin` `acos` `atan` `log` `exp` `log2` `log10` `hypot(...)` `random` `seedRandom(n)` `sign` `trunc`，
`clamp(x, low, high)`（`low <= high`），`toFixed(x, digits)`（返回定点小数字符串），
以及变参的 `min` / `max`（也接受单个列表参数）。全局常量 `PI`。

`random()` 默认用宿主的随机源（`Math.random`）；调用 `seedRandom(n)`（整数种子）之后，`random()` 改用确定性的 Park–Miller 生成器（`state = state * 48271 % 2147483647`），同一 VM 里同一种子给出同一序列，返回 `[0, 1)` 的浮点数；`seedRandom` 返回 `nil`，`n` 取模到 `1..2147483646`（0 归一化为 1）。

### 宿主 I/O

仅当宿主（CLI）提供时存在：

| 名称 | 说明 |
| --- | --- |
| `readFile(path)` | 读取 UTF-8 文本文件 |
| `writeFile(path, text)` | 写入文本文件（覆盖） |
| `appendFile(path, text)` | 追加到文本文件（文件不存在则创建） |
| `exists(path)` | 路径是否存在（文件或目录）；需要宿主提供文件系统 |
| `listDir(path)` | 目录下的名字列表（按字典序排序） |
| `makeDir(path)` | 创建目录（递归，已存在也不报错）；返回 `nil` |
| `input()` | 读取标准输入的一行（不含行尾换行；EOF 时返回 `nil`）。CLI 的 `run`/`eval`/`test` 提供它；没有标准输入的宿主（浏览器演练场、REPL）报 `input is not available in this host` |

CLI 中相对路径相对于**当前工作目录**。浏览器演练场不提供这两个函数。

## 12. 错误

两类语言错误：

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

- 语法错误带行列（REPL 中只显示行），命令行会在下面打印出错的那一行并用 `^` 指出列。
- 运行时错误带调用栈，最内层在最前面；命令行还会打印最内层帧所在源文件的那一行（跨模块时只打印本文件的帧，避免指错行）。
- `throw` 的未捕获值会变成 `Runtime error: uncaught exception: ...`，并带上抛出位置的调用栈。

## 13. 语法汇总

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

（语法中的语句分号在输入末尾可省略；这里省略了这条便利规则。）

## 14. 与常见语言的差异

- 字符串拼接用 `+`，不是 `..`；双引号支持 `${expr}` 插值，单引号是纯字符串。
- 只有 `false` 与 `nil` 为假。
- 类只支持单继承：没有接口、多重继承、抽象类；也没有 `instanceof` 运算符（用 `instanceOf(value, Class)` 内置函数沿继承链判断）；构造器返回值被忽略。
- 没有 `new` 关键字：类直接用 `Name(...)` 调用创建实例。
- 脚本的顶层声明都是全局变量；模块通过 `import`/`export` 隔离，但没有包管理器、版本解析或搜索路径配置。
- 没有垃圾回收（值由 JavaScript 运行时管理，Loom 的单元就是普通对象）。
- 列表和字符串的索引越界是错误而不是返回 `nil`。

## 15. 示例程序

| 文件 | 内容 |
| --- | --- |
| `examples/fizzbuzz.loom` | 循环、条件、字符串拼接 |
| `examples/fib.loom` | 递归、闭包记忆化、大整数浮点精度 |
| `examples/closures.loom` | 闭包、组合、记忆化、对象模拟 |
| `examples/quicksort.loom` | 函数式快排、归并、大列表排序校验 |
| `examples/life.loom` | 康威生命游戏（ASCII） |
| `examples/mandelbrot.loom` | Mandelbrot 分形（ASCII） |
| `examples/wordcount.loom` | 字符处理、映射计数、自定义排序 |
| `examples/json.loom` | 完整的 JSON 递归下降解析器 |
| `examples/primechart.loom` | 计算质数分布并生成 SVG 图表 |
| `examples/raytrace.loom` | 光线追踪器，输出 PPM 图像 |
| `examples/markdown.loom` | Markdown → HTML 渲染器（标题、列表、代码块、行内样式、转义） |
| `examples/brainfuck.loom` | Brainfuck 解释器（支持输入字符与步数上限） |
| `examples/lisp.loom` | 迷你 Lisp 解释器（quote/if/define/lambda/begin + 内置函数） |
| `examples/regex.loom` | 正则表达式引擎（回溯匹配、字符类、分组、量词、锚点） |
| `examples/vm.loom` | 迷你栈式虚拟机：汇编器 + `VM` 类，跑阶乘、素数、斐波那契 |
| `examples/nbody.loom` | N 体模拟（太阳 + 两颗行星，辛欧拉积分），输出 SVG 轨迹到 `artifacts/nbody.svg` |
| `examples/queens.loom` | N 皇后回溯求解（n=6 与 n=8，打印 8 皇后的第一个解棋盘） |
| `examples/dijkstra.loom` | 加权图上的 Dijkstra 最短路径（映射 + 列表 + 优先选择） |
| `examples/sudoku.loom` | 9×9 数独求解（回溯 + 行列宫检查） |
| `examples/sortviz.loom` | 插入排序可视化：记录 4 个快照并写出 `artifacts/sort.svg` |
| `examples/calc.loom` | 四则运算计算器：分词器 + 递归下降解析/求值（支持括号、一元负号、小数） |
| `examples/hash.loom` | djb2 字符串哈希：`chars`/`ord`、十六进制格式化、哈希桶分组 |
| `examples/bank.loom` | 银行账本：实例字段、静态计数、自定义 `str()`、`defer`、`instanceOf` |
| `examples/base64.loom` | Base64 编解码：`ord`/`chr`、除法取位、填充与往返校验（结果与 Node `Buffer` 一致） |
| `examples/fractal.loom` | 递归二叉树 SVG：`cos`/`sin`、`round`、`format` 与 `writeFile`（127 条树枝） |
| `examples/maze.loom` | 迷宫生成（递归回溯 + 确定性 LCG）与 BFS 最短路径，打印 ASCII 迷宫 |
| `examples/astar.loom` | A*（曼哈顿启发式）与 Dijkstra 在同一网格上的对比，打印路径与访问节点数 |
| `examples/todo.loom` | 用 JSON 文件持久化的待办清单：`toJson`/`parseJson`、`writeFile`/`readFile` 往返 |
| `examples/idioms.loom` | 语言惯用法速查：解构与展开、闭包、`switch` 守卫、带标签块、`defer`、`try/catch`、高阶函数、类/`iter()`、可选链、JSON、进制字面量 |
| `examples/turing.loom` | 图灵机解释器：转移表用嵌套映射表示，驱动二进制加一与一元加一两个机器 |
| `examples/diff.loom` | 行级 diff：LCS 表 + 回溯，输出 `-`/`+`/` ` 前缀的差异 |
| `examples/huffman.loom` | 霍夫曼编码：频次表 → 前缀树 → 编码表 → 编码与解码往返 |
| `examples/csv.loom` | CSV 解析（引号字段、`""` 转义）并对齐输出报表 |
| `examples/perceptron.loom` | 感知机学习 AND：训练、权重打印与 4 个样本的分类结果 |
| `examples/markov.loom` | 二元马尔可夫链：学习词转移并用 `seedRandom` 生成可复现的句子 |
| `examples/heap.loom` | 二叉最小堆：push/pop、堆排序与优先队列任务调度 |
| `examples/matrix.loom` | 矩阵运算：乘法、转置、单位阵、余子式与递归行列式 |
| `examples/trie.loom` | 前缀树类：插入/去重、`contains`、`startsWith` 与按字典序输出 |
| `examples/utf8.loom` | 手写 UTF-8 编解码（位运算、`ord`/`chr`、十六进制转储） |
| `examples/crc32.loom` | CRC-32 查表实现（`>>>` 无符号右移、标准测试向量） |
| `examples/shapes.loom` | 类与继承（`super` 方法、`str()`、`**`、展开调用、`try/finally`） |
| `examples/bignum.loom` | 任意精度整数（十进制数字列表、`add`/`mulSmall`、`2^100`/`50!`/`fib(100)`） |
| `examples/sha256.loom` | 手写 SHA-256（填充、消息调度、64 轮压缩；`>>>`/`~`/`&`/`^`） |
| `examples/stats.loom` | 使用模块：导入 `stats-lib.loom` 的统计函数 |
| `examples/stats-lib.loom` | 统计模块（`export`，无副作用）：`mean`/`median`/`stddev` |
| `examples/unionfind.loom` | 并查集（路径压缩、按秩合并、连通分量计数） |
| `examples/bst.loom` | 二叉搜索树（插入去重、`contains`、中序遍历、`min`/`max`、高度） |
| `examples/lzw.loom` | LZW 压缩/解压（字符串字典、`chr`/`chars`、往返校验） |
| `examples/date.loom` | 公历日期算术（days-from-civil、civil-from-days、闰年、星期） |
| `examples/kmp.loom` | KMP 字符串匹配（前缀函数、KMP 搜索、朴素搜索对照） |
| `examples/avl.loom` | AVL 自平衡二叉搜索树（旋转、高度、平衡校验） |
| `examples/accessors.loom` | 访问器与 `super` 访问器、`finally` 里重新抛出、全局复合赋值 |
| `examples/stats-all.loom` | 模块重导出（`export * from`）与再导出的辅助函数 |
