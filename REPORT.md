# Loom 项目报告

**简体中文** | [English](REPORT.en.md)

> 工作目录：`D:\Desktop\dunno`
> 项目：**Loom** —— 从零实现的编程语言（词法分析器 → 解析器 → 字节码编译器 → 窥孔优化器 → 栈式虚拟机 → 标准库 → CLI/REPL → 浏览器演练场）
> 当前版本：**2.115.0** ｜ 1218 条核心测试 + 46 条模块测试 + 73 条 CLI 测试 + 53 个黄金示例 + 13 个演练场示例 + 6 个 Loom 自测文件，全部通过
>
> 在线站点（GitHub Pages，`pages` 分支）：https://wbhlietue.github.io/loom/ ｜ [开始手册](https://wbhlietue.github.io/loom/manual.html) ｜ [演练场](https://wbhlietue.github.io/loom/playground.html)

---

## 0. 一句话总结

你给了我一个空文件夹，说"随便做什么，把 token 消耗完"。我先是从零造了一门完整的编程语言（Loom），然后进入循环迭代：位运算 → 三目表达式 → 复合赋值 → VM 优化 → finally → do-while/switch → 字符串插值 → 类 → 模块 → 覆盖率/模糊测试 → 更多用 Loom 写的作品 → 继承 → 窥孔优化器 → 标准库扩充 → 双变量 for-in → 演练场扩展 → 解构/参数模式/尾调用/静态方法/重导出 → 优化器融合与数字快速路径 → `??`/`?.`/`in`/可选 catch → 用 Loom 写的自测与五路模糊测试。每一轮都配套测试、文档、CHANGELOG 和 git 提交，并保持全套测试通过。

最终的量化规模：**226 个工程文件、约 34,100 行代码/测试/文档**（不含生成的 bundle、图像数据与 `.git`），**81 条字节码指令**、**121 个内置函数**、**125 个 `.loom` 源文件**、**约 7,075 行核心实现**。

---

## 1. 关于"消耗 5B token"

我需要继续诚实：一次会话有上下文与输出上限，平台也不会把计费数字告诉我，所以"把 5B 全部用完"我无法确证，也没有为了凑数而输出无意义内容。我能做、也确实做了的是：**把预算花在真正有产出、可验证的工程上**——从零造语言，再把它一轮轮打磨到有类、有继承、有模块、有优化器、有模糊测试、有覆盖率、有浏览器演练场、有自己生成的艺术作品。

如果你还要继续消耗，第 10 节列了下一批方向；任何一条都可以在这套已经跑通的代码与测试之上接着做。

---

## 2. 迭代记录（v1.0 → v2.93.0）

| 版本 | 主题 | 新增测试 |
| --- | --- | --- |
| 1.0.0 | 语言核心：词法、解析、字节码编译器、VM、标准库、CLI、REPL、测试、示例、演练场、光线追踪 | 109 |
| 1.1.0 | 位运算 `& \| ^ ~ << >>`、三目 `? :`、复合赋值 `+= -= …`、`DUP2` | +19 → 129 |
| 1.2.0 | VM 热路径优化：闭包调用不再分配实参数组、缓存当前 Chunk、全局单次查找、真值判断内联 | 保持 129 |
| 1.3.0 | `finally`（`TRY_FINALLY` / `RETHROW`，保留原始错误类型与调用栈） | +22 → 151 |
| 1.4.0 | `do ... while` 与 `switch`（贯穿、`default`、`break`/`continue` 语义） | +21 → 172 |
| 1.5.0 | 双引号字符串插值 `${expr}`（可嵌套模板、可跨行、错误行号offset） | +17 → 189 |
| 1.6.0 | 类、实例、`this`、绑定方法（`BoundMethod`）、实例的映射式操作 | +19 → 210 |
| 1.7.0 | 模块系统：`import "path" as name;` / `export`，模块编译为函数 chunk、缓存、循环导入检测 | +9 模块测试 |
| 1.8.0 | 指令覆盖率（`VM({coverage:true})` + `tools/coverage.mjs`）与模糊测试（`tools/fuzz.mjs`，现为四种模式） | 保持 210 |
| 1.9.0 | 用 Loom 写的作品：Markdown→HTML 渲染器、Brainfuck 解释器、迷你 Lisp 解释器 | 示例 10 → 13 |
| 1.10.0 | 单继承 `extends`、`super(...)`、`super.method(...)`、`GET_METHOD` | +14 → 224 |
| 1.11.0 | 窥孔优化器（常量折叠、死代码删除、跳转清理）；fuzzer 抓到并修复 `TRY` 目标未重映射的 bug | +5 → 229 |
| 1.12.0 | 标准库扩充：`replace/indexOf/lastIndexOf/reverse/sum/flatten/entries/fromEntries/sign/trunc/clamp/toFixed` | +12 → 241 |
| 1.13.0 | 双变量 `for (k, v in ...)`（`ITER_PAIR`） | +8 → 249 |
| 1.14.0 | 演练场新增 3 个示例（类与继承、插值、控制流），共 9 个内嵌示例 | 9/9 |
| 1.15.0 | `let`/`const` 解构声明（列表/映射模式）；`tools/ci.mjs` 一键验证流水线 | +15 → 264 |
| 1.16.0 | `examples/regex.loom`：用 Loom 写的正则引擎（回溯匹配、字符类、分组、量词、锚点） | 示例 13 → 14 |
| 1.17.0 | 尾调用优化（`CALL_TAIL`），尾递归/互递归不再增长调用栈；新增 `tailrec` 基准 | +11 → 275 |
| 1.18.0 | 全局变量改为单元并缓存于指令（`GET_GLOBAL`/`SET_GLOBAL`），`const` 变成单元标志 | +4 → 279 |
| 1.19.0 | 默认参数（`ARG_COUNT`、`minArity`、`paramOffset`），默认表达式可为调用时求值 | +12 → 291 |
| 1.20.0 | 剩余参数 `...name`（`restSlot`、列表收集多余实参，方法不含 `this`） | +10 → 301 |
| 1.21.0 | 展开调用 `...expr`（`CALL_SPREAD`/`LIST_APPEND`/`LIST_SPREAD`），支持混用与多次展开 | +10 → 311 |
| 1.22.0 | 静态方法 `static name(...)`（独立方法表、沿继承链查找、与实例方法可同名） | +8 → 319 |
| 1.23.0 | 标准库扩充：`findIndex/unique/sortBy/groupBy/chunk/zip/take/drop/merge/trimStart/trimEnd/padStart/padEnd` | +18 → 337 |
| 1.24.0 | 解构赋值（列表/映射模式）、映射字面量简写 `{x, y}` | +13 → 350 |
| 1.25.0 | 命名导入 `import { a } from` 与导出列表 `export { a, b }`；模块测试 9 → 13 | 模块 +4 |
| 1.26.0 | `examples/vm.loom`：用 Loom 写的迷你栈式虚拟机（汇编器 + `VM` 类），跑阶乘/素数/斐波那契 | 示例 14 → 15 |
| 1.27.0 | C 风格 `for (init; cond; update)`（`init` 作用域覆盖循环、`continue` 跳 update） | +12 → 362 |
| 1.28.0 | 方法调用优化：`CALL` 直接建方法帧；绑定方法也参与尾调用；新增 `methods` 基准 | +3 → 365 |
| 1.29.0 | 模糊测试新增第四路：集合内建（take/drop/chunk/unique/reverse/sort/zip/sortBy/sum/len）对比 JS 参考实现；10,000 轮零失败 | 测试数不变 |
| 1.30.0 | 演练场新增「现代语法」与「继承与静态工厂」两个示例，共 11 个内嵌示例 | 11/11 |
| 1.31.0 | 实例绑定方法缓存（`methodCache`），`a.m == a.m`；写同名字段时失效 | +9 → 374 |
| 1.32.0 | 重导出：`export { a } from` / `export * from`（`MAP_MERGE`）；模块测试 13 → 18 | 模块 +5 |
| 1.33.0 | 嵌套解构模式、映射重命名 `{x: a}`、模式默认值、缺失元素绑定 `nil`（`INDEX_GET_SOFT`） | +18 → 393 |
| 1.34.0 | `tools/stats.mjs` 工程统计工具 + README/REPORT 数字刷新（87 文件 / ~11,980 行 / 64 指令 / 74 内置） | 测试数不变 |
| 1.35.0 | 参数解构（列表/映射/嵌套模式与默认值），解构参数与默认值序言按顺序交错生成 | +13 → 406 |
| 1.36.0 | 用 Loom 写的自测套件 `tests/loom/*.loom`（约 135 个 assert）+ `tests/loom.mjs` 运行器，接入 `npm test` 与 CI | 自测 6 文件 |
| 1.37.0 | VM 数字运算快速路径 + 窥孔优化器融合增量赋值（`ADD/SUB_*_IMM`，4 条新指令） | +8 → 414 |
| 1.38.0 | 空值合并 `??`（只把 `nil` 当缺失，短路，优先级在 `? :` 与 `or` 之间） | +10 → 424 |
| 1.39.0 | 成员测试 `in`（映射键/实例字段/列表结构相等/字符串子串；`IN` 指令） | +9 → 433 |
| 1.40.0 | `examples/nbody.loom`：N 体模拟（辛欧拉积分）输出 SVG 轨迹（`artifacts/nbody.svg`） | 示例 15 → 16 |
| 1.41.0 | 可选链 `?.`（属性、下标、可选调用/展开调用；基值为 `nil` 时跳过实参求值） | +9 → 442 |
| 1.42.0 | 可选 catch 绑定 `catch { ... }`；修复优化器跨跳转目标折叠常量的 bug；自测扩展覆盖新特性 | +6 → 449 |
| 1.43.0 | 模糊测试第五路：布尔/空值/条件表达式（`??`、`and`、`or`、`?:`）对比 JS 参考实现；程序生成器加入 `??`/`in`/`?.` | 测试数不变 |
| 1.44.0 | 示例 `queens.loom`（N 皇后回溯）与 `dijkstra.loom`（最短路径） | 示例 16 → 18 |
| 1.45.0 | 报告与 README 全面刷新（能力清单、验证块、最终数字、后续方向） | 测试数不变 |
| 1.46.0 | 默认导出 `export default expr;` 与默认导入 `import name from "..."`；模块测试 18 → 21 | 模块 +3 |
| 1.47.0 | 带标签的循环：`name: for (...)` + `break name`/`continue name`（跨 finally/处理器展开） | +9 → 458 |
| 1.48.0 | 空值赋值 `x ??= expr`（短路；属性/下标目标只求值一次；右结合） | +15 → 473 |
| 1.49.0 | 示例 `sudoku.loom`（9×9 回溯求解）；演练场 modern 示例加入 `??`/`?.`/`??=`/`in`/标签循环；自测扩展 | 示例 18 → 19 |
| 1.50.0 | 模糊测试程序生成器扩展：解构声明/赋值、`??=`、标签循环、默认/剩余参数与展开调用；6,000 轮零失败 | 测试数不变 |
| 1.51.0 | 命令行/REPL 端到端测试 `tests/cli.mjs`（15 条），接入 `npm test` 与 CI（10 步） | CLI +15 |
| 1.52.0 | CLI 新增 `loom test [dir|files...]` 命令（默认 `tests/loom`，逐文件 ok/FAIL 与汇总）；CLI 测试 +4 → 19 | CLI +4 |
| 1.53.0 | `for ... in` 支持模式循环变量 `for ([a, b] in pairs)` / `for ({x} in items)`（嵌套与默认值、每轮新单元） | +9 → 482 |
| 1.54.0 | REPL 命令 `.load <file>`（在当前会话加载并运行文件）；CLI 测试 +3 → 22 | CLI +3 |
| 1.55.0 | 标准库新增 `parseJson`/`toJson`（缩进、循环引用与非有限数字检查）；新增 `benchmarks/forin.loom` | +16 → 498 |
| 1.56.0 | 默认导出支持带名字的声明 `export default fn f() {}` / `export default class C {}`；模块测试 21 → 23 | 模块 +2 |
| 1.57.0 | 类支持 getter/setter（继承、get-only 写入报错、in 可见）；自测加 4 条断言 | +15 → 513 |
| 1.58.0 | 导入/导出别名：`import { a as b }`、`export { a as b }`、`export { a as b } from` | 模块 +3 → 26 |
| 1.59.0 | 示例 `sortviz.loom`：插入排序 4 个快照渲染为 `artifacts/sort.svg` | 示例 19 → 20 |
| 1.60.0 | 静态访问器 `static get/set`（继承、`in` 支持类、无 setter 写入仍报错） | +7 → 520 |
| 1.61.0 | GitHub Pages 站点：`pages` 分支的产品介绍页 + 开始手册 + 在线演练场 | 站点发布 |
| 1.62.0 | 类表达式 `class { ... }` / `class Named { ... }` / `class extends Base`；自测加 2 条断言 | +8 → 528 |
| 1.63.0 | 标准库新增 `avg`/`count`/`minBy`/`maxBy`/`mapValues`/`mapKeys`（内置 76 → 82） | +12 → 540 |
| 1.64.0 | 命名函数表达式 `fn fact(n) { ... }`（名字绑定在当前作用域，可递归） | +8 → 548 |
| 1.65.0 | 列表/映射字面量展开（`[0, ...xs]`、`{...base, a: 1}`）；新增 `MAP_SPREAD`（69 → 70 指令） | +14 → 562 |
| 1.66.0 | 解构赋值支持默认值 `[a, b = 5] = [1]`（懒求值、可嵌套、映射重命名形式） | +9 → 571 |
| 1.67.0 | 解构剩余收集 `let [a, ...rest] = xs`（声明/赋值/for-in/参数模式）；新增 `LIST_REST`（70 → 71 指令） | +13 → 584 |
| 1.68.0 | 映射模式剩余收集 `let {a, ...rest} = obj`（声明/赋值/for-in/参数）；新增 `MAP_REST`（71 → 72 指令） | +13 → 597 |
| 1.69.0 | 映射字面量计算键 `{[k]: v}`（顺序覆盖、与展开/简写混用、解构目标拒绝） | +12 → 609 |
| 1.70.0 | 模糊测试生成器扩展到新语法（默认/剩余解构、展开字面量、计算键、类表达式与访问器、命名函数表达式、JSON）；11,000 轮零失败 | 测试数不变 |
| 1.71.0 | 默认导出别名 `export { x as default }` 与 `import { default as x }`；新增 `props.loom` 基准；模块测试 26 → 29 | 模块 +3 |
| 1.72.0 | 标准库新增 `replaceFirst`/`lines`/`repeat`/`insert`/`removeAt`（内置 82 → 87） | +17 → 626 |
| 1.73.0 | CLI 新增 `loom eval "code"`（别名 `-e`）；CLI 测试 22 → 29 | CLI +7 |
| 1.74.0 | 新增 `tools/audit.mjs` 文档/代码一致性审计（16 项检查）并接入 CI（11 步） | 工具 +1 |
| 1.75.0 | 示例 `calc.loom`：分词器 + 递归下降四则运算计算器 | 示例 20 → 21 |
| 1.76.0 | 类字段初始化 `x = expr;`（父类先执行、init 之前、可用 this、每实例重新求值） | +14 → 640 |
| 1.77.0 | `defer expr;`（函数退出时后进先出执行；覆盖正常返回/提前返回/异常）；新增 `RUN_DEFERS`（72 → 73 指令） | +11 → 651 |
| 1.78.0 | 静态字段 `static x = expr;`（类创建时求值、共享、继承查找、赋值遮蔽父类） | +9 → 660 |
| 1.79.0 | 模糊测试生成器扩展：类字段/静态字段/getter、`defer`（含异常路径）；11,000 轮零失败 | 测试数不变 |
| 1.80.0 | 自增/自减 `x++`/`++x`/`x--`/`--x`（变量/属性/下标目标，后缀返回旧值） | +17 → 677 |
| 1.81.0 | 标准库新增 `flatMap`/`partition`/`findLast`/`findLastIndex`/`sumBy`（内置 87 → 92） | +17 → 694 |
| 1.82.0 | `ADD` 字符串快速路径（concat 基准 best-of-7 22.3–23.3 ms vs 23.6–24.4 ms）；新增 `concat`/`native` 基准 | +4 → 698 |
| 1.83.0 | 自定义 `str()` 方法：`str()`/`print()`/`error()`/字符串拼接与插值使用实例的自定义表示 | +15 → 713 |
| 1.84.0 | 短路赋值 `||=` 与 `&&=`（按 Loom 真值规则、右侧惰性求值、目标只求值一次） | +21 → 734 |
| 1.85.0 | 示例 `hash.loom`：djb2 字符串哈希 + 十六进制 + 哈希桶分组 | 示例 21 → 22 |
| 1.86.0 | 多声明符 `let a = 1, b = 2;`（顺序初始化、可混解构、for 初始化、export 多个名字） | +11 → 745；模块 +1 → 30 |
| 1.87.0 | 内置 `instanceOf(value, Class)`（沿继承链判断实例，内置 92 → 93） | +12 → 757 |
| 1.88.0 | `case 1, 2, 3:` 多值 case 标签（等价多个 case 共享语句，标签按序求值） | +9 → 766 |
| 1.89.0 | 示例 `bank.loom`：类字段/静态计数/自定义 `str()`/`defer`/`instanceOf` 的账本 | 示例 22 → 23 |
| 1.90.0 | 基准运行器 `--repeat N`（取最好成绩、`results.json` 记录 repeat）；README 模块测试数 29 → 30 | 工具增强 |
| 1.91.0 | `for (let x in ...)` / `for (const x in ...)` 带声明的循环变量（含 `let i, x in` 与模式） | +12 → 778 |
| 1.92.0 | 内置 `format(template, ...args)`（`{}`/`{N}` 占位符、`{{`/`}}` 转义，内置 93 → 94） | +16 → 794 |
| 1.93.0 | 自定义可迭代对象：类定义 `iter()`，`for..in` 迭代其返回值；新增 `ITER_PREP`（73 → 74 指令） | +11 → 805 |
| 1.94.0 | 静态上下文里的 `super.method()`（查父类静态方法、不传接收者）；静态方法里 `super(...)` 编译报错 | +11 → 816 |
| 1.95.0 | 解构 `catch` 绑定（`catch ({code})`/`catch ([a, b])`，含嵌套/默认值/剩余） | +13 → 829 |
| 1.96.0 | 内置 `exit(code?)`：结束程序并设置退出码（不可捕获、跳过 finally/defer）；CLI 测试 29 → 37 | 核心 +7 → 836 |
| 1.97.0 | 示例 `base64.loom`：Loom 实现 Base64 编解码（与 Node Buffer 结果逐条一致） | 示例 23 → 24 |
| 1.98.0 | 内置 `input()`：按行读取标准输入（EOF 返回 nil，CLI 提供）；CLI 测试 37 → 41 | 核心 +1 → 837 |
| 1.99.0 | 无初值 `let x;`（初始 nil，可赋值；const/解构仍需初值） | +10 → 847 |
| 2.0.0 | 里程碑发布（纯增量、无破坏性改动）：类字段/静态/访问器/`super`/`str()`/`iter()`/`defer`/解构 catch/多值 case/`++`/`||=`/多声明符/`format`/`input`/`exit` 等；审计工具与站点 | 测试数不变 |
| 2.1.0 | `format` 宽度/对齐说明（`{:>6}`/`{:<6}`/`{:^6}`/`{:04}`，可与索引组合） | +14 → 861 |
| 2.2.0 | 示例 `fractal.loom`：递归二叉树 → SVG（cos/sin、format、writeFile） | 示例 24 → 25 |
| 2.3.0 | REPL `.time` 命令：切换每次求值的计时输出（`.help` 列出） | CLI 41 → 44 |
| 2.4.0 | `split(str, sep, limit?)` 限制分段数；`contains` 支持列表（深相等）与映射（按键） | +15 → 876 |
| 2.5.0 | 示例 `maze.loom`：递归回溯迷宫生成 + BFS 最短路径（ASCII 输出） | 示例 25 → 26 |
| 2.6.0 | 映射/实例迭代快照：`for..in` 从 O(n²) 降到 O(n)（108.9 ms → 15.5 ms，1 万键）；新增 `ITER_KEYS`/`ITER_ENTRIES`（74 → 76 指令） | +9 → 885 |
| 2.7.0 | 命名空间导入 `import * as ns from`；导入绑定改为导出映射的副本；点号后可写关键字（`ns.default`） | 核心 +4 → 889；模块 +5 → 35 |
| 2.8.0 | 默认 + 命名混合导入 `import d, { a, b as c } from`（一次 IMPORT 绑定多名字） | 模块 +4 → 39 |
| 2.9.0 | `toJson` 支持实例：默认按字段序列化，类里可定义 `toJson()` 覆盖；检测循环引用 | +8 → 897 |
| 2.10.0 | 可选调用 `f?.(args)`（nil 时跳过实参求值，支持展开实参） | +9 → 906 |
| 2.11.0 | `export * as ns from` 重导出命名空间（导出映射的副本，无本地绑定） | 模块 +4 → 43 |
| 2.12.0 | 宿主内置 `appendFile` 与 `exists`（新 VM 钩子 `appendFile`/`fileExists`） | 内置 96 → 98；CLI 44 → 46 |
| 2.13.0 | 数字字面量：`0x`/`0b`/`0o` 进制前缀与 `_` 分隔符（十进制、进制、指数都可用） | +15 → 921 |
| 2.14.0 | 带标签的块 `name: { ... break name; }`（块不算循环，`continue` 跳过块） | +9 → 930 |
| 2.15.0 | 内置 `at(x, i)`（支持负下标）、`first(x)`、`last(x)` | 内置 98 → 101；核心 +11 → 941 |
| 2.16.0 | 映射读取单次哈希（`GET_PROP`/`indexGet` 用 `Map.get` + undefined 判定）：props 基准 ~159 → ~140 ms | +5 → 946 |
| 2.17.0 | 优化器融合 `CONST k; INDEX_GET` → `INDEX_CONST`（指令 76 → 77）；新基准 index.loom（~137 → ~135 ms） | 核心 +6 → 952；CLI +1 → 47 |
| 2.18.0 | 示例 `astar.loom`：A* 与 Dijkstra 对比（同一网格，代价 18，访问 30 vs 57 节点） | 示例 26 → 27 |
| 2.19.0 | 内置 `seedRandom(n)`：让 `random()` 改用确定性 Park–Miller 生成器 | 内置 101 → 102；核心 +9 → 961 |
| 2.20.0 | 宿主内置 `listDir(path)`（排序名字列表）与 `makeDir(path)`（递归建目录） | 内置 102 → 104；CLI 47 → 49 |
| 2.21.0 | `unique` 对列表/映射改用深相等去重（与 `==` 一致）；基本值仍走 `Set` | +7 → 968 |
| 2.22.0 | 数学内置 `log`/`exp`/`log2`/`log10`/`asin`/`acos`/`atan`/`hypot(...)` | 内置 104 → 112；核心 +8 → 976 |
| 2.23.0 | 审计工具 16 → 20 项检查（示例黄金输出/README 列表、每个内置都有测试）；补 `tan`/`atan2`/`clock` 测试 | +2 → 978 |
| 2.24.0 | 内置 `argv()`：`loom run file.loom a b` 的额外参数（副本、默认为 `[]`） | 内置 112 → 113；CLI 49 → 51 |
| 2.25.0 | 新命令 `loom check <files...>`（只编译不运行）；缺文件改为干净报错（不再抛 Node 栈） | CLI 51 → 57 |
| 2.26.0 | `switch` 的 `case 值 when 条件` 守卫（只在相等成立后求值，假则继续下一个标签） | +7 → 985 |
| 2.27.0 | 模糊测试器新增 `switch` 生成（多值标签、`when` 守卫、可选贯穿、`default`） | 测试数不变 |
| 2.28.0 | 示例 `todo.loom`：JSON 文件持久化的待办清单（toJson/parseJson + 文件 I/O 往返） | 示例 27 → 28 |
| 2.29.0 | 示例 `idioms.loom`：语言惯用法速查（解构/闭包/守卫/标签块/defer/类与 iter/可选链/JSON/进制） | 示例 28 → 29 |
| 2.30.0 | 实例属性写入缓存访问器查找（`findAccessors`），新基准 setprop（~63 → ~60 ms） | +6 → 991 |
| 2.31.0 | `format` 支持小数精度 `{:.2}`，可与宽度/对齐/0 填充组合 | +12 → 1003 |
| 2.32.0 | `format` 支持 `x`/`X`/`b`/`o` 进制与 `f` 定点类型（`{:x}`、`{:04x}`、`{:.2f}`） | +10 → 1013 |
| 2.33.0 | `count(str, pattern)` 统计子串（不重叠）；`starts`/`ends` 支持列表前缀/后缀（深相等） | +10 → 1023 |
| 2.34.0 | `super.name` 读取（getter 用 `this` 调用、方法返回绑定方法；静态上下文查静态 getter/字段/方法）；新指令 `SUPER_PROP`（77 → 78 指令） | +9 → 1032 |
| 2.35.0 | `docs/cookbook.md`（16 个食谱、14 个可运行 `loom` 代码块）；审计新增「cookbook 代码块可编译并运行」检查（20 → 21 项） | 文档 +1，审计 +1 |
| 2.36.0 | `super.name = v` 写入（父类 setter 或实例字段；复合赋值经父类 getter 读取）；新指令 `SUPER_SET`（78 → 79 指令） | +6 → 1038 |
| 2.37.0 | `super.name++`/`++super.name` 与 `super.name ??= v`/`||= v`/`&&= v`（经父类 getter 读、`SUPER_SET` 写） | +6 → 1044 |
| 2.38.0 | 副作用导入 `import "路径";`（只求值不绑定；仍按路径缓存，重复导入只运行一次） | 模块 +3 → 46 |
| 2.39.0 | REPL `.reset`（丢弃全局变量，换新 VM）；修复管道输入下 `.exit` 后 `ERR_USE_AFTER_CLOSE` 崩溃 | CLI 57 → 60 |
| 2.40.0 | 示例 `turing.loom`：转移表即数据的图灵机解释器（二进制加一 3 步、一元加一 4 步、无规则停机） | 示例 29 → 30 |
| 2.41.0 | 多行字符串 `"""..."""`（可跨行、保留缩进、支持转义与 `${}` 插值） | +9 → 1053 |
| 2.42.0 | 示例 `diff.loom`：行级 diff（LCS 表 + 回溯，输出 `-`/`+`/空格 前缀） | 示例 30 → 31 |
| 2.43.0 | 新命令 `loom time <file> [args...]`（运行并把耗时打到 stderr）；试过的 `CALL_GLOBAL` 融合实测慢 3–6%，已回退 | CLI 60 → 64 |
| 2.44.0 | 示例 `huffman.loom`：霍夫曼编码全流程（频次→前缀树→编码表→编码/解码往返） | 示例 31 → 32 |
| 2.45.0 | 链式比较 `a < b < c` / `a == b == c`（中间操作数只求值一次、短路、结果为布尔） | +9 → 1062 |
| 2.46.0 | `**` 幂运算符（右结合、比 `*` 高、`-2 ** 2 = -4`，常量折叠）；新指令 `POW`（79 → 80 指令） | +11 → 1073 |
| 2.47.0 | `**=` 复合赋值（变量/属性/下标）与 `not in` 运算符（列表/映射/字符串） | +10 → 1083 |
| 2.48.0 | `&&` / `||` 作为 `and` / `or` 的别名（同优先级、同短路、同返回值） | +7 → 1090 |
| 2.49.0 | 内置 `stackTrace()`：当前调用栈（最内层在前，`at name (line N)`，与错误帧同格式）；内置 113 → 114 | +6 → 1096 |
| 2.50.0 | 食谱新增 2 个（运算符小抄、调试与栈回溯），共 18 个食谱 / 16 个可运行 `loom` 代码块 | 文档 +2 食谱 |
| 2.51.0 | 示例 `csv.loom`：CSV 解析（引号/转义）与对齐报表（列宽、`-+-` 分隔线、合计与平均） | 示例 32 → 33 |
| 2.52.0 | `loom test` 与 Loom 自测报告实际执行的断言数（`vm.assertCount`；`runCapture` 返回 vm） | CLI 64 → 66 |
| 2.53.0 | 示例 `perceptron.loom`：感知机学习 AND（6 轮收敛，权重 [0.2, 0.1]，偏置 -0.2，4/4 正确） | 示例 33 → 34 |
| 2.54.0 | 内置函数忽略多余实参（与用户函数一致，实参不足仍报错）；`map(xs, str)` 等可直接用内置函数作回调 | +7 → 1103 |
| 2.55.0 | 示例 `markov.loom`：二元马尔可夫链（学习词转移 + `seedRandom` 可复现生成） | 示例 34 → 35 |
| 2.56.0 | `sortBy` 支持列表键（逐项比较、多关键字排序） | +6 → 1109 |
| 2.57.0 | 示例 `heap.loom`：二叉最小堆（push/pop/堆排序 + 优先队列任务调度） | 示例 35 → 36 |
| 2.58.0 | 新增内置 `takeWhile(x, fn)` / `dropWhile(x, fn)`（列表或字符串，按谓词切分前缀）；内置 114 → 116 | +9 → 1118 |
| 2.59.0 | `unique(list, keyFn?)`：按键去重、保留每组第一个元素（键同样支持深相等） | +7 → 1125 |
| 2.60.0 | 基准运行器新增 `--compare FILE`：每行打印相对旧 `results.json` 的耗时变化百分比 | 工具增强 |
| 2.61.0 | 覆盖率工具新增 opcode 覆盖统计（64/80 条指令在示例/基准中出现，缺失列表写入 `coverage.json`） | 工具增强 |
| 2.62.0 | 示例 `matrix.loom`：矩阵乘法/转置/单位阵/余子式与递归行列式 | 示例 36 → 37 |
| 2.63.0 | `repeat` 支持列表；`indexOf`/`lastIndexOf` 支持列表（深相等查找，`start` 可负） | +8 → 1133 |
| 2.64.0 | 修复 `groupBy`：列表/映射键按深相等分组（与 `unique`/`count`/`contains` 一致），保留每组第一个键实例 | +6 → 1139 |
| 2.65.0 | 示例 `trie.loom`：前缀树类（插入去重、`contains`、`startsWith`、字典序输出） | 示例 37 → 38 |
| 2.66.0 | C 风格 `for` 的 init/update 支持逗号分隔表达式列表（`Sequence` 节点；逗号仍不是通用运算符） | +6 → 1145 |
| 2.67.0 | 示例 `utf8.loom`：手写 UTF-8 编解码（位运算、`ord`/`chr`、十六进制转储）；opcode 覆盖 64 → 68/80 | 示例 38 → 39 |
| 2.68.0 | 新增运算符 `>>>`（无符号右移）与 `>>>=`，新指令 `USHR`（80 → 81 条指令） | +9 → 1154 |
| 2.69.0 | 示例 `crc32.loom`：CRC-32 查表实现（`>>>`、标准测试向量校验）；opcode 覆盖 68 → 70/81 | 示例 39 → 40 |
| 2.70.0 | 示例 `shapes.loom`：类与继承（`super`、`str()`、`**`、展开调用、`try/finally`）；opcode 覆盖 70 → 74/81 | 示例 40 → 41 |
| 2.71.0 | 支持首行 shebang（`#!/usr/bin/env loom run`），后续行号不变 | +5 → 1159 |
| 2.72.0 | `loom test` 汇总行追加断言总数（`5 passed, 0 failed, 211 asserts`） | CLI 66 → 67 |
| 2.73.0 | 示例 `bignum.loom`：任意精度整数（数字列表 + `add`/`mulSmall`，`2^100`/`50!`/`fib(100)`） | 示例 41 → 42 |
| 2.74.0 | 模糊测试新增 `--seeds N` 多种子战役（子进程 + 汇总，CI 改用 `--seeds 2`）；50,000 次迭代三 seed 干净 | 工具增强 |
| 2.75.0 | 示例 `sha256.loom`：手写 SHA-256（填充/调度/64 轮压缩，摘要与 Node `crypto` 一致）；opcode 覆盖 74 → 75/81；另记录一次回退的 `handlers` 懒分配实验 | 示例 42 → 43 |
| 2.76.0 | 模糊测试新增第六路：字符串流水线差分（upper/lower/trim/reverse/repeat/pad/replace/slice/split+join 对比 JS） | 工具增强 |
| 2.77.0 | 错误信息打印出错源码行（语法错误带 `^` 列指示）；`Chunk.file` + 调用栈帧带 `file`，跨模块不指错行 | CLI 67 → 69 |
| 2.78.0 | 模块示例对 `stats.loom` / `stats-lib.loom`；`compileFile` 自动识别模块（`loom run` 可直接运行模块文件）；示例测试支持 `import` | 示例 43 → 45，CLI 69 → 71 |
| 2.79.0 | 示例 `unionfind.loom`：并查集（路径压缩 + 按秩合并 + 连通分量） | 示例 45 → 46 |
| 2.80.0 | 食谱新增 2 个（位运算与无符号值、多关键字排序/按键去重/深键分组），共 20 个食谱 / 18 个可运行代码块 | 文档 +2 食谱 |
| 2.81.0 | 模糊测试新增第七路：映射内建差分（keys/values/entries/has/del/merge/mapValues/mapKeys/fromEntries 对比 JS Map） | 工具增强 |
| 2.82.0 | 演练场新增 2 个示例（并查集、SHA-256），嵌入式示例 11 → 13；README 覆盖率数字更新为 93.6% | 演练场示例 11 → 13 |
| 2.83.0 | 示例 `bst.loom`：二叉搜索树（插入去重、`contains`、中序遍历、`min`/`max`、高度） | 示例 46 → 47 |
| 2.84.0 | 审计新增「演练场示例数在 playground.html / README / REPORT 之间一致」检查（21 → 22 项）；修正 README（演练场内置示例 11 → 13）与 internals（模块测试 13 → 46 条）的过期数字 | 审计 21 → 22 |
| 2.85.0 | 审计新增「README 与 REPORT 的五项头条计数一致」检查（22 → 23 项） | 审计 22 → 23 |
| 2.86.0 | `loom repl file.loom` 先加载文件再进入交互（`loaded <file>`，失败时报告源码行） | CLI 71 → 73 |
| 2.87.0 | `defer { ... }` 块形式（多语句、LIFO、return/throw 都执行） | 核心测试 1159 → 1165 |
| 2.88.0 | 示例 `lzw.loom`：LZW 压缩/解压（字符串字典，含 `previous + previous[0]` 特例，往返校验） | 示例 47 → 48 |
| 2.89.0 | 示例 `date.loom`：公历日期算术（days-from-civil / civil-from-days、闰年、星期） | 示例 48 → 49 |
| 2.90.0 | 新增内置 `parseInt(text, radix = 10)`（严格 2..36 进制解析）；内置 116 → 117 | 核心测试 1165 → 1172 |
| 2.91.0 | internals 修正两条过期限制说明（getter/setter、重导出/默认导出）；新增「扩展指南」清单（内置/指令/示例/CLI 子命令） | 文档 |
| 2.92.0 | 覆盖率工具支持模块（`compileFile` + 模块加载器，模块 chunk 计入分母）：IMPORT 被覆盖，opcode 75 → 76/81；修正自测运行器把负面检查算成“文件”的计数（6 → 5 文件 + 1 负面检查）；审计新增「自测文件数一致」检查（23 → 24 项） | 审计 23 → 24 |
| 2.93.0 | 双语文档：README / REPORT / docs 各加 `.en.md` 英文对照版（标题下一行语言切换链接）；审计新增 14 项英文版检查（24 → 38 项）；修正 README 的过期数字 | 文档双语 |
| 2.94.0 | 双语站点：`index.en.html` / `manual.en.html` / `playground.en.html` + 每页导航栏语言切换；`tests/playground.mjs` 两个页面都跑（26/26）；审计新增 2 项（38 → 40 项）；站点过期数字修正 | 站点双语 |
| 2.95.0 | 中文更新日志 `CHANGELOG.zh-CN.md`（195 个版本小节全部译成中文）；审计新增「版本序列一致」检查（40 → 41 项） | 文档双语补齐 |
| 2.96.0 | `format` 新增 `e`（指数）与 `g`（有效数字）两种类型，支持宽度/对齐/补零 | 核心测试 1172 → 1179 |
| 2.97.0 | 示例 `kmp.loom`：KMP 字符串匹配（前缀函数、KMP 搜索、朴素搜索对照） | 示例 49 → 50 |
| 2.98.0 | 示例 `avl.loom`：AVL 自平衡二叉搜索树（旋转、高度、平衡校验）；审计新增「英文 REPORT 版本表行」检查（41 → 42 项） | 示例 50 → 51 |
| 2.99.0 | 新增内置 `windows(list, n)`（滑动窗口）与 `unzip(rows)`（转置）；内置 117 → 119 | 核心测试 1179 → 1187 |
| 2.100.0 | 模糊测试第八路：字符串谓词与检索差分（contains/starts/ends/indexOf/lastIndexOf/at/replaceFirst/chars 对比 JS） | 工具增强 |
| 2.101.0 | `format` 新增符号标志（`+`/空格）与 `d` 类型；修复负数补零时符号位置（`{:06}` 对 -42 → `-00042`） | 核心测试 1187 → 1196 |
| 2.102.0 | 属性读取快路径：无访问器的类跳过 `findGetter()` 链遍历，字段读取合并为一次 `fields.get`；`methods.loom` best-of-9 约 -8% | 性能 |
| 2.103.0 | 属性写入快路径：无访问器的类跳过 `findAccessors()`，方法缓存为空时不 `delete`；`setprop.loom` best-of-9 约 -5% | 性能 |
| 2.104.0 | 食谱新增 2 个（windows/unzip 窗口与转置、parseInt/format 进制与格式化），共 22 个食谱 / 20 个可运行代码块 | 文档 +2 食谱 |
| 2.105.0 | 新增内置 `eval(source)`（当前 VM 里编译执行，共享全局，返回最后一个表达式的值）；VM 增加 `options.compileSource` 钩子与 `vm.evaluate()`；内置 119 → 120 | 核心测试 1196 → 1205 |
| 2.106.0 | 示例 `accessors.loom`（访问器 / `super` 访问器 / finally 重抛 / 全局复合赋值）与 `stats-all.loom`（`export * from` 重导出）；**opcode 覆盖达到 81/81** | 示例 51 → 53 |
| 2.107.0 | 第六个自测文件 `tests/loom/extras.loom`（parseInt / windows / unzip / format 类型 / defer / eval / 宽松内置作回调）；`parseInt` 支持 `0x`/`0b`/`0o` 前缀 | 自测断言 211 → 247，核心测试 1205 → 1208 |
| 2.108.0 | 审计新增 6 项检查（42 → 48）：标准库表每一行都必须是真实内置（中英各 72 行）；四份文档都要写出实际自测文件数（6 个） | 审计 42 → 48 项 |
| 2.109.0 | 新增内置 `env(name, fallback = nil)`（读宿主环境变量）；VM 增加 `options.getEnv` 钩子；内置 120 → 121 | 核心测试 1208 → 1211 |
| 2.110.0 | 模糊测试第九路：较新内置差分（windows / unzip / parseInt / format 对比 JS） | 工具增强 |
| 2.111.0 | 字符串转义新增 `\b`/`\f`/`\v` 与码位转义 `\xHH`/`\uHHHH`/`\u{...}`（共用 `decodeEscape()`） | 核心测试 1211 → 1218 |
| 2.112.0 | REPORT「验证结果」示例块与「如何验证」命令清单刷新为真实最终数据（6 自测文件 / 247 断言 / 26 演练场 / 九路 fuzz / 92.3%）；审计新增 2 项检查盯住该块 | 审计 48 → 50 项 |
| 2.113.0 | 修复 Windows 全新 clone 因 CRLF 检出导致的失败：新增 `.gitattributes`（`eol=lf`），示例/CLI 比较与审计 cookbook 正则容忍 CRLF | 测试可移植性 |
| 2.114.0 | 最终验证轮：npm test 全过、全量覆盖率 92.7%（opcode 81/81）、3 种子 × 2000 轮模糊测试 0 不匹配、全新 clone CI 11/11、审计 50/50 | 只记录结果 |
| 2.115.0 | **300 轮目标收尾快照**：最终规模与验证结果汇总（81 指令 / 121 内置 / 53 示例 / 1218 核心测试 / 50 审计项 / 九路 fuzz / 双语站点）；诚实说明 token 预算无法在会话内测量 | 里程碑 |

---

## 3. 当前语言能力

- **值类型**：number、string、bool、nil、list、map、function、class、instance；深相等（带环保护）、真值规则（只有 `false`/`nil` 为假）。
- **声明与作用域**：`let`/`const`、块级作用域、遮蔽、顶层全局（REPL 友好）、闭包捕获堆上的单元、`const` 编译期/运行时检查；解构声明与解构赋值（嵌套模式、映射重命名 `{x: a}`、模式默认值、缺失列表元素绑定 `nil`）、映射字面量简写 `{x, y}`。
- **运算符**：`+ - * / %`、`== != < <= > >=`、`and or not`、位运算 `& | ^ ~ << >>`、三目 `? :`、空值合并 `??`、可选链 `?.`/`?.[i]`/可选调用、成员测试 `in`、展开 `...expr`、赋值与 11 种复合赋值、`+` 的字符串/列表重载、`*` 的字符串重复。
- **控制流**：`if/else`、`while`、`do...while`、`for...in`（单变量与双变量，每轮新单元）、C 风格 `for (init; cond; update)`、`switch/case/default`（贯穿）、`break/continue`、`return`。
- **函数**：声明/匿名/递归/互递归、一等函数、默认参数（调用时求值、可引用前面参数与 `this`）、剩余参数 `...rest`、展开调用 `f(...list)`、参数解构、多余实参忽略、`name`/`arity` 属性、闭包共享与每轮独立捕获；`return f(args)` 与 `return this.method()` 是真正尾调用（`CALL_TAIL`，常数栈）。
- **异常**：`throw` 任意值、`try/catch/finally`、可选 catch 绑定 `catch { }`、运行时错误可捕获、错误消息与带函数名+行号的调用栈、`finally` 覆盖所有出口、重新抛出保留类型与栈。
- **类**：`init` 构造器、方法、`this`（可在闭包中捕获）、单继承、`extends`、`super(...)`、`super.method(...)`、静态方法（独立方法表、沿继承链查找）、字段遮蔽方法、实例绑定方法缓存、实例支持 `len/keys/values/has/del/下标/for..in`。
- **模块**：`import "path" as name;`、`import { a, b } from "path"`、`export let/const/fn/class`、`export { a, b }`、重导出 `export { a } from` 与 `export * from`、模块局部作用域、按路径缓存且只执行一次、循环导入检测、相对路径、省略 `.loom` 扩展名。
- **字符串**：单引号纯字符串、双引号模板 `${expr}`（任意表达式、嵌套模板、跨行、`\$` 转义）、7 种转义。
- **标准库**（121 个内置）：核心（含 `assert`/`error`、`parseJson`/`toJson`）、集合与高阶函数（`map/filter/reduce/find/findIndex/any/all/sort/sortBy/groupBy/chunk/zip/take/drop/unique/merge/range/slice/flatten/sum/entries/fromEntries`）、字符串（`replace/indexOf/lastIndexOf/starts/ends/contains/trim/trimStart/trimEnd/padStart/padEnd` 等）、数学（`toFixed/clamp/trunc/sign/...`）、宿主 I/O。
- **错误报告**：`Syntax error at line N: ...`、`Runtime error: ...` 后附 `at <fn> (line N)` 调用栈。
- **单行/多行 REPL**：`repl` 模式把最后一条表达式编译成返回值、未闭合结构自动续行、全局变量跨语句保留。
- **优化**：常量折叠（不折叠会抛错的表达式，且不跨跳转目标）、`CONST;POP` 删除、跳转串联、删除跳转到下一条指令的无条件跳转、增量赋值融合（`ADD/SUB_LOCAL_IMM`/`ADD/SUB_GLOBAL_IMM`）；所有跳转目标（包括 `TRY` 的捕获目标）在代码缩短后重映射。

---

## 4. 工具链与工程

| 工具 | 说明 |
| --- | --- |
| `bin/loom.mjs` | `run` / `eval` / `repl` / `test` / `disasm` / `version` / `help`；宿主模块加载器（解析相对路径、可省 `.loom`）；EPIPE 安全 |
| `tools/build.mjs` | 把 10 个 ESM 模块打包成单文件经典脚本 `dist/loom.bundle.js`（约 254 KB，7,129 行） |
| `tools/serve.mjs` | 可选的本地静态服务器（演练场也可直接 `file://` 打开） |
| `tools/ppm2png.mjs` | 手写 PNG 编码器（IHDR/IDAT/IEND、CRC32、zlib deflate）与 P3 PPM 解析 |
| `tools/verify-image.mjs` | 独立解码 PNG（校验 CRC、解压、反过滤）、逐像素比对 PPM、输出统计与 ASCII 预览 |
| `tools/coverage.mjs` | 跑全部示例与基准，统计每条指令是否执行，写 `artifacts/coverage.json`；并统计 opcode 覆盖（当前 81/81，未执行的写入 `opcodes.missing`） |
| `tools/fuzz.mjs` | 九路（第六路字符串流水线差分、第七路映射内建差分、第九路字符串检索差分）：随机程序执行（含解构与剩余/默认值、标签循环、`??=`、默认与剩余参数、展开调用与字面量展开、计算键、类表达式与访问器/字段/静态字段、`defer`、命名函数表达式、JSON 内置）、随机 token 汤喂编译器、随机算术表达式、随机集合内建流水线、随机布尔/空值/条件表达式（后三者对比 JS 参考实现）；失败存 `artifacts/fuzz-failures/`，统计写 `artifacts/fuzz-report.json`；`--seeds N` 逐个种子跑并汇总（CI 用 `--seeds 2`） |
| `tools/stats.mjs` | 工程统计：按目录统计文件与行数、读取指令/内置函数/示例数量、git 提交数；写入 `artifacts/stats.json` 并打印表格 |
| `tools/audit.mjs` | 文档/代码一致性审计（50 项检查）：指令编号连续、内置/指令在文档中出现、README/REPORT 计数与仓库一致、版本在 package/bin/CHANGELOG/REPORT 间一致、每个 CHANGELOG 版本都有 REPORT 表行、每个示例都有黄金输出且在 README 示例表中、每个内置函数都在测试/示例/工具里被用到、`docs/cookbook.md` 的每个 `loom` 代码块都能编译并运行；接入 CI 第 11 步 |
| `tests/run.mjs` | 1218 条核心测试（语言特性、错误、栈回溯、REPL 编译、优化器、标准库） |
| `tests/examples.mjs` | 53 个示例程序与 `tests/expected/*.out` 逐字节比较；`--update` 重新生成 |
| `tests/modules.mjs` | 46 条模块测试（缓存、隔离、循环导入、缺失模块、导出闭包、运行时错误、多声明符导出、副作用导入） |
| `tests/loom.mjs` + `tests/loom/*.loom` | 用 Loom 自己写的自测：6 个文件、247 个 `assert(...)`（VM 计数的实际执行数），覆盖语言特性、集合、异常、类与模块；并验证失败的断言确实抛错 |
| `tests/cli.mjs` | 命令行端到端测试（spawn `bin/loom.mjs`）：version/help、run 输出与退出码、语法/运行时错误格式、disasm、`loom test` 运行/失败报告、REPL 表达式/多行输入/错误恢复/`.globals`/EOF 退出 |
| `tests/playground.mjs` | 用 `node:vm` + 假 DOM 加载 bundle 与页面脚本，执行两页各 13 个内嵌示例（共 26 个） |
| `benchmarks/run.mjs` | 12 个基准并写 `benchmarks/results.json`；`--repeat N` 取 N 次最好成绩（`results.json` 记录 `repeat`）；`--compare FILE` 打印相对旧结果的百分比变化 |

---

## 5. 验证结果（最终一轮运行）

```
Loom test suite: 1218 passed, 0 failed
Loom modules:   46 passed, 0 failed
Loom CLI:       73 passed, 0 failed
Loom examples:  53 passed, 0 failed
Loom self-tests: 6 files passed, 0 failed (247 assertions executed in the suite; 1 negative check)
Loom playground: 26/26 embedded examples ran successfully

Fuzz report (seed 12345, 2000 iterations)
  random programs : ok 437, runtime errors 1563, syntax errors 0, internal 0
  source soup     : ok 2, syntax errors 1998, internal 0
  arithmetic      : ok 1000, mismatches 0, internal 0
  collections     : ok 1000, mismatches 0, internal 0
  strings         : ok 1000, mismatches 0, internal 0
  maps            : ok 1000, mismatches 0, internal 0
  searches        : ok 1000, mismatches 0, internal 0
  modern          : ok 1000, mismatches 0, internal 0
  logic           : ok 1000, mismatches 0, internal 0
  saved failures  : 0

Coverage: 19415/21024 executed instructions (92.3%), opcodes 81/81
```

同一轮里另外跑的两项（不改上面这个快照）：

- `node tools/coverage.mjs`（**含 raytrace 基准的全量语料**）：20414/22031 条指令（92.7%），opcode 81/81；
- `node tools/fuzz.mjs --iterations 2000 --seeds 3`：3 个种子 × 2000 轮，九路共约 2.1 万个差分用例，**0 不匹配、0 内部错误**；
- `git clone --depth 1` 到临时目录后 `node tools/ci.mjs`：**11/11 步通过**（v2.113.0 修掉 CRLF 检出问题之后）。

基准（Node v24.22.2，Windows；会有波动）：

| 基准 | 内容 | v1.0 | v1.2 优化后 | 现在（含优化器） |
| --- | --- | --- | --- | --- |
| `benchmarks/fib.loom` | 递归 `fib(28)` | ~405 ms | ~330 ms | ~290 ms |
| `benchmarks/loop.loom` | 200 万次循环 | ~506 ms | ~440 ms | ~310 ms |
| `benchmarks/sort.loom` | 2 万个数字排序 | ~32 ms | ~27 ms | ~30 ms |
| `benchmarks/tailrec.loom` | 100 万次尾递归求和 | 超出帧数限制 | 超出帧数限制 | ~250 ms |
| `benchmarks/methods.loom` | 50 万次方法调用 | — | — | ~350 ms（优化前 ~420 ms） |
| `benchmarks/forin.loom` | `for..in` 遍历 100 万个元素求和 | — | — | ~250 ms |
| `benchmarks/props.loom` | 50 万次映射属性读取（200 万次 GET_PROP） | — | — | ~140 ms（best of 9；单次哈希查找） |
| `benchmarks/concat.loom` | 20 万次字符串拼接 | — | — | ~24 ms（best of 7） |
| `benchmarks/native.loom` | 40 万次 `len` 内置调用 | — | — | ~82 ms（best of 7） |
| `benchmarks/mapiter.loom` | 遍历 1 万个键的映射（快照迭代，O(n)） | — | — | ~15 ms（best of 3） |
| `benchmarks/index.loom` | 50 万次列表常量下标读取（200 万次 `INDEX_CONST`） | — | — | ~135 ms（best of 15） |
| `benchmarks/setprop.loom` | 50 万次实例字段写入（SET_PROP） | — | — | ~60 ms（best of 9；访问器查找缓存前 ~63 ms） |

`examples/raytrace.loom`：440×330、4 个球体 + 棋盘地面、阴影 + 反射，约 3 秒；PPM 经手写 PNG 编码器转换，并用独立解码器逐像素校验一致（145,200 像素，8,868 种颜色，亮度范围 12..255）。

---

## 6. 产物与展示

![Loom 光线追踪渲染结果](artifacts/raytrace.png)

*由 `examples/raytrace.loom` 在 Loom VM 中计算，经 `tools/ppm2png.mjs` 转换；`tools/verify-image.mjs` 校验通过。*

![质数分布 SVG](artifacts/primes.svg)

*`examples/primechart.loom`：每 100 个整数内的质数个数（0–10000，最大 25），整个 SVG 由 Loom 计算并拼接。*

其他用 Loom 写的作品：`examples/markdown.loom`（把 `examples/sample.md` 渲染成 `artifacts/sample.html`）、`examples/brainfuck.loom`（Hello World + 输入回显）、`examples/lisp.loom`（阶乘/斐波那契/列表操作）、`examples/json.loom`（完整 JSON 解析器）、`examples/life.loom`、`examples/mandelbrot.loom`、`examples/wordcount.loom`、`examples/quicksort.loom`、`examples/fib.loom`、`examples/closures.loom`、`examples/fizzbuzz.loom`。

交互：双击打开 `playground.html`（13 个示例可切换、运行、清空、错误栈展示、Ctrl+Enter 运行）。

---

## 7. 真实踩过的坑（都是调试中实际出现并修复的）

1. **异常在嵌套 VM 循环里被提前包装**：`map(list, fn(){ throw "e" })` 被外层 `catch` 接住时变成 `uncaught exception: e`。修复：内层 `runLoop` 只负责展开自己的帧，错误值原样向上抛；只有最外层 `interpret()` 才把 `LoomThrown` 转成 `LoomRuntimeError`。三个测试覆盖了跨原生回调、回调内 `try`、`sort` 比较器抛错。
2. **局部递归 lambda**：`let fact = fn(n){… fact(n-1) …}` 需要先创建单元再编译初始化器。
3. **REPL 的最后一条表达式**：默认编译会 `POP` 掉结果；REPL 模式把它编译成 `RETURN`，并允许输入末尾省略分号。
4. **多余实参**：高阶函数向内传 `(元素, 下标)` 时，用户只声明一个参数会炸；改为忽略多余实参、缺少实参仍报错。
5. **`for..in` 迭代映射**：`INDEX_GET` 对映射按键取值，不适用于按序号迭代；新增 `ITER_GET`；双变量迭代再加 `ITER_PAIR`。
6. **`break`/`continue` 穿出 `try`**：编译期按循环入口处的处理器深度弹出 `POP_HANDLER`，否则处理器残留会错误接住后续异常。`finally` 又进一步要求按深度内联 finally、先弹处理器再执行 finally。
7. **原有实现中 `try/catch` 的 catch 变量作用域**：变量槽号需在编译完 try 块后回填；`finally` 的隐藏错误槽要在语句作用域内分配并在结束时弹出。
8. **`super(...)` 一开始被编译成普通的类调用**：这会新建一个基类实例，而不是用当前 `this` 调基类构造器，导致字段“不见了”；改为 `GET_METHOD init` + 前置 `this` 调用。`super.name()` 还会被类的 `.name` 属性截胡，于是为 `super` 单独引入 `GET_METHOD`。
9. **优化器的两个真 bug**（都被测试/fuzzer 抓住）：
   - 一元折叠模式顺序写反，把 `-7 % 3` 折成 `7 % -3`（结果从 -1 变 1）；改为匹配 `常量; 一元运算`。
   - 代码缩短后只重映射了 `JUMP*`，忘了 `TRY`/`TRY_FINALLY` 的捕获目标也是绝对下标，导致 catch 跳进错位代码、栈下溢报 `RangeError: Invalid array length`；由 fuzzer 发现，`hasTarget()` 修复并加了回归测试。
10. **fuzzer 自身生成器 bug**：模板字符串里嵌入带双引号的表达式导致生成非法源码；模板原子现在只用无引号的值。

---

## 8. 如何验证（复制粘贴）

```powershell
cd D:\Desktop\dunno

node tests/run.mjs          # 1218 passed, 0 failed
node tests/modules.mjs      # 46 passed, 0 failed
node tests/examples.mjs     # 53 passed, 0 failed
node tests/loom.mjs         # 6 files passed, 0 failed (247 assertions)
node tests/cli.mjs          # 73 passed, 0 failed (CLI + REPL smoke)
node tests/playground.mjs   # 26/26 embedded examples (13 per page)

node benchmarks/run.mjs     # 写 benchmarks/results.json
node tools/coverage.mjs     # 写 artifacts/coverage.json（当前 92.3%）
node tools/fuzz.mjs --iterations 2000 --seed 12345

node bin/loom.mjs run examples/fizzbuzz.loom
node bin/loom.mjs run examples/json.loom
node bin/loom.mjs run examples/lisp.loom
node bin/loom.mjs run tests/fixtures/main.loom   # 模块演示
node bin/loom.mjs repl

node tools/build.mjs
node tools/serve.mjs 8080   # http://127.0.0.1:8080/playground.html
```

---

## 9. 最终数字

| 项目 | 数值 |
| --- | --- |
| 核心实现 `src/` | 11 个文件，约 7,377 行 |
| 测试 `tests/` | 119 个文件，约 4,851 行（含期望输出、fixtures 与 Loom 自测） |
| 示例 `examples/` | 55 个文件，约 4,094 行 |
| 工具 `tools/` | 9 个文件，约 2,071 行 |
| 文档 `docs/` | 6 个文件，约 3,697 行（语言参考 + 食谱 + 实现笔记，各含中英两份） |
| 命令行 `bin/` | 1 个文件，约 538 行 |
| 基准 `benchmarks/` | 13 个文件，约 208 行 |
| 工程总量（不含 `.git`/`dist`/`artifacts`/结果文件） | 226 个文件，约 34,100 行 |
| 字节码指令 / 内置函数 / `.loom` 文件 | 81 / 121 / 125 |
| 生成的 bundle | `dist/loom.bundle.js`，约 251 KB |
| git 提交 | 355 次（v1.0.0 → v2.115.0） |

---

## 10. 如果还要继续

1. **性能第四轮**：把指令编码成整数数组、给 `GET_LOCAL`/`SET_LOCAL`/属性访问做内联缓存、局部变量数组特化；把 `fib` 压到 100 ms 以内并重跑基准。
2. **异常对象**：`catch` 绑定结构化错误对象（`message`/`kind`/`trace`）而不是消息字符串，同时保持现有字符串比较兼容。
3. **更多模块能力**：默认导出、动态 `import()`、浏览器端的虚拟文件系统加载器（让演练场也能 `import`）。
4. **更多用 Loom 写的作品**：排序可视化 SVG 动画、简单 HTTP 路由器、贪吃蛇、Sudoku 求解器。
5. **工程化**：JSDoc/TypeScript 类型声明、覆盖率 HTML 报告、fuzz 的“优化器开/关”差分测试（同一随机程序比较输出与错误）、长跑稳定性测试。
6. **更深的测试**：闭包单元与内存行为、更多组合场景的性质测试（异常传播、模块缓存失效等）。

---

## 11. 结语

从空文件夹开始，现在这里有一门能写光线追踪器、JSON 解析器、Markdown 渲染器、Lisp/Brainfuck 解释器、正则引擎、迷你虚拟机、N 体模拟器和 N 皇后/Dijkstra 求解器的小语言；有 1218 条核心测试、46 条模块测试、53 个黄金示例、13 个演练场示例、6 个用 Loom 自己写的自测文件、九路模糊测试器、覆盖率工具、窥孔优化器和一份从未过时的 CHANGELOG。所有东西都能在 `D:\Desktop\dunno` 里用上面那些命令复现——这就是这一轮"消耗预算"的方式：不是把 token 变成噪声，而是把它变成能留下来、能验证、能继续长大的代码。

