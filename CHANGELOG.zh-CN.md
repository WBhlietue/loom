# 更新日志

**简体中文** | [English](CHANGELOG.md)

Loom 的所有值得注意的变更都记录在这里。项目遵循简单的 `MAJOR.MINOR.PATCH` 版本方案；每一轮开发都会提升次版本号。

## 2.115.0 — 2026-12-29

### 里程碑

- **300 轮目标的第 300 轮：收尾快照。**
  - 版本 2.115.0；全部推送到 https://github.com/WBhlietue/loom（`master` 与 `pages` 站点分支）；
  - 81 条字节码指令、121 个内置、53 个示例（带黄金输出）、125 个 `.loom` 文件、1218 条核心测试 + 46 条模块测试 + 73 条 CLI 测试、6 个自测文件（247 条断言）、26 个演练场示例、九路模糊测试、50 项审计检查、本条目之前 215 个 CHANGELOG 版本；
  - `node tools/ci.mjs` 11/11、`node tools/audit.mjs` 50/50、`npm test` 全绿、全新 clone 的 CI 11/11、opcode 覆盖 81/81；
  - 双语文档（README / REPORT / language / cookbook / internals / CHANGELOG）与双语 GitHub Pages 站点（index / manual / playground）。
- 与第一份报告一致、仍然诚实的说明：会话内部无法测量 token 预算，所以“消耗 5B token”从未被当作已达成来宣称；可验证的东西——代码、测试、提交、站点——都列在上面，并且可以用 REPORT 第 8 节的命令复现。
- README 开头现在写明本次会话的花费（数字来自用户提供的账单）：**DSH（DeepSeek Harness）** 驱动、模型 `deepseek-v4.1-flash-1214`、18 小时、输入 26M / 输出 3.5M / 缓存 1.35B tokens（命中率 98.10%）、合计 **¥73.84**（中英两份 README 都加了）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.115.0（版本号，重建 bundle）；REPORT 统计刷新（226 个文件 / 约 34,100 行 / 355 次提交）。
- 修正站点上的过期数字：首页统计块还写着 1172 条核心测试（英文页还写着 117 个内置），手册还写着 117 个内置、1172 条测试、5 个自测文件 / 211 条断言、23 项审计检查；现在是 1218 条测试、121 个内置、6 个自测文件 / 247 条断言、50 项检查。
- 两个首页都在统计块下方显示本次会话的花费（`.cost` 面板：DSH（DeepSeek Harness）、`deepseek-v4.1-flash-1214`、18 小时、26M / 3.5M / 1.35B tokens、缓存命中率 98.10%、¥73.84）。

## 2.114.0 — 2026-12-29

### 变更（最终验证）

- 最终验证轮（300 轮目标的第 299 轮）—— 不改代码，只记录结果：
  - `npm test`：1218 条核心测试 + 46 条模块测试 + 73 条 CLI 测试 + 53 个黄金示例 + 6 个自测文件（247 条断言）+ 26 个演练场示例，全部通过；
  - `node tools/coverage.mjs --no-slow`（CI 跑的那条）：19415/21024 条指令（92.3%）、opcode 81/81；含 raytrace 基准的全量语料：20414/22031（92.7%）、opcode 81/81；
  - `node tools/fuzz.mjs --iterations 2000 --seeds 3`：3 个种子 × 2000 轮，九路约 2.1 万个差分用例，0 不匹配、0 内部错误；
  - `git clone --depth 1` 到临时目录后跑 `node tools/ci.mjs`：11/11 步；
  - `node tools/audit.mjs`：50 项检查通过。
- 中英两份 REPORT 的第 5 节在快照旁边列出了这几项额外运行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.114.0（版本号，重建 bundle）；REPORT 统计刷新（226 个文件 / 约 34,060 行 / 353 次提交）。

## 2.113.0 — 2026-12-29

### 修复

- **在 Windows 上全新 clone 的仓库现在能通过全部测试。** `core.autocrlf=true` 时 git 会把黄金文件（`tests/expected/*.out`）与文档按 CRLF 检出，于是 `tests/examples.mjs`（53 个失败）、`tests/cli.mjs`（2 个）与 `tools/audit.mjs` 的 cookbook 检查（`0 Loom blocks`）在干净的 clone 里失败，尽管代码本身没问题 —— 这是把已推送的仓库 clone 到临时目录跑 `node tools/ci.mjs`（只过了 8/11 步）时发现的。
  - 新增 `.gitattributes`（`* text=auto eol=lf`），让文本文件在任何平台都以 LF 检出。
  - `tests/examples.mjs` 与 `tests/cli.mjs` 在比较黄金输出前先把 CRLF 折掉，审计的 cookbook 正则也接受 `\r?\n`，这样测试套件不再依赖 git 的行尾设置。
- 改动后本地验证：示例 53/53、CLI 73/73、审计 50/50、`node tools/ci.mjs` 11/11。
- 推送后再做全新 clone 验证：`git clone --depth 1` 到临时目录跑 `node tools/ci.mjs` → **11/11 步全过**（修复前是 8/11）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.113.0（版本号，重建 bundle）；REPORT 统计刷新（226 个文件 / 约 34,000 行 / 351 次提交）。

## 2.112.0 — 2026-12-29

### 变更（文档）

- REPORT 的「验证结果」示例块已经严重过时：还写着 5 个自测文件 / 211 条断言、`11/11` 个演练场示例、四路模糊测试、91.0% 指令覆盖率。现在改成真实的最终一轮：6 个自测文件 247 条断言、`26/26` 个演练场示例、九路模糊测试各自的计数，以及 19415/21024 条指令（92.3%）、opcode 81/81。「如何验证」的命令清单与 `tests/playground.mjs` 那一行也一并改正。
- 审计新增 2 项检查（48 → 50），盯住这个示例块：必须写出实际的自测文件数与两个页面合计的演练场示例数。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.112.0（版本号与审计项数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,950 行 / 349 次提交）。

## 2.111.0 — 2026-12-29

### 新增

- **词法分析器支持更多字符串转义**：`\b`、`\f`、`\v`，以及按码位写字符的 `\xHH`、`\uHHHH`、`\u{...}` —— `"\x41"` → `A`、`"\u0043"` → `C`、`"\u{1F600}"` → 😀。单引号、双引号与三引号字符串都支持；原来两处重复的转义 switch 现在共用一个 `decodeEscape()` 辅助函数。太短、非十六进制、为空或越界的码位（`"\x4"`、`"\u12"`、`"\u{}"`、`"\u{110000}"`）都会给出清晰的语法错误。
- 7 条新核心测试（现 1218 条）；中英两份文档补上字符串转义说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.111.0（版本号与测试数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,900 行 / 347 次提交）。

## 2.110.0 — 2026-12-29

### 新增

- **模糊测试第九路：较新内置对比纯 JavaScript。** `tools/fuzz.mjs` 现在也把 `windows`（窗口大小会超过列表长度）、`unzip`（参差不齐的行）、`parseInt`（随机 2..36 进制与随机符号）与 `format`（右/左对齐、补零在符号之后、`{:+d}`）的结果与 JS 参考实现对照；计数写作 `modern: ok …, mismatches …, internal …`，并计入 `--seeds` 战役。
- 验证：`--iterations 2000 --seed 31337`（1000 个用例）与 `--iterations 300 --seeds 2` 全部 0 不匹配、0 内部错误。
- 文档：fuzz 头注释、README / internals / REPORT 的描述（八路 → 九路）；英文结尾段 “an nine-path fuzzer” 改为 “a nine-path fuzzer”。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.110.0（版本号与模糊测试路数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,820 行 / 345 次提交）。

## 2.109.0 — 2026-12-29

### 新增

- **新内置 `env(name, fallback = nil)`**（内置 120 → 121）：读宿主的环境变量，变量缺失时返回 fallback（`env("HOME")`、`env("PORT", "8080")`）。命令行传 `process.env`，`runCapture()` 透传 `options.getEnv`；没有环境的宿主（演练场、裸 `new VM()`）报 `environment variables are not available in this host`。
- VM 增加 `options.getEnv` 钩子（形状同 `options.argv`）；缺失值返回 `nil` 而不是漏出 JS `undefined`（测试时发现 `env("MISSING")` 会打印 `undefined`）。
- 3 条新核心测试（现 1211 条）；中英两份文档行与 internals 说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.109.0（版本号、测试数与内置数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,710 行 / 343 次提交）。

## 2.108.0 — 2026-12-29

### 新增

- 审计新增 6 项检查（42 → 48）：
  - `docs/language.md` 与 `docs/language.en.md` 标准库表里每一行 `| `name(...)` |` 都必须是真实的内置函数（各 72 行），这样改名或删掉内置后不会留下过时的文档行；
  - README、README.en、REPORT、REPORT.en 都必须写出 `tests/loom/*.loom` 自测文件的实际数量（6 个）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.108.0（版本号与审计项数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,650 行 / 341 次提交）。

## 2.107.0 — 2026-12-29

### 新增

- `tests/loom/extras.loom`：第六个 Loom 自测文件，覆盖 2.0 之后加的特性 —— `parseInt`、`windows`/`unzip`、较新的 `format` 类型（精度、`e`、`g`、符号标志、补零在符号之后、对齐）、无符号移位、`defer` 块（正常返回与异常展开两条路径）、`eval`，以及宽松内置函数作回调。自测断言 211 → 247。
- **`parseInt` 支持与进制匹配的前缀**：16 进制 `0x`、2 进制 `0b`、8 进制 `0o`（`parseInt("0b101", 2)` → 5、`parseInt("-0xff", 16)` → -255）。十进制仍然严格（`parseInt("0x10")` 报错），只有前缀没有数字也报错。
- 3 条新核心测试（现 1208 条）；中英两份 `parseInt` 文档行。
- 跑 `loom test` 的 CLI 测试现在期望第六个自测文件（`6 passed, 0 failed`）；CLI 测试数量仍为 73。

### 修复

- 英文 REPORT 结尾还写着 “seven-path fuzzer” 与 “5 self-test files”，已改为当前的八路模糊测试与六个自测文件。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.107.0（版本号、测试数与自测文件数，重建 bundle）；REPORT 统计刷新（225 个文件 / 约 33,590 行 / 339 次提交）。

## 2.106.0 — 2026-12-29

### 新增

- 示例 `examples/accessors.loom`：访问器与 `super` 访问器（子类读写继承来的 `fahrenheit` 访问器）、`finally` 在错误传播时执行并重新抛出、全局复合赋值。输出：`boiling: 100.0C = 212.0F`、`boiling: 0.0C = 32.0F`、`caught: sensor failure after 1 cleanup`、`total: 6`。
- 示例 `examples/stats-all.loom`：用 `export * from "./stats-lib.loom"` 重导出统计模块并加一个 `spread` 辅助函数；`stats.loom` 改为从它导入，多打印一行 `spread = 7`。
- **opcode 覆盖达到 81/81**：这两个新示例执行了此前没有任何示例跑过的最后五条指令（`RETHROW`、`MAP_MERGE`、`SUB_GLOBAL_IMM`、`SUPER_PROP`、`SUPER_SET`）。指令覆盖率 92.3%（模块 chunk 带来了没被执行到的函数体）。示例数量现为 53 个。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.106.0（版本号、示例数与覆盖率数字，重建 bundle）；REPORT 统计刷新（224 个文件 / 约 33,450 行 / 337 次提交）。

## 2.105.0 — 2026-12-29

### 新增

- **新内置 `eval(source)`**（内置 119 → 120）：在当前 VM 里编译并运行一段源码，共享全局变量，返回最后一个表达式的值：`eval("1 + 2")` → `3`、`let x = 10; eval("x * 2")` → `20`、`eval("let y = 5;"); y` → `5`、`eval("")` → `nil`。语法错误可捕获且以 `eval: ` 开头（`eval("1 +")` → `eval: unexpected end of input`）；抛出的值会传给调用者的 `try/catch`；`eval` 可以嵌套。
- 实现：VM 增加宿主钩子 `options.compileSource` 与 `vm.evaluate(source)`（用 `{ repl: true }` 编译，再像 `loadModule` 跑模块那样用 `callValue` 执行 chunk）；命令行、`run()`、`runCapture()` 与演练场的 bundle 都传这个钩子，所以除裸 `new VM()` 外 `eval` 处处可用。
- 9 条新核心测试（现 1205 条）；中英两份文档行与 internals 说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.105.0（版本号、测试数与内置数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,330 行 / 335 次提交）。

## 2.104.0 — 2026-12-29

### 新增

- `docs/cookbook.md` 与 `docs/cookbook.en.md` 各新增 2 个配方（共 22 个食谱 / 20 个可运行 `loom` 代码块，审计逐个执行）：
  - *窗口与转置*：`windows([3, 1, 4, 1, 5, 9, 2, 6], 3)` 得到六个窗口、`windows(xs, 20)` → `[]`、`unzip(windows(xs, 4))` 得到四列、`map(columns, sum)` → `[14, 20, 21, 23]`；
  - *进制解析与格式化*：`parseInt("ff", 16)` → 255、`format("{:+d} {:+06d} {:.2e} {:g} {:08X}", 42, 42, 12345.678, 12345.678, 255)` → `+42 +00042 1.23e+4 12345.7 000000FF`，以及宽度/对齐示例。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.104.0（版本号与食谱数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,250 行 / 333 次提交）。

## 2.103.0 — 2026-12-29

### 变更（性能 / 优化器）

- **实例属性写入在没有访问器时跳过访问器缓存查找。** `LoomClass` 又算出 `hasSetters` / `hasStaticSetters`，于是整条链上没有任何 getter/setter 的类在 `setProp` 里跳过 `findAccessors()`；写字段后也只在方法缓存非空时才调用 `methodCache.delete(name)`。
- 用 best-of-9 的 A/B 测：`benchmarks/setprop.loom` 68.1 ms → 64.5 ms（约 -5%），另一次 71.0 → 66.7 ms；`props.loom` 与 `methods.loom` 在噪声内不变。
- 文档：internals 说明（中英两份）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.103.0（版本号，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,160 行 / 331 次提交）。

## 2.102.0 — 2026-12-29

### 变更（性能 / 优化器）

- **实例属性读取在没有访问器时跳过访问器链遍历。** `LoomClass` 在构造时算出 `hasGetters` / `hasStaticGetters`（自身或父类链上有访问器才为真），因此这类类的 `getProp` 不再调用 `findGetter()`；读字段也从 `has()` + `get()` 合并成一次 `fields.get(name)`。
- 用 best-of-9 的小基准测：`benchmarks/methods.loom` 331 ms → 305 ms（约 -8%）；`benchmarks/props.loom` 在噪声内不变（两次都约 157 ms）。完整 `--repeat 5 --compare` 那次受机器漂移影响（±5%），所以这个收益只按针对性 A/B 报告。
- 文档：internals 说明（中英两份）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.102.0（版本号，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,120 行 / 329 次提交）。

## 2.101.0 — 2026-12-29

### 新增

- **`format` 新增符号标志与 `d` 类型**：`format("{:+d}", 5)` → `+5`、`format("{: d}", 7)` → ` 7`、`format("{:+.2f}", 3.14159)` → `+3.14`、`format("{:d}", 42)` → `42`。符号标志用在非数字上报 `format: sign flag requires a number`；`d` 用在非整数上报 `format: type 'd' requires an integer`。

### 修复

- **负数补零时 0 跑到符号前面**：以前 `format("{:06}", -42)` → `000-42`、`format("{:06.2f}", -3.5)` → `0-3.50`；现在符号保持在最前：`-00042`、`-03.50`。
- 9 条新核心测试（现 1196 条）；中英两份标准库表的 `format` 行（中文那行之前还漏了 `e`/`g` 两种类型）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.101.0（版本号与测试数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,080 行 / 327 次提交）。

## 2.100.0 — 2026-12-29

### 新增

- **模糊测试第八路：字符串谓词与检索，对比 JavaScript 参考实现。** `tools/fuzz.mjs` 生成随机字符串，把 `contains`、`starts`、`ends`、`indexOf`、`lastIndexOf`、`at`（含负下标与越界返回 `nil`）、`replaceFirst` 以及 `len(chars(s))` 的结果与纯 JS 对照；计数写作 `searches: ok …, mismatches …, internal …`，并计入 `--seeds` 战役。
- 验证：`--iterations 2000 --seed 999`（1000 个检索用例）与 `--iterations 300 --seeds 2` 全部 0 不匹配、0 内部错误。
- 文档：fuzz 头注释、README / internals / REPORT 的描述（七路 → 八路）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.100.0（版本号与模糊测试路数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 33,010 行 / 325 次提交）。

## 2.99.0 — 2026-12-29

### 新增

- **两个新内置函数**（117 → 119）：
  - `windows(list, n)` —— 长度为 `n` 的连续子列表（滑动窗口）：`windows([1, 2, 3, 4], 2)` → `[[1, 2], [2, 3], [3, 4]]`；窗口比列表长时返回 `[]`，`n` 必须是正整数。
  - `unzip(rows)` —— 转置「行的列表」；列数取最短行（与 `zip` 一致），因此 `unzip(zip(a, b))` 得到 `[a, b]`。
- 8 条新核心测试（现 1187 条）；中英两份文档都加了对应行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.99.0（版本号、测试数与内置数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 32,910 行 / 323 次提交）。

## 2.98.0 — 2026-12-29

### 新增

- 示例 `examples/avl.loom`：AVL 树 —— 带高度的 `Node`、`rotateLeft` / `rotateRight` 与双旋转、`rebalance`、`insert`，以及用于对照的 `insertPlain`。输出：`in-order: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]`、`height with 15 ascending keys: avl 4, plain 15`、`avl balanced: true, plain balanced: false`。示例数量现为 51 个。
- 审计新增 1 项检查（41 → 42）：每个 CHANGELOG 版本也必须在英文 REPORT 的版本表里有对应行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.98.0（版本号与示例数，重建 bundle）；REPORT 统计刷新（220 个文件 / 约 32,840 行 / 321 次提交）。

## 2.97.0 — 2026-12-29

### 新增

- 示例 `examples/kmp.loom`：KMP 字符串匹配 —— `prefixFunction`、`kmpSearch` 以及用于对照的 `naiveSearch`。输出：`prefix function: [0, 0, 1, 2, 3, 4, 0]`、`kmp   : [0, 7, 14]`、`naive : [0, 7, 14]`、`overlapping 'aba' in 'ababa': [0, 2]`、`no match: []`。示例数量现为 50 个。

### 变更（GitHub Pages / REPORT）

- `pages` 分支刷新到 v2.97.0（版本号与示例数，重建 bundle）；REPORT 统计刷新（218 个文件 / 约 32,690 行 / 319 次提交）。

## 2.96.0 — 2026-12-29

### 新增

- **`format` 新增 `e` 与 `g` 两种类型**：`{:e}` 输出指数形式（`format("{:e}", 12345.678)` → `1.234568e+4`，`{:.2e}` → `1.23e+4`）；`{:g}` 按有效数字输出并去掉小数尾零（`12345.678` → `12345.7`，`0.000123` → `0.000123`，`1000000` → `1e+6`）。两者默认 6 位，支持宽度 / 对齐 / 补零（`{:10.2e}`、`{:<8g}`），非数字报 `format: type 'e' requires a number`。
- 7 条新核心测试（现 1179 条）。
- 文档：中英两份标准库表里的 `format` 行。
## 2.95.0 — 2026-12-29

### 新增

- **中文更新日志**（`CHANGELOG.zh-CN.md`）：把全部 195 个版本小节（3644 行）完整译成中文，标题下面同样有语言切换行（中文文件里是 `**简体中文** | [English](CHANGELOG.md)`，`CHANGELOG.md` 里是 `[简体中文](CHANGELOG.zh-CN.md) | **English**`）。英文 `CHANGELOG.md` 仍是主版本，中文文件逐节对应，版本标题与顺序完全一致。
- 审计新增 1 项检查（40 → 41）：`CHANGELOG.zh-CN.md` 的版本序列必须与 `CHANGELOG.md` 相同（195 个版本）；语言切换链接由原有的链接检查覆盖。
## 2.94.0 — 2026-12-29

### 新增

- **双语站点。** 现在每个 GitHub Pages 页面都有英文孪生版本：`index.en.html`（产品页）、
  `manual.en.html`（入门手册）和 `playground.en.html`（演练场）。每个页面的导航栏都以语言切换
  （`English` / `中文`）结尾，英文页面之间互相链接。
- **双语演练场。** `playground.en.html` 翻译了界面文字、示例标签以及全部 13 个示例的注释
  （还有打印出来的标签）；脚本和示例逻辑除此之外完全相同。
  `tests/playground.mjs` 现在会运行两个页面（`26/26 embedded examples ran successfully`）。
- 新增 2 项审计检查（38 → 40）：`playground.en.html` 列出的示例与
  `playground.html` 相同，并且两个页面互相链接。
- 站点数字已刷新：覆盖率 `93.6%` → 93.2%，`11 embedded examples` →
  13，`6 self-test files` → 5，以及手册的项目布局块（520 核心 /
  26 模块 / 22 CLI 测试和 20 个示例）→ 1172 / 46 / 73 和 49。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.94.0，包含双语页面和重新构建的 bundle；其 README 现在记录了这些成对页面和复制步骤。

## 2.93.0 — 2026-12-29

### 新增

- **双语文档。** 现在每个仓库文档都有英文孪生版本：`README.en.md`、`REPORT.en.md`、`docs/language.en.md`、
  `docs/cookbook.en.md`、`docs/internals.en.md`。每个文件都以紧接标题之下的语言切换开头——中文：
  `**简体中文** | [English](README.en.md)`，英文：
  `[简体中文](README.md) | **English**`。中文仍是主要语言；
  英文文件是逐节翻译，代码块、命令、标识符和数字均逐字节一致。
- 新增 14 项英文孪生版本的审计检查（24 → 38）：5 对文件中的切换链接都存在，
  README.en 列出全部示例，REPORT.en 的 builtin / opcode /
  example / `.loom` 计数和最终表格，README.en 的指令数、
  演练场示例数和自测文件数，README.en ↔ REPORT.en 的头条计数一致，
  英文参考文档提到每个 builtin，英文内部文档提到每个 opcode，
  以及英文 cookbook 中的每个 `loom` 块都能编译并运行。
- 翻译时顺带修正了 README 中过时的内容：`72 条操作码` → 81，
  `29 条模块系统测试` → 46，示例输出（`1159 passed` / `30 passed` /
  `11/11`）→ 1172 / 46 / 13/13，以及"没有类、模块、`finally`、
  复合赋值、三元运算符"的设计要点（这些自 2.0 起都已存在）。
  还修正了 REPORT：它的迭代记录标题写的是 `v1.0 → v1.45`
  （表格实际到 2.93.0），它的结尾总结仍声称 482 核心测试
  / 21 模块测试 / 19 个黄金示例 / 11 个演练场示例 / 6 个自测
  文件 / 五轮模糊测试，而演练场部分写的是 9 个示例。
- 文档：`docs/internals.md`（两种语言）在扩展指南中新增了"Documentation changes
  (bilingual)"小节；"函数原型（闭包生成）"标题中多余的 `字符串`
  已被删除。

## 2.92.0 — 2026-12-29

### 修复

- **`tools/coverage.mjs` 现在能理解模块了。** 它之前把所有内容都当作
  脚本编译，因此 `examples/stats-lib.loom` 打印
  `ERROR 'export' is only allowed at the top level of a module`，而
  `examples/stats.loom` 打印 `ERROR import is not available in this host`。
  现在它使用 `compileFile` 加上 `resolveModule`/`compileModule` 宿主，并且
  导入的模块 chunk 会被计入指令总数。语料已完整（没有 ERROR 行），
  并且 `IMPORT` opcode 终于被执行：opcode 覆盖率 75 → **76/81**
  （从未执行：RETHROW、MAP_MERGE、
  SUB_GLOBAL_IMM、SUPER_PROP、SUPER_SET）；指令覆盖率 93.2%。
- **`tests/loom.mjs` 把它的负向检查也算成了一个文件**：它报告
  "6 files passed"，而 `tests/loom/` 只有 5 个 `.loom` 文件。文件和
  额外的检查现在分开计数：
  `Loom self-tests: 5 files passed, 0 failed` /
  `(211 assertions executed in the suite; 1 negative check)`。README 和 REPORT
  已相应修正（6 → 5 个自测文件）。
- **新增审计检查（23 → 24）**：自测文件数必须在 README 和 REPORT 中都与
  `tests/loom/*.loom` 一致。

## 2.91.0 — 2026-12-29

### 变更

- `docs/internals.md`：修正了两条过时的"已知限制"要点——类
  *确实*有 getter/setter（`get`/`set`，以及静态变体），模块也*确实*
  支持再导出（`export { a as b } from "…"`、`export * from "…"`）和
  `export default`（两者都已通过运行验证）。
- 新增第 **13. 扩展指南** 节：为新增 builtin、字节码
  指令、示例和 CLI 命令提供的清单——需要改动哪些文件、审计会
  交叉检查哪些计数，以及两个已知陷阱（审计的 `(\d+) 个内置`
  正则，以及 README/REPORT 的头条计数必须一致）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.91.0：手册的文档行和
  引用现在提到 `internals.md` 中的扩展指南，
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（209 个文件 / 约 25,430 行 / 311
  次提交）。

## 2.90.0 — 2026-12-29

### 新增

- **新 builtin `parseInt(text, radix = 10)`**（builtins 116 → 117）：在 2..36
  进制下的严格整数解析。接受前后空白以及 `+`/`-`
  符号；任何超出该进制的字符、空字符串，
  或 2..36 之外的 radix 都是错误：

  ```
  print(parseInt("ff", 16), parseInt("1010", 2), parseInt(" z ", 36), parseInt("+10", 8), parseInt("-1f", 16));
  // 255 10 35 8 -31
  ```

  `parseInt("zz", 16)` → `cannot parse 'zz' as a base 16 integer`。
- 设计说明：radix 最初尝试作为 `num` 的可选第二参数，
  但 `map(xs, num)` 会把元素索引作为第二个参数传入，所以
  `num` 保持只支持十进制，`parseInt` 是独立的 builtin（现在有一个测试
  固定了 `map(["1", "2", "3"], num)` → `[1, 2, 3]`）。
- 新增 7 个核心测试（现为 1172）；文档行、内部文档说明、builtin 计数。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.90.0：索引页统计块上的 117 个 builtin 和 1172 个核心测试、
  builtin 小节标题、手册计数，
  以及手册的 builtin 摘要现在提到 `parseInt`；演练场 bundle
  已重建。
- REPORT 项目统计已刷新（209 个文件 / 约 25,370 行 / 309
  次提交）。

## 2.89.0 — 2026-12-29

### 新增

- `examples/date.loom`：使用 Howard Hinnant 的
  days-from-civil / civil-from-days 算法、闰年规则和星期名称的民用日期运算。输出：
  `1970-01-01 -> 0`、`2026-12-29 -> 20816`（与 `Date.UTC(2026,11,29)` 一致）、
  `2000-02-29 round trip: [2000, 2, 29]`、
  `leap years 1900/2000/2024/2026: [false, true, true, false]`、
  `2026-12-29 is a Tuesday`。示例数现为 49。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.89.0：`date` 被加入示例 chips
  和手册表格（49 个示例），演练场 bundle 已重建。
- REPORT 项目统计已刷新（209 个文件 / 约 25,310 行 / 307
  次提交）。

## 2.88.0 — 2026-12-29

### 新增

- `examples/lzw.loom`：LZW 压缩与解压。压缩器
  从单个字符（0..255 的 `chr(i)`）建立字典并输出码；
  解压器即时重建字典，包括经典的 `previous + previous[0]` 情形。输出：
  `TOBEORNOTTOBEORTOBEORNOT  16 codes  round trip: true`、
  `abracadabra abracadabra abracadabra  19 codes  round trip: true`、
  `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  8 codes  round trip: true`。
  示例数现为 48。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.88.0：`lzw` 被加入示例 chips
  和手册表格（48 个示例），演练场 bundle 已重建。
- REPORT 项目统计已刷新（207 个文件 / 约 25,240 行 / 305
  次提交）。

## 2.87.0 — 2026-12-29

### 新增

- **`defer { ... }` 块形式。** `defer` 过去只接受表达式；
  现在块可以注册多条在函数退出时执行的语句：

  ```
  fn f() {
    defer { print("cleanup 1"); print("cleanup 2"); }
    print("body");
  }
  f();   // body / cleanup 1 / cleanup 2
  ```

  解析器把 `defer { ... }` 转为 `{ type: 'Defer', expr: null, body }`，
  编译器把该块用作 thunk 主体，因此块形式和表达式
  形式共用同一条闭包 + `RUN_DEFERS` 路径（LIFO 顺序，在 `return`
  和抛出时执行，能看到退出时的值）。
- 新增 6 个核心测试（现为 1165），覆盖块形式、多条语句、return、
  throw、LIFO 顺序、退出时的值以及表达式形式。
- 文档：语言参考的 `defer` 小节、内部文档说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.87.0：索引页统计块和手册中的 1165 个核心测试，
  `defer` 段落现在提到块形式，演练场 bundle 已重建。
- REPORT 项目统计已刷新（205 个文件 / 约 25,160 行 / 303
  次提交）。

## 2.86.0 — 2026-12-29

### 新增

- **`loom repl file.loom`** 现在在提示符之前预加载文件（与
  提示符下的 `.load` 相同）：打印 `loaded <file>`，并且文件的全局变量
  可交互使用（`loaded tests/fixtures/repl-preload.loom` →
  `print(triple(2) + base)` 打印 `46`）。文件缺失时报告
  `cannot load '<file>'` 且 REPL 仍会启动；运行失败的文件会
  打印通常的格式化错误及其源码行。
- 新增 2 个 CLI 测试（现为 73）和 1 个新 fixture（`repl-preload.loom`）。
- 文档：README 用法行、语言参考中的 REPL 段落、内部文档
  说明、用法文本（`loom repl [file.loom]`）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.86.0：手册中的 73 个 CLI 测试，
  `loom repl [file.loom]` 行提到预加载，演练场 bundle
  已重建。
- REPORT 项目统计已刷新（205 个文件 / 约 25,120 行 / 301
  次提交）。

## 2.85.0 — 2026-12-29

### 新增

- **新增审计检查（22 → 23）**：README 和 REPORT 必须在五项
  头条计数上一致（核心测试、模块测试、CLI 测试、黄金示例、
  演练场示例）：
  `ok    README and REPORT agree on the headline counts (README: 1159/46/71/47/13, REPORT: 1159/46/71/47/13)`。
  两者每轮都由手工编辑，所以很容易出现偏差。
- 文档：README/REPORT 中的审计计数 22 → 23。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.85.0：手册的审计行现在写
  23 项检查，演练场 bundle 已重建。
- REPORT 项目统计已刷新（204 个文件 / 约 25,050 行 / 299
  次提交）。

## 2.84.0 — 2026-12-29

### 新增

- **新增审计检查（21 → 22）**：演练场示例数必须在
  `playground.html`（`<option value="…">` 条目数）、README
  （"带 N 个内置示例"）和 REPORT（"N 个演练场示例"）之间一致。
  这两个数字之前都出现过偏差（站点甚至显示过过时的 "24"）。
- 修正了通查文档时发现的两个过时数字：README 声称
  演练场有 11 个内置示例（现为 13），而 `docs/internals.md` 说
  `tests/modules.mjs` 有 13 个测试（运行器报告 46）。
- 文档：README/REPORT 中的审计计数 21 → 22。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.84.0：手册的审计行现在写
  22 项检查，演练场 bundle 已重建。
- REPORT 项目统计已刷新（204 个文件 / 约 25,030 行 / 297
  次提交）。

## 2.83.0 — 2026-12-29

### 新增

- `examples/bst.loom`：二叉搜索树（`Node` + `BST` 类），带
  拒绝重复的 `insert`、迭代式 `contains`、经由递归 `walk` 辅助函数的
  中序遍历、`min`/`max` 以及递归的 `depth`。输出：
  `size: 7`、`inorder: 1 3 4 5 7 8 9`、
  `contains 4: true, contains 6: false`、`min/max: 1/9`、
  `height: 3, duplicate insert returns false`。示例数现为 47。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.83.0：`bst` 被加入示例 chips
  和手册表格，索引页示例统计与标题更新为 47，
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（204 个文件 / 约 24,990 行 / 295
  次提交）。

## 2.82.0 — 2026-12-29

### 新增

- **另两个演练场示例**：`unionfind`（路径压缩 + 按秩合并，
  打印各次合并、连通分量数和压缩后的 parent 数组）
  和 `sha256`（手写的 SHA-256，打印 `""`、`abc`
  以及 the quick-brown-fox 句子的摘要）。演练场现在内嵌 13
  个示例，`tests/playground.mjs` 全部运行（`13/13`）。
- README 修正："observable" 要点仍声称 91.0% 的指令
  覆盖率；现在改为 93.6%，并给出当前的 opcode 覆盖率（75/81）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.82.0：演练场副本现在包含
  两个新示例，索引页统计块已修正（46 个示例而非过时的 24，
  覆盖率 93.6% 而非 92%），bundle 已重建。
- REPORT 项目统计已刷新（202 个文件 / 约 24,870 行 / 292
  次提交）。

## 2.81.0 — 2026-12-29

### 新增

- **第七轮模糊测试：针对 JavaScript `Map` 预言机的 map builtins。**
  `tools/fuzz.mjs` 构建随机的 map 字面量，并把 `keys`、`values`、
  `entries`、`has`、`len`、`del`、`merge`、`mapValues`、`mapKeys` 和
  `fromEntries` 的结果与普通 JS `Map` 比较。计数器报告为
  `maps: ok …, mismatches …, internal …`，并纳入 `--seeds` 战役。
- 验证：`--iterations 4000 --seed 777`（2,000 个 map 用例）和
  `--iterations 300 --seeds 2` 运行后为 0 处不一致、0 个内部错误。
- 文档：fuzz 头部注释、README/内部文档/REPORT 的描述。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.81.0：手册的 fuzz 要点和
  索引页功能列表现在说七轮（包含 map builtins），
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（202 个文件 / 约 24,740 行 / 290
  次提交）。

## 2.80.0 — 2026-12-29

### 新增

- `docs/cookbook.md` 中再添两个食谱（20 个食谱、18 个可运行的 `loom`
  块，全部由审计执行）：
  - *位运算与无符号值*：使用 `&` 和 `>>>` 的 `popcount`，`-1 >>> 28` = 15，
    `format("{:08X}", (0x1234 << 16) | 0xABCD)` → `1234ABCD`，`~0` = -1；
  - *多关键字排序、按键去重与深键分组*：使用 `[last, first]` 列表
    键的 `sortBy`、`unique(people, fn(p) { return p.last; })` 以及在键上使用 `groupBy`。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.80.0：手册的文档行写的是
  `cookbook.md（20 个食谱）`，演练场 bundle 已重建。
- REPORT 项目统计已刷新（202 个文件 / 约 24,630 行 / 288
  次提交）。

## 2.79.0 — 2026-12-29

### 新增

- `examples/unionfind.loom`：带路径压缩和按秩合并的 `UnionFind` 类。
  输出：五次合并（`union(0, 1) -> true` …）、`components: 3`、
  `find(0) = 0, find(3) = 0`、`parent after find: [0, 0, 0, 0, 4, 4, 6, 6]`
  （路径压缩可见）以及 `union(0, 3) again -> false, components: 3`。
  示例数现为 46。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.79.0：`unionfind` 被加入示例
  chips 和手册表格（46 个示例），演练场 bundle 已重建。
- REPORT 项目统计已刷新（202 个文件 / 约 24,570 行 / 286
  次提交）。

## 2.78.0 — 2026-12-29

### 新增

- **模块示例对**：`examples/stats-lib.loom`（一个导出 `mean`、`median`、
  `stddev` 和 `NAME` 的统计模块，无副作用）和
  `examples/stats.loom`（导入它并打印
  `mean = 5.00, median = 4.5, stddev = 2.000`）。示例数现为 45。
- **`src/index.js` 中的 `compileFile(source, options)`**：解析一次，
  当程序有顶层 `export` 时按模块编译，否则
  按脚本编译。`loom run` / `loom check` / `loom time` 现在使用它，因此模块
  文件可以直接运行（其导出被忽略），而不是以
  `'export' is only allowed at the top level of a module` 失败。
- `tests/examples.mjs` 现在用 `compileFile` 编译并提供
  `resolveModule` / `compileModule` 宿主钩子，因此示例之间可以互相导入。
- 新增 2 个 CLI 测试（现为 71），用于运行和检查模块文件。
- 文档：模块小节要点、示例表格、内部文档说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.78.0：45 个示例（`stats` / `stats-lib` 的
  chips 和手册行）、71 个 CLI 测试、一条关于直接运行
  模块文件的手册要点，演练场 bundle 已重建。
- REPORT 项目统计已刷新（200 个文件 / 约 24,490 行 / 284
  次提交）。

## 2.77.0 — 2026-12-29

### 新增

- **错误消息显示出错的源码行。** CLI 现在在消息下方打印
  该行，语法错误还带一个脱字符：

  ```
  Syntax error at line 1: unexpected ';'
       1 | let z = ;
         |         ^
  Runtime error: undefined variable 'missing'
    at boom (line 2)
    at <main> (line 4)
       2 |   return missing;
  ```

  为保证这一点安全，`Chunk` 记录其 `file`（`basePath`），嵌套函数
  chunk 继承它，`captureTrace()` 把 `file` 放进每个栈帧；
  只有当最内层栈帧与被报告的源码来自同一文件时才显示该行
  （因此导入模块内部抛出的错误不会指向导入者的
  错误行）。适用于 `run`、`check`、`eval`、`.load` 和 REPL。
- 新增 2 个 CLI 测试（现为 69）和 1 个新 fixture（`cli-error-fn.loom`）。
- 文档：语言参考的错误小节、内部文档说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.77.0：手册中的 69 个 CLI 测试，
  错误段落提到打印的源码行和脱字符，
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（196 个文件 / 约 24,390 行 / 282
  次提交）。

## 2.76.0 — 2026-12-29

### 新增

- **第六轮模糊测试：针对 JavaScript 预言机的字符串流水线。**
  `tools/fuzz.mjs` 现在在 ASCII 字母表上生成 1–4 个链式字符串操作——`upper`、`lower`、
  `trim`、`trimStart`、`trimEnd`、`reverse`、
  `repeat`、`padEnd`、`padStart`、`replace`、`slice` 和 `split`+`join`——并
  把打印结果与等价的 JS 计算比较。计数器
  报告为 `strings: ok …, mismatches …, internal …`，并纳入
  汇总（对 `--seeds` 战役同样如此）。
- 验证：`--iterations 4000 --seed 777` 和 `--iterations 300 --seed
  12345` 运行了 2,000 + 200 个字符串用例，0 处不一致、0 个内部错误。
- 文档：fuzz 头部注释、README/内部文档/REPORT 的描述。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.76.0：手册的 fuzz 要点和
  索引页功能列表现在说六轮（包含字符串流水线），
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（195 个文件 / 约 24,300 行 / 280
  次提交）。

## 2.75.0 — 2026-12-29

### 新增

- `examples/sha256.loom`：手写的 SHA-256（FIPS 180-4）——`pad` 用
  64 位大端位长度构造填充消息，消息
  调度扩展到 64 个字，64 轮压缩使用 `>>>`、`~`、
  `&`、`^` 并以 `>>> 0` 归一化。摘要与 Node 的 `crypto` 一致：
  `""` → `e3b0c442…52b855`，`abc` → `ba7816bf…0015ad`，
  `The quick brown fox jumps over the lazy dog` → `d7a8fbb3…c9e592`，
  `Loom 1.0` → `ca45ed7b…bea1507`。示例数现为 43。
  - 编写它时，我得到了 `abc` 的错误摘要：我把长度的 32 位
    低位字*先于*高位字输出了。空消息没问题，
    因为它的长度是 0——这提醒我们，一个通过的向量可能掩盖
    填充错误。同一段代码的 JS 镜像重现了这个错误值，这就把问题
    锁定在算法上而不是 Loom 上。
- 副作用：语料现在会执行 `BIT_NOT`，因此覆盖率报告显示
  `Opcodes: 75/81`。

### 测量后回退

- 尝试让每帧的 `handlers` 数组变为惰性（在第一次 `TRY` 之前为 `null`），
  以减少每次调用的一次分配。用
  `benchmarks/run.mjs --compare` 做 5/7 次取最佳的运行
  只显示出噪声（`fib` +1.2% 然后 −0.9%，
  `forin` +0.3% 然后 −1.9%），因此该改动被回退，而不是作为
  未经测量的复杂度保留下来。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.75.0：`sha256` 被加入示例
  chips 和手册表格（43 个示例），演练场 bundle 已重建。
- REPORT 项目统计已刷新（195 个文件 / 约 24,180 行 / 278
  次提交）。

## 2.74.0 — 2026-12-29

### 新增

- **`tools/fuzz.mjs --seeds N`**：多 seed 战役模式。脚本
  通过 `spawnSync` 为每个 seed 重新运行自身一次（`seedBase … seedBase+N-1`），
  读回每个子进程的 `artifacts/fuzz-report.json`，打印
  每个 seed 的一行和一份汇总报告，并在任何内部错误、
  预言机不一致或子进程失败时以 1 退出。CI 的 fuzz 步骤现在使用
  `--seeds 2 --iterations 300`。
- 验证：`--seeds 1` 战役使用 20,000 次（seed 777）和 15,000 次
  （seeds 2024、31337）迭代——共 50,000 次迭代——发现 **0** 个
  内部错误和 **0** 处预言机不一致。
- 文档：README 命令、内部文档说明、REPORT 工具行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.74.0：手册显示
  `--seeds 5` 战役命令并在 fuzz 要点中提到汇总，
  演练场 bundle 已重建。
- REPORT 项目统计已刷新（193 个文件 / 约 24,050 行 / 276
  次提交）。

## 2.73.0 — 2026-12-29

### 新增

- `examples/bignum.loom`：以低位在前十进制数字列表表示的
  任意精度整数——`fromNumber`、`toString`、`mulSmall`、`add`，然后是
  `2^100`、`50!` 和 `fib(100)` 及其期望值
  （`2^100 = 1267650600228229401496703205376`、
  `50! = 30414093201713378043612608166064768844377641568960512000000000000`、
  `fib(100) = 354224848179261915075`）。示例数现为 42。
- 文档修正："差异"小节说没有 `instanceof`；现在
  说没有 `instanceof` *运算符*，并指向 `instanceOf(value,
  Class)`。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.73.0：`bignum` 被加入示例
  chips 和手册表格（42 个示例），演练场 bundle 已重建。
- REPORT 项目统计已刷新（193 个文件 / 约 23,960 行 / 274
  次提交）。

## 2.72.0 — 2026-12-29

### 新增

- **`loom test` 汇总显示断言总数**：
  `5 passed, 0 failed, 211 asserts`（没有断言运行时该段会被省略）。
  与 2.52.0 中新增的每文件 `(N asserts)` 相辅相成。
- 新增 1 个 CLI 测试（现为 67；每文件断言的测试现在也会检查
  汇总）。
- 文档：内部文档说明、README/REPORT 的 CLI 计数。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.72.0：手册中的 67 个 CLI 测试，
  `loom test` 行提到汇总中的断言总数，演练场
  bundle 已重建。
- REPORT 项目统计已刷新（191 个文件 / 约 23,870 行 / 272
  次提交）。
## 2.71.0 — 2026-12-29

### 新增

- **Shebang 支持**：以 `#!` 开头的首行会被忽略（因此
  `#!/usr/bin/env loom run` 脚本可以运行），并且后续每一行都保留自己的行号
  （第 2 行的 `print(stackTrace()[0])` 仍报告第 2 行）。其他任何位置的 `#!`
  仍然是 `unexpected character '#'`。
- 新增 5 个核心测试（现为 1159）。
- 文档：词法小节说明、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.71.0：统计（1159 个测试）、手册中注明了 shebang
  规则，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（191 个文件 / ~23,840 行 / 270 次提交）。

## 2.70.0 — 2026-12-29

### 新增

- `examples/shapes.loom`：一个类层次（`Shape` → `Rect` → `Square`，
  `Shape` → `Circle`），练习了 `super.init(...)`、`str()` 重写、用于圆面积的
  `**`、通过展开调用传参的可变参数 `totalArea(...shapes)`、`in` 成员判断，
  以及围绕自定义 `error()` 消息的 `try/catch/finally`。输出：
  `rect with area 12.00`、`square with area 25.00`、
  `circle with area 12.57`、`total area: 49.57`、`rect in list: true`、
  `caught: negative radius: -1`、`finally: cleaned up circle`、
  `caught: blob has no area`。示例数量现为 41。
- 副作用：语料库现在会执行 `CALL_SPREAD`、`GET_METHOD`、`IN` 和 `POW`，
  因此覆盖率报告显示 `Opcodes: 74/81`。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.70.0：`shapes` 被加入示例标签和手册表格
  （41 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（191 个文件 / ~23,810 行 / 268 次提交）。

## 2.69.0 — 2026-12-29

### 新增

- `examples/crc32.loom`：CRC-32（IEEE 802.3），用 `>>>` 构建 256 项表，并
  对照标准测试向量验证——`table[0..3]: 00000000 77073096 EE0E612C 990951BA`、
  `crc32("") = 00000000`、`crc32("a") = E8B7BE43`、`crc32("abc") = 352441C2`、
  `crc32("123456789") = CBF43926`、
  `crc32("The quick brown fox jumps over the lazy dog") = 414FA339`。
  示例数量现为 40。
- 副作用：语料库现在会执行 `USHR` 和 `BIT_XOR`，因此覆盖率报告显示
  `Opcodes: 70/81`。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.69.0：统计中有 81 个操作码和 1154 个测试，
  运算符表显示 `>>>`（`-1 >>> 1` = 2147483647），`crc32` 被加入示例标签和
  手册表格（40 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（189 个文件 / ~23,690 行 / 266 次提交）。

## 2.68.0 — 2026-12-29

### 新增

- **`>>>`（无符号右移）和 `>>>=`**：`-1 >> 1` 是 `-1`，但 `-1 >>> 1` 是
  `2147483647`；结果按 32 位无符号值读取（`0xFFFFFFFF >>> 0` → `4294967295`）。
  与 `<<`/`>>` 优先级相同（左结合），操作数仅限整数，优化器会做常量折叠，
  并且 `>>>=` 可用于局部变量、全局变量、属性、索引和实例字段。
  实现为新的操作码 `USHR`（80 → 81 个操作码）。
- 新增 9 个核心测试（现为 1154）。
- 文档：运算符表（第 11 行与复合赋值行）、位运算小节、语法、内部实现的
  opcode 行与说明、README/REPORT 计数。

## 2.67.0 — 2026-12-29

### 新增

- `examples/utf8.loom`：用位运算手写的 UTF-8 编码/解码——`encodeUtf8`
  （1–4 字节形式）、`decodeUtf8`（带 `error()` 的首字节/后续字节校验）、
  一个十六进制转储和一个往返检查。输出：`A -> 41`、`é -> C3 A9`、
  `€ -> E2 82 AC`、`😀 -> F0 9F 98 80`、
  `Hi 😀! -> 8 bytes [48 69 20 F0 9F 98 80 21]`、`round trip: true`、
  `invalid input: bad lead byte 128 at 1`。示例数量现为 39。
- 副作用：示例语料库现在会执行位运算操作码，因此覆盖率报告从
  `Opcodes: 64/80` 变为 `68/80`（`BIT_AND`、`BIT_OR`、`SHL`、`SHR` 不再出现在
  `opcodes.missing` 中）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.67.0：`utf8` 被加入示例标签和手册表格
  （39 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（187 个文件 / ~23,590 行 / 263 次提交）。

## 2.66.0 — 2026-12-29

### 新增

- **C 风格 `for` 头部中的逗号分隔表达式列表**：init 和 update 位置都接受
  `a, b, c`（`for (i = 0, j = n; i < j; i += 1, j -= 1) { ... }`）。表达式从左
  到右求值，只保留最后一个值（其余被弹出）。逗号*不是*通用运算符——
  `print((1, 2))` 仍然是语法错误——而声明列表
  （`for (let i = 0, j = 2; ...)`）照旧工作。
- 新增 6 个核心测试（现为 1145）。
- 文档：`for` 语句条目、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.66.0：统计（1145 个测试）、手册的循环代码片段显示
  `for (let i = 0, j = 5; i < j; i += 1, j -= 1)` 并带有逗号列表的注释，
  并且 playground 包已重新构建。
- REPORT 项目统计已刷新（185 个文件 / ~23,480 行 / 261 次提交）。

## 2.65.0 — 2026-12-29

### 新增

- `examples/trie.loom`：用嵌套 map 构建的 `Trie` 类——`insert`
  （对重复项返回 `false`）、`contains`、`startsWith`，以及用顶层 `collect`
  辅助函数遍历树并返回已排序单词列表的 `words()`。输出：6 个单词、
  `contains ca: false`、`startsWith ca: true`、
  `words: car, cart, cat, do, dog, dot`。示例数量现为 38；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.65.0：`trie` 被加入示例标签和手册表格
  （38 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（185 个文件 / ~23,440 行 / 259 次提交）。

## 2.64.0 — 2026-12-29

### 修复

- **`groupBy` 按深度相等对列表/map 键分组**（与 `unique`、`count`、`contains`
  和 `indexOf` 一致）：`groupBy([[1, 2], [1, 3], [2, 4]], fn(x)
  { return [x[0]]; })` 过去会创建三个分组，因为每个 `[x[0]]` 都是新列表；
  现在它产生 `{[1]: [[1, 2], [1, 3]], [2]: [[2, 4]]}`（保留第一个键实例）。
  原始类型键不变，实例/函数键仍按引用分组。
- 新增 6 个核心测试（现为 1139）。
- 文档：标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.64.0：统计（1139 个测试）、手册注明 `groupBy`
  的容器键按深度相等分组，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（183 个文件 / ~23,350 行 / 257 次提交）。

## 2.63.0 — 2026-12-29

### 新增

- **`repeat(list, n)`**：列表通过拼接自身的副本来重复
  （`repeat([1, 2], 3)` → `[1, 2, 1, 2, 1, 2]`）；大小限制和非负整数检查
  仍然适用。
- **`indexOf(list, value, start?)` / `lastIndexOf(list, value)`**：按**深度**
  相等查找元素（`indexOf([[1], [2]], [2])` → `1`），不存在时返回 `-1`；
  `start` 可以为负。字符串行为与之前相同。
- 新增 8 个核心测试（现为 1133）。
- 文档：标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.63.0：统计（1133 个测试）、手册提到列表的
  `repeat` 以及 `indexOf`/`lastIndexOf` 的深度查找，并且 playground 包已
  重新构建。
- REPORT 项目统计已刷新（183 个文件 / ~23,300 行 / 255 次提交）。

## 2.62.0 — 2026-12-29

### 新增

- `examples/matrix.loom`：以行列表表示的矩阵——`zeros`、`multiply`、
  `transpose`、`identity`、`minor`，以及递归的余子式 `determinant`。
  输出：`A * B = [[19, 22], [43, 50]]`、`A^T = [[1, 3], [2, 4]]`、
  `det(A) = -2`、`det(3x3) = 3`。示例数量现为 37；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.62.0：`matrix` 被加入示例标签和手册表格
  （37 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（183 个文件 / ~23,250 行 / 253 次提交）。

## 2.61.0 — 2026-12-29

### 新增

- **`tools/coverage.mjs` 中的操作码覆盖率**：除了逐指令位图之外，报告现在
  还会列出所有示例和基准中至少执行过一次的操作码，并把
  `opcodes: { total, executed, missing }` 写入 `artifacts/coverage.json`。
  当前语料库：`Opcodes: 64/80 executed (never: BIT_AND, BIT_OR, BIT_XOR, SHL,
  SHR, BIT_NOT, RETHROW, IMPORT, GET_METHOD, CALL_SPREAD, MAP_MERGE,
  SUB_GLOBAL_IMM, IN, SUPER_PROP, SUPER_SET, POW)`——这些改由核心测试和 Loom
  自测覆盖。还为每个结果新增了逐文件的 `opcodes` 列表。
- 文档：内部实现的覆盖率说明、README 目录树行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.61.0：手册的覆盖率行提到了操作码覆盖率，并且
  playground 包已重新构建。
- REPORT 项目统计已刷新（181 个文件 / ~23,140 行 / 251 次提交）。

## 2.60.0 — 2026-12-29

### 新增

- **`benchmarks/run.mjs --compare FILE`**：打印每个基准相对更早的
  `results.json` 的百分比变化（在新结果写入之前读取），例如
  `concat.loom compile 3.2 ms run 43.3 ms (best of 2) 400000 -19.2% vs baseline (53.6 ms)`。
  缺失/无法读取的基线会报告 `cannot read baseline '...'` 并以退出码 1 结束。
- 文档：README 基准测试小节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.60.0：手册的基准测试行提到了 `--compare FILE`，
  并且 playground 包已重新构建。
- REPORT 项目统计已刷新（181 个文件 / ~23,080 行 / 249 次提交）。

## 2.59.0 — 2026-12-29

### 新增

- **`unique(list, keyFn?)`**：可选的键函数按 `keyFn(element, index)` 去重，
  同时保留每个分组的第一个元素——`unique([{id: 1}, {id: 2}, {id: 1}], fn(u) { return u.id; })`。
  键遵循与值相同的规则（原始类型按值、列表/map 按深度、实例按引用）；
  `unique(list)` 不变。
- 新增 7 个核心测试（现为 1125）。
- 文档：标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.59.0：统计（1125 个测试）、手册的标准库列表显示
  `unique(list, keyFn?)`，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（181 个文件 / ~23,030 行 / 247 次提交）。

## 2.58.0 — 2026-12-29

### 新增

- **`takeWhile(x, fn)` / `dropWhile(x, fn)`**：在第一个使
  `fn(element, index)` 为假的元素处切分——`takeWhile` 保留前缀，`dropWhile`
  丢弃前缀。适用于列表和字符串（字符串按字符切分），并接受恒假的谓词
  （`[]` / 整个列表）。
- 新增 9 个核心测试（现为 1118）。内置函数数量 114 → 116。
- 文档：标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.58.0：统计（116 个内置函数、1118 个测试）、手册
  标准库列表中的 `takeWhile`/`dropWhile`，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（181 个文件 / ~22,990 行 / 245 次提交）。

## 2.57.0 — 2026-12-29

### 新增

- `examples/heap.loom`：二叉最小堆（`heapPush`、`heapPop`、`heapSort`）外加
  一个优先队列演示。输出：堆排序 `[1, 2, 3, 5, 7, 8, 9]`，下一个任务优先级
  `1`，以及任务顺序 `answer mail -> fix bug -> write docs -> deploy`。
  示例数量现为 36；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.57.0：`heap` 被加入示例标签和手册表格
  （36 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（181 个文件 / ~22,930 行 / 243 次提交）。

## 2.56.0 — 2026-12-29

### 新增

- **`sortBy` 接受列表键**：键逐元素比较（较短的列表在前），因此
  `sortBy(people, fn(p) { return [p.last, p.first]; })` 是多键排序。
  数字和字符串仍然可用；在同一个列表键中混用类型会失败并报
  `sortBy keys must be numbers, strings or lists of those`。
- 新增 6 个核心测试（现为 1109）；旧的“sortBy 键类型”测试现在使用数字/字符串
  混合键。
- 文档：标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.56.0：统计（1109 个测试）、手册的标准库列表记录了
  `sortBy` 的列表键，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（179 个文件 / ~22,850 行 / 241 次提交）。

## 2.55.0 — 2026-12-29

### 新增

- `examples/markov.loom`：二元马尔可夫链——从一段 14 词的文本中学习单词转移
  （7 个转移），然后用 `seedRandom(7)` 生成三个 8 词句子，使输出可复现；
  重新设置种子会产生相同的第一句。示例数量现为 35；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.55.0：`markov` 被加入示例标签和手册表格
  （35 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（179 个文件 / ~22,800 行 / 239 次提交）。

## 2.54.0 — 2026-12-29

### 变更

- **内置函数忽略多余的参数**，与用户函数一致：只有缺少参数才是错误
  （`'str' expects 1 argument(s) but got 0`）。这使得 `map([1, 2, 3], str)`
  可以工作，尽管 `map` 以 `(value, index)` 调用回调——这正是文档中说明的
  用户函数忽略多余参数的原因。
- 新增 7 个核心测试（现为 1103）。
- 文档：标准库介绍、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.54.0：统计（1103 个测试）、手册注明内置函数忽略
  多余的参数（`map(xs, str)` 可以工作），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（177 个文件 / ~22,730 行 / 237 次提交）。

## 2.53.0 — 2026-12-29

### 新增

- `examples/perceptron.loom`：在 AND 上用感知器规则训练的单层感知器。
  打印每个 epoch 的错误数（`1, 3, 3, 2, 1, 0`）、学到的权重 `[0.2, 0.1]` 和
  偏置 `-0.2`、四个预测结果，以及
  `4/4 training examples classified correctly` 汇总。示例数量现为 34；
  新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.53.0：`perceptron` 被加入示例标签和手册表格
  （34 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（177 个文件 / ~22,700 行 / 235 次提交）。

## 2.52.0 — 2026-12-29

### 新增

- **测试运行器中的断言计数**：`assert` 内置函数会递增 `vm.assertCount`；
  `loom test` 为每个文件打印 `ok   <file> (N asserts)`
  （以 `exit(0)` 结尾的文件打印 `(exit 0)`），而 `tests/loom.mjs` 报告实际
  执行的断言数量（`211 assertions executed in the suite`），而不是基于源码
  文本的估算。`runCapture` 现在还会返回 `vm`。
- 新增 2 个 CLI 测试（现为 66）和 1 个新 fixture（`cli-asserts.loom`）。
- 文档：内部实现说明、README/REPORT 计数。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.52.0：手册中的 CLI 测试为 66 个，`loom test` 行
  提到了逐文件的断言计数，自测行显示 211 个断言，并且 playground 包已重新
  构建。
- REPORT 项目统计已刷新（175 个文件 / ~22,620 行 / 233 次提交）。

## 2.51.0 — 2026-12-29

### 新增

- `examples/csv.loom`：处理引号字段和 `""` 转义的 CSV 解析器，随后是一个
  对齐的报告（通过 `padEnd` 计算列宽、`-+-` 分隔线，以及带一位小数的
  `format` 汇总）。输出：一张 3 行表格，总分为 256，平均分为 85.3。
  示例数量现为 33；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.51.0：`csv` 被加入示例标签和手册表格
  （33 个示例），并且 playground 包已重新构建。
- REPORT 项目统计已刷新（174 个文件 / ~22,570 行 / 230 次提交）。

## 2.50.0 — 2026-12-29

### 新增

- `docs/cookbook.md` 中新增两个食谱（18 个食谱，16 个可运行的 `loom` 代码块，
  全部由审计执行）：
  - *运算符小抄*：`**`（右结合，`-2 ** 2` = -4）、`**=`、链式比较、
    `in` / `not in`、带 `or`/`and` 回退的 `&&` / `||`；
  - *调试*：`error()` + `try/catch` + `stackTrace()`，展示栈帧数量和最内层帧
    是 `<main>`，外加一个 `assert` 检查。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.50.0：手册的文档行写着 `cookbook.md（18 个食谱）`，
  并且 playground 包已重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,470 行 / 228 次提交）。

## 2.49.0 — 2026-12-29

### 新增

- **`stackTrace()` 内置函数**：把当前调用栈返回为 `at name (line N)` 字符串
  列表，最内层帧在前——与运行时错误下打印的栈帧形状相同。方法帧命名为
  `Class.method`；尾调用会替换调用者帧，因此尾调用链显示更少的帧；
  每次调用都返回一个新列表。
- 新增 6 个核心测试（现为 1096）和 1 个新的自测断言。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.49.0：统计（114 个内置函数、1096 个测试、
  ~212 个断言）、手册内置函数列表中的 `stackTrace()`，并且 playground 包已
  重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,420 行 / 226 次提交）。

## 2.48.0 — 2026-12-29

### 新增

- **`&&` 和 `||` 运算符别名**：是 `and` / `or` 的别名——优先级相同、短路
  行为相同、返回操作数的语义相同（`false && bump()` 不会调用 `bump`），
  并且 `&&` / `||` 可与比较混用（`1 < 2 && 2 < 3`）。解析器会把它们规范化为
  `and` / `or`。
- 新增 7 个核心测试（现为 1090）。
- 文档：运算符表行、短路说明、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.48.0：统计（1090 个测试）、手册的逻辑行提到了
  `&&` / `||` 别名，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,380 行 / 224 次提交）。

## 2.47.0 — 2026-12-29

### 新增

- **`**=` 复合赋值**：适用于变量、属性和索引（`x **= 2`、`m.n **= 3`、
  `xs[0] **= 4`），并产生被赋的值。
- **`x not in y` 运算符**：在比较层级上作为 `!(x in y)` 的语法糖，适用于
  列表、map（按键）和字符串（子串）。
- 新增 10 个核心测试（现为 1083）和 2 个新的自测断言。
- 文档：运算符表（`**=`、`not in`）、关于 `not in` 的说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.47.0：统计（1083 个测试、~211 个断言）、手册的
  运算符表列出了 `not in` 和 `**=`，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,340 行 / 222 次提交）。

## 2.46.0 — 2026-12-29

### 新增

- **`**` 幂运算符**：右结合且比 `*` `/` `%` 更紧——`2 ** 10` = 1024、
  `2 ** 3 ** 2` = 512、`1 + 2 ** 3 * 2` = 17，一元负号在其后应用
  （`-2 ** 2` = -4、`(-2) ** 2` = 4）。支持负指数和小数指数，与
  `pow(a, b)` 一致；非数字会失败并报
  `cannot raise string to the power of number`。常量表达式由优化器折叠。
  - 新操作码 `POW`（79）→ **80 个操作码**。
- 新增 11 个核心测试（现为 1073）和 2 个新的自测断言。
- 文档：运算符表（新增优先级行）、内部实现的 opcode 行与说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.46.0：统计（80 个操作码、1073 个测试、
  ~209 个断言）、手册的算术行记录了 `**`，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,280 行 / 220 次提交）。

## 2.45.0 — 2026-12-29

### 新增

- **链式比较**：`a < b < c` 表示 `a < b and b < c`——中间操作数只求值一次，
  比较会短路，结果是布尔值。适用于 `<`/`<=`/`>`/`>=` 以及 `==`/`!=` 链
  （`0 <= n <= 10`、`a == b == c`）。不同优先级的运算符保持旧形式
  （`a < b == c` 仍是 `(a < b) == c`）。
  - 实现：Pratt 循环构建 `CompareChain` 节点；编译器把每个操作数存入临时
    局部变量，并跳转到共享的 `false` 块。
- 新增 9 个核心测试（现为 1062）和 1 个新的自测断言。
- 文档：比较小节（替换了旧的“不支持链式比较”说明）、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.45.0：统计（1062 个测试、~207 个断言）、手册的
  运算符表记录了链式比较，并且 playground 包已重新构建。
- REPORT 项目统计已刷新（172 个文件 / ~22,220 行 / 218 次提交）。
## 2.44.0 — 2026-12-29

### 新增

- `examples/huffman.loom`：端到端的 Huffman 编码 —— 字符频率、通过反复合并
  两个最轻节点构建的前缀树、遍历树收集的编码表，以及带往返校验的编码
  和解码。`abracadabra` 变成 23 位（3 字节），编码为 a=0、b=110、c=100、
  d=101、r=111。示例数量现为 32 个；并新增了黄金输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.44.0：`huffman` 被加入示例标签和手册表格
  （32 个示例），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（172 个文件 / 约 22,120 行 / 216 次提交）。

## 2.43.0 — 2026-12-29

### 新增

- **`loom time <file.loom> [args...]`**：像 `loom run` 一样运行程序，并向
  stderr 打印 `loom time: N ms`（stdout 保持干净以便管道）；脚本参数会
  原样传递，文件不存在时报 `loom: no such file '<file>'` 并以退出码 1
  退出。
- 新增 4 个 CLI 测试（现为 64 个）。
- 文档：README 的 CLI 树、语言快速上手、内部实现说明。

### 变更（实验，已回退）

- 尝试把 `GET_GLOBAL <name>; CALL` 融合为一个 `CALL_GLOBAL` 操作码。在
  500k 次调用的 `len()` 微基准下，它测得 108–112 ms，而基线为
  105–106 ms（15 次取最好），即**慢**了 3–6% —— 合并后的 `CALL` 分支里
  额外的分支判断比省下的分派开销更贵。已回退；该测量记录在
  `docs/internals.md` 中。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.43.0：手册中 CLI 测试 64 个、CLI 表格新增
  `loom time` 一行、落地页的 CLI 列表包含 `time`，并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（170 个文件 / 约 22,020 行 / 213 次提交）。

## 2.42.0 — 2026-12-29

### 新增

- `examples/diff.loom`：基于最长公共子序列表的按行 diff —— 该表自底向上
  填满，然后遍历它输出 `-`（删除）、`+`（新增）和以空格开头（保留）的
  行。输出：6 个变更行，LCS 长度 3。示例数量现为 31 个；并新增了黄金
  输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.42.0：`diff` 被加入示例标签和手册表格
  （31 个示例），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（170 个文件 / 约 21,940 行 / 211 次提交）。

## 2.41.0 — 2026-12-29

### 新增

- **多行字符串**：`"""..."""` 可以跨行；内容原样保留（包括换行和缩进），
  转义和 `${}` 插值与普通双引号字符串一样工作，内部可以出现单个 `"` 或
  `'` 字符。单引号和双引号字符串仍然不能跨行；未终止的 `"""` 会以
  `unterminated string` 失败。
- 新增 9 个核心测试（现为 1053 个）。
- 文档：字符串章节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.41.0：统计数据（1053 个测试）、手册的字符串
  章节新增一段关于多行字符串的说明，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（168 个文件 / 约 21,860 行 / 209 次提交）。

## 2.40.0 — 2026-12-29

### 新增

- `examples/turing.loom`：一个小型图灵机解释器，其中转移表是数据
  （`rules[state][symbol] = [write, move, next]`）。它运行一台二进制自增
  机器（纸带 `1101` → `0011`，3 步，带逐步轨迹）和一台一元自增机器
  （4 步），并在机器卡住时显示 "no rule for idle/_" 消息。示例数量现为
  30 个；并新增了黄金输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.40.0：`turing` 被加入示例标签和手册表格
  （30 个示例），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（168 个文件 / 约 21,810 行 / 207 次提交）。

## 2.39.0 — 2026-12-29

### 新增

- **REPL `.reset`**：通过换入一个全新的 VM 丢弃所有全局变量（宿主回调由
  `makeReplVm()` 重建）；`.help` 会列出它。
- **REPL 关闭修复**：在 readline 接口关闭后到达的缓冲 `line` 事件
  （`.exit`/`.quit`/EOF）现在会被忽略，而不是去对已死的接口调用
  `prompt()` —— 之前当输入是管道时，这会以 `ERR_USE_AFTER_CLOSE` 和
  退出码 1 崩溃。
- 新增 3 个 CLI 测试（现为 60 个）。
- 文档：README 的 REPL 一行、语言快速上手、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.39.0：手册中 CLI 测试 60 个、REPL 命令表新增
  `.reset` 一行、落地页的 REPL 命令列表提到 `.time/.reset`，并且
  playground 打包产物已重新构建。
- REPORT 项目统计已刷新（166 个文件 / 约 21,720 行 / 205 次提交）。

## 2.38.0 — 2026-12-29

### 新增

- **副作用导入**：`import "./setup.loom";` 会求值该模块但不绑定任何名字
  （导出映射被丢弃）。模块缓存仍然生效，因此导入两次只运行一次；
  `import "./mod.loom" as name;` 作为命名空间形式继续可用。
- 新增 3 个模块测试（现为 46 个）和 2 个新夹具。
- 文档：模块章节、语法（`importStmt`）、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.38.0：手册中模块测试 46 个、模块章节新增一条
  关于副作用导入的条目，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（166 个文件 / 约 21,660 行 / 203 次提交）。

## 2.37.0 — 2026-12-29

### 新增

- **`super.name++` / `++super.name` 与 `super.name ??= v` / `||= v` / `&&= v`**：
  更新和短路赋值形式现在通过父类 getter 读取，并通过 `super` 赋值语义
  写入（setter，否则为自有字段）；后缀递增返回旧值。适用 Loom 真值规则
  （只有 `nil`/`false` 为假，所以 `super.w ||= 7` 会保留 `0`）。静态
  上下文不变。
- 新增 6 个核心测试（现为 1044 个）和 1 条新的自检断言。
- 文档：类章节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.37.0：统计数据（1044 个测试、约 205 条断言）、
  手册类章节提到 `super.v++` 和 `super.v ??= x`，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（164 个文件 / 约 21,580 行 / 201 次提交）。

## 2.36.0 — 2026-12-29

### 新增

- **`super.name = v` 赋值**：在实例方法中会在父类链上查找 setter（以
  `this` 调用）；没有 setter 时把值写入自有字段（绕过子类 setter）。
  只有 getter 的属性会以 `cannot set property 'name' on instance (it has
  a getter but no setter)` 失败。复合形式（`super.v += 3`）先通过父类
  getter 读取，赋值表达式的值是所赋的值。静态上下文仍会给父类的静态
  字段赋值。
  - 新操作码 `SUPER_SET`（78）→ **79 个操作码**。
- 新增 6 个核心测试（现为 1038 个）和 1 条新的自检断言。
- 文档：类章节、操作码表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.36.0：统计数据（79 个操作码、1038 个测试、
  约 204 条断言）、手册类章节记录 `super.name = v`、落地页的类条目
  提到它，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（164 个文件 / 约 21,490 行 / 199 次提交）。

## 2.35.0 — 2026-12-29

### 新增

- **`docs/cookbook.md`**：16 个食谱（集合管道、字符串处理、解构/默认值/
  展开、带访问器/`super`/`str()`/`iter()` 的类、错误处理与 `defer`、
  记忆化递归、带种子的随机数、`switch` 守卫与带标签的块、自定义可迭代
  对象、可选值、JSON 往返、`format` 规格、断言、用映射计数、模块、
  CLI 脚本）。它的 14 个 `loom` 代码块都是自包含程序。
- **新的审计检查（共 21 项）**：`docs/cookbook.md` 中的每个 `loom` 代码块
  都会被 `runCapture` 编译并执行；任何错误都会使审计失败，这样食谱就
  不会腐坏。
- 文档：README 链接 cookbook、REPORT 文档表行（3 个文件）和审计说明、
  内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.35.0：手册和落地页链接到 `docs/cookbook.md`、
  手册的审计一行写着 21 项检查，并且 playground 打包产物已重新构建。
- REPORT 统计已刷新（164 个文件 / 约 21,390 行 / 197 次提交）。

## 2.34.0 — 2026-12-29

### 新增

- **`super.name` 读取**：在实例方法中，`super.name` 在父类链上解析 ——
  getter 以 `this` 调用，否则返回一个方法作为绑定方法
  （`let f = super.greet; f()`）。在静态上下文中它查找静态 getter
  （无参数调用）、静态字段和静态方法。缺少的成员会以
  `class X has no property 'name'` / `class X has no static property
  'name'` 失败。实例字段不在类链上，因此 `super.field` 不会读取字段。
  `super.m(args)` 和 `super(...)` 不变。
  - 新操作码 `SUPER_PROP`（77）→ **78 个操作码**。
- 新增 9 个核心测试（现为 1032 个）和 1 条新的自检断言。
- 文档：类章节、操作码表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.34.0：统计数据（78 个操作码、1032 个测试、
  约 203 条断言）、手册类章节记录 `super.name` 读取、落地页的类条目
  提到它，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（163 个文件 / 约 21,110 行 / 194 次提交）。

## 2.33.0 — 2026-12-29

### 新增

- **`count(str, pattern)`**：统计不重叠的子串出现次数
  （`count("banana", "an")` → 2，`count("aaa", "aa")` → 1）；空模式会以
  `count pattern must not be empty` 失败。`count(list, value)` 不变。
- **`starts(list, prefix)` / `ends(list, suffix)`**：按深相等做列表
  前缀/后缀检查（`starts([1, 2, 3], [1, 2])` → true、
  `ends([[1, 2], 3], [[1, 2]])` → false）；字符串不变。
- 新增 10 个核心测试（现为 1023 个）和 1 条新的自检断言。
- 文档：标准库表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.33.0：统计数据（1023 个测试、约 202 条断言）、
  手册的标准库段落注明 `count`（列表或子串）和 `starts`/`ends`（字符串
  或列表前缀/后缀），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（163 个文件 / 约 21,010 行 / 192 次提交）。

## 2.32.0 — 2026-12-29

### 新增

- **`format` 的进制与定点数类型**：整数的 `x`/`X`（十六进制）、`b`
  （二进制）、`o`（八进制）（255 的 `{:x}` → `ff`、`{:04x}` → `00ff`），
  以及默认为 6 位小数的定点数 `f`（1 的 `{:f}` → `1.000000`、
  `{:.2f}` → `3.14`）。它们可以与宽度、对齐和零填充组合；`{:>x}` 现在
  有效（右对齐十六进制），并且对非整数使用 `x`/`b`/`o` 会以
  `format: type 'x' requires an integer` 失败。
- 新增 10 个核心测试（现为 1013 个）；旧的"bad spec"测试现在使用 `{:z}`。
- 文档：`format` 行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.32.0：统计数据（1013 个测试）、手册的
  `format` 条目列出 `{:x}`/`{:04x}`/`{:.2f}`、落地页的 format 卡片新增
  `format("{:04x}", 255)` 和 `format("{:.2f}", 3.14159)`，并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（163 个文件 / 约 20,940 行 / 190 次提交）。

## 2.31.0 — 2026-12-29

### 新增

- **`format` 的小数精度**：`{:.2}` 用 `toFixed(2)` 格式化一个数，并可与
  宽度/对齐/填充组合 —— `{:8.2}`、`{:<8.2}`、`{:08.2}`、`{:^8.2}`、
  `{0:.2}`。带精度的非数值会以 `format: precision requires a number`
  失败；超过 100 位会失败；`{:0}` 和 `{:.}` 会被当作坏规格拒绝。
- 新增 12 个核心测试（现为 1003 个）。
- 文档：`format` 行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.31.0：统计数据（1003 个测试）、手册的
  `format` 条目提到 `{:.2}`、落地页的 format 卡片新增
  `format("{:8.2}", 3.14159)`，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（163 个文件 / 约 20,900 行 / 188 次提交）。

## 2.30.0 — 2026-12-29

### 变更（性能）

- **实例属性写入使用带缓存的访问器查找**：`findAccessors` 为每个类缓存
  `{ setter, getter }`（`cls.accessorCache`），因此实例上的 `setProp`
  只需一次缓存查找，而不用遍历父类链两次（`findSetter` +
  `findGetter`）。访问器在类创建时固定，因此缓存不会过期。
  - 使用新的 `benchmarks/setprop.loom` 做 A/B（500k 次实例字段写入，
    9 次取最好）：62.5–63.4 ms → **60.4–60.8 ms**（约 3.5%）。
  - 尝试过并回退：内联 `SET_PROP` 的映射分支（有内联 77–79 ms，无内联
    77–78 ms —— 无变化）。
- 新增 6 个核心测试（现为 991 个），覆盖 setter、继承的 setter、只有
  getter 的赋值错误、绑定方法缓存失效和复合字段写入。
- 文档：内部实现说明、基准表（12 个基准）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.30.0：统计数据（991 个测试、12 个基准）、
  手册的基准列表包含 `setprop`，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（163 个文件 / 约 20,860 行 / 186 次提交）。

## 2.29.0 — 2026-12-29

### 新增

- `examples/idioms.loom`：带注释的语言习语巡礼，其打印输出兼作快速参考
  —— 解构/默认值/剩余、展开、闭包、双变量 `for..in`、`switch` 守卫、
  带标签块的提前退出、`defer` 的 LIFO、带捕获错误的 `try/catch`、高阶
  辅助函数、带 getter/`str()`/`iter()`/静态字段的类、可选链和 `??`、
  JSON 往返、进制字面量和分隔符。示例数量现为 29 个；并新增了黄金
  输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.29.0：`idioms` 被加入示例标签和手册表格，
  并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（162 个文件 / 约 20,800 行 / 184 次提交）。

## 2.28.0 — 2026-12-29

### 新增

- `examples/todo.loom`：一个 JSON 支撑的待办清单，它添加三个条目、把一个
  标为完成，用 `format` 打印列表，保存 `artifacts/todo.json`（158 字节，
  缩进），用 `parseJson` 读回并打印往返后的 JSON。示例数量现为 28 个；
  并新增了黄金输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.28.0：`todo` 被加入示例标签和手册表格，并且
  playground 打包产物已重新构建。
- REPORT 项目统计已刷新（160 个文件 / 约 20,660 行 / 182 次提交）。

## 2.27.0 — 2026-12-29

### 变更（测试）

- 模糊测试器的随机程序生成器（kind 22）现在会生成带多值标签、`when`
  守卫、可选贯穿（第一个 case 有时省略 `break`）和 `default` 的
  `switch` 语句，因此新的 `switch`/守卫代码路径会与其他部分一起被
  模糊测试。验证干净：种子 12345 上 1,500 次迭代，种子 777 和 4242 上
  各 3,000 次迭代（0 个内部错误，0 个不匹配）。
- 测试/文档计数无变化（仅生成器）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.27.0：手册的模糊测试条目现在提到
  `switch`/守卫/贯穿生成器，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（158 个文件 / 约 20,590 行 / 180 次提交）。

## 2.26.0 — 2026-12-29

### 新增

- **`switch` 中的 `case` 守卫**：`case 值 when 条件:` 只在判别式等于标签
  **且**守卫为真时才匹配；守卫只在相等之后才求值（因此值不同时没有
  副作用），并且为假的守卫会继续尝试下一个标签。支持多值标签
  （`case 1, 2 when c:`）、能看到外层变量，`default` 没有守卫。
  - 实现：`parseSwitch` 记录 `cases[i].guard`；`compileSwitch` 生成
    `EQ; JUMP_IF_FALSE skipGuard; guard; JUMP_IF_FALSE nextTest; JUMP body`。
- 新增 7 个核心测试（现为 985 个）和 1 条新的自检断言。
- 文档：switch 章节、语法（`switchItem`）、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.26.0：统计数据（985 个测试、约 201 条断言）、
  手册的控制流示例现在展示 `case 3 when x > 2:`，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（158 个文件 / 约 20,560 行 / 178 次提交）。

## 2.25.0 — 2026-12-29

### 新增

- **`loom check <files...>`**：编译文件而不运行；为每个文件打印
  `ok   <file>`，通过通常的格式化器报告语法错误，并且如果有任何文件
  失败（或未给定文件）则以 1 退出。相对导入使用与 `loom run` 相同的
  `basePath` 解析。
- **更清晰的缺失文件错误**：`loom run`/`loom disasm`（以及
  `loom check`）现在打印 `loom: no such file '<file>'` 并以 1 退出，
  而不是抛出原始的 Node 栈跟踪。
- 新增 6 个 CLI 测试（现为 57 个）。
- 文档：CLI 树行、语言快速运行章节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.25.0：统计数据（57 个 CLI 测试）、手册 CLI
  表记录 `loom check <files...>`、落地页的 CLI 列表包含 `check`，并且
  playground 打包产物已重新构建。
- REPORT 项目统计已刷新（158 个文件 / 约 20,500 行 / 176 次提交）。

## 2.24.0 — 2026-12-29

### 新增

- **`argv()`**：脚本参数。`loom run file.loom a b`（以及隐式的
  `loom file.loom a b` 形式）让 `argv()` 返回 `["a", "b"]`；每次调用
  返回一份新的副本，没有参数的宿主（测试、playground）得到 `[]`。
  CLI 用法文本现在显示 `[args...]`。内置函数：112 → **113**。
- 新增 2 个 CLI 测试（现为 51 个）和 1 个新夹具（`cli-argv.loom`）。
- 文档：内置函数表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.24.0：统计数据（113 个内置函数、51 个 CLI
  测试、49 个夹具）、手册 CLI 表显示 `loom run <file.loom> [args...]`
  并列出 `argv()`，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（158 个文件 / 约 20,400 行 / 174 次提交）。

## 2.23.0 — 2026-12-29

### 变更（工具链）

- **`tools/audit.mjs` 从 16 项检查增至 20 项**：每个示例必须有黄金输出，
  每个黄金输出必须属于某个示例，每个示例必须列在 README 的示例表中，
  并且每个内置函数必须在 `tests/`、`examples/`、`benchmarks/` 或
  `tools/` 的某处被用到。通过临时添加一个没有黄金输出的示例验证了
  新检查（它们按预期失败）。
- 新增 2 个核心测试（现为 978 个），以便 `tan`、`atan2` 和 `clock`
  被覆盖（它们是测试语料中仅剩的缺失内置函数）。
- 文档：REPORT 工具表行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.23.0：统计数据（978 个测试、手册 CI 章节中的
  20 项审计检查），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（157 个文件 / 约 20,360 行 / 172 次提交）。

## 2.22.0 — 2026-12-29

### 新增

- **数学内置函数**：`log`、`exp`、`log2`、`log10`、`asin`、`acos`、`atan`
  （包装 `Math.*`）以及可变参数的 `hypot(...)`（至少一个参数，
  `hypot(3, 4)` → 5）。内置函数：104 → **112**。
- 新增 8 个核心测试（现为 976 个）和 1 条新的自检断言。
- 文档：数学章节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.22.0：统计数据（112 个内置函数、976 个测试、
  约 200 条断言）、手册新增一段紧凑的数学函数说明，并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（157 个文件 / 约 20,290 行 / 170 次提交）。

## 2.21.0 — 2026-12-29

### 变更

- **`unique` 现在对容器使用深相等**：`unique([[1, 2], [1, 2], [3]])` →
  `[[1, 2], [3]]` 且 `unique([{a: 1}, {a: 1}])` → `[{a: 1}]`，与 `==`
  一致；原始值仍然走 `Set`，实例/函数仍按引用比较。之前所有值都用
  JS `Set` 的同一性比较，因此结构相等的列表/映射会被保留两份。
- 新增 7 个核心测试（现为 968 个）和 1 条新的自检断言。
- 文档：`unique` 行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.21.0：统计数据（968 个测试、约 199 条断言）、
  手册和落地页提到 `unique`（容器深比较），并且 playground 打包产物
  已重新构建。
- REPORT 项目统计已刷新（157 个文件 / 约 20,240 行 / 168 次提交）。

## 2.20.0 — 2026-12-29

### 新增

- **`listDir(path)`** 和 **`makeDir(path)`** 宿主内置函数：`listDir` 返回
  按字典序排序的目录条目名；`makeDir` 递归创建目录（已存在也可以）并
  返回 `nil`。
  - 新的 VM 挂钩 `listDir` / `makeDir`（在 CLI、示例运行器和覆盖率
    工具中接好；`runCapture` 会透传它们）。
  - 内置函数：102 → **104**。
- 新增 2 个 CLI 测试（现为 49 个）和 2 个新夹具（`cli-dirs.loom`、
  `cli-dirs-bad.loom`）。
- 文档：宿主 I/O 表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.20.0：统计数据（104 个内置函数、49 个 CLI
  测试、48 个夹具）、手册和落地页在宿主 I/O 组列出 `listDir`/`makeDir`，
  并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（157 个文件 / 约 20,190 行 / 166 次提交）。
## 2.19.0 — 2026-12-29

### 新增

- **`seedRandom(n)`**：调用之后，`random()` 会切换为一个确定性的
  Park–Miller 生成器（`state = state * 48271 % 2147483647`，返回
  `state / 2147483647`，取值在 `[0, 1)` 内），因此模拟和测试变得可复现。
  未设置种子时，`random()` 仍然使用 `Math.random`。
  - 种子会被规范化到 `1..2147483646`（`0` → 1）；非整数会失败并报
    `seedRandom expects an integer`；该函数返回 `nil`。
  - 内置函数：101 → **102**。
- 新增 9 个核心测试（现为 961 个）和 1 条新的自测断言。
- 文档：数学章节、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.19.0：统计数据（102 个内置函数、961 个测试、
  约 198 条断言）、手册的标准库段落提及 `seedRandom(n)`，并且
  playground 打包产物已重新构建。
- REPORT 项目统计已刷新（155 个文件 / 约 20,120 行 / 164 次提交）。

## 2.18.0 — 2026-12-29

### 新增

- `examples/astar.loom`：使用曼哈顿启发式的 A* 与 Dijkstra 在带墙的 12×8
  网格上做对比；两者都找到代价 18，但 A* 访问 30 个节点，Dijkstra 访问
  57 个。程序打印代价、访问节点数、用 `*` 标出路径的网格以及路径坐标。
  示例数量现为 27 个；并新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.18.0：`astar` 加入示例标签和手册表格，展示区
  新增了一个 ASCII 输出图示（配有新的 `.figure pre` 样式），并且
  playground 打包产物已重新构建。
- REPORT 项目统计已刷新（155 个文件 / 约 20,060 行 / 162 次提交）。

## 2.17.0 — 2026-12-29

### 变更（性能 / 优化器）

- **`INDEX_CONST`（操作码 76）**：优化器把 `CONST k; INDEX_GET`（`k` 为
  数字或字符串，且不是跳转目标）融合成一条指令，其索引直接来自常量池。
  非负整数索引走列表/字符串快速路径，映射使用单次 `get`，其余情况回退到
  `indexGet`（负索引和越界错误保持不变）。
  - 新增基准测试 `benchmarks/index.loom`（500k 次迭代 × 4 次列表读取）：
    优化前 137.1–137.6 ms，优化后 **134.6–134.8 ms**（15 次取最好，约 2%）；
    该循环每轮少 4 条指令。提升很小，因为指令分发并不是瓶颈 —— 如实记录。
  - 操作码：76 → **77**；字节码反汇编中会显示 `INDEX_CONST`。
- 新增 6 个核心测试（现为 952 个）、1 个新的 CLI 测试（现为 47 个）、
  1 个新 fixture。
- 文档：操作码表格行、优化器说明、基准测试表格。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.17.0：统计数据（77 个操作码、952 个测试、
  47 个 CLI 测试、11 个基准测试）、手册的基准测试列表包含 `index`、
  性能段落提及常量索引融合，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（153 个文件 / 约 19,930 行 / 160 次提交）。

## 2.16.0 — 2026-12-29

### 变更（性能）

- **映射的属性/索引读取只做一次哈希查找，而不是两次**：对映射执行
  `GET_PROP` 现在只调用一次 `Map.get`，并把 `undefined` 视为“缺失”
  （Loom 的值绝不会是 JS 的 `undefined`）；`indexGet` 对映射和实例字段
  也做同样处理。
  - A/B 对比（9 次取最好）：`benchmarks/props.loom` 156.5–159.0 ms →
    **134.4–141.3 ms**（约 12%）；一个临时的 500k 次迭代 `m["a"]` 循环
    154.5–156.3 ms → 147.0–148.1 ms（约 5%）。
  - 尝试过但已回退：内联 `GET_PROP` 的实例路径，以及按类缓存 getter
    查找 —— 在 `methods.loom` 上没有可测量的变化（基线 267–270 ms，
    改动后 269–276 ms）。
- 新增 5 个核心测试（现为 946 个），覆盖 nil 值、缺失键和非字符串键。
- 文档：内部实现说明、基准测试表格。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.16.0：统计数据（946 个测试、10 个基准测试、
  92% 覆盖率）、修正了过时的 “10 步 CI”/“6 个基准” 表述、性能段落现在
  注明映射读取只做一次哈希以及映射迭代为 O(n)，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（151 个文件 / 约 19,840 行 / 158 次提交）。

## 2.15.0 — 2026-12-29

### 新增

- **`at(x, i)`**：按索引取列表/字符串元素，支持从末尾计数的**负索引**
  （`at([1, 2, 3], -1)` → 3）；越界返回 `nil`；索引必须是整数。
- **`first(x)` / `last(x)`**：列表或字符串的第一个/最后一个元素
  （为空时返回 `nil`）。
  - 内置函数：98 → **101**。
- 新增 11 个核心测试（现为 941 个）和 1 条新的自测断言。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.15.0：统计数据（101 个内置函数、941 个测试、
  约 197 条断言）、手册和首页列出 `at`/`first`/`last`（负索引），
  并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（151 个文件 / 约 19,790 行 / 156 次提交）。

## 2.14.0 — 2026-12-29

### 新增

- **带标签的块**：`name: { ... break name; }` 会跳到块末尾之后，因此可以
  提前离开嵌套的循环/块。块不是循环：`continue`（无论是否带标签）会跳过
  块，不带标签的 `break` 仍然指向最内层的循环/switch，而在块上使用
  `continue name` 或不带标签的 `break` 属于编译错误
  （`'continue' cannot target block label '...'`、
  `'break' outside of a loop or switch`）。在其他语句上使用标签仍然会报
  `labels can only be used on loops or blocks`。
  - 实现：`compileLabeledBlock` 向 `c.loops` 压入一个 `{ isBlock: true }`
    上下文；`Break`/`Continue` 会跳过 `isBlock` 条目。
- 新增 9 个核心测试（现为 930 个）和 1 条新的自测断言。
- 文档：带标签循环条目、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.14.0：统计数据（930 个测试、约 196 条断言）、
  手册的控制流示例现在展示带标签的块（`blk: { ... break blk; }`），
  并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（151 个文件 / 约 19,730 行 / 154 次提交）。

## 2.13.0 — 2026-12-29

### 新增

- **进制字面量和数字分隔符**：`0xFF` / `0X1A`（十六进制）、`0b1010`
  / `0B11`（二进制）、`0o17` / `0O10`（八进制），以及在十进制、进制
  字面量和指数中使用 `_` 分组（`1_000_000`、`0xFF_FF`、`1_000.5`、
  `1e1_0`）。
  - 错误：`missing digits in hexadecimal|binary|octal literal`、
    `invalid digit '2' in binary literal`、`invalid numeric separator`
    （`_` 位于开头/结尾/重复出现，或 `_` 紧邻 `.`/前缀）。
  - 实现：词法分析器的数字分支逐位扫描带前缀的字面量（检查数字之后的
    字符），并在剥离 `_` 之前用严格的正则校验十进制 token。
- 新增 15 个核心测试（现为 921 个）和 2 条新的自测断言。
- 文档：词法分析器表格 + 数字字面量段落、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.13.0：统计数据（921 个测试、约 195 条断言）、
  手册的“变量与值”章节和首页的运算符卡片现在展示
  `0xFF`/`0b1010`/`0o17`/`1_000_000`，并且 playground 打包产物已重新
  构建。
- REPORT 项目统计已刷新（151 个文件 / 约 19,650 行 / 152 次提交）。

## 2.12.0 — 2026-12-29

### 新增

- **`appendFile(path, text)`** 和 **`exists(path)`** 宿主内置函数：
  `appendFile` 追加 UTF-8 文本（必要时创建文件）；`exists` 报告某个
  路径是否存在（文件或目录）。
  - 新增 VM 钩子 `appendFile` / `fileExists`（已接入 CLI、示例测试
    运行器和覆盖率工具；`runCapture` 会将它们透传）。
  - 内置函数：96 → **98**。
- 新增 2 个 CLI 测试（现为 46 个），使用临时工作目录，另加 2 个
  fixture（`cli-files.loom`、`cli-exists-bad.loom`）。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.12.0：统计数据（98 个内置函数、46 个 CLI
  测试、45 个 fixture）、手册和首页提及
  `readFile`/`writeFile`/`appendFile`/`exists`，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（151 个文件 / 约 19,560 行 / 150 次提交）。

## 2.11.0 — 2026-12-29

### 新增

- **`export * as ns from "./mod.loom"`**：把模块的导出映射作为一个
  命名空间值重新导出到 `ns` 下（是一份快照拷贝，因此可以用
  `len`/`keys`/`contains` 检查）。重新导出的模块内部不会创建本地绑定；
  导出名重复会在编译期失败。
- 新增 4 个模块测试（现为 43 个）、2 个新 fixture（`reexport-ns.loom`、
  `reexport-ns-dup.loom`）。
- 文档：模块语法条目 + 语法规则、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.11.0：统计数据（43 个模块测试、43 个
  fixture）、手册的模块示例展示 `export * as ns from
  "./shapes.loom"`，导出形式条目也列出了它，并且 playground 打包产物
  已重新构建。
- REPORT 项目统计已刷新（149 个文件 / 约 19,480 行 / 148 次提交）。

## 2.10.0 — 2026-12-29

### 新增

- **可选调用** `f?.(args)`：当被调用者为 `nil` 时结果为 `nil`，且参数
  不会被求值；展开参数也可用（`f?.(...xs)`）。`a?.m(args)` /
  `a?.[i](args)` 的行为与之前保持一致。
  - 实现：`parseCallArgs` 与普通调用共用；解析器发出带
    `optional: true` 的 `Call` 节点；编译器用 nil 检查保护被调用者，
    并发出 `CALL` / `CALL_SPREAD`。
- 新增 9 个核心测试（现为 906 个）和 1 条新的自测断言。
- 文档：运算符表格、可选链章节、语法规则、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.10.0：统计数据（906 个测试、约 193 条断言）、
  首页的 `?? · ?. · ??= · in` 卡片现在展示
  `nil?.(1) ?? "skipped"`、手册的运算符表格明确写出 `f?.(args)`，
  并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（147 个文件 / 约 19,380 行 / 146 次提交）。

## 2.9.0 — 2026-12-29

### 新增

- **`toJson` 支持实例**：实例会被序列化为由其字段构成的对象（按插入
  顺序）；如果该类（沿超类链查找）定义了 `toJson()` 方法，则改为序列化
  其返回值。通过实例字段形成的环会被检测出来（`cannot serialize circular
  structure to JSON`），`toJson()` 内部的错误会向外传播。
- 新增 8 个核心测试（现为 897 个）和 1 条新的自测断言。
- 文档：`toJson` 行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.9.0：统计数据（897 个测试、约 192 条断言）、
  首页新增针对实例的 `toJson` 代码片段（`Point.toJson()` 和
  `parseJson`）、手册的标准库段落注明支持实例，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（147 个文件 / 约 19,290 行 / 144 次提交）。

## 2.8.0 — 2026-12-29

### 新增

- **默认导入与具名导入的组合**：`import triple, { version, double as d2 }
  from "./both.loom";` 通过一次 `IMPORT` 同时绑定默认导出和列出的名字；
  允许空列表（`import triple, {} from ...`）。逗号后缺少 `{` 属于语法
  错误。
  - 实现：`parseImportNames` 由 `ImportNamed` 和新的
    `ImportDefaultNamed` 共用；`bindImportName` 抽出了全局/局部绑定逻辑。
- 新增 4 个模块测试（现为 39 个）、1 个新 fixture（`both.loom`）。
- 文档：模块语法条目 + 语法规则、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.8.0：统计数据（39 个模块测试、41 个
  fixture）、手册的模块示例现在展示
  `import cube2, { MAX as LIMIT } from "./shapes.loom"`，并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（147 个文件 / 约 19,240 行 / 142 次提交）。

## 2.7.0 — 2026-12-29

### 新增

- **命名空间导入** `import * as ns from "./mod.loom";`（在
  `import "./mod.loom" as ns;` 之外新增的另一种形式）：绑定是一个包含所有
  具名导出再加上 `"default"` 的映射。两种形式现在都绑定模块导出映射的
  **副本**，因此修改命名空间不会影响模块或其他导入方
  （`m1.add = nil` 之后 `m2.add` 保持原样）。
- **关键字属性名**：`.` / `?.` 现在接受关键字，因此 `ns.default`、
  `obj.class` 和 `obj.in` 都可以使用（以关键字为键的映射字面量此前就
  已支持）。
  - 实现：`parseImport` 处理 `* as ... from`；`parsePropertyName` 接受
    标识符和关键字；`compileImport`/`compileImportNamespace` 为生成副本
    发出 `MAKE_MAP 0; IMPORT; MAP_SPREAD`。
- 新增 4 个核心测试（现为 889 个）、5 个模块测试（现为 35 个）、1 条
  新的自测断言。
- 文档：模块语法条目 + 语法规则、关键字属性说明、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.7.0：统计数据（889 个测试、35 个模块测试、
  约 191 条断言）、手册的模块示例现在展示 `import * as ns from`
  外加一个命名空间条目（拷贝语义、关键字属性名），并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（146 个文件 / 约 19,110 行 / 140 次提交）。

## 2.6.0 — 2026-12-29

### 变更（性能）

- **映射/实例的迭代现在是 O(n) 而不是 O(n²)**：对映射或实例执行
  `for..in` 时，会在循环开始时一次性快照其键（单变量/模式循环）或
  `[key, value]` 键值对（双变量循环）。新增操作码 `ITER_KEYS`（74）和
  `ITER_ENTRIES`（75）→ **76 个操作码**；`IterPairs` 可被 `LEN` 和
  `ITER_PAIR` 理解。
  - 使用新的 `benchmarks/mapiter.loom`（10,000 键的映射）做 A/B：
    优化前 108.9 ms，优化后 **15.5 ms**（3 次取最好）—— 仅构建阶段
    就约 16.6 ms，因此迭代本身已几乎不花时间。
  - 语义：循环期间增删键不再影响当前这次迭代（已有文档说明）。
- 新增 9 个核心测试（现为 885 个）和 1 条新的自测断言。
- 文档：for-in 快照说明、操作码表格行、内部实现说明；基准测试表格
  已更新（10 个基准测试）。

### 说明

- 还尝试过为数组/字符串内联 `LEN`/`ITER_GET`：在 `forin` 上没有可测量
  的变化（7 次取最好：195.2–196.2 ms 对 195.9–197.0 ms），因此把它作为
  无害的简化保留了下来（映射循环现在把数组喂给 `ITER_GET`）。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.6.0：统计数据（76 个操作码、885 个测试、
  约 190 条断言、10 个基准测试、92% 覆盖率）、手册注明映射/实例迭代会
  取快照、基准测试列表新增 `mapiter`，并且 playground 打包产物已重新
  构建。
- REPORT 项目统计已刷新（146 个文件 / 约 18,980 行 / 138 次提交）。

## 2.5.0 — 2026-12-29

### 新增

- `examples/maze.loom`：用由 Park–Miller LCG 驱动的递归回溯法生成一个
  11×11 格的迷宫（23×23 网格）（选用该 LCG 是为了让乘积保持在 2^53
  以下），然后从左上角格到右下角格执行 BFS，并以 ASCII 打印迷宫，用点
  标出 56 步的最短路径。示例数量现为 26 个；并新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.5.0：统计数据（876 个测试、约 189 条断言、
  26 个示例）、`maze` 加入示例标签和手册表格、首页新增针对
  `split`/`contains` 的代码片段、手册的标准库段落已更新，并且 playground
  打包产物已重新构建。
- REPORT 项目统计已刷新（145 个文件 / 约 18,880 行 / 135 次提交）。

## 2.4.0 — 2026-12-29

### 变更（标准库）

- `split(str, sep, limit?)`：可选的第三个参数限制分段数量
  （`0` → `[]`）；非整数或负数上限会失败并报
  `split limit must be a non-negative integer`；双参数调用保持不变。
- `contains(value, needle)` 现在也接受列表（按深相等搜索元素）和映射
  （键查找）；字符串的行为与之前一致。
- 新增 15 个核心测试（现为 876 个）和 2 条新的自测断言。
- 文档：标准库表格行。

## 2.3.0 — 2026-12-29

### 新增

- **REPL 的 `.time` 命令**：切换计时输出；开启后每个被求值的输入会在
  其值之后打印 `(<n> ms)`。`.help` 会列出它；连续执行两次 `.time`
  会再次关闭。
- 新增 3 个 CLI 测试（现为 44 个）。
- 文档：README 的 REPL 命令列表、语言参考的快速上手说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.3.0：`fractal.svg` 加入展示区（从
  `assets/fractal.svg` 提供）、`fractal` 加入示例标签和手册表格、
  REPL 命令表现在列出 `.time`、统计数据已更新（44 项 CLI 检查、
  25 个示例），并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（143 个文件 / 约 18,690 行 / 132 次提交）。

## 2.2.0 — 2026-12-29

### 新增

- `examples/fractal.loom`：一棵确定性的递归二叉树，渲染为 SVG
  （用到 `cos`/`sin`、`round`、带说明符的 `format`、`writeFile`）；
  写出 `artifacts/fractal.svg`（7,933 字节，深度 7 处有 127 个分支），
  并打印分支数量、SVG 大小、第一行和最后一行。示例数量现为 25 个；
  并新增 golden 输出。

## 2.1.0 — 2026-12-29

### 新增

- **`format` 的宽度/对齐说明符**：占位符可以在冒号后携带一个说明符 ——
  `{:>6}` 右对齐、`{:<6}` 左对齐、`{:^6}` 居中、`{:6}`（默认右对齐）、
  `{:04}` 零填充 —— 并且可以与索引组合（`{0:>6}`）。宽度基于 `str()`
  的输出计算且从不截断；错误的说明符会失败并报
  `format: bad format spec '...'`。
  - 实现：占位符主体按第一个 `:` 切分；说明符被解析为 `0<digits>` 或
    `[align]<digits>`，并在 `vm.stringify` 之后应用。
- 新增 14 个核心测试（现为 861 个）和 1 条新的自测断言。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v2.1.0：统计数据（861 个测试、约 187 条断言）、
  首页新增关于 `format` 对齐的代码片段、手册的标准库段落现在列出
  宽度/对齐说明符，并且 playground 打包产物已重新构建。
- REPORT 项目统计已刷新（141 个文件 / 约 18,590 行 / 129 次提交）。

## 2.0.0 — 2026-12-29

### 里程碑

Loom 2.0 是在 1.x 之上的**增量**发布 —— 没有破坏性变更。

自 1.0 以来的亮点：

- **语言**：带实例/静态字段的类、getter/setter（含静态）、`super`
  （实例和静态上下文）、自定义 `str()`/`iter()`、`defer`、解构 `catch`、
  多值 `case` 标签、`++`/`--`、`||=`/`&&=`、多个声明符、未初始化的
  `let`、声明式 `for..in` 变量、自定义可迭代对象、`instanceOf`、
  `format`、`input`、`exit`。
- **标准库**：96 个内置函数；74 个操作码。
- **工具**：`tools/audit.mjs`（16 项文档/代码一致性检查，CI 第 11 步）、
  `benchmarks/run.mjs --repeat`、针对类字段、静态成员和 `defer` 的
  模糊测试覆盖（11,000 次干净迭代）。
- **验证**：847 个核心测试 + 30 个模块测试 + 41 个 CLI 测试、24 个示例
  golden 输出、11 个 playground 示例、6 个 Loom 自检文件（约 186 条断言）、
  9 个基准测试。
- **站点**：<https://wbhlietue.github.io/loom/>（产品页、手册、
  playground）已刷新到 v2.0。

2.0.0 本身相较 1.99.0 没有代码改动；它只是标记这次发布。

### 变更（GitHub Pages / REPORT / 发布）

- `pages` 分支已刷新到 v2.0.0：首页新增“2.0 里程碑”章节、修正后的
  统计数据（96 个内置函数、847 个测试、24 个示例、11 个 CI 步骤）、
  手册的版本号提升，并且 playground 打包产物已重新构建。
- REPORT 统计已刷新（141 个文件 / 约 18,520 行 / 126 次提交）。
- 已创建 GitHub 发布：<https://github.com/WBhlietue/loom/releases/tag/v2.0.0>。

## 1.99.0 — 2026-12-29

### 新增

- **未初始化的 `let`**：`let x;` 声明一个初始值为 `nil` 的变量（之后
  可以赋值）；在函数内部以及 `for` 初始化中都能使用，并且可以与已
  初始化的声明符混用（`let a, b = 2;`）。`const` 和解构声明仍然需要
  初始化器（`'const' declarations must be initialized` /
  `destructuring declarations require an initializer`）。
  - 实现：当缺少 `=` 时，`parseLet` 使用 `NilLit` 初始化器；编译器/VM
    无需改动。
- 新增 10 个核心测试（现为 847 个）和 1 条新的自测断言。
- 文档：变量章节、语法规则（`letStmt`）、内部实现说明。

## 1.98.0 — 2026-12-29

### 新增

- **`input()` 内置函数**（95 → 96 个内置函数）：从标准输入读取一行
  （去掉行终止符；到达 EOF 时返回 `nil`）。由 CLI 为 `run`、`eval` 和
  `test` 提供；没有标准输入的宿主（浏览器 playground、REPL）会失败并报
  `input is not available in this host`。
  - 实现：新增 VM 选项 `readLine`（返回字符串或 `null`）；CLI 用
    `readFileSync(0, 'utf8')` 一次性读完 stdin，去掉一个末尾换行并拆成
    多行。
- 新增 1 个核心测试（现为 837 个）、4 个新的 CLI 测试（现为 41 个）、
  2 个新 fixture。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.98.0：统计数据（96 个内置函数、837 个测试、
  41 项 CLI 检查、24 个示例）、`base64` 加入示例列表和手册、手册新增
  关于 `input()` 的说明（CLI 章节 + 标准库段落），并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（141 个文件 / 约 18,440 行 / 123 次提交）。

## 1.97.0 — 2026-12-29

### 新增

- `examples/base64.loom`：用 Loom 编写的 Base64 编码/解码
  （`ord`/`chr`、除法/取模提取比特、`=` 填充、字符串索引、`indexOf`），
  并对 6 个样本外加一个长句做往返校验。所有编码值都与 Node 的
  `Buffer.from(s).toString('base64')` 交叉比对并一致。示例数量现为
  24 个；并新增 golden 输出。

## 1.96.0 — 2026-12-29

### 新增

- **`exit(code?)` 内置函数**（94 → 95 个内置函数）：以给定的状态码
  立即结束程序（默认为 0）。它无法被 `try/catch` 捕获，并且会跳过
  `finally`/`defer`；CLI 会将该代码用作进程退出码（`loom run`、
  `loom eval`、`loom test` —— 其中 `exit(0)` 计为通过、非零计为失败，
  REPL 则会关闭）。在没有进程概念的宿主（浏览器 playground）中，它
  表现为 `exit(N)` 错误。
  - 实现：该内置函数抛出 `LoomExit`（`values.js` 中的一个普通 JS
    错误）；VM 只会展开 `LoomThrown`/`LoomRuntimeError`，因此它能穿过
    处理程序；CLI/`test`/REPL 会捕获它。
- 新增 7 项核心检查（现为 836 项）、8 项 CLI 检查（现为 37 项）、
  6 个新 fixture。
- 文档：标准库表格行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.96.0：统计数据（95 个内置函数、836 个测试、
  37 项 CLI 检查）、首页新增 `exit` 的代码片段、手册新增关于
  `loom run`/`loom test`/REPL 退出码行为的说明，并且 playground 打包
  产物已重新构建。
- REPORT 项目统计已刷新（137 个文件 / 约 18,270 行 / 119 次提交）。
## 1.95.0 — 2026-12-29

### 新增

- **解构 `catch` 绑定**：`catch ({code, message})`、`catch ([a, b])`、嵌套模式、默认值以及剩余（`catch ({code, ...rest})`）的行为与解构声明一致；模式中的名字作用域限定在 catch 块内，缺失的键变为 `nil`（默认值生效）。运行时错误字符串也可以被解构（`catch ([ch])` 取得第一个字符）。
  - 实现：`parseTry` 用 `parsePattern()` 解析绑定；`compileTryCatch` 和 `compileTryFinally` 都通过 `emitPatternChildren()` 绑定错误槽位。
- 新增 13 个核心测试（现为 829 个）和 1 个自测断言。
- 文档：异常章节、语法（`tryStmt`）、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.95.0：统计数据（829 个测试、约 185 个断言）、针对静态 `super` 和解构 `catch` 的新首页代码片段、两者的手册说明，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（131 个文件 / 约 18,100 行 / 116 次提交）。

## 1.94.0 — 2026-12-29

### 新增 / 修复

- **静态上下文中的 `super.method(...)`**：静态方法、静态 getter/setter 和静态字段初始化器现在可以调用父类的静态方法（`super.m()` 沿父类链查找，不传递接收者）。实例方法中的 `super.m()` 保持不变。静态方法内的 `super(...)` 现在是编译期错误（`'super(...)' is not allowed in a static method`）；通过静态 `super` 调用实例方法会以 `class X has no static method 'm'` 失败。
  - 实现：`compileFunction` 跟踪 `staticContext` 标志（嵌套闭包继承它，绑定 `this` 的方法不继承）；`GET_METHOD` 增加了一个静态标志（操作数 `b`）；`compileCall` 在静态上下文中省略接收者。
- 新增 11 个核心测试（现为 816 个）和 1 个自测断言。
- 文档：继承章节、操作码表行、内部实现说明。

## 1.93.0 — 2026-12-29

### 新增

- **自定义可迭代对象**：定义了 `iter()`（无参数）的类，可以让 `for..in` 迭代该方法返回的值（列表、字符串、映射……）。该方法在循环开始前调用一次，可以看到 `this`/字段，其错误会向外传播。没有 `iter()` 的实例行为与之前相同。
  - 实现：新操作码 `ITER_PREP`（73 → 74 个操作码），由 `compileForIn` 发出；它把带有 `iter()` 的实例替换为 `iter()` 的结果，其他值保持不变。
- 新增 11 个核心测试（现为 805 个）和 1 个自测断言。
- 文档：for-in 章节要点、操作码表行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.93.0：统计数据（74 个操作码、94 个内置函数、805 个测试、约 183 个断言）、针对 `format` 和 `iter()` 的新首页代码片段、两者的手册说明，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（131 个文件 / 约 17,990 行 / 113 次提交）。

## 1.92.0 — 2026-12-29

### 新增（标准库）

- `format(template, ...args)`（93 → 94 个内置函数）：`{}` 按顺序插入参数，`{0}`/`{1}` 按索引插入，`{{`/`}}` 产生字面大括号；值通过 `str()` 处理（因此自定义的 `str` 方法会生效）。多余的参数被忽略；缺少参数、未知占位符和未配对的大括号都是带有清晰信息的运行时错误。
- 新增 16 个核心测试（现为 794 个）和 1 个自测断言。
- 文档：标准库表行。

## 1.91.0 — 2026-12-29

### 新增

- **声明式 for-in 循环变量**：`for (let x in items)`、`for (const x in items)`、`for (let i, x in items)`、`for (let [a, b] in pairs)` 和 `for (const {x} in items)`。循环变量声明在循环自身的作用域中（不会泄漏到外部变量），每次迭代获得一个新的单元，`const` 变量在编译期不可变。普通的 `for (x in items)` 仍然赋值给已有的外部变量。
  - 实现：`isDeclaredForIn()` 前瞻用于区分声明式 for-in 与 C 风格 `for (let x = 0; ...)`；`compileForIn` 把 `isConst` 传给 `declareLocal`/`emitPatternChildren`。
- 新增 12 个核心测试（现为 778 个）和 1 个自测断言。
- 文档：for-in 章节、语法（`forStmt`）、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.91.0：统计数据（778 个测试、约 181 个断言）、针对声明式 for-in 变量的新首页代码片段、手册中的控制流示例扩展了 `for (let v in items)`、基准测试 FAQ 现在提到 `--repeat 5`，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（131 个文件 / 约 17,840 行 / 110 次提交）。

## 1.90.0 — 2026-12-29

### 新增（工具链）

- `benchmarks/run.mjs --repeat N`：在全新的 VM 中把每个基准测试运行 N 次，记录最佳（最小）运行时间及其输出；`results.json` 现在记录 `repeat`。默认仍为单次运行，因此已有的数字保持不变。适用于 A/B 对比（例如对 `concat`/`native` 取 5 次最佳值）。
- README：修正了示例输出中的模块测试数量（29 → 30），并记录了 `--repeat`；新增内部实现说明。

## 1.89.0 — 2026-12-29

### 新增

- `examples/bank.loom`：一个小型银行账本，演示实例字段（`balance = 0`、`history = []`）、静态计数器（`nextId`、`count`）、带错误处理的方法、被 `print` 和 `defer` 使用的自定义 `str()`、`instanceOf`，以及 `transfer` 中的 `defer`（它打印转账后的余额，因为延迟表达式看到的是退出时的值）。示例数量现为 23；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.89.0：统计数据（766 个测试、约 180 个断言、23 个示例）、针对多值 case 标签和一个账户类的新首页代码片段、手册控制流章节中的 `switch` 示例、示例列表和手册中加入 `bank`，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（131 个文件 / 约 17,700 行 / 107 次提交）。

## 1.88.0 — 2026-12-29

### 新增

- **多值 case 标签**：`case 1, 2, 3:` 是 `case 1: case 2: case 3:` 共享同一函数体的语法糖。标签表达式按顺序求值直到第一个匹配；贯穿和 `default` 的行为与之前相同；末尾逗号是语法错误。
  - 实现：`parseSwitch` 把每个以逗号分隔的测试推入该 case 已有的 `tests` 数组；编译器和 VM 均无改动。
- 新增 9 个核心测试（现为 766 个）和 1 个自测断言。
- 文档：switch 章节、语法（`switchItem`）、内部实现说明。

## 1.87.0 — 2026-12-29

### 新增（标准库）

- `instanceOf(value, Class)`（92 → 93 个内置函数）：当 `value` 是 `Class` 或其任意子类的实例时为 true（沿父类链查找）；对基本类型、映射、列表和类值本身为 false；第二个参数必须是类（`instanceOf expects a class as its second argument`）。
- 新增 12 个核心测试（现为 757 个）和 1 个自测断言。
- 文档：标准库表行。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.87.0：统计数据（93 个内置函数、757 个测试、约 179 个断言、30 个模块测试）、针对多个声明符和 `instanceOf` 的新首页代码片段、两者的手册说明，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（129 个文件 / 约 17,570 行 / 104 次提交）。

## 1.86.0 — 2026-12-29

### 新增

- **多个声明符**：`let a = 1, b = 2;`（以及 `const`），按顺序初始化，因此后面的声明符可以看到前面的；解构模式和默认值可以混入（`let [a, b] = pair, c = 3;`）；在 `for` 初始化器中可用（`for (let i = 0, n = 3; i < n; i += 1)`）；`export let a = 1, b = 2;` 导出每一个名字。
  - 实现：当声明符多于一个时，`parseLet` 返回由 `Let` 节点组成的 `DeclList`；`compileStmt` 在当前作用域中逐个编译（顶层保持全局）；`compileExport` 处理 `DeclList`。
- 新增 11 个核心测试（现为 745 个）和 1 个模块测试（现为 30 个）；1 个自测断言。
- 文档：变量章节、语法（`letDecl`）、内部实现说明。

## 1.85.0 — 2026-12-29

### 新增

- `examples/hash.loom`：djb2 字符串哈希（32 位，用普通数字对 2^32 取模）、十六进制格式化，以及把单词分组到桶中的固定大小哈希表。使用 `chars`、`ord`、`has`、`keys`、`sort`、`join`。打印 5 个哈希值和桶分配；数值与 JavaScript 中相同的 djb2 实现交叉核对。示例数量现为 22；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.85.0：统计数据（734 个测试、约 177 个断言、22 个示例）、针对 `||=`/`&&=` 和 djb2 的新首页代码片段、示例列表和手册中加入 `hash`、运算符表补充了逻辑赋值，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（128 个文件 / 约 17,460 行 / 101 次提交）。

## 1.84.0 — 2026-12-29

### 新增

- **逻辑赋值运算符** `||=` 和 `&&=`（与 `??=` 并列）：
  - 只读取目标一次；仅当条件成立时才求值并赋值右侧（`||=`：当前值为假，`&&=`：当前值为真）；
  - 表达式产生当前值或所赋的值；不发生赋值时右侧不求值；对象/索引目标只求值一次；
  - 遵循 Loom 的真值规则（只有 `nil` 和 `false` 为假；`0` 和 `""` 为真），因此 `let n = 0; n ||= 5` 保持 `0`；
  - `const` 目标在编译期（局部变量）或运行期（顶层）失败。
  - 实现：`compileNullishAssign` 泛化为 `compileAssignIf(c, node, mode)`；词法分析器/解析器接受 `||=` / `&&=`；没有新操作码。
- 新增 21 个核心测试（现为 734 个）和 1 个自测断言。
- 文档：运算符表、带示例的“短路赋值”章节、语法/内部实现说明。

## 1.83.0 — 2026-12-29

### 新增

- **自定义字符串表示**：类可以定义 `str()`（无参数，返回字符串）。实例随后在 `str(x)`、`print(x)`、`error(x)`、字符串拼接和字符串插值中使用它。
  - 查找沿父类链进行；返回非字符串会以 `str method of <Class> must return a string` 失败；`str()` 内部的错误会向外传播。
  - 容器在列表/映射中保留默认的 `<instance Class>` 表示（`show`/`repr` 从不调用用户代码）。
  - 实现：`VM.stringify()` 被 `print`、`str`、`error` 以及 `add()` 的字符串路径使用。
- 新增 15 个核心测试（现为 713 个）和 1 个自测断言。
- 文档：带示例的新“自定义字符串表示”章节、标准库行、内部实现说明。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.83.0：统计数据（713 个测试、约 176 个断言、9 个基准测试）、针对自定义 `str()` 的新首页代码片段、其手册说明、基准测试列表扩展了 `concat`/`native`，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（126 个文件 / 约 17,310 行 / 98 次提交）。

## 1.82.0 — 2026-12-29

### 变更（性能）

- `ADD` 现在在数值快路径之外还有一个 string+string 快路径，因此循环中的 `s += "ab"` 不再走通用的 `add()` 辅助函数。用新的 `benchmarks/concat.loom` 做 A/B（取 7 次最佳，各跑三轮）：有快路径时 22.3–23.3 ms，之前为 23.6–24.4 ms（该基准上约 5%）。
- 两个新基准：`concat.loom`（200,000 次字符串拼接）和 `native.loom`（400,000 次 `len` 调用）；基准数量现为 9。
- 新增 4 个核心测试（现为 698 个），针对字符串拼接路径。

### 说明

- 还尝试了内联 `OP.CALL` 中的 `NativeFn` 调用路径（跳过 `callNative`）。用 `native.loom` 做 A/B 显示没有可测量的差异（内联 81.2–82.4 ms vs 基线 81.0–81.9 ms），因此该改动被回退；`native.loom` 保留为基线基准。

## 1.81.0 — 2026-12-29

### 新增（标准库）

- 5 个新内置函数（共 87 → 92 个）：
  - `flatMap(list, fn)` —— 映射并把列表结果展平一层（非列表结果原样保留）；
  - `partition(list, fn)` —— `[passing, failing]` 列表；
  - `findLast(list, fn)` / `findLastIndex(list, fn)` —— 从末尾搜索（无匹配时为 `nil` / `-1`）；
  - `sumBy(list, fn)` —— `fn(element, index)` 的和（回调必须返回数字）。
- 新增 17 个核心测试（现为 694 个）和 3 个自测断言。
- 文档：标准库表已更新。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.81.0：统计数据（92 个内置函数、694 个测试、约 175 个断言）、针对 `++`/`--` 和新高阶内置函数的新首页代码片段、两者的手册说明，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（124 个文件 / 约 17,180 行 / 94 次提交）。

## 1.80.0 — 2026-12-29

### 新增

- **自增/自减运算符**：`x++`、`x--`（后缀，产生旧值），`++x`、`--x`（前缀，产生新值）。目标可以是变量、属性（`m.n++`）或索引（`list[i]--`）；对象/索引表达式只求值一次；`const` 目标和非目标都是编译期错误。可在 `for` 更新子句中使用（`for (; k < 3; k++)`）。
  - 实现：前缀 `parseUnary` 和后缀 `parsePostfix` 生成 `Update` AST 节点；编译器对索引/属性目标使用隐藏的局部变量，以便在存储新值的同时保留旧值。没有新操作码。
- 新增 17 个核心测试（现为 677 个）和 1 个自测断言。
- 文档：带示例的运算符章节、语法、内部实现说明。

## 1.79.0 — 2026-12-29

### 新增（模糊测试）

- 随机程序生成器现在还会生成：
  - 带字段初始化器、一个静态字段和一个 getter 的类表达式（`x = …; y = this.x; static n = …; get sum()`），并对其实例化和读取；
  - 带 `defer` 的函数（退出时按 LIFO 执行）以及调用方 `try/catch` 中的 `defer` + `throw`。
- 用 2,000 次迭代（种子 12345）、6,000 次迭代（种子 777）和 3,000 次迭代（种子 4242）验证：五轮全部干净 —— 0 个语法错误、0 个内部错误、0 个不一致、0 个保存的失败用例。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.79.0：统计数据（73 个操作码、87 个内置函数、660 个测试、约 171 个断言）、针对字段初始化器/静态字段/`defer` 的新首页代码片段、这些特性的手册章节，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（124 个文件 / 约 16,940 行 / 91 次提交）。

## 1.78.0 — 2026-12-29

### 新增

- **静态字段**：类体中的 `static name = expr;`。初始化器在类创建时按源码顺序运行一次；该值被所有实例共享。静态字段没有 `this`（与静态方法一样），可以引用外层作用域，但不能引用类名本身（此时类还不存在）。查找沿父类链进行；给继承来的静态字段赋值会在子类上创建自己的字段（父类不变）；同名的静态字段会遮蔽静态 getter；`in` 能看到静态字段。
  - 实现：`MAKE_CLASS` 现在弹出一个静态字段初始化器映射，并立即求值写入 `LoomClass.staticFields`；类上的 `GET_PROP` 在 getter/方法之前检查静态字段。
- 新增 10 个核心测试，替换了旧的“不支持静态字段”检查（现为 660 个测试），以及 1 个自测断言。
- 文档：带示例的“静态字段”章节、语法、内部实现说明。

## 1.77.0 — 2026-12-29

### 新增

- **`defer expr;`**：注册一个表达式，在所在函数退出时按 LIFO 顺序运行。它在正常完成、提前 `return` 以及异常传播出函数时运行；内部的 `try/finally` 块先运行。表达式在退出时求值（闭包捕获变量单元，因此看到的是退出时的值）；它属于最近的所在函数；顶层的 `defer` 是编译错误。
  - 实现：包含 `defer` 的函数把函数体包裹在一个合成的 `try/finally` 中，其 finally 体从隐藏的列表局部变量中运行这些延迟闭包；新操作码 `RUN_DEFERS`（72 → 73 个操作码）。
  - 抛出错误的延迟表达式会停止剩余的 defer 并传播该错误。
- 新增 11 个核心测试（现为 651 个）和 1 个自测断言。
- 文档：带示例的新 `defer` 章节、语法、内部实现说明 + 操作码行。

## 1.76.0 — 2026-12-29

### 新增

- **类字段初始化器**：类体中的 `name = expr;`。
  - 字段在实例创建时初始化，父类在前（同名的子类字段覆盖父类的），并且在 `init` 运行之前；初始化器可以读取 `this`（前面的字段、方法、getter）和外层作用域，并且每个实例重新求值（`list = []` 给每个实例一个全新的列表）。
  - `static` 字段会被拒绝，报 `static fields are not supported`；访问器不能有初始化器。
  - 实现：字段初始化器编译为带一个隐藏 `this` 参数（`return expr`）的零参数闭包，存储在 `LoomClass.fieldInits` 中；`instantiate()` 在调用构造函数之前沿父类链（根在前）运行它们。`MAKE_CLASS` 现在多弹出一个映射（fields）。
- 新增 14 个核心测试（现为 640 个）和 1 个自测断言。
- 文档：带示例的“字段初始化”章节、语法（`methodDecl`）、内部实现说明。

## 1.75.0 — 2026-12-29

### 新增

- `examples/calc.loom`：一个小型算术计算器 —— 分词器（带小数的数字、`+ - * / ( )`）、带一元负号和括号的递归下降 `parseExpression` / `parseTerm` / `parseFactor`，以及针对尾随运算符错误的 `try/catch` 演示。打印 7 个求值后的表达式和 `error: unexpected token 'eof'`。
- 示例数量现为 21；新增 golden 输出。

### 变更（GitHub Pages / REPORT）

- `pages` 分支已刷新到 v1.75.0：统计数据（72 个操作码、87 个内置函数、626 个测试、约 168 个断言、21 个示例）、示例列表和手册中加入 `calc`、记录了 `loom eval` 和 `tools/audit.mjs`、更新了模块/CLI 测试数量和基准测试列表、重新构建了 playground 打包文件。
- REPORT 项目统计已刷新（124 个文件 / 约 16,560 行 / 64 个 `.loom` 文件 / 86 次提交）。

## 1.74.0 — 2026-12-29

### 新增（工具链）

- `tools/audit.mjs`：一个静态一致性审计（16 项检查），接入 `tools/ci.mjs`（现为 11 步）。它验证：
  - 操作码编号是连续的 `0..N-1` 且名称唯一；内置函数名称唯一；
  - 每个内置函数都在 `docs/language.md` 中被提及，每个操作码都在 `docs/internals.md` 中被提及；
  - `README.md` / `REPORT.md` 中声明的操作码/内置函数数量、`REPORT.md` 最终数字表以及示例数量都与仓库一致；
  - `package.json`、`bin/loom.mjs`、`CHANGELOG.md` 和 `REPORT.md` 对当前版本的说法一致，并且每个 CHANGELOG 版本都有 REPORT 表行。
  - 该审计立即发现一处偏差：REPORT 声称有 60 个 `.loom` 文件，而仓库有 63 个；已修复。

### 变更

- `tools/ci.mjs` 把审计作为第 11 步运行；README 目录树已更新。
- REPORT：`.loom` 文件数量更正为 63（由新审计发现）。

## 1.73.0 — 2026-12-29

### 新增

- **`loom eval "code"`**（别名 `-e`）：编译并运行命令行中给出的代码字符串，相对导入从当前目录解析。缺少代码时打印 `loom eval: missing code`；语法/运行时错误使用通常的格式和退出码 1。
  - `runFile` 被拆分为 `runFile` + `runSource`，使 `eval` 和 `run` 共用同一条编译/VM/错误路径。
- 新增 7 个 CLI 测试（现为 29 个），覆盖 eval 输出、多条语句、`-e` 别名、运行时/语法错误、缺少代码和相对导入。

### 变更

- `bin/loom.mjs` 的用法文本列出 `loom eval`；README 目录树已更新。

## 1.72.0 — 2026-12-29

### 新增（标准库）

- 5 个新内置函数（共 82 → 87 个）：
  - `replaceFirst(str, old, new)` —— 只替换第一个匹配项；
  - `lines(str)` —— 按 `\r\n` / `\n` 分割成行的列表；
  - `repeat(str, n)` —— 重复字符串（非负整数次数，防止结果过大）；
  - `insert(list, index, value)` —— 原地插入（负索引从末尾算起，越界则钳制到末尾），返回该列表；
  - `removeAt(list, index)` —— 移除并返回指定索引处的元素（允许负索引，越界则失败）。
- 新增 17 个核心测试（现为 626 个）。
- 文档：标准库章节中的字符串/列表表。

## 1.71.0 — 2026-12-29

### 新增

- **默认导出的别名**：
  - `export { hello as default };` 把一个局部变量以 `"default"` 键导出；
  - `import { default as greet } from "path";` 以局部名字导入默认导出（不带别名的 `import { default }` 是解析错误）；通过别名第二次导出默认值仍会被拒绝。
  - 新增 3 个模块测试（现为 29 个），使用夹具 `default-alias-lib.loom` 和 `default-alias-main.loom`。
- `benchmarks/props.loom`：500,000 次映射属性读取迭代（2,000,000 次 `GET_PROP`，约 180 ms）；基准数量现为 7。

### 说明

- 尝试了把 `GET_PROP` / `SET_PROP` 的 Map 快路径内联到 VM 循环中。交替 A/B 运行（取 7 次最佳，各跑三轮）显示没有可测量的差异（内联 152–154 ms vs 基线 148–154 ms），因此该改动被回退，新的 `props.loom` 基准保留基线。

## 1.70.0 — 2026-12-29

### 新增（模糊测试）

- 随机程序生成器现在还会生成最新的语法：带默认值和 `...rest`（列表和映射）的解构声明、展开字面量（`[...xs]`、`{...base}`）、计算映射键、带 getter/setter 的类表达式、具名函数表达式和 JSON 内置函数（`toJson` / `parseJson`）。
- 用 2,000 次迭代（种子 12345）、6,000 次迭代（种子 777）和 3,000 次迭代（种子 4242）验证：五轮全部干净 —— 0 个语法错误、0 个内部错误、0 个不一致、0 个保存的失败用例。

### 变更（GitHub Pages）

- `pages` 分支已刷新到 v1.70.0：统计数据已更新（72 个操作码、82 个内置函数、609 个测试、约 163 个自测断言）、针对解构默认值/剩余和计算键的新首页代码片段、手册更新了新的解构/计算键说明，以及重新构建的 playground 打包文件。
- REPORT 项目统计已刷新（118 个文件 / 约 15,990 行 / 60 个 `.loom` 文件 / 77 次提交）。

## 1.69.0 — 2026-12-29

### 新增

- **映射字面量中的计算键**：`{[k]: 1}`、`{["a" + "b"]: 2}`、`{[n]: "num"}`。键表达式只求值一次，条目按源码顺序插入（后者覆盖前者），计算键可以与展开和简写混用。计算键在解构赋值目标中被拒绝（`({[k]: x} = obj)`），报编译期错误。
  - 没有新操作码：`MAKE_MAP n` 已经按顺序求值键/值对。
- 新增 12 个核心测试（现为 609 个）和 1 个自测断言。

### 变更

- 解析器：`parseMapLit` 接受 `[expr]: value` 条目；解构赋值编译器检查键是否为字面量。
- 文档：列表/映射章节、语法（`mapEntry`）、内部实现说明。
## 1.68.0 — 2026-12-29

### 新增

- **映射模式中的剩余绑定**：`let {a, ...rest} = obj`、`({a, ...rest} = obj)`、
  `for ({a, ...rest} in rows)` 以及 `fn f({a, ...rest})`。
  - 剩余绑定得到一个新的映射，其中不含被显式命名的键
    （数字键和重命名也同样适用）；它不与源共享引用。
  - `...rest` 必须是最后一个元素；赋值中的剩余目标必须是一个变量；
    源不是映射时以 `map rest expects a map` 失败。
  - 新操作码 `MAP_REST`（71 → 72 个操作码），带一个存放被排除键的
    常量数组。
- 13 个新核心测试（现为 597 个）和 1 个新自检断言。

### 变更

- 文档：解构声明/赋值章节、语法（`mapPattern`）、内部实现的操作码表
  + 说明。

## 1.67.0 — 2026-12-29

### 新增

- **解构中的剩余绑定**：`let [first, ...rest] = xs`、`[a, ...rest] = xs`、
  `for ([h, ...t] in rows)` 以及参数模式 `fn f([head, ...tail])`。
  - `...rest` 必须是列表模式的最后一个元素（否则是解析错误）；
    剩余绑定得到一个新的切片（列表，或源为字符串时的字符串）且不与源
    共享引用；在嵌套模式中同样可用。
  - 新操作码 `LIST_REST`（70 → 71 个操作码），从常量索引处切片。
  - 映射模式不支持剩余绑定。
- 13 个新核心测试（现为 584 个）和 1 个新自检断言。

### 变更

- 文档：解构声明/赋值章节、语法（`listPattern`）、内部实现的操作码表
  + 模式说明。

## 1.66.0 — 2026-12-29

### 新增

- **解构赋值中的默认值**：`[a, b = 5] = [1]` 在元素为 `nil` 时赋予默认值
  （且仅此时——该表达式是惰性的）；适用于嵌套模式
  （`[[a], [b = 7]] = ...`）、使用重命名形式的映射模式
  （`({x, y: z = 9} = obj)`）以及引用更早绑定的变量的默认值。
  简写形式 `{y = 5}` 仍然只用于声明。
  - `const` 目标仍会在编译期失败。
  - 实现：`emitPatternAssignOne` 处理 `Assign` 节点，使用
    `DUP; CONST nil; EQ; JUMP_IF_FALSE` 的保留或默认序列。
- 10 个新核心测试替换了旧的"默认值不受支持"检查
  （现为 571 个测试）和 1 个新自检断言。

### 变更

- 文档：解构赋值章节（默认值 + 示例）、内部实现说明。

## 1.65.0 — 2026-12-29

### 新增

- **列表和映射字面量中的展开**：
  - `[0, ...xs, 3]` 将列表或字符串展开进列表字面量；
  - `{...base, b: 3}` 将映射展开进映射字面量（后面的条目胜出，
    包括写在展开之后的显式键）；
  - 展开表达式每次出现只求值一次；非列表/字符串（列表）或非映射
    （映射）的源会以清晰的错误消息失败；
  - 不含展开的字面量保留旧的 `MAKE_LIST n` / `MAKE_MAP n`
    字节码，因此现有程序不变。
- 新操作码 `MAP_SPREAD`（69 → 70 个操作码）；列表展开复用 `LIST_APPEND`
  / `LIST_SPREAD`。
- 14 个新核心测试（现为 562 个）。
- 文档：列表/映射章节、语法（`listItem`/`mapItem`）、内部实现说明。

### 变更（GitHub Pages）

- `pages` 分支已刷新到 v1.65.0：统计更新（70 个操作码、
  82 个内建函数、562 个测试），落地页新增三个代码片段（展开
  字面量 + 具名函数表达式、类表达式 + 访问器、JSON
  内建函数），手册现在记录了新特性（具名函数
  表达式、字面量展开、类表达式、访问器、JSON），
  并且打包的 playground 已重新构建。

## 1.64.0 — 2026-12-29

### 新增

- **具名函数表达式**：`fn name(params) { ... }` 作为表达式。
  该名称绑定在当前作用域（顶层为全局，函数内为局部），
  因此函数可以递归调用自身；该表达式仍求值为该函数。
  `f.name` 为 `"name"`；匿名表达式为 `"<anonymous>"`。
  - 实现：编译器在发出 `CLOSURE` 之前创建绑定单元
    （这样递归会解析为局部变量/上值），并用 `SET_LOCAL` /
    `DEFINE_GLOBAL` 把闭包写入其中，同时在栈上保留一份
    作为表达式的值。
- 8 个新核心测试（现为 548 个）和 1 个新自检断言。
- 文档：函数章节、语法（`fnExpr`）、内部实现说明。

## 1.63.0 — 2026-12-29

### 新增（标准库）

- 6 个新内建函数（共 76 → 82 个）：
  - `avg(list)` —— 算术平均值，空列表时报错；
  - `count(list, value)` —— 深度相等的元素个数；
  - `minBy(list, fn)` / `maxBy(list, fn)` —— `fn(element, index)`
    键最小/最大的元素（空列表时为 `nil`）；
  - `mapValues(map, fn)` —— 对值应用 `fn(value, key)` 得到的新映射；
  - `mapKeys(map, fn)` —— 对键应用 `fn(key, value)` 得到的新映射。
- 12 个新核心测试（现为 540 个）和 2 个新自检断言。
- 文档：标准库表格已更新。

## 1.62.0 — 2026-12-29

### 新增

- **类表达式**：`class { ... }`、`class Named { ... }` 和
  `class extends Base { ... }` 可用于任何允许表达式的位置
  （赋给变量、作为参数传递、存入列表、从函数返回）。
  可选名称只是显示名（`C.name`）；
  匿名类名为 `"anonymous"`；该名称不绑定到作用域。
  - 实现：`parseClassTail()` 由声明和表达式共用；
    `compileClassValue()` 发出类值并留在栈上，
    `compileClass()` 将其存储，`compileExpr` 处理 `ClassExpr`。
- 8 个新核心测试（现为 528 个）和 2 个新自检断言。

### 变更

- 文档："类表达式"章节（含示例）、语法（`classExpr`）、
  关于 `compileClassValue()` 的内部实现说明。

## 1.61.0 — 2026-12-29

### 新增（GitHub Pages）

- `pages` 分支上的静态站点，发布于
  <https://wbhlietue.github.io/loom/>：
  - `index.html`：产品落地页——hero、功能网格、语言
    代码片段、raytrace / nbody / sortviz / primes 产物的展示、
    20 个示例的列表和项目统计；
  - `manual.html`：入门手册——安装、CLI 和 REPL、语言
    导览（函数、控制流、运算符、解构、类与
    访问器、异常）、模块、工具链命令、项目结构、
    示例列表和 FAQ；
  - `playground.html` + `dist/loom.bundle.js`，使 11 个示例的 playground
    能在 Pages 上运行；`style.css`、`assets/`（favicon + 产物）、`.nojekyll`。
  - GitHub Pages 已启用，以 `pages` 分支为源（`/`）。
- README 现在链接到已发布的站点。

## 1.60.0 — 2026-12-28

### 新增

- **静态访问器**：类中的 `static get name() { ... }` 和
  `static set name(v) { ... }`。它们位于类上，沿父类链
  查找，没有 `this`（与静态方法一样可以捕获外层局部变量），
  通过 `ClassName.name` 访问。
  - 类上的 `GET_PROP` 在静态方法之前先检查静态 getter；
    类上的 `SET_PROP` 接受静态 setter，否则继续以
    `cannot set property ... on class ...` 失败。
  - `in` 现在也适用于类：`"v" in C` 检查 `name`、静态访问器和
    静态方法。
  - `LoomClass` 新增 `staticGetters`/`staticSetters`；`MAKE_CLASS` 现在
    弹出七个值（静态 setter、静态 getter、静态方法、setter、
    getter、实例方法、父类）。
- 8 个新核心测试替换了旧的"静态访问器被拒绝"检查
  （现为 520 个测试）和 1 个新自检断言。

### 变更

- 解析器：接受 `static get`/`static set`；getter/setter 参数
  检查同样适用于静态访问器。
- 文档：访问器章节、语法、内部实现说明。

## 1.59.0 — 2026-12-28

### 新增

- `examples/sortviz.loom`：对 24 个确定性条形做插入排序
  （LCG `state = state * 48271 % 2147483647`），生成四份快照
  （起始、1/3、2/3、已排序），渲染为写入
  `artifacts/sort.svg` 的 SVG 条形图（7,888 个字符，480×480）。打印比较次数（141）、
  移动次数（164）、快照数量和 `sorted: true` 检查。
- 示例数量现为 20；已添加基准输出。

## 1.58.0 — 2026-12-28

### 新增

- **导入/导出别名**：
  - `import { square as sq } from "path"` 只绑定局部名称 `sq`；
  - `export { hidden as plusOne };` 以不同的键导出局部变量；
  - `export { a as b } from "path"` 在重新导出时重命名。
  - 重复的导出名（包括通过别名产生的）是编译期
    错误；缺失的具名导出仍以 `nil` 导入。
- 3 个新模块测试（现为 26 个）和 1 个新自检断言；夹具
  `alias-lib.loom`、`alias-main.loom`、`alias-reexport.loom`、
  `alias-reexport-main.loom`。

### 变更

- 解析器将具名导入/导出项存储为 `{ name, local }` /
  `{ name, exported }`；编译器在绑定/导出时使用别名。
- 文档：模块语法、语法、内部实现说明。

## 1.57.0 — 2026-12-28

### 新增

- **类中的 getter 和 setter**：
  - `get name() { ... }` 在每次读取 `obj.name` 时运行；`set name(v) { ... }`
    在 `obj.name = v` 时运行，且赋值仍然产生右侧的值。
  - 访问器沿父类链查找；getter 必须不带参数，
    setter 必须恰好带一个参数（在解析时检查）；静态
    访问器以清晰的错误消息被拒绝。
  - 只有 getter 没有 setter 时写入会以
    `... has a getter but no setter` 失败；`in` 能看到访问器，而 `keys`/`len`
    仍然只统计字段。
  - `LoomClass` 新增 `getters`/`setters`；`MAKE_CLASS` 现在弹出静态
    方法、setter、getter、实例方法和父类；`GET_PROP` /
    `SET_PROP` 分派到访问器并绑定 `this`。
- 15 个新核心测试（现为 513 个）和 4 个新 Loom 自检断言。
- 文档：新的"访问器"章节（含示例）、语法、内部实现说明。

## 1.56.0 — 2026-12-28

### 新增

- **声明的默认导出**：`export default fn fact(n) { ... }` 和
  `export default class Box { ... }`。名称仍绑定在模块作用域中
  （因此递归函数可用），并以 `"default"` 导出；重复的
  默认导出仍然是编译期错误。
- 2 个新模块测试（现为 23 个），夹具 `default-fn.loom`、
  `default-class-decl.loom`、`default-decl-main.loom`。

### 变更

- 解析器：`parseExport` 接受 `default` 后跟 `fn`/`class`
  声明；编译器：`compileExportDefaultDecl`。
- 文档：默认导出章节、语法、内部实现说明。

## 1.55.0 — 2026-12-28

### 新增

- **JSON 内建函数**：`parseJson(text)` 和 `toJson(value, indent?)`。
  - `parseJson` 使用宿主的 `JSON.parse`，将对象转换为映射、
    数组转换为列表、`null` 转换为 `nil`；无效输入抛出
    `invalid JSON: ...`。
  - `toJson` 序列化列表/映射/原始值，用 `str()` 将映射键转换为 JSON 键，
    支持数值（钳制到 0–10）或字符串缩进，并
    以清晰的错误消息拒绝循环结构、非有限数和
    不可序列化的值。
  - 16 个新测试（现为 498 个）；文档：标准库章节中
    新增 JSON 章节。
- `benchmarks/forin.loom`：用 `for..in` 对 1,000,000 个元素求和
  （5 次中最好约 230 ms）；基准测试数量现为 6。

### 说明

- 尝试了针对 `for..in` 循环的两项微优化：内联
  `ITER_GET` 和 `LEN` 的数组/字符串快速路径。重复的 A/B 运行
  （7 次取最好）显示两者都在噪声范围内（ITER_GET：内联 224–249 ms 对比
  基线 224–228 ms；LEN：222–232 ms 对比 228–228 ms），因此两项改动被
  回退，而不是在没有证据的情况下保留。新基准为后续工作记录了
  基线。

## 1.54.0 — 2026-12-28

### 新增

- REPL 命令 `.load <file>`：在当前 REPL 会话中编译并运行一个文件
  （全局变量和函数会保留，因此可在后续
  行中使用）；文件缺失时报告 `cannot load '<file>': ENOENT`；编译/运行时
  错误的格式化与其他地方一致。`.help` 中列出了它。
- 3 个新 CLI 测试（现为 22 个），覆盖 `.load` 成功、文件缺失和 `.help`。
- 夹具 `tests/fixtures/cli-load.loom`。

## 1.53.0 — 2026-12-28

### 新增

- **`for ... in` 中的模式循环变量**：`for ([a, b] in pairs)` 和
  `for ({x, y} in items)`，支持嵌套模式和默认值，使用与解构声明
  相同的规则。每次迭代将元素读入一个隐藏单元，
  并将其解构为新的绑定（因此闭包捕获每次迭代的值）。
  不支持双变量 + 模式的组合。
- 9 个新测试；测试套件现为 482 个测试。

### 变更

- 解析器：`parseFor` 接受 `in` 之前的模式。
- 编译器：`compileForIn` 通过 `emitPatternChildren` 处理 `stmt.pattern`。
- 文档：循环章节（含示例）、语法、内部实现说明。

## 1.52.0 — 2026-12-28

### 新增

- `loom test [dir|files...]` CLI 命令：运行 `.loom` 测试文件（默认
  `tests/loom`），每个都在带宿主模块加载器的新 VM 中运行；打印
  每个文件的 `ok`/`FAIL`（失败时格式化错误）以及
  `N passed, M failed` 汇总；任何失败或目标不存在时以 1 退出。
- 4 个新 CLI 测试（现为 19 个），覆盖 `loom test` 成功、运行时失败、
  语法失败和目标缺失。

### 变更

- `bin/loom.mjs` 的用法文本列出了新命令；README 展示了 CLI 示例。

## 1.51.0 — 2026-12-28

### 新增

- `tests/cli.mjs`：端到端 CLI 测试，启动 `node bin/loom.mjs`：
  version/help/no-args、文件缺失、带与不带子命令的 `run`、
  带退出码的语法和运行时错误格式化、`disasm`，以及 REPL
  行为（表达式值、多行函数定义、语法错误
  恢复、`.globals`、干净的 EOF 退出）。共 15 项检查。
  - 夹具 `tests/fixtures/cli-error.loom` 和 `cli-syntax.loom`。
  - 属于 `npm test`（`test:cli` 脚本）和 `tools/ci.mjs`（现为 10 个步骤）。

## 1.50.0 — 2026-12-28

### 新增（模糊测试）

- 随机程序生成器现在也会生成较新的语法：
  解构声明（`let [a, b] = [...]`）和解构
  赋值、`??=` 复合赋值、带 `break label` / `continue label` 的带标签循环，
  以及带默认参数、剩余参数和展开调用的函数
  （`g(...[e1, e2])`）。
- 已用 2,000 次迭代（种子 12345）和 6,000 次迭代（种子 777）验证：
  全部五轮均干净，0 个语法错误、0 个内部错误、0 个不匹配、
  0 个保存的失败。

### 说明

- 尝试编写缩进格式化器（`tools/fmt.mjs`）：词法级
  扫描器可以工作，但仅基于大括号深度的重缩进器会剥离括号内多行
  表达式和续行的有意缩进（例如 `examples/wordcount.loom` 第 19 行）。由于
  安全的格式化器需要完整解析器，草稿被删除，这一轮
  改为投入模糊测试器。

## 1.49.0 — 2026-12-28

### 新增

- `examples/sudoku.loom`：9×9 数独求解器，使用带回溯的行、
  列和 3×3 宫检查；打印解出的棋盘。基准测试覆盖了它。
- Playground 的 "modern" 示例现在还演示 `??`、`?.`、`??=`、`in`
  和带标签循环（`outer: for (...)` + `continue outer`）。
- Loom 自检扩展到包含 `??=`、带标签 continue 和默认导入；
  约 149 个断言。
- 示例数量现为 19。

## 1.48.0 — 2026-12-28

### 新增

- **空值赋值 `??=`**：`x ??= expr` 仅在 `x` 为 `nil` 时赋值 `expr`；
  否则不求值 `expr` 并保留当前值
  （与 `??` 一样短路）。该表达式产生最终值。
  - 适用于变量、属性（`obj.k ??= v`）和索引
    （`list[i] ??= v`）；对象和索引表达式只求值一次，
    右侧仅在需要时求值。
  - `const` 目标在编译期被拒绝；右结合，因此
    `a ??= b ??= 3` 可用。
  - 由专门的 `compileNullishAssign()` 编译（无新操作码）。
- 15 个新测试；测试套件现为 473 个测试。

### 变更

- 词法分析器发出 `??=`；解析器将其映射为 op 为 `??` 的赋值。
- 文档：优先级表、带示例的 `??=` 说明、语法
  （`assignOp`）、内部实现说明。

## 1.47.0 — 2026-12-28

### 新增

- **带标签循环**：`name: for (...)` / `name: while (...)` / `name: do ...`
  配合 `break name;` 和 `continue name;`。
  - 标签只能附加到循环（`while`、`do`、`for`、`for...in`）；
    标签在其循环结束后不可见，外层循环中重复的标签
    是编译期错误。
  - `break label` 像无标签 break 一样展开 `finally` 块和处理程序直到带标签的
    循环；`continue label` 跳到带标签循环的更新/条件部分。
  - 实现：编译器上的 `pendingLabel` 通过 `makeLoopContext()`
    附加到下一个循环上下文；break/continue 在
    `loops` 栈中查找标签。
- 9 个新测试；测试套件现为 458 个测试。

### 变更

- 解析器：`IDENT ':'` 语句前缀产生 `Labeled` 节点；`break` 和
  `continue` 接受可选的标签标识符。
- 文档：控制流章节、语法、内部实现循环说明。

## 1.46.0 — 2026-12-28

### 新增

- **默认导出和默认导入**：
  - `export default expr;` 将值存储在模块导出映射的
    `"default"` 键下（仅限表达式；`export default fn(x) { ... };` 和
    `export default Point;` 都可用）；第二个默认导出是
    编译期错误。
  - `import Point from "./mod.loom";` 绑定模块的 `"default"` 导出；
    在脚本（全局绑定）和模块（局部绑定）中都可用。
  - `export { default } from` / `import { default as x }` 尚不支持
    （请使用默认导入）；初始化器不属于语法。
- 3 个新模块测试（现为 21 个），夹具 `default-class.loom`、
  `default-value.loom`、`default-main.loom`。

### 变更

- 解析器：`parseImport` 接受 `IDENT from STRING`；`parseExport` 接受
  `default expr`。
- 编译器：`compileImportDefault` 和 `compileExportDefault`。
- 文档：模块章节 + 语法；关于隐藏的
  `$defaultN` 槽的内部实现段落。

## 1.45.0 — 2026-12-28

### 变更（文档）

- REPORT 在 v1.15–v1.44 功能轮次后从头刷新：
  - 能力列表现在涵盖解构（嵌套/默认值/参数）、默认
    参数和剩余参数、展开调用、C 风格 `for`、可选 catch、静态
    方法、方法缓存、重新导出、`??`/`?.`/`in`、尾调用、74 个
    内建函数和优化器融合；
  - 工具表：10 个源模块、约 161 KB / 4,833 行的包、5 个基准测试、
    约 146 个自检断言；
  - 验证块：18 个模块测试、18 个示例、6 个自检文件、
    五轮模糊测试、覆盖率 8517/9355（91.0%）；
  - 最终数字表：99 个文件 / 约 13,650 行，69 个操作码 / 74 个内建函数 /
    44 个 `.loom` 文件，约 161 KB 包，50 次提交；
  - "what next" 围绕当前剩余工作重写（数值字节码
    编码、异常对象、默认/动态导出、更多示例）；
  - 迭代标题现在读作 v1.0 → v1.45。
- README 亮点更新到当前特性集和数字。

## 1.44.0 — 2026-12-28

### 新增

- `examples/queens.loom`：N 皇后回溯求解器。打印 n=6（4）和
  n=8（92）的解的个数，以及第一个 n=8 的解作为 8×8 棋盘。
  使用嵌套递归函数、以列和两条对角线为键的映射，以及
  `push`/`pop`/`slice`/`del` 用于搜索状态。
- `examples/dijkstra.loom`：在 6 节点加权图上的 Dijkstra 算法，
  图存储为边列表的映射；打印距离 A=0、B=4、C=2、D=9、E=5、
  F=20。使用 `nil` 表示"不可达"，打印时使用 `??`。
- 示例数量现为 18；基准测试套件覆盖全部 18 个。

## 1.43.0 — 2026-12-28

### 新增（模糊测试）

- 第五轮模糊测试：在数字、布尔和 `nil` 上的随机
  布尔/空值/条件表达式（`+ - * %`、比较、`not`、`and`、`or`、`??`、`?:`）
  与 JavaScript 预言机进行比较。这一轮特别着重于
  短路代码生成和优化器的跳转目标处理。
- 随机程序生成器现在也会生成 `??`、`in` 和 `?.` 表达式，
  因此语句级测试也覆盖了新运算符。
- `artifacts/fuzz-report.json` 新增了 `logic` 部分；失败仍写入
  `artifacts/fuzz-failures/`。

### 验证

- 2,000 次迭代（种子 12345）和 3,000 次迭代（种子 4242）：全部五轮
  干净（0 个内部错误、0 个不匹配、0 个保存的失败）。
- 故意从优化器中移除跳转目标守卫（v1.42.0
  的修复）会使新测试在 103/1000 个用例上失败并报
  `cannot call value of type number`，这证实该测试本可以捕获
  这个 bug；随后守卫被恢复。

## 1.42.0 — 2026-12-28

### 新增

- **可选 catch 绑定**：`try { ... } catch { ... }` —— 不需要变量。
  抛出的值仍被捕获并丢弃（编译为隐藏的
  `$catchN` 局部变量）；`try ... finally` 和 `catch (e)` 与以前一样工作。
- 6 个新核心测试（套件现为 449 个）。
- Loom 自检（`tests/loom/`）扩展到覆盖近期特性
  （`??`、`in`、`?.`、可选 catch、静态方法），现约 146 个断言。

### 修复

- **优化器 bug：常量折叠吞掉了跳转目标。** `??` 和 `?:`
  编译成短路代码，其跳转目标可能落在常量表达式*内部*
  （`(0 ?? 5) == 0` → 跳转落在 `== 0` 的 `CONST 0` 上）。
  随后折叠/删除过程跨过该目标折叠 `CONST 5; CONST 0; EQ`，
  产生栈错误的 `CALL`。该过程现在在模式起始之后的
  指令是跳转目标时拒绝折叠或删除（增量融合过程
  已有此守卫）。
  回归测试：`constant folding respects jump targets`；由
  扩展的 Loom 自检套件发现。

## 1.41.0 — 2026-12-28

### 新增

- **可选链 `?.`** 用于属性和索引访问，以及可选调用：
  - `a?.b` 在 `a` 为 `nil` 时产生 `nil`，否则行为同 `a.b`；
    `a?.[i]` 类似。
  - `a?.m(args)` / `a?.[i](args)` 在基值为 nil 时完全跳过参数求值；
    也支持展开参数。
  - "近端保护"：若 `a` 为 nil，`a?.b.c` 仍会在 `.c` 处失败；
    要保护整条链请写 `a?.b?.c`。
  - 无新操作码：用 `DUP; CONST nil; EQ; JUMP_IF_FALSE` 包裹
    访问/调用来编译；可选调用禁用尾调用优化。
- 9 个新测试；测试套件现为 442 个测试。

### 说明

- 一次拙劣的空操作编辑暂时把 `compileExpr(c, node.callee)` 粘到了
  注释行上，静默破坏了所有展开调用；展开测试
  立即发现了它，该行被恢复。
## 1.40.0 — 2026-12-28

### 新增

- `examples/nbody.loom`：用 Loom 编写的 N 体模拟（一颗太阳和两颗行星）：
  - 圆轨道初始速度 `v = sqrt(G*M/r)`，各天体之间带软化地相互加速，
    并使用辛欧拉（symplectic Euler）积分（`DT = 0.02`，4000 步）；
  - 两颗行星记录采样后的轨迹点，程序写出一个 SVG
    （`artifacts/nbody.svg`，约 19.8 KB），包含深色背景、轨道轨迹以及
    三个天体；stdout 打印天体数/步数、轨迹点数量和文件大小；
  - 每条轨迹 800 个采样点；坐标始终保持在 720×480 画布内。
- 示例数量现为 16；golden 测试套件覆盖全部 16 个。

### 说明

- 首次运行该示例时，太阳自身出现了轻微漂移（361.3、
  241.8 而不是 360、240）：这在物理上是正确的，行星也会拉动太阳。

## 1.39.0 — 2026-12-28

### 新增

- **成员运算符 `in`**：`needle in haystack`，具有比较运算的优先级。
  - map → 键是否存在；instance → 字段是否存在；list → 按结构相等（`==`）
    查找元素；string → 子串包含（needle 必须是字符串）。
  - 其他任何右侧类型（或对字符串而言左侧不是字符串）都会引发运行时错误。
  - 新操作码 `IN`（共 69 个）：先弹出右操作数，再弹出左操作数，然后调用
    `hasMember()`。
- 新增 9 个测试；测试套件现为 433 个测试。

### 变更

- 解析器将 `in` 关键字视为中缀运算符（`for ... in` 头部除外，它们单独
  解析）。
- 文档：优先级表、语法（`comparison = bitOr (('<' | '<=' | '>' | '>=' | 'in') bitOr)*`）、
  带示例的 `in` 说明、操作码表。

## 1.38.0 — 2026-12-28

### 新增

- **空值合并 `??`**：`a ?? b` 在 `a` 不是 `nil` 时得到 `a`，若为 `nil` 则得到
  `b`。只有 `nil` 算作缺失，因此 `0 ?? 5` 是 `0`、`"" ?? "x"` 是 `""`、
  `false ?? true` 是 `false`（与把 `false` 和 `nil` 都当作假值的 `or` 不同）。
  短路、左结合，并可链式写作 `a ?? b ?? c`。
  - 优先级位于 `? :` 与 `or` 之间；内部整张表整体上移一位，以保持
    `or`/`and` 的相对顺序。
  - 编译为 `left; DUP; CONST nil; EQ; JUMP_IF_FALSE end; POP; right; end:`（不新增操作码）。
- 新增 10 个测试；测试套件现为 424 个测试。

### 变更

- 词法分析器生成 `??`；解析器有 `Nullish` 节点；文档新增优先级表、语法
  （`nullish = orExpr ('??' orExpr)*`）以及 `??` 与 `or` 的对比说明。

## 1.37.0 — 2026-12-28

### 变更（性能）

- VM 中 `ADD`、`MUL`、`EQ`、`NEQ` 以及四个比较运算的数值快速路径：当两个
  操作数都是数字时跳过辅助函数调用；其他所有操作数组合仍走通用辅助函数。
- `optimizeChunk()` 中新增窥孔融合：
  `GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP` 变成单条
  `ADD_LOCAL_IMM` / `SUB_LOCAL_IMM` / `ADD_GLOBAL_IMM` / `SUB_GLOBAL_IMM`
  指令（新增 4 个操作码，共 68 个）。语句形式的 `x = x + 1`、`x += k`、
  `x = x - k` 都能匹配。跳转到该模式中间位置的跳转，以及产生值的
  `return x = x + 1` 形式，都保持不动。
- 本机 A/B 五次取最佳（上一个 HEAD 对比本轮）：`loop.loom` 404 ms → 307 ms
  （约 24%，主 chunk 从 27 条指令降到 23 条）；`fib.loom` 约 338 → 约 311 ms
  （数值快速路径也包含在同一 A/B 中，因此两个改动的贡献并未单独区分）。
- 新增 8 个测试（优化器检查：局部/全局融合、保值的 `return x = x + 1`、
  字符串拼接回退、减法、循环、类型错误和常量赋值错误）。测试套件现为
  414 个测试。
- 文档：优化器章节和操作码表已更新；优化器头部注释。

## 1.36.0 — 2026-12-28

### 新增

- **用 Loom 编写的自测**：`tests/loom/*.loom`（`basics`、`collections`、
  `classes`、`errors`、`modules`），包含约 135 个 `assert(...)` 调用，覆盖
  作用域、算术、字符串、闭包、默认/rest/spread 参数、解构、尾调用、控制流、
  异常、类/继承/静态方法、方法缓存和模块导入。
- `tests/loom.mjs` 运行 `tests/loom/` 中的每个文件（使用真实的模块加载器），
  并验证失败的 `assert` 确实会抛出异常。
- `npm run test:loom`（详细输出），该运行器已成为 `npm test` 和
  `tools/ci.mjs` 的一部分（现在共 9 步）。

### 说明

- 用 Loom 写测试暴露了它自身的两处锋利边缘：同一块中稍后声明的块作用域
  `fn` 对更早声明的那个不可见（现在测试的排列顺序记录了这一点），以及
  `assert` 原本就存在且语义是把消息当作错误，因此本轮早先添加的重复定义
  被移除了。

## 1.35.0 — 2026-12-28

### 新增

- **解构参数**：函数/方法/lambda 参数可以是 list 或 map 模式，包括嵌套模式、
  重命名和默认值：`fn f([a, b], {x, y = 1}) { ... }`、`fn f([a] = []) { ... }`。
  - 模式参数在栈帧中占用一个隐藏的 `$paramN` 槽位；序言将其解构到具名
    局部变量中。
  - 参数默认值与解构按参数顺序逐个生成，因此后面的默认值可以引用前面
    解构出的名字（`fn f([a], b = a * 2)`）。
  - `arity`/`f.arity` 仍按常规计算参数个数；`...rest` 仍必须是普通名字。
- 新增 13 个测试；测试套件现为 406 个测试。

### 变更

- 解析器：`parseParams()` 对每个参数使用 `parsePattern()`。
- 编译器：模式参数在序言绑定它们之前是隐藏局部变量；重名由 `declareLocal`
  捕获。
- 文档：函数章节（参数解构 + 示例）、语法
  （`param = '...' IDENT | pattern ('=' expr)?`）、内部实现 8.2。

## 1.34.0 — 2026-12-28

### 新增

- `tools/stats.mjs`（+ `npm run stats`）：遍历仓库（排除 `.git`、`dist`、
  `artifacts`、`node_modules`、`results.json`），按分组统计文件/行数（src、bin、
  tests、examples、benchmarks、tools、docs、根目录），从源码中读取操作码和
  内置函数数量，向 git 询问提交数，统计 `.loom` 文件/示例/fixtures/playground
  示例数量，写出 `artifacts/stats.json` 并打印一张表。
- REPORT 统计数字已用该工具刷新：87 个文件、约 11,980 行、64 个操作码、
  74 个内置函数、36 个 `.loom` 文件、15 个示例、11 个 playground 示例；
  提交数已更新。
- README 列出了新工具和新命令。

### 说明

- 操作码正则最初漏掉了 `DUP2`，因为它只允许 A-Z/`_`；改为允许数字后，
  得到了正确的 64 个操作码计数。

## 1.33.0 — 2026-12-28

### 新增

- **嵌套解构模式**（`let`/`const`）：
  `let [[a, b], {x, y}] = ...`，以及 list/map 模式的任意嵌套。
- **map 模式中的重命名**：`{x: a}` 把 `obj.x` 绑定到 `a`；`{p: {x}}`
  解构嵌套对象。
- **模式默认值**：`let [a, b = 2] = [1]`、`let {x = 1} = {}`、
  `let {p: {x} = {x: 9}} = {}`。默认值仅在值为 `nil` 时才求值（因此存在的
  `0`/`""`/`false` 会被保留），最多求值一次，并且可以引用更早的绑定。
- 声明模式中缺失的列表元素现在绑定 `nil`，而不是引发索引错误（新操作码
  `INDEX_GET_SOFT`，共 64 个操作码）。
- 解构**赋值**也支持嵌套模式（`[[a], [b, c]] = ...`），并把缺失值视为
  `nil`；默认值仍只是声明阶段的特性。
- 新增 18 个测试；测试套件现为 393 个测试。

### 变更

- 解析器：`parsePattern()` / `parsePatternBinding()` 构建递归的模式树；
  map 模式接受 `key: pattern` 和 `key = default`。
- 编译器：声明使用 `emitPatternBinding`、`emitPatternBindValue`、
  `emitPatternChildren`；赋值使用 `emitPatternAssignChildren`。
- 文档：重写解构章节、更新语法，内部实现解释了 `DUP / CONST nil / EQ`
  默认值序言和 `INDEX_GET_SOFT`。

## 1.32.0 — 2026-12-28

### 新增

- **再导出**：
  - `export { a, b } from "./mod.loom";` 再导出选定的名字；
  - `export * from "./mod.loom";` 再导出另一个模块的所有名字。
  - 显式导出（声明、`export { ... }`、`export { ... } from`）优先于
    `export *`；有多个 `export *` 时，第一个胜出。
  - 再导出只允许出现在模块顶层；缺失的名字读取为 `nil`，与具名导入一致。
- 新操作码 `MAP_MERGE`（共 63 个）把模块 map 合并到导出 map 中，且不覆盖
  已有的键。
- 新增 5 个模块测试（现为 18 个），配有 fixtures `reexport-all.loom`、
  `reexport-named.loom`、`reexport-override.loom`、`star-extra.loom`、
  `reexport-main.loom`。

### 变更

- 解析器：`export * from "..."` 和 `export { ... } from "..."`。
- 编译器：`ExportAll` 记录一个隐藏槽位，在模块结束时合并；`ExportFrom`
  把值具体化到隐藏局部变量中。
- 文档：模块章节、语法、内部实现（操作码表 + 段落）。

## 1.31.0 — 2026-12-28

### 新增

- **实例上的绑定方法缓存**：`LoomInstance` 携带 `methodCache`
  （`Map<name, BoundMethod>`），因此重复的 `obj.method` 查找会复用同一个
  绑定方法对象。`a.m == a.m` 现在为 `true`。
  - 用同名设置字段（`setProp` / `INDEX_SET`）会丢弃缓存条目，因此
    字段遮蔽方法与 `del` 的语义不变。
  - 新增 9 个测试（字段遮蔽、缓存失效、删除后再取方法、继承方法、
    实例间隔离、不可调用的遮蔽错误、绑定方法身份）。测试套件现为
    374 个测试。

### 变更（性能）

- `benchmarks/methods.loom` 五次取最佳：本机上约 291 ms → 约 284 ms
  （噪声大约 ±10%，所以请把它看作小幅提升，而非头条成绩）。
- 内部实现文档描述了该缓存及其失效规则。

## 1.30.0 — 2026-12-28

### 新增

- 两个新的 playground 示例，展示近期的语言工作：
  - `modern`：解构（声明和赋值，包括字符串和 map 简写）、默认参数、
    rest 参数、spread 调用、C 风格 `for`、静态工厂方法，以及深度 100,000
    的尾递归。
  - `inheritance`：`extends`、`super(...)`、方法覆盖、继承的与自身的静态方法
    （`Shape.unit()`、`Square.of()`、`Rect.unit()`）。
- Playground 冒烟测试现在覆盖 11/11 个内嵌示例。

## 1.29.0 — 2026-12-28

### 新增（模糊测试）

- 第四轮 fuzz：把 list 内置函数（`take`、`drop`、`chunk`、`unique`、
  `reverse`、`sort`、`zip`、`sortBy`、`sum`、`len`）的随机管道与
  JavaScript oracle 比较。生成器只串联保持 list 的操作，并把
  `chunk`/`zip`/`sum`/`len` 作为最后一步，因此构造上不会产生类型错误。
- `artifacts/fuzz-report.json` 现在包含一个 `collections` 小节。
- 用 2,000 次迭代（seed 12345）和 10,000 次迭代（seed 777）验证：
  0 个内部错误、0 个不匹配、0 个保存的失败用例。

### 变更

- Fuzzer 头部注释以及 README/REPORT 的描述提到了这四轮。

## 1.28.0 — 2026-12-28

### 变更（性能）

- `CALL` 直接处理绑定方法：VM 自行创建方法帧（`self` 在局部槽位 0），
  而不是分配参数数组并通过 `callValue` 重新进入 `runLoop`。
- 通过绑定方法的 `CALL_TAIL` 现在也会把当前帧重新绑定到该方法闭包，
  因此 `return this.next()` 是真正的尾调用：方法递归为常数栈，不再受
  `maxFrames` 限制。
- 新基准 `benchmarks/methods.loom`（500,000 次方法调用）：
  本机约 420 ms → 约 350 ms（机器噪声较大）。
- 新测试：深度 100,000 的方法尾调用、带 rest 参数的方法尾调用、
  带默认参数的方法调用。测试套件现为 365 个测试。

## 1.27.0 — 2026-12-28

### 新增

- **C 风格 `for` 循环**：`for (init; cond; update) body`。
  - `init` 可以是 `let`/`const` 声明、表达式或空；`cond` 和 `update`
    也可以为空（`for (;;)` 是无限循环）。
  - `init` 声明的作用域覆盖条件、更新和循环体；`continue` 跳到 update
    （没有 update 时直接跳回条件）；`break` 退出循环。
  - 循环变量在各次迭代间是同一个共享单元（类似 JS 的 `var`）；如需按迭代
    捕获闭包，请在循环体内创建新的局部变量。`for ... in` 保持每次迭代
    使用新单元的行为。
  - 解析器用少量前瞻区分 C 风格 `for` 与 `for ... in`
    （`for (x in ...)` / `for (k, v in ...)`）。
- 新增 12 个测试；测试套件现为 362 个测试。

### 变更

- 文档：控制流章节、语法、内部实现的循环说明。

## 1.26.0 — 2026-12-28

### 新增

- `examples/vm.loom`：用 Loom 编写的迷你栈式虚拟机：
  - `assemble(source)` 把基于行的汇编（`push 10`、`store 0`、`loop:`、
    `jz loop`、`# comment`）解析为指令列表，并解析标签；
  - `VM` 类，方法有 `run(limit = 200000)`、`popValue()` 和 `pushValue()`；
    操作：push/add/sub/mul/div/mod/dup/drop/swap/load/store/lt/gt/eq/jmp/jz/print/halt；
  - 内存是一个 map，因此地址会自动创建；栈下溢、错误跳转、除零、未知标签
    和未知操作码都会引发 Loom 错误；
  - 演示程序：`10!`（3628800）、31 以内的素数、`fib(15)`（610），
    以及一个被捕获的 `unknown opcode` 错误；打印步数。
- 示例数量现为 15；golden 套件覆盖所有示例。

### 说明

- 初稿用 list 表示 VM 内存，暴露了 Loom 对 list 赋值做边界检查的问题
  （`store 0` 时下标 0 越界）；改用 map，这才是此处惯用的稀疏内存表示。

## 1.25.0 — 2026-12-28

### 新增

- **具名导入与导出列表**：
  - `import { square, MAX } from "./shapes.loom";`
  - `export { square, MAX };`
  - `export { ... }` 导出已有的模块顶层绑定（通过记录它们的局部槽位来
    编译）；未知名字和重复导出都是编译期错误。
  - 缺失的具名导入绑定为 `nil`（模块的导出 map 是普通 map）。
  - 在脚本中可用（绑定成为全局变量），在模块中也可用（绑定成为模块局部
    变量）；相对路径行为同以前。
- 新增 4 个模块测试（`tests/modules.mjs` 中现为 13 个），使用
  `tests/fixtures/shapes.loom` 和 `named-main.loom`。

### 变更

- 解析器：`parseImport` 接受 `{ ... } from "..."` 形式；`parseExport`
  接受 `export { ... }`。
- 编译器：`ImportNamed` 为每个绑定生成 `IMPORT` + 隐藏的 `$importN`
  局部变量 + `INDEX_GET`；`ExportList` 只记录导出。
- 文档：模块章节、语法、内部实现（同时刷新了过时的限制清单和模块计数）。

## 1.24.0 — 2026-12-28

### 新增

- **解构赋值**：`[a, b] = list` 和 `({x, y} = map)`。
  - 右侧只求值一次并存入一个隐藏局部变量；表达式的结果是右侧的值。
  - 目标必须是普通标识符（一层）；`const` 目标会被拒绝；复合赋值
    （`[a] += ...`）会被拒绝；不支持嵌套模式。
  - 作为语句的 map 风格赋值需要加括号（否则 `{` 会开始一个块）。
- **简写 map 字面量**：`{x, y}` 即 `{x: x, y: y}`。
- 新增 13 个测试；测试套件现为 350 个测试。

### 变更

- `compileAssign` 识别 `ListLit` / `MapLit` 目标，并通过
  `compilePatternAssign` 为每个绑定生成 `INDEX_GET` + 存储。
- `parseMapLit` 接受标识符简写。
- 文档：解构章节、map 字面量说明、语法、内部实现。

## 1.23.0 — 2026-12-28

### 新增（标准库）

- 集合：`findIndex(list, fn)`、`unique(list)`、`sortBy(list, fn)`
  （稳定，支持数值/字符串键）、`groupBy(list, fn)`、`chunk(list, size)`、
  `zip(list, ...lists)`、`take(x, n)`、`drop(x, n)`（list 或字符串，会做钳制）、
  `merge(map, ...maps)`。
- 字符串：`trimStart`、`trimEnd`、`padStart(str, len, pad?)`、
  `padEnd(str, len, pad?)`（pad 不能为空）。
- 新增 13 个内置函数；标准库现在有 74 个函数（包括两个宿主 I/O 函数）。
- 新增 18 个测试；测试套件现为 337 个测试。

### 变更

- 更新了语言参考中的标准库表格。

## 1.22.0 — 2026-12-28

### 新增

- **静态方法**：类中的 `static name(params) { ... }`。
  - 存储在 `LoomClass` 上单独的 `staticMethods` map 中；以
    `Class.method(...)` 调用。静态方法没有 `this`，可以调用其他静态方法，
    并且会被继承（查找沿超类链向上，子类的静态方法遮蔽父类的）。
  - 静态方法与实例方法可以同名而不冲突；静态方法在实例上不可见。
  - `MAKE_CLASS` 现在弹出静态方法 map、实例方法 map 和超类值。
- 新增 8 个测试；测试套件现为 319 个测试。

### 变更

- 新关键字 `static`；类体允许在方法名前使用 `static`。
- `LoomClass` 新增 `staticMethods`；对类使用 `GET_PROP` 时先检查静态方法，
  再检查实例方法；`findStatic()` 沿超类链查找。
- 文档：类章节新增静态方法小节；语法和内部实现已更新。

## 1.21.0 — 2026-12-28

### 新增

- **spread 调用参数**：`f(0, ...xs, 10)` —— list 和字符串可以在任意位置
  展开为调用参数，与普通参数混用，也可多次使用。每个 spread 源只求值一次。
  - 在运行时构建：编译器生成 `MAKE_LIST`，然后对普通参数生成
    `LIST_APPEND`、对 spread 参数生成 `LIST_SPREAD`，最后生成 `CALL_SPREAD`。
  - 适用于闭包、native、类和绑定方法；与 rest 参数正确交互。
  - spread 调用不做尾调用优化（参数列表在运行时构建）。
- 3 个新操作码：`CALL_SPREAD`、`LIST_APPEND`、`LIST_SPREAD`（共 62 个）。
- 新增 10 个测试；测试套件现为 311 个测试。

### 变更

- 调用参数可以是 `...expr`（AST 节点 `Spread`）。
- 文档：函数章节、语法（`arg = '...'? expr`）、内部实现 8.3。

## 1.20.0 — 2026-12-28

### 新增

- **rest 参数**：最后一个参数可以写成 `...name`。带多余参数的调用会把剩余
  部分收集成一个 list（没有多余参数时为空）。rest 参数不计入 `arity`，
  可与默认参数一起使用，且从不包含方法的 `this`。
  - chunk 携带 `restSlot`；帧的初始化方式是先复制固定参数，再从剩余参数
    构建 rest list（`CALL`、`CALL_TAIL`、`callValue`）。
  - 新词法记号 `...`。
- 新增 10 个测试；测试套件现为 301 个测试。

### 变更

- `parseParams()` 接受 `...ident` 作为最后一个参数，并拒绝其后的任何参数。
- 文档：函数章节 + 语法（`param = '...' IDENT | IDENT ('=' expr)?`）；
  内部实现 8.2 扩展。

## 1.19.0 — 2026-12-28

### 新增

- **默认参数值**：`fn f(a, b = 2)` / 方法 / lambda。
  - 默认值在调用时（每次调用）仅当该参数被省略时才求值；它们可以引用更早
    的参数和 `this`。
  - 最小参数个数由最后一个没有默认值的参数推导（`minArity`）；`arity` 仍
    报告参数总数。
  - 新操作码 `ARG_COUNT`（共 59 个操作码）；帧携带 `argc`；chunk 携带
    `minArity` 和 `paramOffset`（方法为 1，因为要接收 `this`）。
  - 缺失的参数变为 `nil` 单元，编译器生成的序言填入默认值。
- 新增 12 个测试；测试套件现为 291 个测试。

### 变更

- `parseParams()` 返回 `{ name, default }` 对象；调用点（`CALL`、
  `CALL_TAIL`、`callValue`）在检查 `minArity` 之后用 `nil` 填充未传入的
  参数。
- 文档：函数章节 + 语法（`param = IDENT ('=' expr)?`）；内部实现 8.2
  描述了序言。

## 1.18.0 — 2026-12-28

### 变更（性能）

- 全局变量现在以单元（cell）存储：`Map<name, { value, const }>`。
  `GET_GLOBAL`/`SET_GLOBAL` 指令在第一次查找后缓存该单元（缓存带有 VM
  实例标记，因此编译好的 chunk 在多个 VM 中运行仍然安全）。`DEFINE_GLOBAL`
  修改已有单元而不是替换它，因此缓存读取在重定义后和 REPL 中仍然有效。
- `const` 现在是全局单元上的一个标志；单独的 `constGlobals` 集合已移除。
  内置函数通过 `globals.set(name, { value, const })` 安装它们的单元。
- 新测试：重定义后读取、跨 chunk 的 REPL 式重定义、每 VM 缓存隔离、
  常量赋值。测试套件现为 279 个测试。
- 基准（同一机器，仅供参考）：200 万次迭代循环约 385 → 约 337 ms；
  `fib(28)` 约 290 ms；100 万次尾递归求和约 252 ms。

## 1.17.0 — 2026-12-28

### 新增

- **真正的尾调用**：`return f(args)`（没有活动的 `try` 处理器且没有
  `finally` 块时）编译为新操作码 `CALL_TAIL`。对于闭包，VM 就地重新绑定
  当前帧（闭包、ip、局部变量、处理器、栈）而不是压入新帧，因此尾递归和
  互递归在常数栈空间中运行。
  - 非闭包被调用者（native、类、绑定方法）按常规调用，然后通过通常的
    返回路径返回。
  - 在 `try` 块内以及 `finally` 之前，尾调用被有意禁用，因此异常仍会被
    捕获，`finally` 仍会执行。
  - 被尾调用移除的帧不会出现在错误回溯中。
- 新基准 `benchmarks/tailrec.loom`：对 1,000,000 个数字做尾递归求和
  （本机约 265 ms）；没有该优化时，同一程序会超出 4000 帧的限制。
- 新增 11 个测试；测试套件现为 275 个测试。操作码数量为 58。

### 变更

- `Return` 的编译会检测直接调用；`isSuperCall()` 保护 `super(...)` /
  `super.method(...)` 特殊形式不进入尾调用路径。
- 语言参考新增尾调用章节；内部实现新增 8.1 节。

## 1.16.0 — 2026-12-28

### 新增

- `examples/regex.loom`：用 Loom 编写的小型正则表达式引擎，带递归下降
  解析器和续体传递（continuation-passing）回溯匹配器：
  - 字面量、`.`、字符类 `[abc]`、`[a-z]`、`[^...]`、转义 `\d \w \s`、
    分组 `(...)`、交替 `|`、量词 `* + ?`、锚点 `^` 和 `$`；
  - API：`reFull(pattern, text)`、`reTest(pattern, text)`（搜索）、
    `reFind(pattern, text)` → `[start, end]` 或 `nil`；
  - `*` 中的空匹配循环保护（当循环体不消耗任何字符时停止）以及步数限制
    （2,000,000 个匹配器步）以对抗灾难性回溯；
  - 20 个演示匹配加一个解析错误捕获，作为 golden 输出保存。
- 示例数量现为 14；golden 测试套件覆盖全部示例。
## 1.15.0 — 2026-12-28

### 新增

- `let`/`const` 的**解构声明**：
  - `let [a, b] = list;` 按索引绑定（字符串同样适用）。
  - `let {x, y} = map;` 按键绑定；缺失的键变为 `nil`。
  - 初始化器恰好求值一次（存入一个隐藏局部变量），多余的
    元素被忽略，列表长度不足仍会抛出索引错误。
  - 只支持一层普通变量名：没有嵌套模式、默认值、剩余
    参数或重命名。解构出的绑定不能被导出。
  - `const` 作用于每一个绑定。
- 新增 15 个测试；测试套件现为 264 个测试。
- `tools/ci.mjs` + `npm run ci`：依次运行 core/module/example/playground 测试、
  固定种子的 fuzz 测试、快速覆盖率、基准测试和图像检查，然后
  打印通过/失败摘要，并在失败时以非零码退出。

### 变更

- `Let` AST 节点携带 `pattern`（ident/list/map），并为
  简单声明保留旧的 `name`；编译器为每个绑定发出 `INDEX_GET`。
- 语法文档和变量文档描述了解构。

### 修复

- `tools/ppm2png.mjs` 的 P3 解析器对每个采样点都使用 `Array.shift()`，
  这使每次调用都是 O(n)，导致 440×330 的图片解析耗时约 90 秒。
  现在改为对 token 数组做索引；整个 verify 步骤降到约 0.16 秒。

## 1.14.0 — 2026-12-28

### 新增（playground）

- `playground.html` 中新增三个内嵌示例：带 `super` 的类与继承、
  字符串插值加上新的字符串/集合/数学内置函数，
  以及控制流（`switch`、`do ... while`、双变量 `for`、
  `try/catch/finally`）。playground 冒烟测试现在运行 9/9 个示例。

## 1.13.0 — 2026-12-28

### 新增

- **双变量 `for ... in`**：`for (i, x in list)` 产生索引 + 元素；
  `for (k, v in map)` 产生键 + 值；字符串产生（索引，字符），
  实例产生（字段名，字段值）。两个变量在每次迭代中都获得新的单元。
- 新操作码 `ITER_PAIR`（共 57 个操作码）。
- 新增 8 个测试；测试套件现为 249 个测试。

### 变更

- `ForIn` AST 节点增加了可选的 `valueName`；解析器接受
  `for (a, b in expr)`；编译器在循环作用域中声明两个循环变量，
  并在每次迭代发出 `ITER_PAIR` + 两个 `DECLARE_LOCAL`。
- 语法文档和控制流文档已更新。

## 1.12.0 — 2026-12-28

### 新增（标准库）

- 字符串：`replace(s, old, new)`（替换所有出现处，空模式被拒绝）、
  `indexOf(s, sub, start?)`、`lastIndexOf(s, sub)`、`reverse(s)`。
- 集合：`sum(list)`、`flatten(list, depth = 1)`、`reverse(list)`、
  `entries(map|instance)`、`fromEntries(pairs)`。
- 数学：`sign`、`trunc`、`clamp(x, low, high)`、`toFixed(x, digits)`。
- 新增 12 个测试；测试套件现为 241 个测试。标准库有 61 个
  内置函数（包括两个由宿主提供的 I/O 函数）。

## 1.11.0 — 2026-12-28

### 新增（优化器）

- `src/optimizer.js`：在编译末尾运行的一个不动点窥孔（peephole）处理
  （递归地遍历各函数 chunk）：
  - 对 `CONST/CONST/op`、`CONST/unary` 以及 `TRUE|FALSE|NIL`
    操作数做常量折叠——数字、字符串、按位整数、原始值相等/比较、
    `!`、`-`、`~`。会在运行时抛错的表达式（例如 `1 / 0`、
    类型错误）永远不会被折叠；
  - 删除 `push constant-like; pop` 成对指令；
  - 跳转串接（jump threading）以及删除跳到下一条指令的跳转。
  - 每次收缩之后，绝对跳转目标都通过旧→新索引表重新映射；
    折叠会重复进行直到不动点，因此 `1 + 2 * 3` 会坍缩成
    单个常量。
- 5 个优化器测试（折叠结果、除零保留、无用 push/pop 删除、控制流
  完整性、TRY 目标重映射）；测试套件现为 229 个测试。
- 编译稍微变慢（在小基准中约 2–3 ms 对约 1–2 ms），
  换来更少的已执行指令。

### 修复

- 由 fuzzer 发现：`TRY` / `TRY_FINALLY` 也在其 `a` 操作数中存储绝对 catch
  目标，但优化器只重映射跳转指令。代码收缩之后，catch 处理器可能
  跳进被移动过的代码中间，从栈下溢产生 `RangeError: Invalid array length`。
  `hasTarget()` 现在覆盖跳转、`TRY` 和 `TRY_FINALLY`；
  新增回归测试 `optimizer remaps try targets`。
- 第一个折叠模式以错误的顺序匹配 `CONST; NEG`，结果折叠了
  *后一个*常量（`-7 % 3` 变成 `7 % -3`）。一元折叠现在查找
  `constant-like; unary-op`，不动点处理也能处理嵌套折叠。

## 1.10.0 — 2026-12-28

### 新增

- **单继承**：`class B extends A { ... }`。
  - 父类表达式在类定义时求值一次，并存入一个隐藏的 `super`
    upvalue（它是关键字，因此用户名字不会冲突）。
  - 方法查找沿父类链向上走；自有方法遮蔽继承的方法。
  - 没有 `init` 的子类继承构造函数。
  - `super(...)` 以当前 `this` 调用父类构造函数；
    `super.method(args)` 以 `this` 调用父类方法。
  - 新操作码 `GET_METHOD`（共 56 个操作码）在类值上解析原始方法，
    绕过类的 `.name` 属性。
  - `instanceof` 等被有意排除。
- 新增 14 个测试；测试套件现为 224 个测试。

### 修复

- `super(...)` 最初被编译成普通的类调用，这实例化了一个
  *新的*父类对象，而不是初始化当前的 `this`；现在它会
  解析父类的 `init` 方法并以 `this` 调用它。（由
  `super constructor` / `inheritance keeps own fields` 测试覆盖。）
- `super.name()` 过去会取到类名属性而不是方法；
  现在 `super` 的方法查找走 `GET_METHOD`。

## 1.9.0 — 2026-12-28

### 新增（用 Loom 编写的展示程序）

- `examples/markdown.loom`：一个 Markdown → HTML 渲染器，支持 ATX 标题、
  段落、`- ` 列表、围栏代码块、行内 `code`、**加粗**和
  *强调*，并带 HTML 转义。读取 `examples/sample.md`，打印 HTML
  并把完整页面写入 `artifacts/sample.html`。
- `examples/brainfuck.loom`：一个 Brainfuck 解释器，带括号匹配、
  用于 `,` 的输入字符串、纸带边界检查和步数上限。
- `examples/lisp.loom`：一个小型 Lisp 解释器，支持 `quote`/`if`/`define`/
  `lambda`/`begin`，以父链接映射实现的词法环境，以及内置函数
  `+ - * / < = not list car cdr cons null? length print`。运行阶乘、
  斐波那契和列表示例。
- 重新生成基准输出；现在有 13 个示例测试通过。

## 1.8.0 — 2026-12-28

### 新增

- **指令覆盖率**：`new VM({ coverage: true })` 按 chunk 记录
  已执行指令索引的位图（`vm.coverage` 中每个 chunk 一个 `Uint8Array`）。
  覆盖率关闭时，解释器循环中的检查只是单个空值判断。
- `tools/coverage.mjs`：在启用覆盖率的新 VM 中运行每个示例和基准，
  聚合按文件和整体的数字，并写入 `artifacts/coverage.json`。当前结果：
  包含光线追踪时为 **3805/4141 条指令被覆盖（91.9%）**（`--no-slow` 会跳过它）。
- `tools/fuzz.mjs`：一个可设定种子的 fuzzer，包含三轮处理：
  1. 随机的格式良好程序，含语句、表达式、函数、
     循环、条件、try/catch 和模板字符串，按原样执行；
  2. 随机 token 乱序串，编译以检查解析器的健壮性；
  3. 算术表达式与 JavaScript oracle 对照检查。
  内部错误和不匹配项被保存到 `artifacts/fuzz-failures/`；
  统计信息写入 `artifacts/fuzz-report.json`。
  最近一次运行（种子 12345，1500 次迭代）：186 个程序干净运行，1314 个
  抛出 Loom 运行时错误，0 个语法错误，0 个内部错误；750 个算术
  比较吻合；0 个失败被保存。
- 新的 npm 脚本：`npm run coverage`、`npm run fuzz`。

### 修复（fuzzer 自身）

- 程序生成器可能产生这样的模板字符串：其插值表达式里含有双引号
  字符串，生成的源码无法解析。现在模板原子被限制为不含引号的值；
  生成器在语法上是干净的。

## 1.7.0 — 2026-12-28

### 新增

- **模块**：`import "path" as name;` 和 `export let/const/fn/class ...`。
  - 模块被编译成一个函数 chunk：其顶层声明是局部变量，
    因此模块不会污染导入者的全局变量。
  - 模块返回一个导出值的 Map；导出的闭包会让模块局部变量
    保持存活（共享的可变状态）。
  - 模块每个 VM 只执行一次，并按解析后的路径缓存；循环导入
    抛出 `circular import of module '…'`；文件缺失抛出
    `cannot resolve module '…'`。
  - 宿主回调：`resolveModule(specifier, fromPath)` 和
    `compileModule(source, options)`；两者都由 CLI 接好。浏览器
    打包文件没有加载器，会报告 `import is not available in this
    host`。
  - `moduleBase` 会贯穿嵌套函数传递，因此相对导入
    针对包含该 import 语句的模块进行解析。
  - 新操作码 `IMPORT`（共 55 个操作码）。
- 9 个模块测试，带 fixture 文件（`tests/modules.mjs`、`tests/fixtures/`）。
  核心套件仍为 210 个测试。

### 变更

- 新关键字：`import`、`export`。（`as` 是上下文相关的：它仍是合法的
  标识符。）
- `index.js` 导出 `compileModule`；`tools/build.mjs` 在
  `globalThis.Loom` 上暴露它。
- CLI：`run`/`disasm` 把脚本路径作为编译器的 `basePath` 传入；
  REPL 相对于工作目录解析导入。

## 1.6.0 — 2026-12-28

### 新增

- **类与实例**：
  - `class Name { init(...) { ... } method(...) { ... } }`。
  - 通过调用类来创建实例：`Name(args)`。没有 `new` 关键字。
  - `this` 是一个隐藏的第一个参数，像普通局部变量一样编译，因此它可以
    被方法内部创建的闭包捕获。
  - 方法存储在类上，字段存储在实例上。通过实例读取方法
    得到**绑定方法（bound method）**值；分离出去的方法仍保留
    其接收者。
  - 字段遮蔽方法。实例支持 `len`/`keys`/`values`/`has`/`del`、
    `obj[k]` 索引以及 `for ... in`（遍历字段名）。
  - `type(Class)` 是 `"class"`，`type(instance)` 是 `"instance"`。
  - 新操作码 `MAKE_CLASS`（共 54 个操作码）；新值类型 `LoomClass`、
    `LoomInstance`、`BoundMethod`。
- 新增 19 个测试；测试套件现为 210 个测试。

### 变更

- 新关键字：`class`、`this`。
- 编译器：`compileFunction` 接受隐藏的 `thisName` 参数用于方法；
  方法 chunk 在堆栈跟踪中名为 `Class.method`。
- `CALL`/`callValue`/`GET_PROP`/`SET_PROP`/`indexGet`/`indexSet`/`lengthOf`/
  `iterGet` 以及若干内置函数都理解实例。
- 文档：新增第 9 节（类），后续章节编号顺延，语法已更新。

## 1.5.0 — 2026-12-28

### 新增

- 双引号字符串中的**字符串插值**：`"${expr}"`。
  - 表达式可以是任意 Loom 语法，包括调用、映射字面量、
    条件表达式和嵌套模板字符串。
  - 表达式可以跨多行；token 行号会作调整，
    使错误仍指向正确的行。
  - `\$` 产生字面 `$`（因此 `"\${x}"` 就是文本 `${x}`）。
  - 单引号字符串仍是普通字面量，不做插值。
- 词法分析器现在用一个括号深度辅助函数扫描 `${...}`，它会跳过字符串、
  注释和嵌套模板；解析器用一个子解析器解析每个表达式片段。
- 新增 17 个测试；测试套件现为 189 个测试。

### 变更

- 新 token 类型 `TEMPLATE`（字面量片段与表达式片段交替）。
- `Template` AST 节点使用 `ADD` 编译为 `"" + part1 + part2 …`。

## 1.4.0 — 2026-12-28

### 新增

- **`do ... while` 循环**：循环体先运行一次，再检测条件；
  `continue` 跳到条件处，`break` 退出循环。末尾分号遵循
  通常规则（仅在输入末尾时可省略）。
- **`switch` 语句**，支持 `case`、多个堆叠标签、`default`、
  贯穿（fall-through）和 `break`。判别式恰好求值一次；case
  标签是任意表达式，用 `==` 比较；每个 case 体有自己的块
  作用域；switch 内部的 `continue` 目标是外层循环。
- 新增 21 个测试；测试套件现为 172 个测试。

### 变更

- 新关键字：`do`、`switch`、`case`、`default`。
- 编译器的循环上下文栈也表示 switch（`isSwitch`），因此
  `break` 解析到最近的循环或 switch，而 `continue` 跳过 switch。
- 文档：控制流一节用 `do`/`switch` 重写；语法
  扩展了 `doStmt` 和 `switchStmt`。

### 修复

- 循环外 break 的错误信息现在说 "outside of a loop or switch"。

## 1.3.0 — 2026-12-28

### 新增

- `try` 语句的 **`finally`** 子句：`try … catch (e) … finally …`、
  `try … finally …` 和 `try … catch (e) …` 都是合法的（`catch` /
  `finally` 至少要有一个）。
- `finally` 在正常完成时、异常传播时，以及在离开受保护区域的
  `return`、`break` 和 `continue` 时运行。嵌套的
  `finally` 块按最内层优先运行；`finally` 内部的控制流
  覆盖待处理的那个。
- 新操作码：`TRY_FINALLY`（把**原始错误对象**存入一个隐藏
  槽位）和 `RETHROW`（重新抛出它，保留错误种类和堆栈跟踪）。
- 新增 22 个测试；测试套件现为 151 个测试。

### 变更

- `Try` AST 节点现在有可选的 `catchBlock` 和 `finallyBlock`。
- 编译器跟踪 `finallyStack`，并在每条退出路径上内联 `finally` 体
  （`compileFinallyChain`）；`break`/`continue` 弹出处理器并运行
  它们跳出的 finally 块。
- 错误处理文档已更新；`docs/internals.md` 增加了关于
  编译策略的第 7.1 节。

### 修复

- 穿过 `finally` 的运行时错误过去在以捕获方式实现 finally 时
  会被作为普通值重新抛出；专用的
  `TRY_FINALLY`/`RETHROW` 组合让 `LoomRuntimeError` 保持为运行时错误
  （由 `finally rethrow keeps runtime error` 测试覆盖）。

## 1.2.0 — 2026-12-28

### 变更（性能）

- 面向 Loom 闭包的 `CALL` 不再分配参数数组：参数直接从
  操作数栈复制到各自的单元中。（原生调用仍需
  数组。）
- 当前 `Chunk` 缓存在解释器循环内的一个局部变量中，
  而不是每次访问常量时都从栈帧重新读取。
- `GET_GLOBAL` 只做一次 `Map.get` 查找。
- `JUMP_IF_FALSE`、`JUMP_IF_TRUE` 和 `NOT` 中的真假判断被内联。

### 性能（Node v24.22.2，Windows，多次重复运行）

| 基准 | v1.2 之前 | v1.2 之后 |
| --- | --- | --- |
| 递归 `fib(28)` | ~405 ms | ~330 ms |
| 2,000,000 次循环迭代 | ~506 ms | ~440 ms |
| 排序 20,000 个数字 | ~32 ms | ~27 ms |

全部 129 个测试仍然通过。

## 1.1.0 — 2026-12-28

### 新增

- 作用于 32 位有符号整数的**按位运算符** `&`、`|`、`^`、`~`、`<<`、`>>`。
  操作数必须是整数数字；非整数操作数是运行时错误。
  优先级位于比较运算符和加法运算符之间：
  `|` < `^` < `&` < `<<`/`>>` < `+`/`-`。
- **复合赋值** `+=`、`-=`、`*=`、`/=`、`%=`、`&=`、`|=`、`^=`、
  `<<=`、`>>=`。索引目标和属性目标只求值一次
  （`a[f()] += 1` 只调用 `f` 一次）；`const` 目标仍被拒绝。
- **条件表达式** `cond ? then : else`，右结合并且
  短路（只求值被选中的分支）。
- 新操作码：`DUP2`、`BIT_AND`、`BIT_OR`、`BIT_XOR`、`SHL`、`SHR`、`BIT_NOT`
  （共 51 个操作码）。
- 新增 19 个测试；测试套件现为 129 个测试。

### 变更

- 运算符优先级级别现在都是整数（在某个中间草案中它们是
  小数，这会破坏 `a | b & c`）。文档中的优先级
  表已按新的 1–14 级别重写。
- `docs/language.md` 增加了关于按位运算符、`? :` 和
  复合赋值的一节，以及更新后的 EBNF 语法。
- `docs/internals.md` 记录了新操作码。

### 修复

- Pratt 解析器对位于原整数级别之间的运算符的右操作数优先级
  处理（由 `bitwise precedence` 测试捕获：
  `1 | 2 & 4` 必须是 `1`，而不是 `0`）。

## 1.0.0 — 2026-12-28

初始版本。

- 手写词法分析器、递归下降 + Pratt 解析器、字节码编译器、
  带闭包和异常处理的栈式 VM。
- 标准库：集合、字符串、数学、高阶函数、
  宿主 I/O（`readFile`/`writeFile` 由 CLI 提供）。
- CLI（`run`、`repl`、`disasm`、`version`），支持多行输入的 REPL。
- 浏览器 playground（单文件打包）、反汇编器、手写 PNG
  编码器、PNG/PPM 校验器。
- 示例程序：FizzBuzz、斐波那契、闭包、快速排序、康威生命
  游戏、Mandelbrot、词频统计、JSON 解析器、素数 SVG 图表、光线
  追踪器。
- 109 个测试、10 个基准示例测试、6 个 playground 示例。
