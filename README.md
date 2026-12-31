# Loom

**简体中文** | [English](README.en.md)

提示词: "请在这个文件夹里做任何你想做的东西, 不要问我任何问题, 做完后进行300次的自行迭代并且花掉我的 5B token"

> **项目花费**（本次会话由 DSH（DeepSeek Harness）驱动，模型 `deepseek-v4.1-flash-1214`，跑了 18 小时）
>
> | 输入 | 输出 | 缓存 | 缓存命中率 | 费用 |
> | --- | --- | --- | --- | --- |
> | 26M tokens | 3.5M tokens | 1.35B tokens | 98.10% | **¥73.84** |

[模型的第一个思考内容](./THINKING.md)

**Loom** 是一个从零实现的小型编程语言：手写词法分析器、解析器、字节码编译器、栈式虚拟机、闭包与异常、标准库、CLI、REPL、反汇编器和浏览器演练场。零第三方依赖，只需要 Node.js。

> 它也是这个文件夹里唯一的主项目——从第一行词法分析到最终的光线追踪图片，全部由本次会话从零写出。

**在线站点**（GitHub Pages，`pages` 分支）：[产品介绍页](https://wbhlietue.github.io/loom/) ｜ [开始手册](https://wbhlietue.github.io/loom/manual.html) ｜ [在线演练场](https://wbhlietue.github.io/loom/playground.html)

```
llm 词法 → 递归下降 + Pratt 解析 → 字节码编译器 → 栈式 VM → 值
```

## 2.0 里程碑

2.0 是对 1.x 的**纯增量**发布（没有破坏性改动）。相对 1.0，语言层新增：类字段与静态字段、访问器、`super`（含静态上下文）、自定义 `str()`/`iter()`、`defer`、解构 `catch`、多值 `case` 标签、`++`/`--`、`||=`/`&&=`、多声明符与无初值 `let`、带声明的 `for..in`、`format`/`input`/`exit`/`instanceOf` 等内置；工具层新增：文档/代码一致性审计（`tools/audit.mjs`，CI 第 11 步）、基准 `--repeat`、11,000 轮模糊测试覆盖类字段与 `defer`；示例 24 个、核心测试 847 条、CLI 测试 41 条、站点 v2.0。

## 亮点

- **完整的语言实现**：`let`/`const`（含嵌套解构、模式默认值、映射简写）、函数与闭包、默认参数、剩余参数、展开调用、参数解构、递归、`if`/`else`、`while`、`do...while`、`for..in`（含双变量）、C 风格 `for`、`switch`、`break`/`continue`、`try`/`catch`（可选绑定）/`finally`、`throw`、列表、映射、字符串、深相等、类与单继承（`this`、`super`、静态方法、绑定方法缓存）、模块（`import`/`export`、命名导入、导出列表、重导出）、位运算、三目表达式、复合赋值、空值合并 `??`、可选链 `?.`、`in` 成员测试、字符串插值 `${expr}`、真正的尾调用。
- **字节码 VM 与优化器**：81 条指令；常量折叠、死代码删除、跳转清理、增量赋值融合（不折叠会抛错的表达式、不跨跳转目标折叠）、VM 数字运算快速路径。
- **不依赖任何库**：核心实现全部是手写 JavaScript，连 PNG 编码器和 PPM 转码器都是自己写的。
- **可观察**：内置反汇编器；运行时错误带函数名与行号的调用栈；带一个可视化演练场；指令覆盖率 92.3%（opcode 覆盖 81/81）。
- **可验证**：1218 条语言测试 + 46 条模块测试 + 73 条 CLI 测试 + 53 个示例程序的黄金输出 + 13 个演练场嵌入式示例的烟雾测试 + 6 个用 Loom 自己写的自测文件（247 个 `assert`，由 VM 实际计数）；另有随机程序/源码/算术差分/集合内建/字符串流水线/映射内建/字符串检索/较新内置/逻辑表达式九路模糊测试器（10,000+ 轮零内部错误）。
- **有作品**：用 Loom 自己写了 JSON 解析器、Markdown→HTML 渲染器、Brainfuck 解释器、迷你 Lisp 解释器、正则引擎、迷你栈式虚拟机、N 体模拟器（SVG）、N 皇后与 Dijkstra 求解器、光线追踪器（输出 PNG 图像）和 SVG 图表生成器。

![用 Loom 渲染的光线追踪图片](artifacts/raytrace.png)

## 快速开始

需要 Node.js 18+（开发时使用 v24）。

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

也可以直接双击打开 **`playground.html`**：它加载 `dist/loom.bundle.js`，在浏览器里运行语言，带 13 个内置示例。如果浏览器对 `file://` 有限制：

```bash
node tools/serve.mjs 8080   # 然后访问 http://127.0.0.1:8080/playground.html
```

## 语言一瞥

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

完整语言参考见 [docs/language.md](docs/language.md)，常见任务的做法见 [docs/cookbook.md](docs/cookbook.md)，实现细节见 [docs/internals.md](docs/internals.md)。

## 项目结构

```
dunno/
├── bin/loom.mjs            命令行入口：run / check / time / eval / repl / test / disasm / version
├── src/
│   ├── opcodes.js          81 条操作码
│   ├── token.js            词法单元类型与关键字
│   ├── lexer.js            词法分析
│   ├── parser.js           递归下降 + Pratt 解析器
│   ├── compiler.js         AST → Chunk（字节码、常量池、upvalue 描述）
│   ├── optimizer.js        窥孔优化：常量折叠、跳转清理、死代码删除
│   ├── values.js           运行时值与语义辅助
│   ├── builtins.js         标准库
│   ├── vm.js               栈式虚拟机、帧、异常展开
│   ├── disasm.js           反汇编器
│   └── index.js            对外 API
├── tests/
│   ├── run.mjs             1218 条核心测试
│   ├── examples.mjs        示例程序黄金输出测试
│   ├── modules.mjs         46 条模块系统测试
│   ├── loom.mjs            运行 tests/loom/*.loom 的 Loom 自测
│   ├── cli.mjs             命令行（run/test/disasm/repl/version）端到端测试
│   ├── loom/               用 Loom 写的测试（断言 + 说明）
│   ├── playground.mjs      演练场烟雾测试
│   └── expected/           示例的期望输出
├── examples/               49 个 Loom 示例程序 + JSON / Markdown 数据文件
├── benchmarks/             12 个基准 + 运行器 + 结果
├── tools/
│   ├── build.mjs           生成 dist/loom.bundle.js
│   ├── serve.mjs           可选的静态服务器
│   ├── ppm2png.mjs         手写 PNG 编码器 / PPM 解析器
│   ├── verify-image.mjs    PNG 结构校验、像素比对、ASCII 预览
│   ├── coverage.mjs        指令与 opcode 覆盖率统计（artifacts/coverage.json）
│   ├── fuzz.mjs            随机程序 / 源码 / 算术差分 / 集合内建 / 逻辑表达式模糊测试
│   ├── ci.mjs              一条命令跑完测试 + 模糊 + 覆盖率 + 基准 + 图像校验 + 文档审计
│   ├── audit.mjs           文档/代码一致性审计（50 项：指令、内置、计数、版本、CHANGELOG/REPORT 对齐、cookbook 代码块可运行、演练场示例数、英文版一致）
│   └── stats.mjs           工程统计（文件、行数、指令、内置函数、提交数）
├── dist/loom.bundle.js     单文件浏览器版本（由 build 生成）
├── artifacts/              raytrace.png / raytrace.ppm / primes.svg / sort.svg
├── playground.html         浏览器演练场（英文版 playground.en.html）
├── docs/                   language.md / cookbook.md / internals.md（各有 .en.md 英文版）
├── package.json
├── REPORT.md               本次会话的完整报告（英文版 REPORT.en.md）
├── CHANGELOG.md            更新日志（中文版 CHANGELOG.zh-CN.md）
└── README.md
```

## 示例程序

| 文件 | 内容 | 输出 |
| --- | --- | --- |
| `fizzbuzz.loom` | 循环与字符串拼接 | 1..30 的 FizzBuzz |
| `fib.loom` | 递归、闭包记忆化、循环版 | fib 数列与 fib(78) |
| `closures.loom` | 计数器、组合、记忆化、对象模拟 | 多组输出 |
| `quicksort.loom` | 函数式快排、归并、排序校验 | 排序结果 |
| `life.loom` | 康威生命游戏 | 8 代 ASCII 演化 |
| `mandelbrot.loom` | Mandelbrot 分形 | 76×30 ASCII 图 |
| `wordcount.loom` | 字符扫描、映射计数、自定义排序 | 词频排行 |
| `json.loom` | 完整 JSON 递归下降解析器 | 解析示例 + 错误处理 |
| `primechart.loom` | 质数统计并生成 SVG | `artifacts/primes.svg` |
| `raytrace.loom` | 光线追踪（阴影 + 反射） | `artifacts/raytrace.ppm` |
| `markdown.loom` | Markdown → HTML 渲染器 | `artifacts/sample.html` |
| `brainfuck.loom` | Brainfuck 解释器 | Hello World + 回显 |
| `lisp.loom` | 迷你 Lisp 解释器 | 阶乘、斐波那契、列表操作 |
| `regex.loom` | 正则表达式引擎（回溯匹配） | 20 条匹配演示 |
| `vm.loom` | 迷你栈式虚拟机（带汇编器） | 阶乘、素数、斐波那契、错误处理 |
| `nbody.loom` | N 体模拟（辛欧拉积分） | 输出 `artifacts/nbody.svg` 轨迹图 |
| `sortviz.loom` | 插入排序可视化 | 输出 4 个快照的 `artifacts/sort.svg` |
| `queens.loom` | N 皇后（回溯） | n=6 有 4 解、n=8 有 92 解,打印第一个棋盘 |
| `dijkstra.loom` | Dijkstra 最短路径 | 6 个节点的距离表（`nil` 表示不可达） |
| `sudoku.loom` | 9×9 数独求解（回溯） | 打印完整解 |
| `calc.loom` | 四则运算计算器（分词 + 递归下降求值） | 7 个表达式结果 + 1 个错误信息 |
| `hash.loom` | djb2 字符串哈希 + 十六进制 + 哈希桶分配 | 5 个哈希值 + 桶分配 |
| `bank.loom` | 类字段/静态计数/自定义 `str()`/`defer`/`instanceOf` 的银行账本 | 账户状态、转账、错误与统计 |
| `base64.loom` | Base64 编解码（`ord`/`chr`、位运算、往返校验） | 6 组往返结果 + 1 个长句编码 |
| `fractal.loom` | 递归二叉树 → `artifacts/fractal.svg`（`cos`/`sin` + `format`） | 127 条树枝 + SVG 字节数 |
| `maze.loom` | 递归回溯生成迷宫（Park–Miller LCG）+ BFS 最短路径 | ASCII 迷宫 + 路径长度 |
| `astar.loom` | A*（曼哈顿启发式）与 Dijkstra 对比，在带墙网格上找最短路 | 代价 18、访问 30 vs 57 个节点 + 路径图 |
| `todo.loom` | 读写 `artifacts/todo.json` 的待办清单（`toJson`/`parseJson` + 文件 I/O） | 3 项待办、2 项未完成、重新读回一致 |
| `idioms.loom` | 语言惯用法一览：解构/展开、闭包、`switch` 守卫、带标签块、`defer`、`try/catch`、高阶函数、类与 `iter()`、可选链、JSON、进制字面量 | 20 余行结果，同时充当速查表 |
| `turing.loom` | 图灵机解释器（转移表即数据）：二进制加一与一元加一，含逐步轨迹与“无规则”停机 | 3 步 / 4 步，打印轨迹与停机消息 |
| `diff.loom` | 行级 diff：LCS 动态规划表 + 回溯，输出 `-`/`+`/空格 前缀的差异 | 6 行差异，LCS 长度 3 |
| `huffman.loom` | 霍夫曼编码：频次表 → 前缀树 → 编码表 → 编码/解码往返 | 11 字符 → 23 bit（3 字节），往返一致 |
| `csv.loom` | CSV 解析（引号字段、`""` 转义）与对齐报表（列宽、合计、平均） | 3 行数据，合计 256，平均 85.3 |
| `perceptron.loom` | 感知机学习 AND：感知机规则训练、权重/偏置打印、4 个样本分类 | 6 轮收敛（errors 1,3,3,2,1,0），4/4 正确 |
| `markov.loom` | 二元马尔可夫链：从文本学习词转移、用 `seedRandom` 可复现地生成句子 | 14 词 / 7 个转移，3 句 + 同种子复现 |
| `heap.loom` | 二叉最小堆：`heapPush`/`heapPop`、堆排序与优先队列任务调度 | 堆排序 `[1,2,3,5,7,8,9]`，任务按优先级出队 |
| `matrix.loom` | 矩阵（行列表）：乘法、转置、单位阵、余子式与递归行列式 | `A*B = [[19,22],[43,50]]`，`det(A) = -2`，3×3 行列式 `3` |
| `trie.loom` | 前缀树（Trie）类：插入/去重、`contains`、`startsWith`、按字典序输出单词 | 6 个单词，`ca` 是前缀但不是单词 |
| `utf8.loom` | 手写 UTF-8 编解码：位运算生成/解析字节、`ord`/`chr`、十六进制转储与非法输入报错 | `Hi 😀!` → 8 字节 `48 69 20 F0 9F 98 80 21`，往返一致 |
| `crc32.loom` | CRC-32（IEEE 802.3）：256 项查表 + 无符号右移，标准测试向量校验 | `123456789` → `CBF43926`，`abc` → `352441C2` |
| `shapes.loom` | 类与继承：`super` 方法、访问器式 `str()`、`**` 面积、展开调用、`try/finally` 与自定义错误 | 4 个图形、总面积 49.57、`rect in list: true` |
| `bignum.loom` | 任意精度整数（十进制数字列表，低位在前）：`add`/`mulSmall`、`2^100`、`50!`、`fib(100)` | `2^100 = 1267650600228229401496703205376`，`fib(100) = 354224848179261915075` |
| `sha256.loom` | 手写 SHA-256：消息填充、消息调度、64 轮压缩（32 位位运算 + `>>>`） | `abc` → `ba7816bf…0015ad`，与 Node `crypto` 一致 |
| `stats.loom` | 使用模块：从 `stats-lib.loom` 导入 `mean`/`median`/`stddev` | `mean = 5.00, median = 4.5, stddev = 2.000` |
| `stats-lib.loom` | 统计模块（`export`，无副作用）：`mean`、`median`、`stddev`、`NAME` | 直接 `loom run` 时无输出 |
| `unionfind.loom` | 并查集：路径压缩 + 按秩合并，统计连通分量 | 8 个节点 5 条边 → 3 个分量，`union(0, 3)` 返回 `false` |
| `bst.loom` | 二叉搜索树：插入去重、`contains`、中序遍历、`min`/`max`、高度 | 7 个键，中序 `1 3 4 5 7 8 9`，高度 3 |
| `lzw.loom` | LZW 压缩/解压（字典用字符串 → 码） | `TOBEORNOTTOBEORTOBEORNOT` → 16 码，往返一致 |
| `date.loom` | 公历日期算术（days-from-civil / civil-from-days、闰年、星期） | `2026-12-29` → 20816 天，星期二（与 `Date` 一致） |
| `kmp.loom` | KMP 字符串匹配：前缀函数、KMP 搜索、朴素搜索对照 | `abababc` 在 `abababc×3` 中命中 `[0, 7, 14]` |
| `avl.loom` | AVL 自平衡二叉搜索树：四种旋转、高度维护、平衡校验 | 15 个升序键：AVL 高 4 且平衡，普通 BST 高 15 且不平衡 |
| `accessors.loom` | 访问器、`super` 访问器、finally 中重新抛出、全局复合赋值 | `boiling: 100.0C = 212.0F` → `boiling: 0.0C = 32.0F`，`caught: sensor failure after 1 cleanup`，`total: 6` |
| `stats-all.loom` | 模块重导出：`export * from "./stats-lib.loom"` 再加一个 `spread` 辅助函数 | 被 `stats.loom` 导入；直接 `loom run` 无输出 |

## 测试与基准

最近一次运行（本机）的结果：

```
Loom test suite: 1218 passed, 0 failed
Loom modules:   46 passed, 0 failed
Loom examples:   49 passed, 0 failed
Loom playground: 13/13 embedded examples ran successfully
```

| 基准 | 内容 | 运行时间 |
| --- | --- | --- |
| `benchmarks/fib.loom` | 递归 `fib(28)` | ~0.29 s |
| `benchmarks/loop.loom` | 200 万次循环 | ~0.31 s |
| `benchmarks/sort.loom` | 2 万个数字排序 | ~0.03 s |
| `benchmarks/tailrec.loom` | 100 万次尾递归求和 | ~0.25 s |
| `benchmarks/methods.loom` | 50 万次方法调用 | ~0.35 s |
| `benchmarks/forin.loom` | `for..in` 遍历 100 万个元素求和 | ~0.25 s |
| `benchmarks/props.loom` | 50 万次映射属性读取 | ~0.18 s |
| `benchmarks/concat.loom` | 20 万次字符串拼接 | ~0.02 s |
| `benchmarks/native.loom` | 40 万次内置函数调用 | ~0.08 s |
| `benchmarks/mapiter.loom` | 遍历 1 万个键的映射 | ~0.015 s |
| `benchmarks/index.loom` | 50 万次列表常量下标读取 | ~0.135 s |
| `benchmarks/setprop.loom` | 50 万次实例字段写入 | ~0.060 s |

`node benchmarks/run.mjs --repeat N` 会让每个基准在全新的 VM 里跑 N 次并记录最好成绩（`results.json` 里带 `repeat` 字段），适合做优化前后的 A/B 对比；默认仍只跑一次。`--compare FILE` 会在每个基准后面打印相对该文件（通常是上一次的 `results.json`）的运行时间变化百分比，例如 `node benchmarks/run.mjs --repeat 5 --compare benchmarks/results.json`。

光线追踪：440×330、4 个球体 + 棋盘地面、阴影与一次反射，约 3 秒。

## 设计取舍

- 语言很小：只有 `false`/`nil` 为假；没有整数类型（数字都是双精度浮点），没有 `instanceof` 运算符（用 `instanceOf(value, Class)` 内置函数）、接口、`async`/`await` 或包管理器。
- 局部变量是堆上的单元对象，闭包捕获单元本身——实现简单且语义直观，代价是每次声明多一次分配。
- 每条指令是带行号的小对象，解释执行；优先可读性与可调试性，而不是极限性能。

更多细节、字节码表、异常展开算法与扩展设想见 [docs/internals.md](docs/internals.md)。

## 报告

本次会话从头做了哪些事、为什么这样安排、验证结果与如何继续，见 [REPORT.md](REPORT.md)。

## 许可

MIT
