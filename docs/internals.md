# Loom 实现笔记

**简体中文** | [English](internals.en.md)

本文档描述 Loom 的内部结构：源码如何一步步变成字节码，字节码如何在虚拟机上执行，以及闭包与异常这两处最容易出错的地方是怎么设计的。

## 1. 文件地图

```
src/
  opcodes.js   操作码常量与名字表
  token.js     词法单元类型与关键字表
  lexer.js     词法分析器（LoomSyntaxError 也定义在这里）
  parser.js    递归下降 + Pratt 表达式解析器 -> AST
  compiler.js  AST -> Chunk（字节码、常量池、upvalue 描述）
  optimizer.js 字节码窥孔优化（常量折叠、死指令删除、增量融合、跳转清理）
  values.js    运行时值：Closure、NativeFn、truthy、相等、字符串化
  builtins.js  标准库（每个内置函数都是 NativeFn）
  vm.js        栈式虚拟机、调用帧、异常展开
  disasm.js    反汇编器（用于调试与文档）
  index.js     对外 API：compileSource / run / runCapture
```

依赖方向是单向的：`values ← builtins ← vm`，`opcodes/lexer ← compiler ← index`。没有循环导入。

## 2. 编译流水线

```
源码 ──lex──▶ Token 流 ──parse──▶ AST ──compileToChunk──▶ Chunk ──VM.interpret──▶ 值
```

### 2.1 词法分析

`lex()` 把源码规范化为 `\n` 换行，逐字符扫描：空白跳过，`//` 与 `/* */` 注释丢弃，数字用一个正则匹配（`(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`），字符串支持 7 种转义，标识符按 `[A-Za-z_][A-Za-z0-9_]*` 读取并查关键字表，运算符表按"最长优先"排列（`==` 先于 `=`）。

每个 token 带 `line` 与 `col`，语法错误使用它们。数字直接转成 JS `number`。

字符串插值的处理：双引号字符串由词法分析器拆成"字面量片段"与"表达式 token 流"两类片段，组成一个 `TEMPLATE` token。扫描 `${...}` 时用一个只数大括号、同时跳过字符串与注释的辅助函数找到匹配的 `}`（字符串里又允许更深一层的模板，靠递归跳过实现），再把中间的文本交给 `lex()` 递归分词；子 token 的行号会加上表达式起始行的偏移，这样运行时错误与语法错误仍然指向正确的位置。表达式片段由解析器用一个新的子解析器解析，编译器把整个模板编译成 `"" + 片段1 + 片段2 …`，复用 `ADD` 的字符串化规则。

### 2.2 解析器

语句是直接的递归下降；表达式使用 Pratt 解析器。优先级表：

```
= (1, 右结合) < or (2) < and (3) < 相等 (4) < 比较 (5) < 加减 (6) < 乘除模 (7) < 一元 (8) < 后缀 (9)
```

AST 节点是普通对象，`{ type, line, ... }`，没有类层次结构。单语句循环体/条件体会被包装成带 `implicit` 标记的 `Block`，这样作用域处理只有一种路径。

分号在输入末尾可以省略：`expectSemi()` 在 `EOF` 时放行。这既保留了语句分隔的确定性，又让 REPL 输入 `"1 + 2"` 这样的表达式成为可能。

### 2.3 Chunk

```js
class Chunk {
  name;        // "<main>"、"add"、"<anonymous>"
  code;        // [{ op, a, b, line }, ...]
  constants;   // 数字、字符串或嵌套的 Chunk（函数原型）
  upvalues;    // [{ name, isLocal, index, isConst }, ...]
  arity;       // 形参个数
  maxLocals;   // 帧需要预分配的局部槽数量
}
```

一条指令是 `{ op, a, b, line }`。操作数含义由操作码决定；跳转目标用的是**指令下标**（绝对地址），不是相对偏移，所以 patch 时直接写 `code[j].a = code.length`，没有字节偏移的心算。

常量池只对数字与字符串去重（`indexOf` + 严格相等），函数原型永远是新对象。

### 2.4 函数原型（闭包生成）

每个函数字面量在编译时生成一个 `Chunk`，放进外层 chunk 的常量池。运行时 `CLOSURE a=k` 从常量池取出原型，再按原型里的 `upvalues` 描述符从当前帧收集单元对象，构造 `Closure`。命名函数表达式（`fn fact(n) { ... }`）会先把名字绑定到当前作用域并创建单元（局部作用域里是 `NIL; DECLARE_LOCAL`，顶层是 `DUP; DEFINE_GLOBAL`），再 `CLOSURE` 并用 `SET_LOCAL` 把函数值写回单元；这样函数体编译时 `fact` 已经解析为局部/upvalue，递归可以正常找到自己。匿名表达式的名字是 `"<anonymous>"`。

### 2.5 窥孔优化

`optimizeChunk()` 在编译完成后运行（并递归处理常量池里的函数 chunk），做四类互相独立的改写：

1. **常量折叠**：识别 `常量; 常量; 二元运算` 与 `常量; 一元运算`，且只折叠不会在运行时抛错的情形——数字算术（除零/模零不折）、字符串拼接、位运算（仅整数）、原始值的相等与比较、`!`、`-`、`~`。例如 `1 + 2 * 3` 最终只剩一个 `CONST 7`。`CONST x; POP` 这类无副作用对会被直接删除。
2. **增量融合**：`GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP`（`x = x + k`、`x += k`、`x = x - k` 的语句形式）融合成一条 `ADD/SUB_LOCAL_IMM` 或 `ADD/SUB_GLOBAL_IMM`，`k` 放在操作数 `b` 里。若 `k` 是数字但 `x` 是字符串，`ADD` 仍然按通用加法拼接；`SUB` 仍按原语义报类型错误。融合会跳过中间指令是跳转目标的情形，`return x = x + 1` 这种需要保留值的写法也不会被融合（模式要求结尾是 `POP`）。
3. **跳转串联**：跳转目标若是一条无条件 `JUMP`，直接改指最终目标。
4. **删除跳转到下一指令的 `JUMP`**。

折叠/删除会缩短代码，而跳转目标用的是绝对指令下标，所以每一遍都要先建立"旧下标 → 新下标"的映射，再重写所有跳转操作数——**`TRY` 与 `TRY_FINALLY` 的 `a` 操作数（catch 目标）也算跳转目标**，否则 catch 会跳到错位的代码里（这是 fuzzer 抓到并修复的问题）。折叠与删除反复执行直到不动点（最多 16 轮），之后再做跳跃清理（最多 8 轮）。优化是语义保持的：会抛错的表达式（如 `1 / 0`）保留原样，`CONST; POP` 只删除已证明无副作用的推栈。代价是编译时间略增（基准里的编译列从 ~1–2 ms 变成 ~2–3 ms）。

**跳转目标保护**：折叠和删除不能吞掉模式中间是跳转目标的指令。`??` 编译出的短路代码会产生"跳进常量表达式中间"的布局——`(0 ?? 5) == 0` 中跳转落在 `== 0` 的 `CONST 0` 上；如果优化器把 `CONST 5; CONST 0; EQ` 折叠成一个常量，跳转就会落到错误的位置并破坏栈。现在常量折叠（二元/一元）、`CONST; POP` 删除与增量融合都要求模式中被消费的指令（除起点外）不是跳转目标；这个 bug 是 Loom 自测套件加入 `(0 ?? 5) == 0` 断言后抓到的，回归测试见 `tests/run.mjs` 的 "constant folding respects jump targets"。

## 3. 运行时值

| Loom | JavaScript |
| --- | --- |
| number | `number` |
| string | `string` |
| bool | `boolean` |
| nil | `null` |
| list | `Array` |
| map | `Map` |
| function | `Closure` 或 `NativeFn` |
| class | `LoomClass`（`name`、方法 `Map`、`init` 构造器） |
| instance | `LoomInstance`（`cls`、字段 `Map`） |

`Closure` 持有 `{ chunk, upvalues }`；`NativeFn` 持有 `{ name, arity, fn }`，其中 `arity = -1` 表示由实现自行检查参数个数。绑定方法 `BoundMethod` 持有 `{ closure, self }`，是 `GET_PROP` 在实例上找不到字段、却找到类方法时返回的值。值类型判断集中在 `values.js`，虚拟机与标准库共用。

类与实例的实现思路：方法被编译成带隐藏第一参数 `this` 的闭包；类声明把方法闭包装进一个 `Map`，再用 `MAKE_CLASS` 构造 `LoomClass`。调用类值时，`instantiate()` 新建 `LoomInstance`，若存在 `init` 就以 `[实例, ...参数]` 调用它（返回值被忽略），否则直接返回实例。实例的字段存在自己的 `Map` 中，`GET_PROP` 先查字段，再沿 `superclass` 链查找方法并把方法包成绑定到该实例的 `BoundMethod`；`CALL` 遇到 `BoundMethod` 时把 `self` 插到实参前面。`keys`/`values`/`len`/`has`/`del`/下标访问/`for..in` 都把实例当作"字段映射"处理。

继承：`class B extends A` 编译时把父类表达式的值存进一个隐藏局部变量 `super`（关键字，用户无法取名冲突），方法闭包把它作为 upvalue 捕获；`MAKE_CLASS` 从栈上取父类值并挂到 `LoomClass.superclass`。`findMethod()` 沿父类链查找方法；`LoomClass` 在构造时算出自己的构造器（没有 `init` 就继承父类的）。`super(...)` 与 `super.m(...)` 在编译时被特殊处理：先取隐藏的 `super` 值，用 `GET_METHOD` 指令在类值上按名字查方法（不经过 `.name` 这类通用属性逻辑），再把 `this` 作为第一个实参调用；父类没有 `init` 时 `GET_METHOD` 返回一个空操作。类的 `.name` 属性仍由 `GET_PROP` 提供，普通类方法访问则返回未绑定闭包。

静态方法：类声明把方法分成实例方法表与静态方法表两个 `Map` 依次压栈（父类值、实例表、静态表），`MAKE_CLASS` 依次弹出并保存到 `LoomClass.staticMethods`。静态方法是不带隐藏 `this` 参数的普通闭包；`GET_PROP` 在类值上先查静态方法（`findStatic` 沿父类链），再查实例方法（供 `super` 使用），最后才报错。实例的 `GET_PROP` 只查字段与实例方法，所以实例上访问静态方法会失败。类表达式与类声明共用 `compileClassValue()`：它把父类、各方法表和 `MAKE_CLASS` 编好并把类值留在栈顶；类声明随后把它存进全局或局部，类表达式则直接作为表达式的值。匿名类的名字用 `"anonymous"`，命名类表达式的名字只用于 `LoomClass.name`，不会在作用域中绑定。

实例还带一个 `methodCache`（`Map<名字, BoundMethod>`）：第一次取 `obj.m` 时沿父类链查到方法闭包并生成绑定方法，之后直接复用同一个对象。因此 `a.m == a.m` 为真，反复调用方法不再每轮分配绑定对象。用 `setProp`/`INDEX_SET` 写入同名字段时会删除对应缓存项，字段优先于方法的规则不变（字段一旦存在就遮蔽方法，`del` 掉字段后方法重新可见）。绑定方法缓存的收益在方法密集的单对象循环里比较明显；`benchmarks/methods.loom` 的 best-of-5 从 ~291 ms 降到 ~284 ms（同一台机器噪声约 ±10%，所以这个数字只作参考）。

访问器：类还保存 `getters`/`setters`（实例）与 `staticGetters`/`staticSetters`（静态）四个映射（同样沿父类链查找）。类在构造时还算出 `hasGetters` / `hasStaticGetters` / `hasSetters` / `hasStaticSetters` 四个布尔标记（自身或父类链上有对应访问器），于是「整条链上没有任何访问器」的类在每次属性读取时可以整段跳过 `findGetter()` 的父类链遍历、写入时跳过 `findAccessors()` 的缓存查找，写字段后也只在方法缓存非空时才 `delete`；读字段也合并成一次 `fields.get(name)`（Loom 的值不会是 JS `undefined`，所以一次查找就够）。实测：`methods.loom`（best of 9）从约 331 ms 降到约 305 ms（-8%），`props.loom` 基本不变。`GET_PROP` 遇到实例时先查 getter 并 `callValue(getter, [实例])`（不缓存结果，每次读取都重新计算），没有 getter 才看字段与方法；`SET_PROP` 先查 setter 并 `callValue(setter, [实例, 值])`，只有 getter 没有 setter 时报错，否则写字段。类值上的 `GET_PROP` 先看静态字段（`staticFields`，沿父类链），再看 `staticGetters`（`callValue(getter, [])`），再看静态方法，最后才是实例方法（供 `super` 使用）；`SET_PROP` 在类上依次尝试静态 setter、已有的静态字段（含继承来的，赋值会创建子类自己的字段），都没有就报错。`MAKE_CLASS` 现在从栈上依次弹出静态字段初始化表、静态 setter 表、静态 getter 表、静态方法表、字段初始化表、setter 表、getter 表、实例方法表和父类；静态字段初始化表里的闭包在 `MAKE_CLASS` 里立即求值（按书写顺序）并放进 `LoomClass.staticFields`。字段初始化表把 `名字 = 表达式` 编成带 `this` 参数的零参闭包（函数体是 `return 表达式`），`instantiate()` 在建好实例后沿父类链从根到叶依次执行（`callValue(init, [实例])`），再调用 `init`。`in` 在实例上检查字段与访问器，在类上检查名字、静态字段、静态访问器与静态方法；但 `keys`/`len` 仍只统计字段。

模块的实现：模块不是"另一个 main chunk"，而是一个普通函数 chunk——`compileModuleToChunk` 把根 `FuncCompiler` 的 `scopeDepth` 设为 1，于是模块顶层的声明全是这个函数的局部变量，自然与导入者隔离；`export` 声明在编译期记录名字与槽号，模块结尾用 `MAKE_MAP` 把这些值组成映射返回。VM 的 `IMPORT` 指令调用 `loadModule(specifier, fromPath)`：它通过宿主提供的 `resolveModule` 解析出 `{ id, source }`，调用宿主提供的 `compileModule` 得到 chunk，再以 `callValue(closure, [])` 执行并缓存结果。`moduleCache` 记录 `loading` 状态以检测循环导入，失败时删除缓存项。编译器的 `moduleBase` 随函数嵌套传递，用于把当前模块的路径传给 `IMPORT` 指令，使相对导入始终相对于声明它的文件。没有宿主加载器时（浏览器演练场），`IMPORT` 会给出明确错误。

命名导入 `import { a, b } from "路径";` 编译为 `IMPORT` 后用隐藏局部变量暂存导出映射，再逐个 `GET_LOCAL; CONST "a"; INDEX_GET;` 取出并声明绑定（模块顶层成为局部变量，主脚本顶层成为全局变量）；`export { a, b };` 不产生指令，编译时把已有的顶层局部槽加入 `c.exports`，模块末尾统一构造导出映射。缺失的命名导出取出 `nil`；导出不存在的名字或重复导出在编译期报错。别名（`import { a as b }`、`export { a as b }`、`export { a as b } from`）在解析时记成 `{ name, local }` / `{ name, exported }` 对象：导入用 `name` 取键、用 `local` 声明绑定；导出用 `name` 找本地槽、用 `exported` 作为导出映射的键。

重导出：`export { a } from "路径";` 像命名导入一样 `IMPORT` 后逐个取出，但取出的值放进隐藏局部槽并加入 `c.exports`（导出时再写入映射）；`export * from "路径";` 把导入的模块映射存进隐藏局部槽并记录到 `c.reexportSlots`，模块末尾在 `MAKE_MAP` 之后对每个槽发射 `GET_LOCAL; MAP_MERGE`。`MAP_MERGE` 只补充目标映射里还没有的键，因此显式导出优先于 `export *`，多个 `export *` 之间先出现的优先。

默认导出：`export default expr;` 求值后存进隐藏局部 `$defaultN`，以名字 `"default"` 加入 `c.exports`，所以它就是一个普通的导出映射键；`import name from "路径";` 编译为 `IMPORT` 后 `GET_LOCAL; CONST "default"; INDEX_GET;` 再声明绑定。`export default fn f() {}` / `export default class C {}` 则先把声明当普通声明编译（名字照常绑定在模块局部作用域，递归函数因此可以引用自己），再把该局部槽以 `"default"` 加入 `c.exports`。别名形式 `export { x as default }` 走普通列表导出路径（导出键就是 `"default"`）；`import { default as x }` 走命名导入路径（导入键 `"default"`，绑定名 `x`；不带别名的 `import { default }` 在解析期报错）。每个模块只允许一个默认导出（编译期检查 `c.exports` 里是否已有 `default`）。

`Closure` 持有 `{ chunk, upvalues }`；`NativeFn` 持有 `{ name, arity, fn }`，其中 `arity = -1` 表示由实现自行检查参数个数。值类型判断集中在 `values.js`，虚拟机与标准库共用。

`show()` 是 `print`/`str`/字符串拼接使用的字符串化函数：字符串原样输出，列表与映射里的字符串用 `JSON.stringify` 加引号，函数显示为 `<fn name>`。`repr()` 用于嵌套元素。

## 4. 指令集

| 指令 | 操作数 | 语义 |
| --- | --- | --- |
| `CONST a` | 常量下标 | 压入常量 |
| `NIL` `TRUE` `FALSE` | | 压入对应值 |
| `POP` / `DUP` / `DUP2` | | 弹出／复制栈顶／复制栈顶两个值（用于索引的复合赋值） |
| `DECLARE_LOCAL a` | 槽号 | 弹出值，新建单元 `{value}` 放进槽 |
| `GET_LOCAL a` / `SET_LOCAL a` | 槽号 | 读取／写入单元（写入不弹栈） |
| `GET_UPVALUE a` / `SET_UPVALUE a` | upvalue 下标 | 通过闭包持有的单元读写 |
| `GET_GLOBAL a` / `DEFINE_GLOBAL a b` / `SET_GLOBAL a` | 名字常量下标；`b`=是否 const | 全局表读写。名字映射到 `{value, const}` 单元；`GET`/`SET` 指令在首次查表后缓存该单元（带 VM 实例标记，避免跨 VM 复用），`DEFINE` 就地更新已有单元的值与 const 标志，因此重新定义不会使缓存失效 |
| `CLOSURE a` | 函数原型常量下标 | 收集 upvalue 单元，压入新闭包 |
| `CALL a` | 实参个数 | 弹出被调者与实参，调用并压入返回值 |
| `CALL_TAIL a` | 实参个数 | 尾调用：闭包直接复用当前帧；其他可调用值调用后按 `RETURN` 处理 |
| `ARG_COUNT` | | 压入当前帧实际收到的实参个数（默认参数序言使用） |
| `CALL_SPREAD a` | 固定实参个数 | 弹出参数列表并展开成实参后调用（`...expr` 调用） |
| `LIST_APPEND` | | 把栈顶值追加到其下方的列表（构建参数列表） |
| `LIST_SPREAD` | | 把栈顶列表/字符串的元素追加到其下方的列表 |
| `LIST_REST` | 起始下标 | 弹出列表/字符串，压入从该下标起的切片（解构模式的 `...rest`） |
| `MAP_REST` | 排除键数组常量下标 | 弹出映射，压入不含这些键的新映射（映射模式的 `...rest`） |
| `RUN_DEFERS` | | 弹出 `defer` 列表，按后进先出顺序调用其中的闭包（函数退出时执行） |
| `ITER_PREP` | | 弹出值；若它是类上带 `iter` 方法的实例，就压入 `callValue(iter, [实例])` 的结果，否则原样压回（自定义可迭代对象） |
| `ITER_KEYS` | | 弹出值；映射/实例换成键的快照数组（其他值原样压回），让单变量 `for..in` 对映射是 O(n) |
| `ITER_ENTRIES` | | 弹出值；映射/实例换成 `IterPairs`（`[键, 值]` 快照，供 `for (k, v in ...)`），其他值原样压回 |
| `MAP_MERGE` | | 把栈顶映射合并到其下方的映射（不覆盖已有键；`export *` 使用） |
| `MAP_SPREAD` | | 把栈顶映射合并到其下方的映射（覆盖已有键；映射字面量 `{...base, a: 1}` 使用，后写优先） |
| `IN` | | 弹出 `needle` 与 `haystack`，压入成员测试结果（映射键/实例字段/列表结构相等/字符串子串） |
| `RETURN` | | 弹出返回值，销毁当前帧 |
| `JUMP a` / `JUMP_IF_FALSE a` / `JUMP_IF_TRUE a` | 目标下标 | 无条件跳转／弹出并条件跳转 |
| `MAKE_LIST a` / `MAKE_MAP a` | 元素个数／键值对个数 | 从栈上的值构造列表／映射 |
| `MAKE_CLASS a` | 类名常量下标 | 弹出静态方法表、实例方法表（Map）与父类值，构造类值；`init` 成为构造器（缺省继承父类） |
| `GET_METHOD a b` | 方法名常量下标、静态标记 | 弹出类值；`b=0` 沿继承链查找实例方法（`init` 缺失时给空构造器），`b=1`（静态上下文）查找静态方法；用于 `super` 调用 |
| `INDEX_GET` / `INDEX_SET` | | 列表（含负索引）、字符串、映射的读写 |
| `INDEX_CONST` | `a` 常量下标 | `CONST k; INDEX_GET` 的融合形式：下标直接来自常量池，`a` 指向 `k` 的常量槽 |
| `SUPER_PROP` | `a` 名字常量、`b` 静态标志 | `super.name` 读取：实例上下文弹出 `this` 与父类，先找 getter（用 `this` 调用）、再找方法（返回绑定方法）；静态上下文只弹出父类，依次查静态 getter/静态字段/静态方法 |
| `SUPER_SET` | `a` 名字常量 | `super.name = v`：栈上依次是父类、`this`、值；先找父类链上的 setter（用 `this` 调用），否则直接写入实例字段并清掉方法缓存；只有 getter 时报错 |
| `POW` | — | 幂运算：弹出两个数字，压入 `Math.pow(a, b)`；非数字报 `cannot raise X to the power of Y`。常量表达式由优化器折叠 |
| `INDEX_GET_SOFT` | | 同 `INDEX_GET`，但列表/字符串缺失或非整数下标返回 `nil`（解构模式使用） |
| `ADD_LOCAL_IMM a b` / `SUB_LOCAL_IMM a b` | 局部槽号、立即数 | `x = x + b` / `x = x - b` 融合指令（仅语句形式）；`ADD` 对非数字回退到通用加法 |
| `ADD_GLOBAL_IMM a b` / `SUB_GLOBAL_IMM a b` | 名字常量下标、立即数 | 同上，针对全局变量；带单元缓存与 `const` 检查 |
| `GET_PROP a` / `SET_PROP a` | 属性名常量下标 | 点号访问；映射走点号，列表/字符串有 `length`，函数有 `name`/`arity` |
| `ADD` `SUB` `MUL` `DIV` `MOD` `NEG` | | 算术；`ADD` 还负责字符串与列表拼接，`MUL` 负责字符串重复。`ADD` 对「数字+数字」与「字符串+字符串」都有内联快速路径，其他组合回退到 `add()`（含类型转换与错误） |
| `BIT_AND` `BIT_OR` `BIT_XOR` `SHL` `SHR` `USHR` `BIT_NOT` | | 32 位整数位运算（操作数必须是整数）；`USHR` 是无符号右移（`a >>> b`） |
| `NOT` | | 逻辑非（真值规则见语言文档） |
| `EQ` `NEQ` `LT` `LE` `GT` `GE` | | 深比较与有序比较 |
| `LEN` | | 弹出值，压入长度 |
| `ITER_GET` | | `for..in` 专用：列表/字符串取元素，映射取第 i 个键 |
| `ITER_PAIR` | | 双变量 `for..in`：压入键/下标与值/元素（值在栈顶） |
| `THROW` | | 弹出值并抛出 |
| `TRY a b` | 捕获目标下标、捕获变量槽号 | 压入异常处理器，记录当前栈高度 |
| `TRY_FINALLY a b` | finally 入口下标、错误对象槽号 | 压入 finally 处理器；错误对象原样存入槽 |
| `RETHROW a` | 槽号 | 重新抛出处在该槽里的原始错误对象 |
| `POP_HANDLER` | | 弹出最近的处理器 |
| `IMPORT a b` | 模块路径常量下标、当前模块路径常量下标 | 运行（或取缓存）模块，把导出映射压栈 |

反汇编示例（`fn add(a, b) { return a + b; } let x = add(2, 3); print(x);`）：

```
== <main> (arity=0, locals=0, upvalues=0) ==
   0    1  CLOSURE        a=0 <chunk add>
   1    1  DEFINE_GLOBAL  a=1 b=0 "add"
   2    4  GET_GLOBAL     a=1 "add"
   3    4  CONST          a=2 2
   4    4  CONST          a=3 3
   5    4  CALL           a=2
   6    4  DEFINE_GLOBAL  a=4 b=0 "x"
   7    5  GET_GLOBAL     a=5 "print"
   8    5  GET_GLOBAL     a=4 "x"
   9    5  CALL           a=1
  10    5  POP
  11    5  NIL
  12    5  RETURN

  == add (arity=2, locals=2, upvalues=0) ==
     0    2  GET_LOCAL      a=0
     1    2  GET_LOCAL      a=1
     2    2  ADD
     3    2  RETURN
     4    1  NIL
     5    1  RETURN
```

最后两行是函数结尾补的隐式 `return nil`。

## 5. 栈、帧与局部变量

虚拟机只有一个操作数栈 `stack` 和一个显式的调用帧数组 `frames`。调用 `CALL` 时：

1. 从栈上取出 `argc` 个实参与被调者；
2. 为闭包分配 `locals = new Array(maxLocals)`，并给形参槽放入 `{value: arg}` 单元；
3. 记录 `stackBase = stack.length`，把新帧压入 `frames`，主循环切换到新帧。

`RETURN` 时弹出返回值、弹出帧、把栈截断到 `stackBase`、把返回值压回调用者栈。

**局部变量是堆上的单元对象**。这一点是整个实现里最重要的简化：

- 编译器用"槽号"寻址局部变量，作用域结束时只把编译期的局部列表弹出，槽号可以复用；运行时数组里旧的单元对象仍可能被闭包引用，但不会被错误覆盖，因为新声明会创建**新的**单元并重新赋值 `locals[slot]`。
- 闭包捕获的只是单元引用，所以不需要 Crafting Interpreters 里那套 open/closed upvalue 链表。
- `for ... in` 每次迭代都执行一次 `DECLARE_LOCAL`，于是每轮得到新单元；循环中创建的闭包互不干扰。
- `switch` 也编译为普通跳转：判别式求值一次放进隐藏局部变量，前面是一组"比较并跳到对应 case 入口"的分发代码，后面按源码顺序排列各个 case 的主体以保留贯穿语义；`break` 的目标是 switch 末尾。`do ... while` 则是"先体后条件"的循环。
- 可选链和 `??` 没有专门指令，都是短路控制流：`a?.b` 编译为 `求值 a; DUP; CONST nil; EQ; JUMP_IF_FALSE get; POP; NIL; JUMP end; get: GET_PROP b; end:`；可选调用 `a?.m(args)` 把整段调用（包括实参求值）放进 `get` 分支，因此基值为 `nil` 时实参完全不求值；`??` 用同一套 `DUP; CONST nil; EQ` 判断。`x ??= expr` 由 `compileNullishAssign` 单独编译：变量目标直接 `读 x; DUP; EQ nil; JUMP_IF_FALSE end; POP; 求值 expr; 存储`；属性/下标目标先用隐藏局部保存对象与下标（属性目标只保存对象），保证它们只求值一次，右侧也只在需要时求值一次。
- 循环：`while`/`do`/C 风格 `for` 都直接编译为条件跳转加 `JUMP` 回边；`break` 和 `continue` 在编译期记录待修补的跳转位置。C 风格 `for` 的 `init` 在自己的作用域里编译（`let` 声明的变量挂在循环作用域上），`continue` 跳到 `update` 开始处（没有 `update` 时直接跳到回边的 `JUMP`）。C 风格 `for` 的循环变量是单个单元、迭代间共享；`for ... in` 则每轮重新 `DECLARE_LOCAL`，所以每次迭代都有新的单元。带标签的循环通过 `makeLoopContext()` 把 `pendingLabel` 挂到循环上下文上；`break label`/`continue label` 从 `c.loops` 栈里按标签找到目标上下文，找不到就是编译错误，其余处理（`finally` 链、处理器弹出、跳转回填）与无标签形式完全相同。模式循环变量（`for ([a, b] in xs)`）先把 `ITER_GET` 的结果放进一个隐藏单元，再用与解构声明相同的 `emitPatternChildren` 展开；每轮 `DECLARE_LOCAL` 都会创建新的绑定单元。
- 字面量展开：含 `...` 的列表字面量先 `MAKE_LIST 0`，普通元素 `LIST_APPEND`、展开元素 `LIST_SPREAD`；含 `...` 的映射字面量先 `MAKE_MAP 0`，普通键值用 `DUP; 键; 值; INDEX_SET; POP` 写入（后写的覆盖先写的），展开用 `MAP_SPREAD` 把上层映射的条目并入下层（同样后写覆盖先写）。不含展开的字面量仍走 `MAKE_LIST n` / `MAKE_MAP n` 快路径，字节码不变。计算键（`{[k]: v}`）只是键位置换成一个普通表达式：`MAKE_MAP n` 的键值对本来就在栈上按顺序求值，所以不需要新指令；只有解构赋值目标会拒绝非字面量的键。
- 自增/自减：变量目标编译成 `读; DUP; CONST 1; ADD/SUB; 存储; POP`（后缀）或 `读; CONST 1; ADD/SUB; 存储`（前缀）；索引/属性目标先用隐藏局部保存对象与下标，再把旧值存进另一个隐藏局部，最后写回新值——前缀留下新值，后缀弹出新值再 `GET_LOCAL` 旧值。索引/属性只求值一次。
- 短路赋值：`compileAssignIf(c, node, mode)` 统一处理 `??=`/`||=`/`&&=`：读目标一次后 `DUP`，按模式生成“是否赋值”的测试（`??=`：`CONST nil; EQ`；`||=`：`NOT`；`&&=`：不生成，直接用值本身），`JUMP_IF_FALSE` 跳过赋值并保留原值，否则弹出原值、求值右侧并写回。索引/属性目标先把对象（与下标）存进隐藏局部，只求值一次。
- 多个声明符：`parseLet` 把 `let a = 1, b = 2;` 解析成 `DeclList`（每个元素是一个 `Let` 节点），`compileStmt` 在当前作用域里依次 `compileLet`，因此顶层的仍然是全局、`for` 初始化里的仍落在循环作用域；`compileExport` 对 `DeclList` 逐个导出名字。没有 `=` 的声明符得到一个 `NilLit` 初值（`const` 与解构模式会被 `parseLet` 拒绝）。
- 多值 case 标签：`parseSwitch` 把一个 `case` 后的逗号列表都推进同一个 case 的 `tests` 数组（与 `case 1: case 2:` 等价），`compileSwitch` 本来就按 `tests` 依次生成“判别式 == 标签”的比较与 `JUMP_IF_TRUE`，所以不需要新的编译或运行时支持；匹配成功后仍走原有的贯穿逻辑。
- 基准运行器：`benchmarks/run.mjs` 支持 `--repeat N`：每个基准在全新的 VM 里执行 N 次，记录最小（最好）运行时间与对应的输出，`results.json` 里写入 `repeat`；默认 N=1 保持原有行为。`--compare FILE` 先读入旧的 `results.json`，再给每行追加 `±N% vs baseline (X ms)`；读不到基线时报错并继续跑（退出码 1）。
- 带声明的 for-in：`parseFor` 用 `isDeclaredForIn()` 往前扫描（跳过 `[...]`/`{...}`/`(...)` 里的 token，遇到顶层的 `=` 或 `;` 就判定为 C 风格）来区分 `for (let x in ...)` 与 `for (let x = 0; ...)`；前者生成带 `isConst` 的 `ForIn` 节点，`compileForIn` 用 `declareLocal(..., isConst)` 与 `emitPatternChildren(..., isConst)` 声明循环变量，其余流程不变。
- 自定义可迭代对象：`compileForIn` 在求值完被迭代表达式后、存入隐藏的 `$iter` 单元前发一条 `ITER_PREP`。`ITER_PREP` 检查值是否为实例且其类（沿继承链）有 `iter` 方法，有就调用一次并压入返回值；之后的 `LEN`/`ITER_GET`/`ITER_PAIR` 完全不变，所以列表、字符串、映射、实例（字段）与自定义 `iter()` 共用同一套循环代码。
- 映射/实例迭代快照：`compileForIn` 在 `ITER_PREP` 之后按循环形式发 `ITER_KEYS`（单变量/模式）或 `ITER_ENTRIES`（双变量）。前者把 Map/实例换成键数组，后者换成 `IterPairs`（`entries` 是 `[键, 值]` 数组，`LEN` 与 `ITER_PAIR` 认识它）。原来每一步都要 `iterGet()` 从头数键（O(n²)），现在循环开始时只取一次快照（O(n)）；顺带的语义是：循环体内增删映射的键不会影响本轮迭代。
- 静态上下文与 `super`：`compileFunction` 给编译器打上 `staticContext` 标记（静态方法/访问器/静态字段初始化器为真；绑定 `this` 的实例方法为假；嵌套闭包继承外层标记）。静态上下文里 `super.method(args)` 不传 `this`、`GET_METHOD` 带静态标记去查 `findStatic()`；`super(...)` 在静态方法里直接编译报错。
- 解构 catch：`parseTry` 用 `parsePattern()` 解析 `catch (...)` 的绑定；`compileTryCatch` 与 `compileTryFinally` 都先用隐藏（或同名）局部接收 `TRY` 处理器存进来的错误值，再在 `catch` 块开头用 `emitPatternChildren()` 把模式绑定出来，所以嵌套/默认值/剩余与普通解构完全一致。
- 命名空间导入：`import * as ns from "mod"` 与 `import "mod" as ns` 都编译成 `MAKE_MAP 0; IMPORT; MAP_SPREAD`，也就是把模块的导出映射**复制**成一个新的映射再绑定（`IMPORT` 压栈的是缓存的导出映射；`MAP_SPREAD` 把它的条目并入新映射）。`parseImport` 处理 `*` 形式；`parsePropertyName` 允许 `.`/`?.` 后面跟关键字，因此 `ns.default` 可读。
- 默认 + 命名导入：`import d, { a, b as c } from "mod"` 解析成 `ImportDefaultNamed`（名字列表由 `parseImportNames` 解析，`ImportNamed` 共用它）；编译时只 `IMPORT` 一次，存进隐藏局部，再分别取 `"default"` 与各命名导出并用 `bindImportName` 绑定。
- `toJson` 的实例支持：`convert()` 遇到 `LoomInstance` 时把它加入 `seen`（循环检测），若类（沿继承链）有 `toJson` 方法就调用它并转换返回值，否则把 `fields` 逐项转成对象；`seen` 在转换完成后移除。
- 宿主文件钩子：VM 选项 `readFile` / `writeFile` / `appendFile` / `fileExists` / `listDir` / `makeDir` 分别支撑 `readFile`、`writeFile`、`appendFile`、`exists`、`listDir`、`makeDir`；没有对应钩子的宿主（如演练场、单元测试 VM）不会安装这些内置函数，或调用时得到 `... is not available in this host`。CLI、示例测试与覆盖率工具都提供了完整钩子（路径相对当前工作目录或仓库根），其中 `listDir` 返回排好序的名字数组。
- 数字字面量：`lexer.js` 的数字分支先看 `0x`/`0b`/`0o` 前缀，逐字符扫描对应数位（允许 `_`，但要求夹在数字之间），再检查紧随其后的字符是否仍是字母/数字/下划线（否则报 `invalid digit`）；十进制用宽松正则取整个记号，再用严格正则验证下划线位置，最后去掉 `_` 交给 `Number()`。
- 带标签的块：`Labeled` 节点的子语句是 `Block` 时走 `compileLabeledBlock`，它把一个 `{ isBlock: true }` 的上下文压进 `c.loops`（复用 `breaks` 补丁表，标签由 `makeLoopContext` 从 `c.pendingLabel` 取走）；`break` 无标签时跳过 `isBlock` 项，`continue` 也不接受块标签，因此块不会改变原有循环语义。
- `at`/`first`/`last`：直接读数组或字符串下标；`at` 把负下标换算成 `len + i`，越界返回 `nil`（不抛错），下标必须是整数。内置函数总数因此为 101。
- 映射读取单次哈希：`GET_PROP` 对映射（以及 `indexGet` 对映射/实例字段）只做一次 `Map.get`，用 `undefined` 表示“缺失”再换成 `nil`（Loom 值里不会出现 JS `undefined`），省掉原来的 `has` + `get` 两次哈希查找。
- 常量下标融合：优化器把 `CONST k; INDEX_GET`（`k` 是数字或字符串，且 `INDEX_GET` 不是跳转目标）替换成单条 `INDEX_CONST`，`a` 沿用常量池下标。`INDEX_CONST` 对非负整数下标走列表/字符串快路径，映射走单次 `get`，其余情况回退到 `indexGet`（所以负下标与越界错误行为不变）。
- `random`/`seedRandom`：VM 上有一个 `randomState`（构造时为 `null`）。为 `null` 时 `random()` 直接调 `Math.random()`；`seedRandom(n)` 把它设成取模后的 Park–Miller 状态，之后每次 `random()` 推进一次状态并返回 `state / 2147483647`。
- `unique` 的去重：基本值（`nil`/数字/字符串/布尔）用 `Set`（O(1)）；其他值放在一个数组里用 `equals()` 线性比较，所以列表/映射按深相等去重（与 `==` 一致），实例与函数按引用比较（`P() == P()` 为 `false`，两个实例都会保留）。
- 数学内置函数直接包 `Math.*`（`log`/`exp`/`log2`/`log10`/`asin`/`acos`/`atan`）；`hypot` 是变参：逐项平方求和再开方，至少需要一个参数。
- 脚本参数：VM 选项 `argv`（字符串数组）支撑 `argv()`，每次返回 `.slice()` 副本；CLI 把 `loom run file.loom` 之后的参数原样传入（隐式文件形式 `loom file.loom a b` 同样），`loom test` 的文件运行器传空数组，其他宿主默认为 `[]`。
- `loom check <files...>`：对每个文件只做 `compileSource`（带 `basePath`，因此相对导入的路径解析与运行一致），成功打印 `ok   <file>`；语法错误交给 `formatError`；读文件失败报 `loom: no such file '<file>'`（`run`/`disasm` 也改为同样的干净报错，不再抛 Node 栈）。
- `case ... when 守卫`：`parseSwitch` 在标签列表后检查 `when` 并解析守卫表达式，存进 `cases[i].guard`（带守卫的 `case` 不与前面的空体 `case` 合并）；`compileSwitch` 对每个标签发 `GET_LOCAL 判别式; 标签; EQ; JUMP_IF_FALSE 跳过守卫; 守卫; JUMP_IF_FALSE 下一个标签; JUMP 进入分支`，两条失败跳转都指向下一个标签的起点，所以守卫只在相等之后求值。
- 访问器查找缓存：访问器在类创建时就固定了，`findAccessors(cls, name)` 把 `{ setter, getter }` 缓存在 `cls.accessorCache` 里；`setProp` 的实例分支因此只做一次缓存查找，而不是 `findSetter` + `findGetter` 两次沿父类链的遍历。
- `format` 的格式说明：用正则 `^(0?)([<>^]?)(\d*)(?:\.(\d+))?([xXbofeg])?$` 解析成「0 填充 / 对齐 / 宽度 / 精度 / 类型」（`e` 用 `toExponential`，`g` 用 `toPrecision` 再由 `trimPrecision()` 去掉小数尾零，两者默认 6 位）；宽度、精度、类型都为空视为非法；`f` 或带精度时对数字调用 `toFixed`（默认 6 位，非数字报 `precision requires a number`，超过 100 位报错）；`x`/`X`/`b`/`o` 要求整数并用 `toString(radix)`（`X` 再转大写）；最后按宽度补齐。
- `count`/`starts`/`ends` 的字符串与列表双形态：`count` 在第一个参数是字符串时用 `indexOf` 循环统计不重叠子串；`starts`/`ends` 在第一个参数是列表时把第二个参数当作前缀/后缀列表，用 `equals` 逐项比较（因此嵌套列表按深相等匹配）。
- `super.name` 读取：编译器在 `Prop` 的 `object` 是标识符 `super` 时发 `SUPER_PROP`（实例上下文先压父类再压 `this`，静态上下文只压父类）；VM 按 `b` 区分两种上下文，依次查 getter/方法（或静态 getter/字段/方法），都找不到时报 `class X has no property 'name'` / `... no static property 'name'`。
- `super.name = v` 写入：`compileAssign` 的 `Prop` 分支在实例上下文且目标是 `super` 时发 `SUPER_SET`（压父类、`this`、值）；复合赋值先用 `SUPER_PROP` 读旧值、算好新值存进临时槽，再压父类、`this`、新值写入。静态上下文仍然走普通的 `SET_PROP`（父类静态字段）。
- `super.name++` / `super.name ??= v`：`Update` 与 `compileAssignIf` 的 `Prop` 分支同样在实例上下文识别 `super` —— 先用 `SUPER_PROP` 读旧值（`++` 的旧值另存临时槽以便后缀返回），再用 `SUPER_SET` 写回；短路赋值在测试通过时才求值右侧并写入。
- 副作用导入：`import "路径";` 解析成 `ImportSideEffect`，编译为 `IMPORT <路径>; POP`（丢掉导出映射）；模块仍然按路径缓存，所以重复导入只求值一次。`import "路径" as 名字;` 仍走 `Import`（命名空间副本）。
- REPL：`makeReplVm()` 每次新建一个带宿主回调的 VM；`.reset` 换成新 VM（所有全局变量消失），`.clear` 只清空多行缓冲。readline 关闭后仍可能收到缓冲中的 `line` 事件，因此 `line` 处理函数开头用 `closed` 标志直接返回，避免在已关闭的接口上调用 `prompt()`（否则会抛 `ERR_USE_AFTER_CLOSE`）。
- 多行字符串：词法分析器看到 `"""` 时走双引号字符串的同一分支，但允许 `\n`（换行后 `line++`、`col = 1`），并在遇到连续三个 `"` 时结束；`${}` 插值、转义与 `TEMPLATE` token 的生成方式都与普通双引号字符串相同。
- `loom time <file> [args...]`：与 `run` 相同的加载/编译/执行路径，额外用 `performance.now()` 量耗时并把 `loom time: N ms` 打到 **stderr**（stdout 保持干净，方便管道）；缺文件与 `run` 一样报 `loom: no such file`。曾经试过把 `GET_GLOBAL <name>; CALL` 融合成 `CALL_GLOBAL`，但实测（50 万次 `len()` 调用）反而慢 3–6%，已回退。
- 链式比较：解析器在 Pratt 循环里识别「同一优先级的比较运算符连续出现」，生成 `CompareChain { operands, ops }`（`==`/`!=` 是 6 级，`<`/`<=`/`>`/`>=` 是 7 级，所以 `a < b == c` 不会被合并）。编译器为每个操作数分配一个临时局部槽（只求值一次），逐对比较并在第一个假值处短路，最后压入 `true`/`false`。
- `**` 幂运算：词法器把它列为运算符，`INFIX['**']` 的优先级是 14（高于 `*` `/` `%` 的 13）、右结合；一元负号的操作数用 `parseExpression(14)` 解析，所以 `-2 ** 2` 是 `-(2 ** 2)`。编译器映射到 `POW` 指令（79），优化器的常量折叠表也加入了它。
- `>>>` 无符号右移：词法器把它排在 `>>` 之前（最长优先，`>>>=` 又在 `>>>` 之前），`INFIX['>>>']` 与 `<<`/`>>` 同为 11 级、左结合；编译器映射到 `USHR` 指令（80），VM 的 `bitwise()` 用 `a >>> b`，优化器同样折叠整数常量；`>>>=` 是它的复合赋值（`INFIX` 里 `op: '>>>'`），对局部、全局、属性、下标与实例字段都有效。
- `&&` / `||`：词法器把它们作为二元运算符，`INFIX` 里与 `and` / `or` 同级（5 / 4）；解析器在构造 `Logical` 节点时把 `&&` 归一成 `and`、`||` 归一成 `or`，所以编译器与短路代码生成完全复用。
- `stackTrace()`：直接调用 `vm.captureTrace()`（与运行时错误同一条路径，读取每个帧 `ip - 1` 处的指令行号），再格式化成 `at name (line N)`；每次调用新建列表，所以修改它不影响后续调用。方法帧的名字是 `类名.方法名`。
- 断言计数：`assert` 内置函数每次调用都把 `vm.assertCount` 加一（VM 构造函数里初始化为 0）；`runCapture` 现在也返回 `vm`，所以 `tests/loom.mjs` 能报告实际执行的断言数，`loom test` 则在每个文件后打印 `(N asserts)`（通过 `exit(0)` 结束的文件显示 `(exit 0)`），并在最后的汇总行追加总数（`5 passed, 0 failed, 211 asserts`；没有断言时不显示这段）。
- 内置函数的元数：`callNative` 只在实参**不足**时报 `'name' expects N argument(s) but got M`；多余的实参被忽略（与用户闭包一致，见 `CALL` 里“extra arguments are ignored”的注释），因此内置函数可以当高阶函数的回调使用。
- `sortBy` 的键比较：`compareKeys(a, b)` 递归处理列表（逐项比较、长度短的小），数字用减法、字符串用 `<`/`>`；其它组合报 `sortBy keys must be numbers, strings or lists of those`。
- `takeWhile`/`dropWhile`：与 `take`/`drop` 一样接受列表或字符串（字符串用 `Array.from` 拆成字符再拼回）；谓词按 `(元素, 下标)` 调用，在第一个假值处停下。
- `unique(list, keyFn?)`：可选键函数（`(元素, 下标)`）；去重比较的对象是键而不是元素，原始元素按首次出现的顺序保留。原始值与键都用同一套规则：原始值走 `Set`，列表/映射用 `equals` 深比较，实例/函数按引用。
- `repeat`/`indexOf`/`lastIndexOf`：`Array.isArray(value)` 时走列表分支（`repeat` 拼出一个新列表，`indexOf`/`lastIndexOf` 用 `equals` 做深相等查找，`start` 支持负下标），否则保持字符串行为；`repeat` 的长度上限（10000000）对列表同样适用。
- `groupBy` 的键：原始值直接作为 `Map` 键；列表/映射键先在 `containerKeys` 里用 `equals` 找已有分组（这样 `[x.a]` 这类每次新建的键仍能分到同一组），找到就复用那个桶，找不到才 `out.set(key, bucket)` 保留第一个键实例；实例/函数键因为 `equals` 按引用比较，自然也是按引用分组。
- `for` 头里的逗号列表：解析器在 C 风格 `for` 的 init/update 位置收集逗号分隔的表达式，多于一个时包成 `Sequence` 节点；编译器把它编译成「逐个求值，除最后一个外都 `POP`」。逗号不是通用运算符，所以普通表达式里的 `(1, 2)` 仍会报语法错误。
- shebang：`lex()` 在规范化换行之后检查源码是否以 `#!` 开头，若是就把第一行替换成空行（保留换行符），这样所有行号与列位置都不变；只有第一行有这个特例，别处的 `#` 仍然报 `unexpected character '#'`。
- `compileFile(source, options)`（`src/index.js`）：先 `parse(lex(source))` 一次，如果顶层有 `Export*` 语句就按模块编译（`compileModuleToChunk`），否则按脚本编译（`compileToChunk`）。`loom run` / `loom check` / `loom time` 用它，所以模块文件可以直接运行（导出被忽略）；`tests/examples.mjs` 也改用它，并补上了 `resolveModule`/`compileModule` 宿主回调，因此示例可以互相 `import`。
- `parseInt(text, radix = 10)`：内置里用 `'0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base)` 做严格校验（每个字符都必须是该进制的数字），通过后交给 `Number.parseInt`；`num` 保持原样（只解析十进制），这样 `map(xs, num)` 这类把内置当回调的用法不会被第二个参数（下标）影响。
- `defer` 块形式：`parseStatement` 的 `defer` 分支在下一个 token 是 `{` 时调用 `parseBlock()`，节点变成 `{ type: 'Defer', expr: null, body }`；编译器用 `stmt.body || { Block[ExprStmt] }` 作为 thunk 的函数体，所以 `defer { a(); b(); }` 与 `defer expr;` 走同一条闭包 + `RUN_DEFERS` 路径。
- `env`：VM 构造函数读取 `options.getEnv`（一个 `name -> string | undefined` 的钩子）；命令行传 `(name) => process.env[name]`，`runCapture()` 透传 `options.getEnv`，演练场与裸 `new VM()` 没有 → 报 `environment variables are not available in this host`。缺省返回值在宿主返回 `undefined` 时落到 `nil`（不能用 JS `undefined` 当 Loom 值）。
- `eval`：VM 构造函数读取 `options.compileSource`（宿主钩子，形状与 `compileSource(source, options)` 相同）；`vm.evaluate(source)` 用 `{ repl: true }` 编译（这样最后一个表达式会作为 chunk 的返回值），再用 `callValue(new Closure(chunk, []), [])` 在当前 VM 里跑——和 `loadModule` 跑模块 chunk 是同一条路，所以全局变量共享、`try/catch` 能捕获、还能嵌套 `eval`。命令行、`run()`、`runCapture()` 与演练场（bundle 里的 `Loom.run`）都会传这个钩子，裸 `new VM()` 没有 → `eval is not available in this host`。
- REPL 预加载：`loom repl file.loom` 把文件名传给 `repl(files)`，在 `makeReplVm()` 之后、进入 readline 循环之前用 `compileFile` 编译并 `interpret`，成功时打印 `loaded <file>`，失败时用 `formatError(error, source, full)` 报告（读不到文件则 `cannot load '<file>': CODE`）；之后 REPL 的 `vm.globals` 里就有文件定义的全局变量。
- 错误信息的源码行：每个 `Chunk` 记录 `file`（`compileToChunk` 用 `basePath`，`compileModuleToChunk` 用 `basePath`/模块名），嵌套函数的 chunk 继承父编译器的 `file`；`captureTrace()` 把 `file` 一并放进帧里。CLI 的 `formatError(error, source, file)` 只在「最内层帧的 `file` 与当前源文件一致」时打印源码行与 `^` 列指示（语法错误总是打印），这样跨模块报错不会指错行。REPL 的 `basePath` 是 `<repl>`，`loom eval` 是 `<eval>`。
- 模糊测试的多种子战役：`tools/fuzz.mjs --seeds N` 不复制八路逻辑，而是用 `spawnSync` 把自己按 `seedBase, seedBase+1, ...` 各跑一遍（每次读回 `artifacts/fuzz-report.json`），把八路的计数相加后打印汇总；有内部错误、不匹配或子进程失败时退出码为 1。CI 的 fuzz 步骤现在用 `--seeds 2 --iterations 300`，所以每次 CI 都会走到这条路径。
- `docs/cookbook.md`：常见任务食谱，`loom` 代码块都是自包含程序；`tools/audit.mjs` 用 `runCapture` 逐个执行，任何编译/运行错误都会让审计失败（`text` 代码块用于需要多文件或宿主 I/O 的示例，不执行）。
- 可选调用：`f?.(args)` 由 `parseCallArgs` 解析参数（普通调用也共用它），得到带 `optional: true` 的 `Call` 节点；编译时先对 callee 做 nil 判断，为 nil 就压入 `NIL` 跳过参数与调用，否则压入参数并发 `CALL`/`CALL_SPREAD`。
- `export * as ns from "mod"`：`compileExportAllAs` 发 `MAKE_MAP 0; IMPORT; MAP_SPREAD` 得到导出映射的副本，存进一个隐藏局部（`$reexportnsN`，不产生模块内可见的绑定，与 JS 一致），再把 `{ name, slot }` 记进 `c.exports`；重名导出在编译期报 `duplicate export`。
- `exit`：内置函数抛出 `LoomExit`（`values.js` 里的普通 JS 错误，带 `code`）。`runLoop` 只对 `LoomThrown`/`LoomRuntimeError` 做展开，所以 `LoomExit` 会直接穿过 `try/catch`、`finally` 与 `defer` 到达宿主；CLI 捕获它并设置 `process.exitCode`，`loom test` 把 `exit(0)` 当作通过、非 0 当作失败。
- `input`：VM 选项 `readLine` 是一个返回字符串或 `null` 的回调，内置 `input()` 直接调用它（没有就报错）。CLI 第一次调用时用 `readFileSync(0, 'utf8')` 读完整个标准输入，去掉一个行尾换行后按行切开并逐行返回，读完返回 `null`（Loom `nil`）；REPL 里没有提供该回调（stdin 由 readline 占用）。
- `format` 的格式说明：占位符体按第一个 `:` 分成 `index` 与 `spec`；`spec` 为空则不格式化，`0` 后跟数字表示 0 填充右对齐，否则匹配 `[<>^]?数字`（默认右对齐、空格填充）；宽度按 `str()` 结果计算，不截断。
- 自定义字符串表示：`VM.stringify(value)` 对实例先查类上的 `str` 方法（沿继承链），有就 `callValue(method, [实例])` 并要求返回字符串，否则回退到 `show(value)`。`print`、`str`、`error` 与 `add()` 的字符串拼接路径都走它；`show`/`repr` 本身不调用用户代码，所以容器内部的实例仍显示为 `<instance 类名>`。
- defer：`compileFunction` 先用 `hasDefer()` 扫一遍函数体（跳过嵌套函数/类的函数体），如果存在 `defer` 就声明一个隐藏列表局部（`MAKE_LIST 0; DECLARE_LOCAL`），把整个函数体包进一个合成的 `try/finally`（AST 上与普通 `try...finally` 相同，走同一套 `compileTryFinally` 与 `finallyStack` 内联机制），`finally` 体只有一条 `GET_LOCAL 列表; RUN_DEFERS`。每个 `defer expr;` 编译为 `GET_LOCAL 列表; CLOSURE(零参闭包，函数体是表达式语句); LIST_APPEND`，也就是把“退出时求值”的闭包压进列表。这样正常完成、`return`、`break`/`continue` 穿过 try、以及异常向外传播时都会经过这段 finally；`RUN_DEFERS` 倒序调用闭包。顶层（根 chunk）没有 `deferSlot`，写 `defer` 会在编译期报错。
- 解构赋值（`[a, b] = xs`、`({x} = m)`）先求值右侧并存进一个隐藏局部变量（`$assignN`），再对每个变量执行 `GET_LOCAL; CONST idx/key; INDEX_GET_SOFT; 存储; POP`，最后把右侧的值重新压栈作为表达式结果。嵌套的列表/映射模式会为每一层再建一个隐藏局部并递归；`INDEX_GET_SOFT` 让缺失的列表元素返回 `nil` 而不是越界错误。映射字面量的简写（`{x, y}`）在解析器里直接展开成 `{x: x, y: y}`，所以解构赋值目标就是一个普通的 `MapLit` 节点。带默认值的元素（`[a, b = 5] = ...`）在读出值后做 `DUP; CONST nil; EQ; JUMP_IF_FALSE keep; POP; <默认表达式>; keep:`，然后照常写回目标；默认值的目标本身也可以是嵌套模式或变量。
- 解构声明（`let [a, {x} = {}] = ...`）同样先把右侧存进隐藏局部，再递归绑定：每个模式元素读出来（`INDEX_GET_SOFT`），如果带默认值就生成一段 `DUP; CONST nil; EQ; JUMP_IF_FALSE keep; POP; <默认表达式>; keep:` 的代码，然后绑定到变量（顶层是全局变量，局部是新建单元）。嵌套模式的值先存进一个新的隐藏局部再继续展开，因此任意深度都只是多几个隐藏局部。带 `...rest` 的元素不走 `INDEX_GET_SOFT`，而是 `GET_LOCAL; LIST_REST 下标` 得到从该位置起的切片（字符串源得到字符串）再绑定；映射模式的 `...rest` 用 `GET_LOCAL; MAP_REST 排除键数组` 得到不含显式键的新映射。解析器保证 `...rest` 只能是最后一个元素。
- 代价是每个局部变量一次对象分配，换来的是实现清晰与语义正确。这是有意为之的取舍。

顶层声明不走局部槽：`isTopLevel()` 为真时编译为全局变量。主 chunk 的 `maxLocals` 只包含顶层块内部声明的变量。全局表是 `Map<name, {value, const}>`：把变量装进单元后，`GET_GLOBAL`/`SET_GLOBAL` 指令可以在第一次查表后把单元缓存在指令对象里（附带 VM 实例标记），后续执行直接读 `cell.value`；`DEFINE_GLOBAL` 就地改写已有单元而不是替换它，所以 REPL 里重新定义变量、或同一 chunk 多次执行，缓存都保持有效。

### 5.1 为什么局部变量要在初始化器之前创建单元

```loom
fn f() {
  let fact = fn(n) { if (n < 2) return 1; return n * fact(n - 1); };
  return fact(6);
}
```

如果先编译初始化器再声明 `fact`，函数体里的 `fact` 会被解析成全局变量，运行时就会落到未定义。现在编译器先 `declareLocal`、发射 `NIL` + `DECLARE_LOCAL`，再编译初始化器，`fact` 在编译函数体时已经是可见的局部，于是解析为 upvalue。全局版本不需要这一步，因为全局查找发生在运行时。

## 6. 闭包与 upvalue

编译器为每个函数维护 `chunk.upvalues`。解析一个标识符时：

1. 当前函数的局部变量里从后往前找（最后声明的最内层）；
2. 否则递归询问外层：若外层局部有，记一条 `{isLocal: true, index: 槽号}`；否则外层再向外找，记 `{isLocal: false, index: 外层 upvalue 下标}`；
3. 都找不到就当作全局变量。

`CLOSURE` 执行时按描述符从当前帧取单元：

```js
const upvalues = proto.upvalues.map((u) =>
  u.isLocal ? frame.locals[u.index] : frame.closure.upvalues[u.index]);
```

`isConst` 也随 upvalue 描述符传播，所以对闭包变量的 `const` 赋值可以在编译期拒绝。

同一函数里多次引用同一个外层变量只会生成一条 upvalue 记录（按名字去重）。

## 7. 异常

异常不借助 JavaScript 的 `try/catch` 做控制流，而是显式的处理器栈，每条 `TRY` 指令把 `{ catchPc, stackHeight, slot }` 压进当前帧的 `handlers`：

- 正常离开 `try` 块执行 `POP_HANDLER`；
- 发生错误（`THROW` 或运行时错误）时进入 `runLoop` 的 catch 分支，调用 `unwind(err, stopDepth)`：
  1. 从最内层帧开始看有没有处理器；
  2. 有：弹出处理器、把操作数栈截断到 `stackHeight`、把错误值/消息写入 `locals[slot]` 的新单元、把 `ip` 设为 `catchPc`，返回成功；
  3. 没有：弹出该帧并恢复栈，继续向外；
  4. 越过 `stopDepth` 仍没找到就返回失败，让错误继续向调用者传播。
- 绑定规则：`LoomThrown`（显式 `throw`）取其中的值；`LoomRuntimeError` 取其 `message` 字符串。
- 未捕获的 `LoomThrown` 只在 `interpret()` 的最外层转成 `LoomRuntimeError("uncaught exception: ...")`，保留抛出时的调用栈。**嵌套的 `runLoop` 不会提前转换**，否则外层的 `catch` 只能看到转换后的消息。这个细节由测试 `throw through native callback` 覆盖。

控制流跳出 `try` 的细节：`break`/`continue` 编译时知道当前函数内活跃的处理器数量，会先发射相应数量的 `POP_HANDLER` 再跳转；编译器为每层循环记录进入循环时的处理器深度。`return` 直接销毁帧，不会漏处理器。

`try` 的 catch 变量槽号在编译完 `try` 块后才确定，然后回填 `TRY` 指令的 `b` 操作数。槽号可以复用，因为 catch 变量位于 `try` 语句自己的作用域里。

### 7.1 finally 的编译

虚拟机没有 `finally` 这一运行时概念，编译器用内联展开实现它：

- 每个 `finally` 块会被编译进多条路径：正常路径（try/catch 之后）、异常路径（`TRY_FINALLY` 处理器把**原始错误对象**存入隐藏槽，执行 finally 后由 `RETHROW` 重新抛出）、以及每个穿出作用域的 `return` / `break` / `continue`。
- 编译器维护 `finallyStack`，记录每层 finally 入栈时的处理器深度。控制转移时按"处理器深度大于目标循环深度"筛出需要执行的 finally，由内向外用 `compileFinallyChain` 内联：每展开一层，先发射足够的 `POP_HANDLER`，再把编译器的 `handlerDepth` 调到该 finally 正常执行时应有的深度，使 finally 内部的 `break`/`continue`/`return` 指向正确的目标。
- 异常路径存的是错误对象本身（而不是 catch 变量那样的消息字符串），所以 `RETHROW` 能把原来的 `LoomRuntimeError` 或 `LoomThrown` 原样抛回外层，保留错误类型与调用栈。
- 正常路径不允许 finally 被执行两次：离开 try 时 handler 先弹出，内联的 finally 运行在没有本层处理器的环境里；如果 finally 自己抛错，这个新错误直接向外传播（符合语言语义）。

## 8. 调用与嵌套运行循环

`callValue(fn, args)` 是虚拟机对外的同步调用入口，被两种地方使用：

- 标准库里需要回调的函数：`map`、`filter`、`reduce`、`sort` 的比较器等；
- 宿主或测试代码直接调用某个闭包。

它压入一个帧并用 `runLoop(stopDepth)` 执行，`stopDepth` 等于压栈前 `frames.length`。`RETURN` 时若 `frames.length === stopDepth`，直接把值返回给 `callValue`，不再压回调用者栈。

两个 `runLoop` 可以嵌套在 JS 调用栈上（外层 `execute` 的 `CALL` 分支调用原生函数，原生函数再调用 `callValue`）。错误展开的边界就是 `stopDepth`：内层只展开自己的回调帧，没有处理器就原样抛出给外层循环，外层再从原生函数调用所在的指令继续展开。`throw through native callback` 与 `try inside callback` 两个测试覆盖了这两种路径。

`interpret()` 要求 `frames` 为空，因此同一个 VM 可以反复 `interpret` 不同的 chunk——REPL 正是这样复用全局变量与内置函数的。

### 8.1 尾调用

编译器在 `return f(args)` 且 `handlerDepth === 0`、`finallyStack` 为空时发射 `CALL_TAIL` 而不是 `CALL` + `RETURN`。运行时如果是闭包，VM 把当前帧就地"换绑"：`frame.closure = callee`、`frame.ip = 0`、重建 `locals`、清空 `handlers`，把实参单元装进去，操作数栈截断到原来的 `stackBase`，然后继续循环。帧数不增长，因此尾递归（包括互递归）不会触发 `maxFrames` 的栈溢出。绑定方法（`this.next()`）也参与尾调用：帧换绑到方法闭包，`this` 放进第 0 个局部槽，实参从第 1 个槽开始，剩余参数照常收集。原生函数与类构造仍走普通调用得到结果后按 `RETURN` 返回。限制：在 `try`/`catch` 内或 `finally` 之前的 `return f(x)` 不做尾调用优化，因为异常需要被处理器接住、finally 需要执行；被优化掉的帧也不会出现在错误回溯里。

普通 `CALL` 对绑定方法也直接建帧（把 `self` 写进第 0 个槽），不分配实参数组，也不经由 `callValue` 重新进入 `runLoop`——这显著减少了 `obj.method(...)` 的开销。

### 8.2 默认参数与剩余参数

每个 chunk 记录 `arity`（固定形参总数，不含剩余参数）、`minArity`（从后往前最后一个无默认值的固定形参之前的数量，加上方法的隐藏 `this`）、`paramOffset`（方法为 1）、`restSlot`（剩余参数所在的局部槽，没有则为 -1）。帧额外保存 `argc`（实际传入的实参个数）；调用时只校验 `argc >= minArity`，缺少的固定形参先填成 `nil` 单元。编译器在函数体一开始生成默认参数序言：对每个带默认值的形参发射 `ARG_COUNT; CONST (offset + i); GT; JUMP_IF_TRUE skip`，未被提供时编译并求值默认表达式、写入对应参数单元。因为序言在函数体的局部作用域里编译，默认表达式可以引用前面的形参和 `this`，并且每次调用都会重新求值。`CALL`、`CALL_TAIL`、`callValue` 三处创建帧时都会设置 `argc`；方法调用（`BoundMethod` 会把 `self` 放在实参前）通过 `paramOffset` 对齐。

解构形参（`fn f([a, b], {x})`）占用一个隐藏的 `$paramN` 槽位来接收传入值，随后在序言里立即用解构声明把它展开成真正的局部变量。默认参数序言与解构按参数顺序交错生成：先求值第 i 个参数自己的默认值（如果有），再解构第 i 个参数，因此后面的默认表达式能看到前面解构出来的名字（`fn f([a], b = a * 2)` 可用）。`arity` 仍然按形参个数计算，`f.arity` 不受模式影响。

剩余参数由 VM 在帧初始化时组装：固定参数填完后，如果 `restSlot >= 0`，把第 `arity` 个实参之后的所有实参（对方法而言包含 `this` 的偏移已经在 `arity` 里）收集成一个新列表放进 `restSlot` 单元；没有多余实参就是空列表。`callValue` 在存在剩余参数时不再把多余的实参截掉。

### 8.3 展开调用

`f(a, ...xs, b)` 的编译方式是：先求值被调者，压入一个空列表，然后按顺序处理每个实参——普通实参用 `LIST_APPEND` 追加，`...` 实参求值后用 `LIST_SPREAD` 把列表或字符串的元素追加进去；最后 `CALL_SPREAD` 弹出这个列表并调用。由于参数列表是运行时构建的，展开位置不限、可以出现多次，字符串会按字符展开。`CALL_SPREAD` 通过 `callValue` 进入调用，因此展开调用不会参与尾调用优化，但普通调用、类构造、绑定方法与原生函数都能正常接收展开出来的参数。

## 9. 性能

在本机（Node v24，Windows）上，`node benchmarks/run.mjs` 的结果（具体数字会随机器变化）：

| 基准 | 内容 | 耗时 |
| --- | --- | --- |
| `fib.loom` | 递归 `fib(28)`，约 100 万次调用 | ~330 ms |
| `loop.loom` | 200 万次循环，累加 `i % 7` | ~440 ms |
| `sort.loom` | 生成并排序 2 万个数字 | ~27 ms |

（v1.2 的优化记录：闭包调用不再为实参分配临时数组；解释循环把当前 `Chunk` 缓存在局部变量里；`GET_GLOBAL` 只做一次 `Map.get`；跳转与 `not` 的真值判断内联。优化前这三个基准约为 405 / 506 / 32 ms。）

`examples/raytrace.loom` 渲染 440×330、4 个球体 + 地面、阴影 + 一次反射，约 3 秒（包含把 14 万个像素拼成 PPM 文本与写文件的时间）。

已知的性能取舍：

- 每条指令是对象，解释循环按操作码 `switch`；没有内联缓存、没有 JIT。
- 局部变量访问多一次单元解引用（`cell.value`）。
- `ADD`/`EQ` 等操作在运行时做类型分派。
- `for..in` 对映射每次迭代线性地走键。

这些牺牲换来了清晰性与实现规模；若要提速，最先该做的是把指令编码为整数数组并给 `GET_LOCAL`/`SET_LOCAL` 做特化，其次是把 `call` 协议内联进主循环（目前已经是内联的，但原生函数的调用仍走函数调用）。

## 10. 打包与演练场

`tools/build.mjs` 是一个只认识本仓库写法的极简打包器：按依赖顺序读取 10 个模块，删除 `import` 语句与 `export` 关键字，拼进一个 IIFE，并在结尾挂上 `globalThis.Loom = { run, runCapture, compileSource, VM, LoomSyntaxError, LoomRuntimeError }`。结果 `dist/loom.bundle.js` 是普通脚本，因此 `playground.html` 可以直接从 `file://` 打开，不需要服务器。

`tools/serve.mjs` 提供可选的本地静态服务器。`tests/playground.mjs` 用 `node:vm` + 假 DOM 加载 bundle 与内联脚本，逐个执行页面里嵌入的示例并检查状态栏为"运行成功"。

## 11. 测试策略

- `tests/run.mjs`：模块级与集成级测试（414 条），涵盖字面量、运算、作用域、闭包、循环、异常、类与继承、默认/剩余/展开参数、解构、尾调用、优化器、标准库、语法错误、运行时错误消息、调用栈、REPL 编译模式。
- `tests/examples.mjs`：运行每个 `examples/*.loom`，输出与 `tests/expected/*.out` 精确比较；`--update` 重新生成基准输出。
- `tests/playground.mjs`：浏览器页面的烟雾测试。
- `tools/verify-image.mjs`：独立解码 PNG（校验 CRC、解压、逐像素），与 PPM 源数据比对。
- `benchmarks/run.mjs`：基准测试并写入 `benchmarks/results.json`。
- `tools/coverage.mjs`：用 `coverage: true` 的 VM 跑完所有示例与基准（用 `compileFile` 编译，并提供 `resolveModule`/`compileModule`，所以模块示例也会跑，导入的模块 chunk 计入分母），汇总每条指令的命中情况（当前约 93%；`node tools/coverage.mjs` 会写出 `artifacts/coverage.json`）。它同时统计**指令级之外的 opcode 覆盖**：哪些指令至少执行过一次（当前 75/81），从未执行的写进 `coverage.json` 的 `opcodes.missing`（示例与基准没有用到 `SUPER_PROP`/`SUPER_SET`、`IMPORT` 等；`utf8.loom` 补上了位运算那几条，`crc32.loom` 补上了 `USHR` 与 `BIT_XOR`，`shapes.loom` 补上了 `CALL_SPREAD`、`GET_METHOD`、`IN` 与 `POW`，`sha256.loom` 补上了 `BIT_NOT`）。
- `tools/fuzz.mjs`：随机程序、随机 token 汤、与 JS 参考实现对比的算术表达式；任何内部错误或不一致都会存进 `artifacts/fuzz-failures/`。
- `tests/modules.mjs`：模块系统的 46 条测试（fixtures 在 `tests/fixtures/`）。

## 12. 已知限制与可行的扩展

- 没有整数类型与大整数；所有数字都是双精度浮点。
- 字符串拼接与 `+` 共用一个运算符，混合类型会被隐式字符串化，这一点在大型程序里可能掩盖错误（一种替代方案是要求显式 `str()`）。
- 列表/字符串越界报错而不是返回 `nil`，与部分脚本语言不同。
- 没有内建正则表达式（`examples/regex.loom` 是用 Loom 写的演示性引擎）；没有异步/并发，也没有包管理器。
- 没有垃圾回收的显式控制（交给 JS 运行时）；闭包形成环时由 JS GC 处理。
- 尾调用只在 `return f(...)` 且不在 `try`/`finally` 内时优化；深的非尾递归仍受 `maxFrames`（默认 4000）限制。
- 只有单继承，没有接口/抽象类；`instanceof` 是内置函数 `instanceOf(value, Class)` 而不是运算符（实例的类、父类链与静态侧都已支持）；类有 getter/setter（`get`/`set` 方法、静态 getter/setter），但没有私有字段语法（约定用 `_name`）。
- 模块支持重导出（`export { a as b } from "..."`、`export * from "..."`）与默认导出（`export default`）；导入缺失的命名导出绑定为 `nil`。
- 打包器只支持本仓库的模块写法，不是通用 ESM 打包器。
- 标准库中的 `readFile`/`writeFile` 由宿主注入，默认 VM 没有文件访问能力（演练场因此是安全的）。

## 13. 扩展指南（每类改动的清单）

改动通常要同时动代码、测试、文档和计数，`tools/audit.mjs` 与 `tools/ci.mjs` 会检查其中的大部分。

### 新增一个内置函数

1. `src/builtins.js`：用 `def('name', arity, (vm, args) => ...)` 注册；`arity` 是**最少**实参个数，多传的实参不会被拒绝（内置函数常被当作回调传给 `map`/`filter`，回调会收到 `(值, 下标)`）。
2. `tests/run.mjs`（或 `tests/modules.mjs`、示例、工具）里至少用到它——审计会检查每个内置都在测试/示例/工具中出现。
3. `docs/language.md` 的标准库表加一行（反引号写名字），审计会检查每个内置都在文档里出现。
4. 计数：`README.md` 的「N 条语言测试」、`REPORT.md` 的 `**N 个内置函数**` / `- **标准库**（N 个内置）` / 最终表格 `| 字节码指令 / 内置函数 / .loom 文件 | 81 / N / M |` 与版本表新行、`CHANGELOG.md` 顶部新节、`package.json` 与 `bin/loom.mjs` 的版本号。
5. `node tools/build.mjs` 重建 `dist/loom.bundle.js`（演练场用它），再跑 `node tools/ci.mjs`。

### 新增一条字节码指令

1. `src/opcodes.js` 追加（编号必须连续，`OP_NAMES` 自动生成）。
2. `src/compiler.js` 发射它；`src/vm.js` 的 `switch` 加 `case`（漏掉会得到 `unknown opcode N`）。
3. `src/optimizer.js` 的 `FOLDABLE_BINARY` 里加上它（如果常量折叠能处理）。
4. `docs/internals.md` 的指令表加一行（审计检查每条指令都出现）。
5. `tools/coverage.mjs` 会统计它有没有被执行；`README.md` 的「N 条指令」、`REPORT.md` 的 `**N 条字节码指令**` 与表格同步。

### 新增一个示例

1. `examples/name.loom`。
2. `node tests/examples.mjs --update` 生成 `tests/expected/name.out`（不要手写黄金输出）。
3. `README.md` 与 `docs/language.md` 的示例表各加一行（审计检查每个示例都在 README 里出现）。
4. 计数：示例数、`.loom` 文件数。

### 新增一个 CLI 子命令

1. `bin/loom.mjs`：`usage()` 加一行，分派链加分支。
2. `tests/cli.mjs`：用 `run([...], { input })` 起子进程，断言 stdout/stderr/退出码。
3. 文档：`README.md` 的命令列表、`docs/language.md` 的「快速运行」。

### 改计数时的坑

- 审计用正则 `(\d+) 个内置` 校验内置数，正文里别写「13 个内置示例」这种句子（会被当成内置数）；写「内置示例 13 个」。
- `README.md` 与 `REPORT.md` 的五项头条计数必须一致（审计检查）。
- 每次改完跑 `node tools/audit.mjs` 与 `node tools/ci.mjs`；`artifacts/` 下的覆盖率、模糊报告、统计、基准结果是生成物，一起提交。
### 文档改动（双语）

- 每份文档都有一个 `.en.md` 英文对照版：`README.md` ↔ `README.en.md`、`REPORT.md` ↔ `REPORT.en.md`、`docs/language.md` ↔ `docs/language.en.md`、`docs/cookbook.md` ↔ `docs/cookbook.en.md`、`docs/internals.md` ↔ `docs/internals.en.md`、`CHANGELOG.md`（英文）↔ `CHANGELOG.zh-CN.md`（中文）。改中文正文时同步改英文版，并保留标题下面那行语言切换链接（`**简体中文** | [English](…)` / `[简体中文](…) | **English**`）。
- 审计会检查：切换链接成对存在、英文版里的计数与中文版一致、英文参考文档提到全部内置函数与指令、英文 cookbook 的 `loom` 代码块能运行。