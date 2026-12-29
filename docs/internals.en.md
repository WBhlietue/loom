# Loom Implementation Notes

[简体中文](internals.md) | **English**

This document describes Loom's internals: how source code is turned into bytecode step by step, how bytecode is executed on the virtual machine, and how the two most error-prone areas — closures and exceptions — are designed.

## 1. File map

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

The dependency direction is one-way: `values ← builtins ← vm`, `opcodes/lexer ← compiler ← index`. There are no circular imports.

## 2. Compilation pipeline

```
源码 ──lex──▶ Token 流 ──parse──▶ AST ──compileToChunk──▶ Chunk ──VM.interpret──▶ 值
```

### 2.1 Lexing

`lex()` normalizes the source to `\n` line endings and scans character by character: whitespace is skipped, `//` and `/* */` comments are discarded, numbers are matched with a single regular expression (`(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`), strings support 7 escapes, identifiers are read according to `[A-Za-z_][A-Za-z0-9_]*` and looked up in the keyword table, and the operator table is ordered "longest match first" (`==` before `=`).

Each token carries `line` and `col`, which syntax errors use. Numbers are converted directly to a JS `number`.

String interpolation is handled as follows: double-quoted strings are split by the lexer into two kinds of segments — "literal segments" and "expression token streams" — which together form a `TEMPLATE` token. When scanning `${...}`, a helper function that only counts braces while skipping strings and comments finds the matching `}` (strings inside may themselves contain a deeper template, handled by recursive skipping), and the text in between is handed to `lex()` for recursive tokenization; the line numbers of the child tokens are offset by the line on which the expression starts, so runtime errors and syntax errors still point to the right position. Expression segments are parsed by the parser with a new sub-parser, and the compiler compiles the whole template into `"" + 片段1 + 片段2 …`, reusing the stringification rules of `ADD`.

### 2.2 Parser

Statements use straightforward recursive descent; expressions use a Pratt parser. Precedence table:

```
= (1, 右结合) < or (2) < and (3) < 相等 (4) < 比较 (5) < 加减 (6) < 乘除模 (7) < 一元 (8) < 后缀 (9)
```

AST nodes are plain objects, `{ type, line, ... }`, with no class hierarchy. Single-statement loop bodies and conditional bodies are wrapped in a `Block` marked `implicit`, so scope handling has only one path.

A semicolon may be omitted at the end of the input: `expectSemi()` lets it pass at `EOF`. This keeps statement separation deterministic while also making it possible to type an expression such as `"1 + 2"` into the REPL.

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

An instruction is `{ op, a, b, line }`. The meaning of the operands is determined by the opcode; jump targets use **instruction indices** (absolute addresses), not relative offsets, so patching writes `code[j].a = code.length` directly, with no mental arithmetic on byte offsets.

The constant pool deduplicates only numbers and strings (`indexOf` + strict equality); function prototypes are always new objects.

### 2.4 Function prototypes (closure creation)

Every function literal generates a `Chunk` at compile time, placed in the enclosing chunk's constant pool. At runtime `CLOSURE a=k` takes the prototype from the constant pool, then collects cell objects from the current frame according to the prototype's `upvalues` descriptors to construct a `Closure`. A named function expression (`fn fact(n) { ... }`) first binds the name into the current scope and creates a cell (in a local scope `NIL; DECLARE_LOCAL`, at top level `DUP; DEFINE_GLOBAL`), then `CLOSURE` and use `SET_LOCAL` to write the function value back into the cell; this way, when the function body is compiled, `fact` is already resolved as a local/upvalue, so recursion can find itself. The name of an anonymous expression is `"<anonymous>"`.

### 2.5 Peephole optimization

`optimizeChunk()` runs after compilation finishes (and recursively processes function chunks in the constant pool), performing four independent kinds of rewrites:

1. **Constant folding**: recognizes `常量; 常量; 二元运算` and `常量; 一元运算`, and only folds cases that cannot throw at runtime — numeric arithmetic (division/modulo by zero is not folded), string concatenation, bitwise operations (integers only), equality and comparison of primitive values, `!`, `-`, `~`. For example `1 + 2 * 3` ends up as a single `CONST 7`. Side-effect-free pairs such as `CONST x; POP` are deleted outright.
2. **Increment fusion**: `GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP` (the statement forms of `x = x + k`, `x += k`, `x = x - k`) is fused into a single `ADD/SUB_LOCAL_IMM` or `ADD/SUB_GLOBAL_IMM`, with `k` in operand `b`. If `k` is a number but `x` is a string, `ADD` still concatenates as general addition; `SUB` still reports a type error per the original semantics. Fusion is skipped when an intermediate instruction is a jump target, and forms that need to keep the value, such as `return x = x + 1`, are not fused either (the pattern requires a trailing `POP`).
3. **Jump threading**: if a jump target is an unconditional `JUMP`, redirect it straight to the final target.
4. **Delete a `JUMP` whose target is the next instruction**.

Folding and deletion shorten the code, and jump targets are absolute instruction indices, so every pass first builds an "old index → new index" mapping and then rewrites all jump operands — **the `a` operand of `TRY` and `TRY_FINALLY` (the catch target) also counts as a jump target**, otherwise catch would jump into misaligned code (this was found by the fuzzer and fixed). Folding and deletion repeat until a fixed point (at most 16 rounds), after which jump cleanup runs (at most 8 rounds). Optimization is semantics-preserving: expressions that can throw (such as `1 / 0`) are left as they are, and `CONST; POP` is only deleted when the push is proven side-effect-free. The cost is a slightly longer compile time (the compile column in the benchmarks goes from ~1–2 ms to ~2–3 ms).

**Jump-target protection**: folding and deletion must not swallow instructions in the middle of a pattern that are jump targets. The short-circuit code generated for `??` can produce a layout that "jumps into the middle of a constant expression" — in `(0 ?? 5) == 0` the jump lands on the `CONST 0` of `== 0`; if the optimizer folded `CONST 5; CONST 0; EQ` into a single constant, the jump would land in the wrong place and corrupt the stack. Now constant folding (binary/unary), `CONST; POP` deletion, and increment fusion all require that the instructions consumed by the pattern (other than the starting one) are not jump targets; this bug was caught after the `(0 ?? 5) == 0` assertion was added to Loom's self-test suite, and the regression test is "constant folding respects jump targets" in `tests/run.mjs`.

## 3. Runtime values

| Loom | JavaScript |
| --- | --- |
| number | `number` |
| string | `string` |
| bool | `boolean` |
| nil | `null` |
| list | `Array` |
| map | `Map` |
| function | `Closure` or `NativeFn` |
| class | `LoomClass` (`name`, method `Map`, `init` constructor) |
| instance | `LoomInstance` (`cls`, field `Map`) |

`Closure` holds `{ chunk, upvalues }`; `NativeFn` holds `{ name, arity, fn }`, where `arity = -1` means the implementation checks the argument count itself. The bound method `BoundMethod` holds `{ closure, self }` and is the value returned by `GET_PROP` when it finds no field on an instance but does find a class method. Value type checks are centralized in `values.js` and shared by the VM and the standard library.

Classes and instances work like this: methods are compiled as closures with a hidden first parameter `this`; a class declaration puts the method closures into a `Map`, then constructs the `LoomClass` with `MAKE_CLASS`. When a class value is called, `instantiate()` creates a new `LoomInstance`; if an `init` exists it is called with `[实例, ...参数]` (its return value is ignored), otherwise the instance is returned directly. Instance fields live in the instance's own `Map`; `GET_PROP` checks fields first, then walks the `superclass` chain for a method and wraps it as a `BoundMethod` bound to that instance; when `CALL` meets a `BoundMethod` it inserts `self` before the arguments. `keys`/`values`/`len`/`has`/`del`/index access/`for..in` all treat an instance as a "field map".

Inheritance: when compiling `class B extends A`, the value of the superclass expression is stored in a hidden local variable `super` (a keyword, so users cannot collide with it), and method closures capture it as an upvalue; `MAKE_CLASS` takes the superclass value from the stack and attaches it to `LoomClass.superclass`. `findMethod()` walks the superclass chain; `LoomClass` computes its own constructor at construction time (inheriting the parent's if there is no `init`). `super(...)` and `super.m(...)` get special handling at compile time: first fetch the hidden `super` value, use the `GET_METHOD` instruction to look up a method by name on the class value (bypassing generic property logic such as `.name`), then call it with `this` as the first argument; if the superclass has no `init`, `GET_METHOD` returns a no-op. The class's `.name` property is still provided by `GET_PROP`, while ordinary class method access returns an unbound closure.

Static methods: a class declaration pushes two `Map`s — the instance method table and the static method table — in order onto the stack (superclass value, instance table, static table), and `MAKE_CLASS` pops them in order and stores the static one in `LoomClass.staticMethods`. Static methods are ordinary closures without the hidden `this` parameter; `GET_PROP` on a class value checks static methods first (`findStatic` walks the superclass chain), then instance methods (for `super`), and only then reports an error. `GET_PROP` on an instance only checks fields and instance methods, so accessing a static method on an instance fails. Class expressions and class declarations share `compileClassValue()`: it compiles the superclass, the method tables, and `MAKE_CLASS`, leaving the class value on top of the stack; a class declaration then stores it in a global or local, while a class expression uses it directly as the expression's value. An anonymous class's name is `"anonymous"`, and a named class expression's name is used only for `LoomClass.name`; it is not bound in scope.

Instances also carry a `methodCache` (`Map<名字, BoundMethod>`): the first time `obj.m` is read, the method closure is found along the superclass chain and a bound method is created, and after that the same object is reused. Therefore `a.m == a.m` is true, and repeated method calls no longer allocate a bound object on every round. Writing a field with the same name through `setProp`/`INDEX_SET` deletes the corresponding cache entry, so the rule that fields take priority over methods is unchanged (once a field exists it shadows the method, and after the field is `del`eted the method becomes visible again). The benefit of the bound-method cache is fairly visible in method-heavy single-object loops; `benchmarks/methods.loom`'s best-of-5 goes from ~291 ms to ~284 ms (noise on the same machine is about ±10%, so this number is only a reference).

Accessors: a class also stores four maps, `getters`/`setters` (instance) and `staticGetters`/`staticSetters` (static) (likewise searched along the superclass chain). At construction time a class also computes four boolean flags, `hasGetters` / `hasStaticGetters` / `hasSetters` / `hasStaticSetters` (true when the class or its superclass chain has the matching accessor), so a class whose whole chain has no accessors skips the `findGetter()` chain walk on every property read and the `findAccessors()` cache lookup on every write, and a field write only deletes from the method cache when that cache is non-empty; reading a field is also a single `fields.get(name)` (Loom values are never JS `undefined`, so one lookup is enough). Measured: `methods.loom` (best of 9) went from about 331 ms to about 305 ms (-8%), while `props.loom` stayed about the same. When `GET_PROP` meets an instance it checks for a getter first and does `callValue(getter, [实例])` (the result is not cached; it is recomputed on every read); only if there is no getter does it look at fields and methods. `SET_PROP` checks for a setter first and does `callValue(setter, [实例, 值])`; if there is only a getter and no setter it reports an error, otherwise it writes the field. `GET_PROP` on a class value checks static fields (`staticFields`, along the superclass chain) first, then `staticGetters` (`callValue(getter, [])`), then static methods, and finally instance methods (for `super`); `SET_PROP` on a class tries static setters, then an existing static field (including an inherited one; assignment creates the subclass's own field), and reports an error if neither exists. `MAKE_CLASS` now pops from the stack in order: the static field initializer table, the static setter table, the static getter table, the static method table, the field initializer table, the setter table, the getter table, the instance method table, and the superclass; closures in the static field initializer table are evaluated immediately (in source order) inside `MAKE_CLASS` and placed in `LoomClass.staticFields`. The field initializer table compiles `名字 = 表达式` into a zero-parameter closure with a `this` parameter (body `return 表达式`), and `instantiate()` runs them along the superclass chain from root to leaf after creating the instance (`callValue(init, [实例])`), then calls `init`. `in` on an instance checks fields and accessors; on a class it checks the name, static fields, static accessors, and static methods; but `keys`/`len` still only count fields.

Module implementation: a module is not "another main chunk" but an ordinary function chunk — `compileModuleToChunk` sets the root `FuncCompiler`'s `scopeDepth` to 1, so top-level declarations in the module are all local variables of this function, naturally isolated from the importer; `export` declarations record names and slot numbers at compile time, and at the end of the module `MAKE_MAP` builds those values into a map that is returned. The VM's `IMPORT` instruction calls `loadModule(specifier, fromPath)`: it resolves `{ id, source }` through the host-provided `resolveModule`, gets a chunk through the host-provided `compileModule`, then executes it with `callValue(closure, [])` and caches the result. `moduleCache` records a `loading` state to detect circular imports, and the cache entry is removed on failure. The compiler's `moduleBase` is passed down through function nesting to pass the current module's path to the `IMPORT` instruction, so relative imports are always relative to the file that declares them. Without a host loader (the browser playground), `IMPORT` gives a clear error.

Named imports `import { a, b } from "路径";` compile to `IMPORT` and then use a hidden local variable to hold the export map, from which each binding is fetched with `GET_LOCAL; CONST "a"; INDEX_GET;` and declared (at module top level it becomes a local variable, at main script top level a global variable); `export { a, b };` emits no instructions; at compile time the existing top-level local slots are added to `c.exports`, and the export map is built once at the end of the module. A missing named export fetches `nil`; exporting a nonexistent name or exporting the same name twice is a compile-time error. Aliases (`import { a as b }`, `export { a as b }`, `export { a as b } from`) are recorded during parsing as `{ name, local }` / `{ name, exported }` objects: imports use `name` to fetch the key and `local` to declare the binding; exports use `name` to find the local slot and `exported` as the key in the export map.

Re-exports: `export { a } from "路径";` works like a named import — `IMPORT` then fetch each value — but the fetched values go into hidden local slots and are added to `c.exports` (written into the map when exporting); `export * from "路径";` stores the imported module map in a hidden local slot and records it in `c.reexportSlots`, and at the end of the module, after `MAKE_MAP`, emits `GET_LOCAL; MAP_MERGE` for each slot. `MAP_MERGE` only adds keys that the target map does not already have, so explicit exports take priority over `export *`, and among multiple `export *` the first one wins.

Default exports: `export default expr;` evaluates the expression, stores it in the hidden local `$defaultN`, and adds it to `c.exports` under the name `"default"`, so it is just an ordinary key in the export map; `import name from "路径";` compiles to `IMPORT` then `GET_LOCAL; CONST "default"; INDEX_GET;` and declares the binding. `export default fn f() {}` / `export default class C {}` first compile the declaration as an ordinary declaration (the name is bound in the module's local scope as usual, so a recursive function can refer to itself), then add that local slot to `c.exports` as `"default"`. The alias form `export { x as default }` goes through the ordinary list-export path (the export key is `"default"`); `import { default as x }` goes through the named-import path (import key `"default"`, binding name `x`; `import { default }` without an alias is a parse-time error). Each module allows only one default export (a compile-time check for whether `default` is already in `c.exports`).

`Closure` holds `{ chunk, upvalues }`; `NativeFn` holds `{ name, arity, fn }`, where `arity = -1` means the implementation checks the argument count itself. Value type checks are centralized in `values.js` and shared by the VM and the standard library.

`show()` is the stringification function used by `print`/`str`/string concatenation: strings are output as-is, strings inside lists and maps are quoted with `JSON.stringify`, and functions display as `<fn name>`. `repr()` is used for nested elements.

## 4. Instruction set

| Instruction | Operands | Semantics |
| --- | --- | --- |
| `CONST a` | Constant index | Push the constant |
| `NIL` `TRUE` `FALSE` | | Push the corresponding value |
| `POP` / `DUP` / `DUP2` | | Pop / duplicate the top of the stack / duplicate the top two values (used for compound assignment to an index) |
| `DECLARE_LOCAL a` | Slot number | Pop a value and create a new cell `{value}` in the slot |
| `GET_LOCAL a` / `SET_LOCAL a` | Slot number | Read / write the cell (a write does not pop the stack) |
| `GET_UPVALUE a` / `SET_UPVALUE a` | Upvalue index | Read / write through the cell held by the closure |
| `GET_GLOBAL a` / `DEFINE_GLOBAL a b` / `SET_GLOBAL a` | Name constant index; `b` = whether it is const | Read/write the global table. A name maps to a `{value, const}` cell; after the first lookup the `GET`/`SET` instructions cache that cell (tagged with the VM instance to avoid reuse across VMs), and `DEFINE` updates an existing cell's value and const flag in place, so redefinition does not invalidate the cache |
| `CLOSURE a` | Function prototype constant index | Collect upvalue cells and push a new closure |
| `CALL a` | Argument count | Pop the callee and arguments, call, and push the return value |
| `CALL_TAIL a` | Argument count | Tail call: for a closure, reuse the current frame directly; other callable values are called and then handled as `RETURN` |
| `ARG_COUNT` | | Push the number of arguments actually received by the current frame (used by the default-parameter prologue) |
| `CALL_SPREAD a` | Fixed argument count | Pop the argument list, spread it into arguments, and call (`...expr` calls) |
| `LIST_APPEND` | | Append the top-of-stack value to the list below it (building argument lists) |
| `LIST_SPREAD` | | Append the elements of the top-of-stack list/string to the list below it |
| `LIST_REST` | Start index | Pop a list/string and push the slice starting at that index (destructuring pattern `...rest`) |
| `MAP_REST` | Constant index of the excluded-keys array | Pop a map and push a new map without those keys (map pattern `...rest`) |
| `RUN_DEFERS` | | Pop the `defer` list and call its closures in LIFO order (run when a function exits) |
| `ITER_PREP` | | Pop a value; if it is an instance whose class has an `iter` method, push the result of `callValue(iter, [实例])`, otherwise push it back unchanged (custom iterables) |
| `ITER_KEYS` | | Pop a value; a map/instance is replaced by a snapshot array of keys (other values are pushed back unchanged), making single-variable `for..in` O(n) for maps |
| `ITER_ENTRIES` | | Pop a value; a map/instance is replaced by `IterPairs` (a snapshot of `[键, 值]` pairs, for `for (k, v in ...)`); other values are pushed back unchanged |
| `MAP_MERGE` | | Merge the top-of-stack map into the map below it (without overwriting existing keys; used by `export *`) |
| `MAP_SPREAD` | | Merge the top-of-stack map into the map below it (overwriting existing keys; used by map literals `{...base, a: 1}`, later entries win) |
| `IN` | | Pop `needle` and `haystack` and push the membership test result (map keys / instance fields / structural equality for lists / substring for strings) |
| `RETURN` | | Pop the return value and destroy the current frame |
| `JUMP a` / `JUMP_IF_FALSE a` / `JUMP_IF_TRUE a` | Target index | Unconditional jump / pop and jump conditionally |
| `MAKE_LIST a` / `MAKE_MAP a` | Number of elements / number of key-value pairs | Build a list / map from values on the stack |
| `MAKE_CLASS a` | Class name constant index | Pop the static method table, instance method table (Map), and superclass value, and construct a class value; `init` becomes the constructor (inherited from the superclass by default) |
| `GET_METHOD a b` | Method name constant index, static flag | Pop a class value; `b=0` looks up an instance method along the inheritance chain (an empty constructor if `init` is missing), `b=1` (static context) looks up a static method; used for `super` calls |
| `INDEX_GET` / `INDEX_SET` | | Read/write for lists (including negative indices), strings, and maps |
| `INDEX_CONST` | `a` constant index | Fused form of `CONST k; INDEX_GET`: the index comes straight from the constant pool, and `a` points to the constant slot of `k` |
| `SUPER_PROP` | `a` name constant, `b` static flag | `super.name` read: in an instance context pop `this` and the superclass, then look for a getter first (called with `this`) and then a method (returning a bound method); in a static context pop only the superclass and check static getter/static field/static method in order |
| `SUPER_SET` | `a` name constant | `super.name = v`: the stack holds the superclass, `this`, and the value, in that order; it looks for a setter along the superclass chain (called with `this`), otherwise writes the instance field directly and clears the method cache; if there is only a getter it reports an error |
| `POW` | — | Exponentiation: pop two numbers and push `Math.pow(a, b)`; non-numbers report `cannot raise X to the power of Y`. Constant expressions are folded by the optimizer |
| `INDEX_GET_SOFT` | | Same as `INDEX_GET`, but a missing list/string element or a non-integer index returns `nil` (used by destructuring patterns) |
| `ADD_LOCAL_IMM a b` / `SUB_LOCAL_IMM a b` | Local slot number, immediate | Fused `x = x + b` / `x = x - b` instruction (statement form only); `ADD` falls back to general addition for non-numbers |
| `ADD_GLOBAL_IMM a b` / `SUB_GLOBAL_IMM a b` | Name constant index, immediate | As above, for global variables; includes cell caching and a `const` check |
| `GET_PROP a` / `SET_PROP a` | Property name constant index | Dot access; maps use dot access, lists/strings have `length`, functions have `name`/`arity` |
| `ADD` `SUB` `MUL` `DIV` `MOD` `NEG` | | Arithmetic; `ADD` also handles string and list concatenation, and `MUL` handles string repetition. `ADD` has inline fast paths for "number+number" and "string+string", and other combinations fall back to `add()` (including type conversion and errors) |
| `BIT_AND` `BIT_OR` `BIT_XOR` `SHL` `SHR` `USHR` `BIT_NOT` | | 32-bit integer bitwise operations (operands must be integers); `USHR` is unsigned right shift (`a >>> b`) |
| `NOT` | | Logical negation (see the language documentation for the truthiness rules) |
| `EQ` `NEQ` `LT` `LE` `GT` `GE` | | Deep equality and ordering comparisons |
| `LEN` | | Pop a value and push its length |
| `ITER_GET` | | `for..in`-only: lists/strings yield an element, maps yield the i-th key |
| `ITER_PAIR` | | Two-variable `for..in`: push the key/index and the value/element (the value is on top of the stack) |
| `THROW` | | Pop a value and throw it |
| `TRY a b` | Catch target index, catch variable slot number | Push an exception handler and record the current stack height |
| `TRY_FINALLY a b` | finally entry index, error object slot number | Push a finally handler; the error object is stored in the slot as-is |
| `RETHROW a` | Slot number | Re-throw the original error object stored in that slot |
| `POP_HANDLER` | | Pop the most recent handler |
| `IMPORT a b` | Module path constant index, current module path constant index | Run (or fetch from cache) a module and push its export map |

Disassembly example (`fn add(a, b) { return a + b; } let x = add(2, 3); print(x);`):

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

The last two lines are the implicit `return nil` appended at the end of the function.

## 5. Stack, frames, and local variables

The VM has a single operand stack `stack` and an explicit array of call frames `frames`. On `CALL`:

1. take `argc` arguments and the callee off the stack;
2. allocate `locals = new Array(maxLocals)` for the closure and place a `{value: arg}` cell in each parameter slot;
3. record `stackBase = stack.length`, push the new frame onto `frames`, and let the main loop switch to the new frame.

On `RETURN`, pop the return value, pop the frame, truncate the stack to `stackBase`, and push the return value back onto the caller's stack.

**Local variables are cell objects on the heap.** This is the most important simplification in the whole implementation:

- The compiler addresses local variables by "slot number"; when a scope ends, only the compile-time local list is popped, and slot numbers can be reused. Old cell objects in the runtime array may still be referenced by closures, but they are not overwritten by mistake, because a new declaration creates a **new** cell and reassigns `locals[slot]`.
- Closures capture only cell references, so the open/closed upvalue linked-list machinery from Crafting Interpreters is not needed.
- `for ... in` executes `DECLARE_LOCAL` on every iteration, so each round gets a new cell; closures created in the loop do not interfere with one another.
- `switch` is also compiled to ordinary jumps: the discriminant is evaluated once into a hidden local variable, preceded by a block of dispatch code that "compares and jumps to the matching case entry", followed by the case bodies in source order to preserve fallthrough semantics; `break` targets the end of the switch. `do ... while` is a "body then condition" loop.
- Optional chaining and `??` have no dedicated instructions; both are short-circuit control flow: `a?.b` compiles to `求值 a; DUP; CONST nil; EQ; JUMP_IF_FALSE get; POP; NIL; JUMP end; get: GET_PROP b; end:`; an optional call `a?.m(args)` puts the whole call (including argument evaluation) into the `get` branch, so when the base value is `nil` the arguments are not evaluated at all; `??` uses the same `DUP; CONST nil; EQ` test. `x ??= expr` is compiled separately by `compileNullishAssign`: for a variable target it is directly `读 x; DUP; EQ nil; JUMP_IF_FALSE end; POP; 求值 expr; 存储`; for a property/index target, the object and index are first saved in hidden locals (a property target saves only the object), guaranteeing they are evaluated only once, and the right-hand side is likewise evaluated only once and only when needed.
- Loops: `while`/`do`/C-style `for` are all compiled directly into conditional jumps plus a `JUMP` back edge; `break` and `continue` record jump positions to be patched at compile time. The `init` of a C-style `for` is compiled in its own scope (variables declared with `let` belong to the loop scope), and `continue` jumps to the start of `update` (or, without an `update`, directly to the back-edge `JUMP`). The loop variable of a C-style `for` is a single cell shared between iterations, whereas `for ... in` re-`DECLARE_LOCAL`s each round, so every iteration has a new cell. A labeled loop attaches `pendingLabel` to the loop context through `makeLoopContext()`; `break label`/`continue label` find the target context by label in the `c.loops` stack, and failure to find it is a compile error; all other handling (the `finally` chain, handler popping, jump backpatching) is exactly the same as the unlabeled form. A pattern loop variable (`for ([a, b] in xs)`) first puts the result of `ITER_GET` into a hidden cell and then expands it with the same `emitPatternChildren` used by destructuring declarations; each round's `DECLARE_LOCAL` creates new binding cells.
- Literal spread: a list literal containing `...` starts with `MAKE_LIST 0`, appends ordinary elements with `LIST_APPEND`, and appends spread elements with `LIST_SPREAD`; a map literal containing `...` starts with `MAKE_MAP 0`, writes ordinary key-value pairs with `DUP; 键; 值; INDEX_SET; POP` (later writes overwrite earlier ones), and merges spread entries from the upper map into the lower one with `MAP_SPREAD` (again, later writes overwrite earlier ones). Literals without spreads still take the `MAKE_LIST n` / `MAKE_MAP n` fast path, with unchanged bytecode. A computed key (`{[k]: v}`) is just the key position replaced by an ordinary expression: the key-value pairs of `MAKE_MAP n` are already evaluated in order on the stack, so no new instruction is needed; only destructuring assignment targets reject non-literal keys.
- Increment/decrement: a variable target compiles to `读; DUP; CONST 1; ADD/SUB; 存储; POP` (postfix) or `读; CONST 1; ADD/SUB; 存储` (prefix); for an index/property target, the object and index are first saved in hidden locals, then the old value is stored in another hidden local, and finally the new value is written back — the prefix form leaves the new value, the postfix form pops the new value and then `GET_LOCAL`s the old value. The index/property is evaluated only once.
- Short-circuit assignment: `compileAssignIf(c, node, mode)` handles `??=`/`||=`/`&&=` uniformly: read the target once, then `DUP`; generate a test for "should we assign" according to the mode (`??=`: `CONST nil; EQ`; `||=`: `NOT`; `&&=`: none, use the value itself); `JUMP_IF_FALSE` skips the assignment and keeps the original value, otherwise pop the original value, evaluate the right-hand side, and write it back. For an index/property target the object (and index) are first stored in hidden locals, so they are evaluated only once.
- Multiple declarators: `parseLet` parses `let a = 1, b = 2;` into a `DeclList` (each element is a `Let` node), and `compileStmt` calls `compileLet` for each in the current scope, so top-level ones are still global and those in a `for` initializer still fall in the loop scope; `compileExport` exports the names of a `DeclList` one by one. A declarator without `=` gets a `NilLit` initial value (`const` and destructuring patterns are rejected by `parseLet`).
- Multi-value case labels: `parseSwitch` pushes the comma-separated list after a `case` into the same case's `tests` array (equivalent to `case 1: case 2:`); `compileSwitch` already emits a "discriminant == label" comparison plus `JUMP_IF_TRUE` for each `tests` entry in order, so no new compile-time or runtime support is needed; after a successful match the original fallthrough logic still applies.
- Benchmark runner: `benchmarks/run.mjs` supports `--repeat N`: each benchmark runs N times in a fresh VM, recording the minimum (best) runtime and its corresponding output, and `repeat` is written to `results.json`; the default N=1 preserves the original behavior. `--compare FILE` first reads an old `results.json` and then appends `±N% vs baseline (X ms)` to each row; if the baseline cannot be read it reports an error and keeps running (exit code 1).
- for-in with declarations: `parseFor` uses `isDeclaredForIn()` to scan ahead (skipping tokens inside `[...]`/`{...}`/`(...)`, and treating a top-level `=` or `;` as C-style) to distinguish `for (let x in ...)` from `for (let x = 0; ...)`; the former produces a `ForIn` node with `isConst`, and `compileForIn` declares the loop variables with `declareLocal(..., isConst)` and `emitPatternChildren(..., isConst)`; the rest of the flow is unchanged.
- Custom iterables: `compileForIn` emits an `ITER_PREP` after evaluating the iterated expression and before storing it in the hidden `$iter` cell. `ITER_PREP` checks whether the value is an instance whose class (along the inheritance chain) has an `iter` method, calls it once and pushes the result if so; the subsequent `LEN`/`ITER_GET`/`ITER_PAIR` are completely unchanged, so lists, strings, maps, instances (fields), and custom `iter()` all share the same loop code.
- Map/instance iteration snapshots: after `ITER_PREP`, `compileForIn` emits `ITER_KEYS` (single variable/pattern) or `ITER_ENTRIES` (two variables) according to the loop form. The former turns a Map/instance into a key array, the latter into `IterPairs` (`entries` is an array of `[键, 值]` pairs, understood by `LEN` and `ITER_PAIR`). Previously every step had to call `iterGet()` and count keys from the beginning (O(n²)); now a snapshot is taken only once at loop start (O(n)); a side effect of this is that adding or removing map keys inside the loop body does not affect the current iteration.
- Static context and `super`: `compileFunction` marks the compiler with `staticContext` (true for static methods/accessors/static field initializers; false for instance methods that bind `this`; nested closures inherit the outer mark). In a static context `super.method(args)` passes no `this`, and `GET_METHOD` carries the static flag to look up `findStatic()`; `super(...)` in a static method is a compile-time error.
- Destructured catch: `parseTry` uses `parsePattern()` to parse the binding of `catch (...)`; both `compileTryCatch` and `compileTryFinally` first receive the error value stored by the `TRY` handler into a hidden (or same-named) local, then at the start of the `catch` block use `emitPatternChildren()` to bind the pattern, so nesting/defaults/rest behave exactly as in ordinary destructuring.
- Namespace imports: `import * as ns from "mod"` and `import "mod" as ns` both compile to `MAKE_MAP 0; IMPORT; MAP_SPREAD`, i.e. the module's export map is **copied** into a new map and then bound (`IMPORT` pushes the cached export map; `MAP_SPREAD` merges its entries into the new map). `parseImport` handles the `*` form; `parsePropertyName` allows keywords after `.`/`?.`, so `ns.default` can be read.
- Default + named import: `import d, { a, b as c } from "mod"` parses to `ImportDefaultNamed` (the name list is parsed by `parseImportNames`, which `ImportNamed` shares); compilation does `IMPORT` only once, stores it in a hidden local, then fetches `"default"` and each named export separately and binds them with `bindImportName`.
- `toJson` instance support: when `convert()` encounters a `LoomInstance` it adds it to `seen` (cycle detection); if the class (along the inheritance chain) has a `toJson` method it calls it and converts the return value, otherwise it converts `fields` into an object item by item; `seen` is removed after conversion.
- Host file hooks: the VM options `readFile` / `writeFile` / `appendFile` / `fileExists` / `listDir` / `makeDir` back `readFile`, `writeFile`, `appendFile`, `exists`, `listDir`, and `makeDir` respectively; a host without the corresponding hook (such as the playground or a unit-test VM) either does not install those builtins or gets `... is not available in this host` when calling them. The CLI, example tests, and coverage tool all provide the full set of hooks (paths relative to the current working directory or repository root), where `listDir` returns a sorted array of names.
- Numeric literals: the number branch in `lexer.js` first checks for a `0x`/`0b`/`0o` prefix and scans the corresponding digits character by character (allowing `_`, but only between digits), then checks whether the immediately following character is still a letter/digit/underscore (otherwise it reports `invalid digit`); decimal numbers take the whole token with a loose regular expression, then validate underscore positions with a strict one, and finally strip `_` and hand the result to `Number()`.
- Labeled blocks: when the child statement of a `Labeled` node is a `Block`, it goes through `compileLabeledBlock`, which pushes a `{ isBlock: true }` context onto `c.loops` (reusing the `breaks` patch table; the label is taken from `c.pendingLabel` by `makeLoopContext`); an unlabeled `break` skips `isBlock` entries, and `continue` does not accept block labels either, so blocks do not change existing loop semantics.
- `at`/`first`/`last`: read an array or string index directly; `at` converts a negative index to `len + i` and returns `nil` for out-of-range indices (without throwing); the index must be an integer. The total number of builtin functions is therefore 101.
- Single-hash map reads: `GET_PROP` on maps (and `indexGet` on map/instance fields) performs only one `Map.get`, using `undefined` to mean "missing" and then converting it to `nil` (JS `undefined` never appears as a Loom value), saving the previous two hash lookups of `has` + `get`.
- Constant index fusion: the optimizer replaces `CONST k; INDEX_GET` (`k` is a number or string, and `INDEX_GET` is not a jump target) with a single `INDEX_CONST`, with `a` reusing the constant pool index. `INDEX_CONST` takes the list/string fast path for non-negative integer indices, a single `get` for maps, and falls back to `indexGet` otherwise (so negative-index and out-of-range error behavior is unchanged).
- `random`/`seedRandom`: the VM has a `randomState` (initially `null` at construction). While it is `null`, `random()` calls `Math.random()` directly; `seedRandom(n)` sets it to a reduced Park–Miller state, after which each `random()` advances the state once and returns `state / 2147483647`.
- `unique` deduplication: primitive values (`nil`/numbers/strings/booleans) use a `Set` (O(1)); other values are kept in an array and compared linearly with `equals()`, so lists/maps deduplicate by deep equality (consistent with `==`), and instances and functions compare by reference (`P() == P()` is `false`, so both instances are kept).
- Math builtins wrap `Math.*` directly (`log`/`exp`/`log2`/`log10`/`asin`/`acos`/`atan`); `hypot` is variadic: sum the squares of each item and then take the square root; at least one argument is required.
- Script arguments: the VM option `argv` (an array of strings) backs `argv()`, which returns a `.slice()` copy each time; the CLI passes the arguments after `loom run file.loom` verbatim (likewise for the implicit file form `loom file.loom a b`); `loom test`'s file runner passes an empty array, and other hosts default to `[]`.
- `loom check <files...>`: for each file it only runs `compileSource` (with `basePath`, so relative import path resolution matches running), printing `ok   <file>` on success; syntax errors go to `formatError`; a file read failure reports `loom: no such file '<file>'` (`run`/`disasm` now also give the same clean error instead of throwing a Node stack).
- `case ... when 守卫`: `parseSwitch` checks for `when` after the label list and parses the guard expression into `cases[i].guard` (a guarded `case` is not merged with a preceding empty-body `case`); for each label `compileSwitch` emits `GET_LOCAL 判别式; 标签; EQ; JUMP_IF_FALSE 跳过守卫; 守卫; JUMP_IF_FALSE 下一个标签; JUMP 进入分支`, with both failing jumps pointing at the start of the next label, so the guard is evaluated only after equality.
- Accessor lookup cache: accessors are fixed once the class is created; `findAccessors(cls, name)` caches `{ setter, getter }` in `cls.accessorCache`; the instance branch of `setProp` therefore performs only one cache lookup instead of the two superclass-chain walks `findSetter` + `findGetter`.
- `format`'s format specification: the regex `^(0?)([<>^]?)(\d*)(?:\.(\d+))?([xXbofeg])?$` parses it into "0 padding / alignment / width / precision / type" (`e` uses `toExponential`, `g` uses `toPrecision` and then `trimPrecision()` to drop trailing fraction zeros; both default to 6 digits); if width, precision, and type are all empty the spec is invalid; `f` or a precision calls `toFixed` on numbers (default 6 digits, a non-number reports `precision requires a number`, and more than 100 digits is an error); `x`/`X`/`b`/`o` require integers and use `toString(radix)` (`X` is then uppercased); finally it pads to the width.
- `count`/`starts`/`ends` string and list forms: `count` uses `indexOf` in a loop to count non-overlapping substrings when the first argument is a string; `starts`/`ends` treat the second argument as a prefix/suffix list when the first is a list, comparing items with `equals` (so nested lists match by deep equality).
- `super.name` reads: the compiler emits `SUPER_PROP` when a `Prop`'s `object` is the identifier `super` (in an instance context it pushes the superclass first and then `this`; in a static context it pushes only the superclass); the VM uses `b` to distinguish the two contexts and checks getter/method (or static getter/field/method) in order, reporting `class X has no property 'name'` / `... no static property 'name'` if none is found.
- `super.name = v` writes: the `Prop` branch of `compileAssign` emits `SUPER_SET` when in an instance context and the target is `super` (pushing the superclass, `this`, and the value); for compound assignment it first reads the old value with `SUPER_PROP`, computes the new value into a temporary slot, then pushes the superclass, `this`, and the new value to write. A static context still goes through the ordinary `SET_PROP` (the superclass's static field).
- `super.name++` / `super.name ??= v`: the `Prop` branch of `Update` and `compileAssignIf` likewise recognizes `super` in an instance context — first read the old value with `SUPER_PROP` (for `++` the old value is also saved to a temporary slot so the postfix form can return it), then write back with `SUPER_SET`; short-circuit assignment evaluates the right-hand side and writes only when the test passes.
- Side-effect imports: `import "路径";` parses to `ImportSideEffect` and compiles to `IMPORT <路径>; POP` (discarding the export map); modules are still cached by path, so a repeated import is evaluated only once. `import "路径" as 名字;` still goes through `Import` (a namespace copy).
- REPL: `makeReplVm()` creates a new VM with host callbacks each time; `.reset` swaps in a new VM (all global variables disappear), and `.clear` only empties the multiline buffer. After readline closes, buffered `line` events may still arrive, so the `line` handler returns immediately at the top using the `closed` flag, avoiding `prompt()` on a closed interface (which would throw `ERR_USE_AFTER_CLOSE`).
- Multiline strings: when the lexer sees `"""` it takes the same branch as double-quoted strings but allows `\n` (after a newline `line++`, `col = 1`), and ends when three consecutive `"` are encountered; `${}` interpolation, escapes, and `TEMPLATE` token generation are the same as for ordinary double-quoted strings.
- `loom time <file> [args...]`: the same load/compile/execute path as `run`, additionally timing with `performance.now()` and printing `loom time: N ms` to **stderr** (stdout stays clean for pipelines); a missing file reports `loom: no such file` just like `run`. There was an attempt to fuse `GET_GLOBAL <name>; CALL` into `CALL_GLOBAL`, but measurement (500,000 `len()` calls) showed it was 3–6% slower, so it was reverted.
- Chained comparisons: in its Pratt loop the parser recognizes consecutive comparison operators of the same precedence and produces `CompareChain { operands, ops }` (`==`/`!=` are level 6, `<`/`<=`/`>`/`>=` are level 7, so `a < b == c` is not merged). The compiler allocates a temporary local slot for each operand (evaluated once), compares pairwise and short-circuits at the first false value, and finally pushes `true`/`false`.
- `**` exponentiation: the lexer lists it as an operator, `INFIX['**']` has precedence 14 (higher than the 13 of `*` `/` `%`) and is right-associative; the operand of unary minus is parsed with `parseExpression(14)`, so `-2 ** 2` is `-(2 ** 2)`. The compiler maps it to the `POW` instruction (79), and the optimizer's constant-folding table includes it too.
- `>>>` unsigned right shift: the lexer orders it before `>>` (longest match first, and `>>>=` before `>>>`), `INFIX['>>>']` is level 11 and left-associative like `<<`/`>>`; the compiler maps it to the `USHR` instruction (80), the VM's `bitwise()` uses `a >>> b`, and the optimizer folds integer constants the same way; `>>>=` is its compound assignment (`op: '>>>'` in `INFIX`) and works for locals, globals, properties, indices, and instance fields.
- `&&` / `||`: the lexer treats them as binary operators, at the same precedence as `and` / `or` in `INFIX` (5 / 4); when building a `Logical` node the parser normalizes `&&` to `and` and `||` to `or`, so the compiler and short-circuit code generation are reused entirely.
- `stackTrace()`: calls `vm.captureTrace()` directly (the same path as runtime errors, reading the instruction's line number at `ip - 1` in each frame), then formats as `at name (line N)`; each call creates a new list, so modifying it does not affect later calls. A method frame's name is `类名.方法名`.
- Assertion counting: the `assert` builtin increments `vm.assertCount` on every call (initialized to 0 in the VM constructor); `runCapture` now also returns `vm`, so `tests/loom.mjs` can report the number of assertions actually executed, and `loom test` prints `(N asserts)` after each file (a file that ends via `exit(0)` shows `(exit 0)`) and appends the total to the final summary line (`5 passed, 0 failed, 211 asserts`; that part is omitted when there are no assertions).
- Builtin arity: `callNative` only reports `'name' expects N argument(s) but got M` when there are **too few** arguments; extra arguments are ignored (consistent with user closures — see the "extra arguments are ignored" comment in `CALL`), so builtins can be used as callbacks to higher-order functions.
- `sortBy` key comparison: `compareKeys(a, b)` handles lists recursively (item by item, the shorter one is smaller), uses subtraction for numbers and `<`/`>` for strings; other combinations report `sortBy keys must be numbers, strings or lists of those`.
- `takeWhile`/`dropWhile`: like `take`/`drop`, they accept a list or a string (for strings `Array.from` splits it into characters and the result is joined back); the predicate is called with `(元素, 下标)` and stops at the first false value.
- `unique(list, keyFn?)`: an optional key function (`(元素, 下标)`); deduplication compares keys rather than elements, and original elements are kept in order of first appearance. Primitive values and keys follow the same rules: primitives use `Set`, lists/maps use `equals` deep comparison, instances/functions compare by reference.
- `repeat`/`indexOf`/`lastIndexOf`: when `Array.isArray(value)` is true they take the list branch (`repeat` builds a new list, `indexOf`/`lastIndexOf` search by deep equality with `equals`, `start` supports negative indices), otherwise the string behavior is kept; `repeat`'s length limit (10000000) applies to lists as well.
- `groupBy` keys: primitive values are used directly as `Map` keys; list/map keys are first looked up with `equals` in `containerKeys` for an existing group (so newly created keys such as `[x.a]` still land in the same group), reusing that bucket if found and only calling `out.set(key, bucket)` to keep the first key instance if not; instance/function keys naturally group by reference because `equals` compares them by reference.
- Comma lists in the `for` header: the parser collects comma-separated expressions in the init/update positions of a C-style `for`, wrapping more than one in a `Sequence` node; the compiler compiles that as "evaluate each in turn, `POP` all but the last". The comma is not a general operator, so `(1, 2)` in an ordinary expression is still a syntax error.
- shebang: after normalizing newlines, `lex()` checks whether the source starts with `#!`; if so it replaces the first line with an empty line (keeping the newline), so all line numbers and column positions are unchanged; only the first line gets this special case, and `#` elsewhere still reports `unexpected character '#'`.
- `compileFile(source, options)` (`src/index.js`): first does `parse(lex(source))` once; if the top level has `Export*` statements it compiles as a module (`compileModuleToChunk`), otherwise as a script (`compileToChunk`). `loom run` / `loom check` / `loom time` use it, so module files can be run directly (exports are ignored); `tests/examples.mjs` uses it too and supplies the `resolveModule`/`compileModule` host callbacks, so examples can `import` from one another.
- `parseInt(text, radix = 10)`: the builtin uses `'0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base)` for strict validation (every character must be a digit of that radix), then hands off to `Number.parseInt`; `num` stays as it is (decimal only), so that uses such as `map(xs, num)` that pass a builtin as a callback are not affected by the second argument (the index).
- `defer` block form: the `defer` branch of `parseStatement` calls `parseBlock()` when the next token is `{`, and the node becomes `{ type: 'Defer', expr: null, body }`; the compiler uses `stmt.body || { Block[ExprStmt] }` as the thunk's function body, so `defer { a(); b(); }` and `defer expr;` take the same closure + `RUN_DEFERS` path.
- `env`: the VM constructor reads `options.getEnv` (a `name -> string | undefined` hook); the CLI passes `(name) => process.env[name]`, `runCapture()` forwards `options.getEnv`, and the playground plus a bare `new VM()` have none → `environment variables are not available in this host`. A missing value falls back to `nil` when the host returns `undefined` (a JS `undefined` must never leak as a Loom value).
- `eval`: the VM constructor reads `options.compileSource` (a host hook with the same shape as `compileSource(source, options)`); `vm.evaluate(source)` compiles with `{ repl: true }` (so the last expression becomes the chunk's return value) and then runs `callValue(new Closure(chunk, []), [])` in the current VM — the same route `loadModule` uses for module chunks, so globals are shared, `try/catch` catches, and `eval` can nest. The CLI, `run()`, `runCapture()` and the playground (the bundle's `Loom.run`) pass the hook; a bare `new VM()` does not → `eval is not available in this host`.
- REPL preloading: `loom repl file.loom` passes the filename to `repl(files)`, and after `makeReplVm()` and before entering the readline loop it compiles and `interpret`s with `compileFile`, printing `loaded <file>` on success and reporting with `formatError(error, source, full)` on failure (`cannot load '<file>': CODE` if the file cannot be read); afterward `vm.globals` contains the globals defined by the file.
- Source line in error messages: each `Chunk` records `file` (`compileToChunk` uses `basePath`, `compileModuleToChunk` uses `basePath`/the module name), and nested function chunks inherit the parent compiler's `file`; `captureTrace()` includes `file` in the frame. The CLI's `formatError(error, source, file)` prints the source line and the `^` column marker only when "the innermost frame's `file` matches the current source file" (syntax errors always print it), so errors across modules do not point at the wrong line. The REPL's `basePath` is `<repl>` and `loom eval`'s is `<eval>`.
- Multi-seed fuzzing campaigns: `tools/fuzz.mjs --seeds N` does not duplicate the eight-way logic; instead it uses `spawnSync` to run itself once per `seedBase, seedBase+1, ...` (reading back `artifacts/fuzz-report.json` each time), adds up the counts from the seven ways, and prints a summary; the exit code is 1 on an internal error, a mismatch, or a failed child process. The CI fuzz step now uses `--seeds 2 --iterations 300`, so CI exercises this path every time.
- `docs/cookbook.md`: recipes for common tasks; every `loom` code block is a self-contained program; `tools/audit.mjs` runs each one with `runCapture`, and any compile/run error fails the audit (`text` code blocks are for examples needing multiple files or host I/O and are not executed).
- Optional calls: `f?.(args)` parses arguments with `parseCallArgs` (ordinary calls share it too), producing a `Call` node with `optional: true`; compilation first tests the callee for nil — if it is nil, push `NIL` and skip the arguments and the call; otherwise push the arguments and emit `CALL`/`CALL_SPREAD`.
- `export * as ns from "mod"`: `compileExportAllAs` emits `MAKE_MAP 0; IMPORT; MAP_SPREAD` to get a copy of the export map, stores it in a hidden local (`$reexportnsN`, which creates no binding visible inside the module, consistent with JS), and records `{ name, slot }` in `c.exports`; a duplicate export name is a compile-time `duplicate export` error.
- `exit`: the builtin throws `LoomExit` (an ordinary JS error in `values.js`, carrying `code`). `runLoop` only unwinds `LoomThrown`/`LoomRuntimeError`, so `LoomExit` passes straight through `try/catch`, `finally`, and `defer` to the host; the CLI catches it and sets `process.exitCode`, and `loom test` treats `exit(0)` as a pass and a non-zero code as a failure.
- `input`: the VM option `readLine` is a callback returning a string or `null`, and the `input()` builtin calls it directly (an error if absent). On the first call the CLI reads all of standard input with `readFileSync(0, 'utf8')`, strips one trailing newline, splits it into lines, and returns them one by one, returning `null` (Loom `nil`) when exhausted; the REPL does not provide this callback (stdin is owned by readline).
- `format`'s format specification: the placeholder body is split at the first `:` into `index` and `spec`; an empty `spec` means no formatting; `0` followed by a digit means zero-padded right alignment, otherwise it matches `[<>^]?数字` (right-aligned by default, space-padded); the width is computed from the `str()` result, without truncation.
- Custom string representation: `VM.stringify(value)` checks for a `str` method on the instance's class (along the inheritance chain) first; if present it does `callValue(method, [实例])` and requires a string return, otherwise it falls back to `show(value)`. `print`, `str`, `error`, and the string-concatenation path of `add()` all go through it; `show`/`repr` themselves do not call user code, so instances inside containers still display as `<instance 类名>`.
- defer: `compileFunction` first scans the function body with `hasDefer()` (skipping the bodies of nested functions/classes); if a `defer` exists it declares a hidden list local (`MAKE_LIST 0; DECLARE_LOCAL`) and wraps the whole function body in a synthetic `try/finally` (the same AST as an ordinary `try...finally`, going through the same `compileTryFinally` and `finallyStack` inlining machinery), whose `finally` body is just `GET_LOCAL 列表; RUN_DEFERS`. Each `defer expr;` compiles to `GET_LOCAL 列表; CLOSURE(零参闭包，函数体是表达式语句); LIST_APPEND`, i.e. the "evaluate on exit" closure is pushed into the list. Thus normal completion, `return`, `break`/`continue` through the try, and exceptions propagating outward all pass through this finally; `RUN_DEFERS` calls the closures in reverse order. The top level (root chunk) has no `deferSlot`, so writing `defer` there is a compile-time error.
- Destructuring assignment (`[a, b] = xs`, `({x} = m)`) first evaluates the right-hand side and stores it in a hidden local variable (`$assignN`), then for each variable executes `GET_LOCAL; CONST idx/key; INDEX_GET_SOFT; 存储; POP`, and finally pushes the right-hand side back as the expression's result. Nested list/map patterns create another hidden local for each level and recurse; `INDEX_GET_SOFT` makes a missing list element return `nil` instead of an out-of-range error. Map literal shorthand (`{x, y}`) is expanded in the parser directly into `{x: x, y: y}`, so a destructuring assignment target is just an ordinary `MapLit` node. Elements with defaults (`[a, b = 5] = ...`) after reading the value do `DUP; CONST nil; EQ; JUMP_IF_FALSE keep; POP; <默认表达式>; keep:` and then write back to the target as usual; the default's target can itself be a nested pattern or a variable.
- Destructuring declarations (`let [a, {x} = {}] = ...`) likewise first store the right-hand side in a hidden local and then bind recursively: each pattern element is read (`INDEX_GET_SOFT`), and if it has a default, a `DUP; CONST nil; EQ; JUMP_IF_FALSE keep; POP; <默认表达式>; keep:` sequence is generated before binding it to a variable (top-level is a global variable, local is a new cell). A nested pattern's value is first stored in a new hidden local and then expanded further, so any depth is just a few more hidden locals. An element with `...rest` does not use `INDEX_GET_SOFT`; instead `GET_LOCAL; LIST_REST 下标` yields the slice from that position (a string source yields a string), which is then bound; a map pattern's `...rest` uses `GET_LOCAL; MAP_REST 排除键数组` to get a new map without the explicit keys. The parser guarantees that `...rest` can only be the last element.
- The cost is one object allocation per local variable, in exchange for implementation clarity and semantic correctness. This is a deliberate tradeoff.

Top-level declarations do not use local slots: when `isTopLevel()` is true they compile to global variables. The main chunk's `maxLocals` only includes variables declared inside top-level blocks. The global table is `Map<name, {value, const}>`: after a variable is boxed into a cell, the `GET_GLOBAL`/`SET_GLOBAL` instructions can cache that cell in the instruction object after the first lookup (tagged with the VM instance), and subsequent execution reads `cell.value` directly; `DEFINE_GLOBAL` rewrites an existing cell in place rather than replacing it, so caches stay valid when a variable is redefined in the REPL or when the same chunk is executed multiple times.

### 5.1 Why local variables create their cell before the initializer

```loom
fn f() {
  let fact = fn(n) { if (n < 2) return 1; return n * fact(n - 1); };
  return fact(6);
}
```

If the initializer were compiled before declaring `fact`, the `fact` inside the function body would resolve to a global variable and end up undefined at runtime. Now the compiler calls `declareLocal` first, emits `NIL` + `DECLARE_LOCAL`, and only then compiles the initializer, so `fact` is already a visible local when the function body is compiled and resolves as an upvalue. The global version does not need this step because global lookup happens at runtime.

## 6. Closures and upvalues

The compiler maintains `chunk.upvalues` for each function. When resolving an identifier:

1. search the current function's locals from back to front (the last declared is the innermost);
2. otherwise ask the enclosing function recursively: if the enclosing locals have it, record `{isLocal: true, index: 槽号}`; otherwise the enclosing function searches further out and records `{isLocal: false, index: 外层 upvalue 下标}`;
3. if neither finds it, treat it as a global variable.

When `CLOSURE` executes it fetches cells from the current frame according to the descriptors:

```js
const upvalues = proto.upvalues.map((u) =>
  u.isLocal ? frame.locals[u.index] : frame.closure.upvalues[u.index]);
```

`isConst` is propagated along with the upvalue descriptor too, so a `const` assignment to a closure variable can be rejected at compile time.

Multiple references to the same enclosing variable within one function generate only one upvalue record (deduplicated by name).

## 7. Exceptions

Exceptions do not use JavaScript's `try/catch` for control flow; instead there is an explicit handler stack. Each `TRY` instruction pushes `{ catchPc, stackHeight, slot }` onto the current frame's `handlers`:

- leaving a `try` block normally executes `POP_HANDLER`;
- when an error occurs (`THROW` or a runtime error), the catch branch of `runLoop` calls `unwind(err, stopDepth)`:
  1. starting from the innermost frame, check whether it has a handler;
  2. if yes: pop the handler, truncate the operand stack to `stackHeight`, write the error value/message into a new cell at `locals[slot]`, set `ip` to `catchPc`, and return success;
  3. if no: pop that frame and restore the stack, and continue outward;
  4. if none is found before passing `stopDepth`, return failure and let the error keep propagating to the caller.
- Binding rule: `LoomThrown` (explicit `throw`) yields its value; `LoomRuntimeError` yields its `message` string.
- An uncaught `LoomThrown` is converted to `LoomRuntimeError("uncaught exception: ...")` only at the outermost level of `interpret()`, preserving the call stack at the throw site. **Nested `runLoop`s do not convert early**, otherwise the outer `catch` would only see the converted message. This detail is covered by the test `throw through native callback`.

Details of control flow jumping out of `try`: `break`/`continue` know at compile time how many handlers are active in the current function, so they emit that many `POP_HANDLER`s before jumping; the compiler records the handler depth at loop entry for each loop level. `return` destroys the frame directly and cannot leak handlers.

The catch variable's slot number for a `try` is determined only after the `try` block is compiled, and is then backpatched into the `b` operand of the `TRY` instruction. The slot number can be reused because the catch variable lives in the `try` statement's own scope.

### 7.1 Compiling finally

The VM has no runtime concept of `finally`; the compiler implements it by inline expansion:

- Each `finally` block is compiled into multiple paths: the normal path (after try/catch), the exception path (the `TRY_FINALLY` handler stores the **original error object** in a hidden slot, and after the finally runs `RETHROW` rethrows it), and every `return` / `break` / `continue` that exits the scope.
- The compiler maintains `finallyStack`, recording the handler depth when each finally was pushed. On a control transfer it selects the finally blocks that need to run by "handler depth greater than the target loop depth" and inlines them from inside out with `compileFinallyChain`: for each expanded level it first emits enough `POP_HANDLER`s and then sets the compiler's `handlerDepth` to the depth the finally would have when executed normally, so that `break`/`continue`/`return` inside the finally point at the right targets.
- The exception path stores the error object itself (rather than the message string a catch variable would get), so `RETHROW` can throw the original `LoomRuntimeError` or `LoomThrown` back to the outer level unchanged, preserving the error type and call stack.
- The normal path does not allow the finally to run twice: when leaving the try the handler is popped first, and the inlined finally runs in an environment without this level's handler; if the finally itself throws, the new error propagates straight outward (matching the language semantics).

## 8. Calls and nested run loops

`callValue(fn, args)` is the VM's external synchronous call entry point, used in two places:

- standard library functions that need a callback: `map`, `filter`, `reduce`, the comparator of `sort`, etc.;
- host or test code calling a closure directly.

It pushes a frame and runs it with `runLoop(stopDepth)`, where `stopDepth` equals `frames.length` before the push. On `RETURN`, if `frames.length === stopDepth`, the value is returned directly to `callValue` and is not pushed back onto the caller's stack.

Two `runLoop`s can be nested on the JS call stack (the `CALL` branch of the outer `execute` calls a native function, which in turn calls `callValue`). The boundary for error unwinding is `stopDepth`: the inner loop only unwinds its own callback frames, and if it finds no handler it rethrows as-is to the outer loop, which then continues unwinding from the instruction where the native function was called. The two tests `throw through native callback` and `try inside callback` cover these two paths.

`interpret()` requires `frames` to be empty, so the same VM can `interpret` different chunks repeatedly — this is exactly how the REPL reuses global variables and builtins.

### 8.1 Tail calls

The compiler emits `CALL_TAIL` instead of `CALL` + `RETURN` for `return f(args)` when `handlerDepth === 0` and `finallyStack` is empty. At runtime, if the callee is a closure, the VM "rebinds" the current frame in place: `frame.closure = callee`, `frame.ip = 0`, rebuild `locals`, clear `handlers`, fill in the argument cells, truncate the operand stack to the original `stackBase`, and continue the loop. The frame count does not grow, so tail recursion (including mutual recursion) does not hit the `maxFrames` stack overflow. Bound methods (`this.next()`) also take part in tail calls: the frame is rebound to the method closure, `this` goes into local slot 0, arguments start at slot 1, and rest parameters are collected as usual. Native functions and class construction still go through an ordinary call and return the result via `RETURN`. Limitations: `return f(x)` inside `try`/`catch` or before a `finally` is not tail-call optimized, because the exception needs to be caught by the handler and the finally needs to run; optimized-away frames also do not appear in error traces.

Ordinary `CALL` also creates a frame directly for bound methods (writing `self` into slot 0), without allocating an argument array and without re-entering `runLoop` through `callValue` — this significantly reduces the cost of `obj.method(...)`.

### 8.2 Default parameters and rest parameters

Each chunk records `arity` (the total number of fixed parameters, excluding the rest parameter), `minArity` (the count up to the last fixed parameter without a default, from the back, plus the method's hidden `this`), `paramOffset` (1 for methods), and `restSlot` (the local slot holding the rest parameter, or -1 if none). A frame additionally stores `argc` (the number of arguments actually passed); a call only checks `argc >= minArity`, and missing fixed parameters are first filled with `nil` cells. At the start of the function body the compiler generates a default-parameter prologue: for each parameter with a default it emits `ARG_COUNT; CONST (offset + i); GT; JUMP_IF_TRUE skip`, and when the argument was not provided it compiles and evaluates the default expression and writes it into the parameter cell. Because the prologue is compiled in the local scope of the function body, default expressions can reference earlier parameters and `this`, and are re-evaluated on every call. `CALL`, `CALL_TAIL`, and `callValue` all set `argc` when creating a frame; method calls (`BoundMethod` puts `self` before the arguments) align via `paramOffset`.

Destructuring parameters (`fn f([a, b], {x})`) occupy a hidden `$paramN` slot to receive the passed value, and are then immediately expanded into real local variables by a destructuring declaration in the prologue. The default-parameter prologue and destructuring are generated interleaved in parameter order: first evaluate parameter i's own default (if any), then destructure parameter i, so later default expressions can see names destructured earlier (`fn f([a], b = a * 2)` works). `arity` is still computed from the number of parameters; `f.arity` is unaffected by patterns.

Rest parameters are assembled by the VM during frame initialization: after the fixed parameters are filled, if `restSlot >= 0`, all arguments after the `arity`-th are collected into a new list placed in the `restSlot` cell (for methods, the offset including `this` is already accounted for in `arity`); with no extra arguments it is an empty list. `callValue` no longer truncates extra arguments when a rest parameter is present.

### 8.3 Spread calls

`f(a, ...xs, b)` is compiled by first evaluating the callee and pushing an empty list, then processing each argument in order — ordinary arguments are appended with `LIST_APPEND`, `...` arguments are evaluated and their list or string elements appended with `LIST_SPREAD`; finally `CALL_SPREAD` pops this list and calls. Because the argument list is built at runtime, a spread can appear in any position and more than once, and strings spread by character. `CALL_SPREAD` enters the call through `callValue`, so spread calls do not participate in tail-call optimization, but ordinary calls, class construction, bound methods, and native functions can all receive spread arguments normally.

## 9. Performance

On this machine (Node v24, Windows), the results of `node benchmarks/run.mjs` (exact numbers vary by machine):

| Benchmark | Content | Time |
| --- | --- | --- |
| `fib.loom` | Recursive `fib(28)`, about 1 million calls | ~330 ms |
| `loop.loom` | 2 million loop iterations, accumulating `i % 7` | ~440 ms |
| `sort.loom` | Generate and sort 20,000 numbers | ~27 ms |

(v1.2 optimization notes: closure calls no longer allocate a temporary array for arguments; the interpreter loop caches the current `Chunk` in a local variable; `GET_GLOBAL` does only one `Map.get`; jump and `not` truthiness tests are inlined. Before optimization these three benchmarks were about 405 / 506 / 32 ms.)

`examples/raytrace.loom` renders 440×330, 4 spheres + ground, shadows + one reflection, in about 3 seconds (including the time to assemble 140,000 pixels into PPM text and write the file).

Known performance tradeoffs:

- Each instruction is an object and the interpreter loop does a `switch` on the opcode; no inline caching, no JIT.
- Local variable access costs one extra cell dereference (`cell.value`).
- Operations such as `ADD`/`EQ` do type dispatch at runtime.
- `for..in` over a map walks the keys linearly on every iteration.

These sacrifices buy clarity and a small implementation; to make it faster, the first thing to do is encode instructions as integer arrays and specialize `GET_LOCAL`/`SET_LOCAL`, and second to inline the `call` protocol into the main loop (it is already inlined, but calls to native functions still go through a function call).

## 10. Bundling and the playground

`tools/build.mjs` is a minimal bundler that only understands this repository's style: it reads the 10 modules in dependency order, removes `import` statements and the `export` keyword, concatenates them into an IIFE, and attaches `globalThis.Loom = { run, runCapture, compileSource, VM, LoomSyntaxError, LoomRuntimeError }` at the end. The result, `dist/loom.bundle.js`, is a plain script, so `playground.html` can be opened directly from `file://` without a server.

`tools/serve.mjs` provides an optional local static server. `tests/playground.mjs` loads the bundle and inline scripts with `node:vm` + a fake DOM, executes the examples embedded in the page one by one, and checks that the status bar says "运行成功".

## 11. Testing strategy

- `tests/run.mjs`: module-level and integration tests (414 tests), covering literals, operations, scopes, closures, loops, exceptions, classes and inheritance, default/rest/spread parameters, destructuring, tail calls, the optimizer, the standard library, syntax errors, runtime error messages, call stacks, and REPL compile mode.
- `tests/examples.mjs`: runs every `examples/*.loom` and compares output exactly with `tests/expected/*.out`; `--update` regenerates the baseline outputs.
- `tests/playground.mjs`: a smoke test for the browser page.
- `tools/verify-image.mjs`: independently decodes PNG (CRC check, decompression, pixel by pixel) and compares with the PPM source data.
- `benchmarks/run.mjs`: runs the benchmarks and writes `benchmarks/results.json`.
- `tools/coverage.mjs`: runs all examples and benchmarks with a VM that has `coverage: true` (compiled with `compileFile`, with `resolveModule`/`compileModule` supplied, so module examples run too, and imported module chunks count toward the denominator), and summarizes the hit count of each instruction (currently about 93%; `node tools/coverage.mjs` writes `artifacts/coverage.json`). It also counts **opcode coverage beyond the instruction level**: which instructions executed at least once (currently 75/81); ones never executed are written to `opcodes.missing` in `coverage.json` (the examples and benchmarks do not use `SUPER_PROP`/`SUPER_SET`, `IMPORT`, etc.; `utf8.loom` adds the bitwise ones, `crc32.loom` adds `USHR` and `BIT_XOR`, `shapes.loom` adds `CALL_SPREAD`, `GET_METHOD`, `IN`, and `POW`, and `sha256.loom` adds `BIT_NOT`).
- `tools/fuzz.mjs`: random programs, random token soup, and arithmetic expressions compared against a JS reference implementation; any internal error or mismatch is saved to `artifacts/fuzz-failures/`.
- `tests/modules.mjs`: 46 tests for the module system (fixtures in `tests/fixtures/`).

## 12. Known limitations and possible extensions

- No integer type and no big integers; all numbers are double-precision floats.
- String concatenation shares an operator with `+`, and mixed types are implicitly stringified, which can hide bugs in large programs (one alternative is to require an explicit `str()`).
- List/string out-of-range access raises an error instead of returning `nil`, unlike some scripting languages.
- No built-in regular expressions (`examples/regex.loom` is a demonstrative engine written in Loom); no async/concurrency, and no package manager.
- No explicit control over garbage collection (left to the JS runtime); when closures form cycles, the JS GC handles them.
- Tail calls are optimized only for `return f(...)` and not inside `try`/`finally`; deep non-tail recursion is still limited by `maxFrames` (default 4000).
- Single inheritance only, no interfaces/abstract classes; `instanceof` is the builtin function `instanceOf(value, Class)` rather than an operator (the instance's class, the superclass chain, and the static side are all supported); classes have getters/setters (`get`/`set` methods, static getters/setters) but no private field syntax (the convention is `_name`).
- Modules support re-exports (`export { a as b } from "..."`, `export * from "..."`) and default exports (`export default`); a missing named import binds to `nil`.
- The bundler only supports this repository's module style and is not a general ESM bundler.
- The standard library's `readFile`/`writeFile` are injected by the host; the default VM has no file access (which is why the playground is safe).

## 13. Extension guide (checklist for each kind of change)

A change usually touches code, tests, documentation, and counts at the same time; `tools/audit.mjs` and `tools/ci.mjs` check most of these.

### Adding a builtin function

1. `src/builtins.js`: register with `def('name', arity, (vm, args) => ...)`; `arity` is the **minimum** argument count, and extra arguments are not rejected (builtins are often passed as callbacks to `map`/`filter`, where the callback receives `(值, 下标)`).
2. Use it at least once in `tests/run.mjs` (or `tests/modules.mjs`, examples, tools) — the audit checks that every builtin appears in tests/examples/tools.
3. Add a row to the standard library table in `docs/language.md` (write the name in backticks); the audit checks that every builtin appears in the documentation.
4. Counts: `README.md`'s "N 条语言测试", `REPORT.md`'s `**N 个内置函数**` / `- **标准库**（N 个内置）` / the final table `| 字节码指令 / 内置函数 / .loom 文件 | 81 / N / M |` and the new row in the version table, a new section at the top of `CHANGELOG.md`, and the version number in `package.json` and `bin/loom.mjs`.
5. `node tools/build.mjs` to rebuild `dist/loom.bundle.js` (the playground uses it), then run `node tools/ci.mjs`.

### Adding a bytecode instruction

1. Append to `src/opcodes.js` (numbering must be consecutive; `OP_NAMES` is generated automatically).
2. Emit it in `src/compiler.js`; add a `case` to the `switch` in `src/vm.js` (omitting it gives `unknown opcode N`).
3. Add it to `FOLDABLE_BINARY` in `src/optimizer.js` (if constant folding can handle it).
4. Add a row to the instruction table in `docs/internals.md` (the audit checks that every instruction appears).
5. `tools/coverage.mjs` will track whether it executes; keep `README.md`'s "N 条指令", `REPORT.md`'s `**N 条字节码指令**`, and the table in sync.

### Adding an example

1. `examples/name.loom`.
2. `node tests/examples.mjs --update` to generate `tests/expected/name.out` (do not write the golden output by hand).
3. Add a row to the example table in both `README.md` and `docs/language.md` (the audit checks that every example appears in the README).
4. Counts: the number of examples, the number of `.loom` files.

### Adding a CLI subcommand

1. `bin/loom.mjs`: add a line to `usage()` and a branch to the dispatch chain.
2. `tests/cli.mjs`: start a child process with `run([...], { input })` and assert stdout/stderr/exit code.
3. Documentation: the command list in `README.md` and "快速运行" in `docs/language.md`.

### Pitfalls when changing counts

- The audit validates the builtin count with the regex `(\d+) 个内置`, so do not write sentences like "13 个内置示例" in the prose (it would be taken as the builtin count); write "内置示例 13 个" instead.
- The five headline counts in `README.md` and `REPORT.md` must agree (checked by the audit).
- After every change run `node tools/audit.mjs` and `node tools/ci.mjs`; the coverage, fuzz report, statistics, and benchmark results under `artifacts/` are generated artifacts — commit them along with the change.
### Documentation changes (bilingual)

- Every document has an `.en.md` English twin: `README.md` ↔ `README.en.md`, `REPORT.md` ↔ `REPORT.en.md`, `docs/language.md` ↔ `docs/language.en.md`, `docs/cookbook.md` ↔ `docs/cookbook.en.md`, `docs/internals.md` ↔ `docs/internals.en.md`, and `CHANGELOG.md` (English) ↔ `CHANGELOG.zh-CN.md` (Chinese). When you change the Chinese text, update the English twin too, and keep the language switcher line under the title (`**简体中文** | [English](…)` / `[简体中文](…) | **English**`).
- The audit checks that the switcher links exist in pairs, that the English counts match the Chinese ones, that the English reference mentions every builtin and every opcode, and that the English cookbook's `loom` blocks run.