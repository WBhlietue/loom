// Loom compiler: AST -> Chunk (bytecode + constants + upvalue descriptors).
//
// Scoping model
//   * Every local variable lives in a "cell" ({ value }) at runtime.
//   * Closure captures are simply the cell objects themselves, so no open/closed
//     upvalue bookkeeping is required.
//   * Top-level declarations (scope depth 0 of the main chunk) become globals,
//     which makes the REPL trivial: every statement can be compiled on its own.

import { OP } from './opcodes.js';
import { LoomSyntaxError } from './lexer.js';
import { optimizeChunk } from './optimizer.js';

export class Chunk {
  constructor(name) {
    this.name = name;
    this.file = null; // source file, used in error messages
    this.code = [];
    this.constants = [];
    this.upvalues = []; // { name, isLocal, index, isConst }
    this.arity = 0;
    this.minArity = 0; // parameters without defaults (plus hidden `this`)
    this.paramOffset = 0; // 1 for methods, which receive `this` first
    this.restSlot = -1; // local slot of the rest parameter, or -1
    this.maxLocals = 0;
  }

  constant(value) {
    if (typeof value === 'number' || typeof value === 'string') {
      const idx = this.constants.indexOf(value);
      if (idx !== -1) return idx;
    }
    this.constants.push(value);
    return this.constants.length - 1;
  }
}

class FuncCompiler {
  constructor(parent, name) {
    this.parent = parent;
    this.chunk = new Chunk(name);
    this.chunk.file = parent ? parent.chunk.file : null;
    this.locals = []; // { name, depth, slot, isConst }
    this.scopeDepth = parent ? 1 : 0;
    this.loops = [];
    this.pendingLabel = null;
    this.deferSlot = -1;
    this.finallyStack = [];
    this.handlerDepth = 0;
    this.moduleBase = parent ? parent.moduleBase : null;
    this.moduleRoot = false;
    this.exports = [];
    this.reexportSlots = [];
    this.tempCounter = 0;
  }

  emit(op, line, a = 0, b = 0) {
    this.chunk.code.push({ op, a, b, line });
    return this.chunk.code.length - 1;
  }
}

function syntaxError(message, line) {
  throw new LoomSyntaxError(message, line, 0);
}

const BINARY_OPS = {
  '+': OP.ADD,
  '-': OP.SUB,
  '*': OP.MUL,
  '/': OP.DIV,
  '%': OP.MOD,
  '==': OP.EQ,
  '!=': OP.NEQ,
  '<': OP.LT,
  '<=': OP.LE,
  '>': OP.GT,
  '>=': OP.GE,
  '**': OP.POW,
  '&': OP.BIT_AND,
  '|': OP.BIT_OR,
  '^': OP.BIT_XOR,
  '<<': OP.SHL,
  '>>': OP.SHR,
  '>>>': OP.USHR,
  'in': OP.IN,
};

export function compileToChunk(program, options = {}) {
  const c = new FuncCompiler(null, '<main>');
  c.chunk.file = options.basePath || null;
  c.moduleBase = options.basePath || null;
  const body = program.body;
  let lastLine = 1;

  for (let i = 0; i < body.length; i++) {
    const stmt = body[i];
    if (typeof stmt.line === 'number') lastLine = stmt.line;

    if (options.repl && i === body.length - 1 && stmt.type === 'ExprStmt') {
      compileExpr(c, stmt.expr);
      c.emit(OP.RETURN, stmt.line);
      return optimizeChunk(c.chunk);
    }
    compileStmt(c, stmt);
  }

  c.emit(OP.NIL, lastLine);
  c.emit(OP.RETURN, lastLine);
  return optimizeChunk(c.chunk);
}

// Compiles a module: top-level declarations become function locals (isolated
// from the importing program's globals), and the chunk returns a Map of the
// exported names to their final values.
export function compileModuleToChunk(program, options = {}) {
  const c = new FuncCompiler(null, options.moduleName || '<module>');
  c.chunk.file = options.basePath || options.moduleName || null;
  c.scopeDepth = 1; // module top-level declarations are function locals
  c.moduleRoot = true;
  c.moduleBase = options.basePath || options.moduleName || null;

  let lastLine = 1;
  for (const stmt of program.body) {
    if (typeof stmt.line === 'number') lastLine = stmt.line;
    compileStmt(c, stmt);
  }

  for (const exp of c.exports) {
    c.emit(OP.CONST, lastLine, c.chunk.constant(exp.name));
    c.emit(OP.GET_LOCAL, lastLine, exp.slot);
  }
  c.emit(OP.MAKE_MAP, lastLine, c.exports.length);
  for (const slot of c.reexportSlots) {
    c.emit(OP.GET_LOCAL, lastLine, slot);
    c.emit(OP.MAP_MERGE, lastLine);
  }
  c.emit(OP.RETURN, lastLine);
  return optimizeChunk(c.chunk);
}

// ---------------------------------------------------------------- scopes

function endScope(c) {
  c.scopeDepth--;
  while (c.locals.length > 0 && c.locals[c.locals.length - 1].depth > c.scopeDepth) {
    c.locals.pop();
  }
}

function declareLocal(c, name, isConst, line) {
  for (let i = c.locals.length - 1; i >= 0 && c.locals[i].depth === c.scopeDepth; i--) {
    if (c.locals[i].name === name) {
      syntaxError(`'${name}' is already declared in this scope`, line);
    }
  }
  const slot = c.locals.length;
  c.locals.push({ name, depth: c.scopeDepth, slot, isConst });
  if (c.locals.length > c.chunk.maxLocals) c.chunk.maxLocals = c.locals.length;
  return slot;
}

function resolveLocal(c, name) {
  for (let i = c.locals.length - 1; i >= 0; i--) {
    if (c.locals[i].name === name) return c.locals[i];
  }
  return null;
}

function resolveUpvalue(c, name) {
  if (!c.parent) return null;

  const local = resolveLocal(c.parent, name);
  if (local) {
    const existing = c.chunk.upvalues.find((u) => u.name === name);
    if (existing) return c.chunk.upvalues.indexOf(existing);
    c.chunk.upvalues.push({ name, isLocal: true, index: local.slot, isConst: local.isConst });
    return c.chunk.upvalues.length - 1;
  }

  const up = resolveUpvalue(c.parent, name);
  if (up !== null) {
    const existing = c.chunk.upvalues.find((u) => u.name === name);
    if (existing) return c.chunk.upvalues.indexOf(existing);
    const desc = c.parent.chunk.upvalues[up];
    c.chunk.upvalues.push({ name, isLocal: false, index: up, isConst: desc.isConst });
    return c.chunk.upvalues.length - 1;
  }
  return null;
}

function resolve(c, name) {
  const local = resolveLocal(c, name);
  if (local) return { kind: 'local', slot: local.slot, isConst: local.isConst };
  const up = resolveUpvalue(c, name);
  if (up !== null) return { kind: 'upvalue', index: up, isConst: c.chunk.upvalues[up].isConst };
  return { kind: 'global', isConst: false };
}

function isTopLevel(c) {
  return c.parent === null && c.scopeDepth === 0;
}

function popHandlers(c, targetDepth, line) {
  for (let d = c.handlerDepth; d > targetDepth; d--) c.emit(OP.POP_HANDLER, line);
}

// True for `super(...)` and `super.method(...)` calls (compiled specially).
function isSuperCall(node) {
  if (node.type !== 'Call') return false;
  const callee = node.callee;
  if (callee.type === 'Ident' && callee.name === 'super') return true;
  return callee.type === 'Prop' && callee.object.type === 'Ident' && callee.object.name === 'super';
}

// Number of `finally` blocks that a control transfer to `targetDepth` exits.
// Entries are ordered outermost -> innermost by increasing handler depth, so
// the matching entries always form a suffix of the stack.
function finallyCountInside(c, targetDepth) {
  let count = 0;
  for (let i = c.finallyStack.length - 1; i >= 0; i--) {
    if (c.finallyStack[i].handlerDepth > targetDepth) count++;
    else break;
  }
  return count;
}

// Emits the last `count` finally bodies, innermost first, at the point of a
// return / break / continue. Handler pops are emitted so that each body runs
// at the handler depth it would normally have; the caller is responsible for
// popping any remaining handlers and restoring the compiler's handler depth.
function compileFinallyChain(c, count, line) {
  if (count <= 0) return;
  const baseStack = c.finallyStack;
  const start = baseStack.length - count;

  for (let i = baseStack.length - 1; i >= start; i--) {
    const entry = baseStack[i];
    popHandlers(c, entry.handlerDepth - 1, line);
    c.handlerDepth = entry.handlerDepth - 1;

    const savedStack = c.finallyStack;
    c.finallyStack = baseStack.slice(0, i);
    compileStmt(c, entry.block);
    c.finallyStack = savedStack;
  }
}

// -------------------------------------------------------------- statements

function compileStmt(c, stmt) {
  switch (stmt.type) {
    case 'Empty':
      return;
    case 'Let':
      compileLet(c, stmt);
      return;
    case 'DeclList':
      for (const decl of stmt.decls) compileLet(c, decl);
      return;
    case 'FnDecl':
      compileFnDecl(c, stmt);
      return;
    case 'ClassDecl':
      compileClass(c, stmt);
      return;
    case 'Import':
      compileImport(c, stmt);
      return;
    case 'ImportDefault':
      compileImportDefault(c, stmt);
      return;
    case 'ImportNamed':
      compileImportNamed(c, stmt);
      return;
    case 'ImportNamespace':
      compileImportNamespace(c, stmt);
      return;
    case 'ImportDefaultNamed':
      compileImportDefaultNamed(c, stmt);
      return;
    case 'ImportSideEffect':
      compileImportSideEffect(c, stmt);
      return;
    case 'ExportAllAs':
      compileExportAllAs(c, stmt);
      return;
    case 'Export':
      compileExport(c, stmt);
      return;
    case 'ExportList':
      compileExportList(c, stmt);
      return;
    case 'ExportFrom':
      compileExportFrom(c, stmt);
      return;
    case 'ExportAll':
      compileExportAll(c, stmt);
      return;
    case 'ExportDefault':
      compileExportDefault(c, stmt);
      return;
    case 'ExportDefaultDecl':
      compileExportDefaultDecl(c, stmt);
      return;
    case 'Block': {
      c.scopeDepth++;
      for (const s of stmt.body) compileStmt(c, s);
      endScope(c);
      return;
    }
    case 'ExprStmt':
      compileExpr(c, stmt.expr);
      c.emit(OP.POP, stmt.line);
      return;
    case 'If':
      compileIf(c, stmt);
      return;
    case 'While':
      compileWhile(c, stmt);
      return;
    case 'ForIn':
      compileForIn(c, stmt);
      return;
    case 'For':
      compileFor(c, stmt);
      return;
    case 'DoWhile':
      compileDoWhile(c, stmt);
      return;
    case 'Switch':
      compileSwitch(c, stmt);
      return;
    case 'Labeled': {
      for (const active of c.loops) {
        if (active.label === stmt.label) syntaxError(`duplicate label '${stmt.label}'`, stmt.line);
      }
      c.pendingLabel = stmt.label;
      if (stmt.stmt.type === 'Block') {
        compileLabeledBlock(c, stmt);
        return;
      }
      compileStmt(c, stmt.stmt);
      c.pendingLabel = null;
      return;
    }
    case 'Break': {
      let loop = null;
      if (stmt.label) {
        for (let i = c.loops.length - 1; i >= 0; i--) {
          if (c.loops[i].label === stmt.label) {
            loop = c.loops[i];
            break;
          }
        }
        if (!loop) syntaxError(`undefined label '${stmt.label}'`, stmt.line);
      } else {
        for (let i = c.loops.length - 1; i >= 0; i--) {
          if (!c.loops[i].isBlock) {
            loop = c.loops[i];
            break;
          }
        }
        if (!loop) syntaxError("'break' outside of a loop or switch", stmt.line);
      }
      const savedDepth = c.handlerDepth;
      const count = finallyCountInside(c, loop.handlerDepth);
      if (count > 0) compileFinallyChain(c, count, stmt.line);
      popHandlers(c, loop.handlerDepth, stmt.line);
      c.handlerDepth = savedDepth;
      const j = c.emit(OP.JUMP, stmt.line, 0);
      loop.breaks.push(j);
      return;
    }
    case 'Continue': {
      let loop = null;
      if (stmt.label) {
        for (let i = c.loops.length - 1; i >= 0; i--) {
          if (c.loops[i].label === stmt.label) {
            loop = c.loops[i];
            break;
          }
        }
        if (!loop) syntaxError(`undefined label '${stmt.label}'`, stmt.line);
        if (loop.isBlock) syntaxError(`'continue' cannot target block label '${stmt.label}'`, stmt.line);
      } else {
        for (let i = c.loops.length - 1; i >= 0; i--) {
          if (!c.loops[i].isSwitch && !c.loops[i].isBlock) {
            loop = c.loops[i];
            break;
          }
        }
        if (!loop) syntaxError("'continue' outside of a loop", stmt.line);
      }
      const savedDepth = c.handlerDepth;
      const count = finallyCountInside(c, loop.handlerDepth);
      if (count > 0) compileFinallyChain(c, count, stmt.line);
      popHandlers(c, loop.handlerDepth, stmt.line);
      c.handlerDepth = savedDepth;
      const j = c.emit(OP.JUMP, stmt.line, 0);
      if (loop.continueTarget === null) loop.continues.push(j);
      else c.chunk.code[j].a = loop.continueTarget;
      return;
    }
    case 'Return': {
      // Tail-call optimisation: `return f(args)` with no active handler or
      // finally block can replace the current frame instead of pushing one.
      // (Inside try/catch the call must stay a normal call so an exception
      // can still be caught; finally blocks also need to run afterwards.)
      const value = stmt.value;
      if (
        value !== null &&
        value.type === 'Call' &&
        value.args.every((arg) => arg.type !== 'Spread') &&
        value.callee.type !== 'OptionalProp' &&
        value.callee.type !== 'OptionalIndex' &&
        c.handlerDepth === 0 &&
        c.finallyStack.length === 0 &&
        !isSuperCall(value)
      ) {
        compileExpr(c, value.callee);
        for (const arg of value.args) compileExpr(c, arg);
        c.emit(OP.CALL_TAIL, stmt.line, value.args.length);
        return;
      }

      if (stmt.value) compileExpr(c, stmt.value);
      else c.emit(OP.NIL, stmt.line);
      const savedDepth = c.handlerDepth;
      const count = c.finallyStack.length;
      if (count > 0) compileFinallyChain(c, count, stmt.line);
      popHandlers(c, 0, stmt.line);
      c.handlerDepth = savedDepth;
      c.emit(OP.RETURN, stmt.line);
      return;
    }
    case 'Try':
      compileTry(c, stmt);
      return;
    case 'Defer': {
      if (c.deferSlot < 0) syntaxError("'defer' is only allowed inside a function", stmt.line);
      // Register a closure that evaluates the expression at function exit.
      c.emit(OP.GET_LOCAL, stmt.line, c.deferSlot);
      const thunkBody = stmt.body || {
        type: 'Block',
        body: [{ type: 'ExprStmt', expr: stmt.expr, line: stmt.line }],
        line: stmt.line,
      };
      const thunk = compileFunction(c, { params: [], body: thunkBody, line: stmt.line }, '<defer>');
      c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(thunk));
      c.emit(OP.LIST_APPEND, stmt.line);
      return;
    }
    case 'RunDefers': {
      c.emit(OP.GET_LOCAL, stmt.line, stmt.slot);
      c.emit(OP.RUN_DEFERS, stmt.line);
      return;
    }
    case 'Throw':
      compileExpr(c, stmt.value);
      c.emit(OP.THROW, stmt.line);
      return;
    default:
      throw new Error(`unknown statement type: ${stmt.type}`);
  }
}

function declareLetBinding(c, name, isConst, line) {
  if (isTopLevel(c)) {
    c.emit(OP.DEFINE_GLOBAL, line, c.chunk.constant(name), isConst ? 1 : 0);
  } else {
    const slot = declareLocal(c, name, isConst, line);
    c.emit(OP.DECLARE_LOCAL, line, slot);
  }
}

// If the value on top of the stack is nil and a default expression exists,
// replace it with the evaluated default. Leaves exactly one value on the stack.
function emitPatternDefault(c, defaultValue, line) {
  if (!defaultValue) return;
  c.emit(OP.DUP, line);
  c.emit(OP.CONST, line, c.chunk.constant(null));
  c.emit(OP.EQ, line);
  const keep = c.emit(OP.JUMP_IF_FALSE, line, 0);
  c.emit(OP.POP, line);
  compileExpr(c, defaultValue);
  c.chunk.code[keep].a = c.chunk.code.length;
}

// Binds one pattern element (`binding` = { pattern, default }) read from
// `sourceSlot` under `key`.
function emitPatternBinding(c, binding, key, sourceSlot, isConst, line) {
  if (binding.rest) {
    // `[a, ...rest] = xs`: the rest binding gets the slice of the source from
    // this position onwards (a list, or a string when destructuring a string).
    c.emit(OP.GET_LOCAL, line, sourceSlot);
    c.emit(OP.LIST_REST, line, key);
    emitPatternBindValue(c, binding.pattern, isConst, line);
    return;
  }
  c.emit(OP.GET_LOCAL, line, sourceSlot);
  c.emit(OP.CONST, line, c.chunk.constant(key));
  c.emit(OP.INDEX_GET_SOFT, line);
  emitPatternDefault(c, binding.default, line);
  emitPatternBindValue(c, binding.pattern, isConst, line);
}

// Binds a value already on the stack to a pattern (identifier or nested).
function emitPatternBindValue(c, pattern, isConst, line) {
  if (pattern.kind === 'ident') {
    declareLetBinding(c, pattern.name, isConst, line);
    return;
  }
  const tempSlot = declareLocal(c, `$destructure${c.tempCounter++}`, false, line);
  c.emit(OP.DECLARE_LOCAL, line, tempSlot);
  emitPatternChildren(c, pattern, tempSlot, isConst, line);
}

function emitPatternChildren(c, pattern, sourceSlot, isConst, line) {
  if (pattern.kind === 'list') {
    for (let i = 0; i < pattern.elements.length; i++) {
      emitPatternBinding(c, pattern.elements[i], i, sourceSlot, isConst, line);
    }
    return;
  }
  const excluded = [];
  for (const pair of pattern.pairs) {
    if (!pair.rest) excluded.push(pair.key);
  }
  for (const pair of pattern.pairs) {
    if (pair.rest) {
      // `{a, ...rest} = obj`: copy the source without the explicitly named keys.
      c.emit(OP.GET_LOCAL, line, sourceSlot);
      c.emit(OP.MAP_REST, line, c.chunk.constant(excluded));
      emitPatternBindValue(c, pair.binding.pattern, isConst, line);
      continue;
    }
    emitPatternBinding(c, pair.binding, pair.key, sourceSlot, isConst, line);
  }
}

function compileLet(c, stmt) {
  if (stmt.name !== null && stmt.name !== undefined) {
    if (isTopLevel(c)) {
      compileExpr(c, stmt.init);
      c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), stmt.isConst ? 1 : 0);
      return;
    }

    // The cell is created before the initializer runs so that a lambda stored in
    // the variable can refer to itself recursively ("let rec" style).
    const slot = declareLocal(c, stmt.name, stmt.isConst, stmt.line);
    c.emit(OP.NIL, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
    compileExpr(c, stmt.init);
    c.emit(OP.SET_LOCAL, stmt.line, slot);
    c.emit(OP.POP, stmt.line);
    return;
  }

  // Destructuring declaration: evaluate the initializer once into a hidden
  // local, then bind each pattern variable recursively. Nested patterns get
  // their own hidden locals; missing values are nil and can be replaced by
  // default expressions.
  const tempSlot = declareLocal(c, `$destructure${c.tempCounter++}`, false, stmt.line);
  compileExpr(c, stmt.init);
  c.emit(OP.DECLARE_LOCAL, stmt.line, tempSlot);
  emitPatternChildren(c, stmt.pattern, tempSlot, stmt.isConst, stmt.line);
}

function compileFnDecl(c, stmt) {
  if (isTopLevel(c)) {
    const fnChunk = compileFunction(c, stmt, stmt.name);
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
    c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), 0);
    return;
  }

  // Declare the local before compiling the body so recursion resolves to a cell.
  const slot = declareLocal(c, stmt.name, false, stmt.line);
  c.emit(OP.NIL, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  const fnChunk = compileFunction(c, stmt, stmt.name);
  c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  c.emit(OP.SET_LOCAL, stmt.line, slot);
  c.emit(OP.POP, stmt.line);
}

function compileFunction(c, node, name, options = {}) {
  const f = new FuncCompiler(c, name);
  // Static context: methods/getters/setters/field initializers declared with
  // `static` have no `this`, and `super.method(...)` must resolve static
  // methods. Nested closures inherit the flag unless they bind their own this.
  f.staticContext = options.thisName ? false : Boolean(options.staticContext) || Boolean(c.staticContext);
  const offset = options.thisName ? 1 : 0;
  const params = node.params;
  const hasRest = params.length > 0 && params[params.length - 1].rest === true;
  const fixedCount = hasRest ? params.length - 1 : params.length;

  let lastRequired = -1;
  for (let i = 0; i < fixedCount; i++) {
    if (params[i].default === null) lastRequired = i;
  }
  f.chunk.arity = fixedCount + offset;
  f.chunk.minArity = offset + lastRequired + 1;
  f.chunk.paramOffset = offset;
  f.chunk.restSlot = hasRest ? offset + fixedCount : -1;

  if (options.thisName) {
    f.locals.push({ name: options.thisName, depth: f.scopeDepth, slot: 0, isConst: false });
    if (f.locals.length > f.chunk.maxLocals) f.chunk.maxLocals = f.locals.length;
  }

  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    const isPattern = p.pattern && p.pattern.kind !== 'ident';
    if (!isPattern) {
      for (let j = f.locals.length - 1; j >= 0 && f.locals[j].depth === f.scopeDepth; j--) {
        if (f.locals[j].name === p.name) syntaxError(`duplicate parameter '${p.name}'`, node.line);
      }
    }
    // Pattern parameters live in a hidden local slot until they are
    // destructured in the prologue below.
    const localName = isPattern ? `$param${i}` : p.name;
    f.locals.push({ name: localName, depth: f.scopeDepth, slot: f.locals.length, isConst: false });
    if (f.locals.length > f.chunk.maxLocals) f.chunk.maxLocals = f.locals.length;
  }

  // Default-parameter prologue. `argc > offset + i` means the caller supplied
  // parameter i; otherwise evaluate the default expression (which may refer to
  // earlier parameters or `this`) and store it into the parameter's cell.
  // Pattern parameters are destructured right after their default so that later
  // defaults can refer to their bindings.
  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    const slot = offset + i;
    if (p.default !== null) {
      f.emit(OP.ARG_COUNT, node.line);
      f.emit(OP.CONST, node.line, f.chunk.constant(slot));
      f.emit(OP.GT, node.line);
      const skip = f.emit(OP.JUMP_IF_TRUE, node.line, 0);
      compileExpr(f, p.default);
      f.emit(OP.SET_LOCAL, node.line, slot);
      f.emit(OP.POP, node.line);
      f.chunk.code[skip].a = f.chunk.code.length;
    }
    if (p.pattern && p.pattern.kind !== 'ident') {
      emitPatternChildren(f, p.pattern, slot, false, node.line);
    }
  }

  if (hasDefer(node.body)) {
    // Functions with `defer` wrap their body in a synthetic try/finally; the
    // finally body runs the deferred closures (stored in a hidden list local).
    // Returns run it through the inline finally chain, exceptions through the
    // handler, and normal completion through the normal-completion path.
    const deferSlot = declareLocal(f, `$defers${f.tempCounter++}`, false, node.line);
    f.deferSlot = deferSlot;
    f.emit(OP.MAKE_LIST, node.line, 0);
    f.emit(OP.DECLARE_LOCAL, node.line, deferSlot);
    const finallyBlock = {
      type: 'Block',
      body: [{ type: 'RunDefers', slot: deferSlot, line: node.line }],
      line: node.line,
    };
    compileStmt(f, {
      type: 'Try',
      tryBlock: node.body,
      catchName: null,
      catchBlock: null,
      finallyBlock,
      line: node.line,
    });
    f.deferSlot = -1;
  } else {
    for (const s of node.body.body) compileStmt(f, s);
  }

  f.emit(OP.NIL, node.line);
  f.emit(OP.RETURN, node.line);
  return f.chunk;
}

// True if a function body contains a `defer` statement outside of any nested
// function/class body (those get their own function-level defer list).
function hasDefer(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(hasDefer);
  if (node.type === 'Defer') return true;
  if (node.type === 'FnDecl' || node.type === 'FnExpr' || node.type === 'ClassDecl' || node.type === 'ClassExpr') {
    return false;
  }
  for (const key of Object.keys(node)) {
    if (key === 'type' || key === 'line') continue;
    if (hasDefer(node[key])) return true;
  }
  return false;
}

// class Name { init(..) {..} method(..) {..} }
// Methods are closures with a hidden first parameter `this`. The class itself
// is a value holding a Map of methods; `init` is picked out as the constructor.
function compileClass(c, stmt) {
  const isGlobal = isTopLevel(c);
  let slot = -1;
  if (!isGlobal) {
    slot = declareLocal(c, stmt.name, false, stmt.line);
    c.emit(OP.NIL, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  }
  compileClassValue(c, stmt);
  if (isGlobal) {
    c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), 0);
  } else {
    c.emit(OP.SET_LOCAL, stmt.line, slot);
    c.emit(OP.POP, stmt.line);
  }
}

// Emits a class value (superclass, method/getter/setter maps and MAKE_CLASS)
// and leaves it on the stack. Used by class declarations and class expressions.
function compileClassValue(c, stmt) {
  const className = stmt.name || 'anonymous';
  // `extends EXPR`: evaluate the superclass once into a hidden local named
  // `super` (a keyword, so user code cannot collide with it), which methods
  // capture as an upvalue.
  let superScope = false;
  if (stmt.superclass) {
    c.scopeDepth++;
    superScope = true;
    compileExpr(c, stmt.superclass);
    const superSlot = declareLocal(c, 'super', false, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, superSlot);
    c.emit(OP.GET_LOCAL, stmt.line, superSlot); // value consumed by MAKE_CLASS
  } else {
    c.emit(OP.NIL, stmt.line);
  }

  const instanceMethods = stmt.methods.filter((m) => !m.isStatic && m.kind === 'method');
  const instanceGetters = stmt.methods.filter((m) => !m.isStatic && m.kind === 'get');
  const instanceSetters = stmt.methods.filter((m) => !m.isStatic && m.kind === 'set');

  for (const method of instanceMethods) {
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.${method.name}`,
      { thisName: 'this' },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, instanceMethods.length);

  for (const method of instanceGetters) {
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.get ${method.name}`,
      { thisName: 'this' },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, instanceGetters.length);

  for (const method of instanceSetters) {
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.set ${method.name}`,
      { thisName: 'this' },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, instanceSetters.length);

  // Instance field initializers are compiled as zero-argument closures (with
  // `this` bound) and stored in a name -> closure map; instantiate() runs them
  // before the constructor.
  const fieldInits = stmt.methods.filter((m) => m.kind === 'field' && !m.isStatic);
  for (const field of fieldInits) {
    const body = {
      type: 'Block',
      body: [{ type: 'Return', value: field.init, line: field.line }],
      line: field.line,
    };
    const fnChunk = compileFunction(
      c,
      { params: [], body, line: field.line },
      `${className}.field ${field.name}`,
      { thisName: 'this' },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(field.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, fieldInits.length);

  for (const method of stmt.methods) {
    if (!method.isStatic || method.kind !== 'method') continue;
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.${method.name}`,
      { staticContext: true },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  const staticCount = stmt.methods.filter((m) => m.isStatic && m.kind === 'method').length;
  c.emit(OP.MAKE_MAP, stmt.line, staticCount);

  const staticGetters = stmt.methods.filter((m) => m.isStatic && m.kind === 'get');
  for (const method of staticGetters) {
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.static get ${method.name}`,
      { staticContext: true },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, staticGetters.length);

  const staticSetters = stmt.methods.filter((m) => m.isStatic && m.kind === 'set');
  for (const method of staticSetters) {
    const fnChunk = compileFunction(
      c,
      { params: method.params, body: method.body, line: method.line },
      `${className}.static set ${method.name}`,
      { staticContext: true },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(method.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, staticSetters.length);

  // Static field initializers: zero-argument closures evaluated by MAKE_CLASS
  // when the class is created (no `this`, like static methods).
  const staticFields = stmt.methods.filter((m) => m.isStatic && m.kind === 'field');
  for (const field of staticFields) {
    const body = {
      type: 'Block',
      body: [{ type: 'Return', value: field.init, line: field.line }],
      line: field.line,
    };
    const fnChunk = compileFunction(
      c,
      { params: [], body, line: field.line },
      `${className}.static field ${field.name}`,
      { staticContext: true },
    );
    c.emit(OP.CONST, stmt.line, c.chunk.constant(field.name));
    c.emit(OP.CLOSURE, stmt.line, c.chunk.constant(fnChunk));
  }
  c.emit(OP.MAKE_MAP, stmt.line, staticFields.length);

  c.emit(OP.MAKE_CLASS, stmt.line, c.chunk.constant(className));
  if (superScope) endScope(c);
}

function compileImportSideEffect(c, stmt) {
  // `import "./mod.loom";`: evaluate the module and drop its exports map.
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  c.emit(OP.POP, stmt.line);
}

function compileImport(c, stmt) {
  // Bind a copy of the module's exports map (same as `import * as ns from`).
  c.emit(OP.MAKE_MAP, stmt.line, 0);
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  c.emit(OP.MAP_SPREAD, stmt.line);
  if (isTopLevel(c)) {
    c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), 0);
  } else {
    const slot = declareLocal(c, stmt.name, false, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  }
}

function compileImportNamespace(c, stmt) {
  // Namespace imports bind a copy of the module's exports map, so mutating it
  // cannot affect the module (or other importers).
  c.emit(OP.MAKE_MAP, stmt.line, 0);
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  c.emit(OP.MAP_SPREAD, stmt.line);
  if (isTopLevel(c)) {
    c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), 0);
  } else {
    const slot = declareLocal(c, stmt.name, false, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  }
}

function compileImportDefault(c, stmt) {
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  const tempSlot = declareLocal(c, `$import${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, tempSlot);
  c.emit(OP.GET_LOCAL, stmt.line, tempSlot);
  c.emit(OP.CONST, stmt.line, c.chunk.constant('default'));
  c.emit(OP.INDEX_GET, stmt.line);
  if (isTopLevel(c)) {
    c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(stmt.name), 0);
  } else {
    const slot = declareLocal(c, stmt.name, false, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  }
}

function compileExportDefault(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  if (c.exports.some((e) => e.name === 'default')) {
    syntaxError("duplicate export 'default'", stmt.line);
  }
  compileExpr(c, stmt.expr);
  const slot = declareLocal(c, `$default${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  c.exports.push({ name: 'default', slot });
}

function compileExportDefaultDecl(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  if (c.exports.some((e) => e.name === 'default')) {
    syntaxError("duplicate export 'default'", stmt.line);
  }
  const decl = stmt.decl;
  if (decl.name === null || decl.name === undefined) {
    syntaxError('export default declaration needs a name', stmt.line);
  }
  // Compile the declaration normally (so the name is also bound locally, which
  // makes recursive functions work), then export it under "default".
  compileStmt(c, decl);
  const local = resolveLocal(c, decl.name);
  if (!local) syntaxError(`cannot export '${decl.name}'`, stmt.line);
  c.exports.push({ name: 'default', slot: local.slot });
}

function compileImportDefaultNamed(c, stmt) {
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  const tempSlot = declareLocal(c, `$import${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, tempSlot);
  c.emit(OP.GET_LOCAL, stmt.line, tempSlot);
  c.emit(OP.CONST, stmt.line, c.chunk.constant('default'));
  c.emit(OP.INDEX_GET, stmt.line);
  bindImportName(c, stmt.name, stmt.line);
  for (const { name, local } of stmt.names) {
    c.emit(OP.GET_LOCAL, stmt.line, tempSlot);
    c.emit(OP.CONST, stmt.line, c.chunk.constant(name));
    c.emit(OP.INDEX_GET, stmt.line);
    bindImportName(c, local, stmt.line);
  }
}

// Binds an imported value (already on the stack) to a global or a local.
function bindImportName(c, name, line) {
  if (isTopLevel(c)) {
    c.emit(OP.DEFINE_GLOBAL, line, c.chunk.constant(name), 0);
  } else {
    const slot = declareLocal(c, name, false, line);
    c.emit(OP.DECLARE_LOCAL, line, slot);
  }
}

function compileImportNamed(c, stmt) {
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  const tempName = `$import${c.tempCounter++}`;
  const tempSlot = declareLocal(c, tempName, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, tempSlot);
  for (const { name, local } of stmt.names) {
    c.emit(OP.GET_LOCAL, stmt.line, tempSlot);
    c.emit(OP.CONST, stmt.line, c.chunk.constant(name));
    c.emit(OP.INDEX_GET, stmt.line);
    if (isTopLevel(c)) {
      c.emit(OP.DEFINE_GLOBAL, stmt.line, c.chunk.constant(local), 0);
    } else {
      const slot = declareLocal(c, local, false, stmt.line);
      c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
    }
  }
}

function compileExportList(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  for (const { name, exported } of stmt.names) {
    const local = resolveLocal(c, name);
    if (!local) syntaxError(`cannot export '${name}'`, stmt.line);
    if (c.exports.some((e) => e.name === exported)) {
      syntaxError(`duplicate export '${exported}'`, stmt.line);
    }
    c.exports.push({ name: exported, slot: local.slot });
  }
}

function compileExportFrom(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  const tempSlot = declareLocal(c, `$reimport${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, tempSlot);
  for (const { name, exported } of stmt.names) {
    if (c.exports.some((e) => e.name === exported)) {
      syntaxError(`duplicate export '${exported}'`, stmt.line);
    }
    c.emit(OP.GET_LOCAL, stmt.line, tempSlot);
    c.emit(OP.CONST, stmt.line, c.chunk.constant(name));
    c.emit(OP.INDEX_GET, stmt.line);
    const slot = declareLocal(c, `$reexport${c.tempCounter++}`, false, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
    c.exports.push({ name: exported, slot });
  }
}

function compileExportAllAs(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  if (c.exports.some((e) => e.name === stmt.name)) {
    syntaxError(`duplicate export '${stmt.name}'`, stmt.line);
  }
  // Export a copy of the target module's exports map under `stmt.name`.
  c.emit(OP.MAKE_MAP, stmt.line, 0);
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  c.emit(OP.MAP_SPREAD, stmt.line);
  const slot = declareLocal(c, `$reexportns${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  c.exports.push({ name: stmt.name, slot });
}

function compileExportAll(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }
  c.emit(
    OP.IMPORT,
    stmt.line,
    c.chunk.constant(stmt.specifier),
    c.chunk.constant(c.moduleBase || ''),
  );
  const slot = declareLocal(c, `$reexportall${c.tempCounter++}`, false, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, slot);
  c.reexportSlots.push(slot);
}

function compileExport(c, stmt) {
  if (!(c.moduleRoot && c.parent === null && c.scopeDepth === 1)) {
    syntaxError("'export' is only allowed at the top level of a module", stmt.line);
  }

  const decl = stmt.decl;
  if (decl.type === 'DeclList') {
    // `export let a = 1, b = 2;` exports each declared name.
    for (const item of decl.decls) {
      compileExport(c, { type: 'Export', decl: item, line: stmt.line });
    }
    return;
  }
  let name;
  if (decl.type === 'Let') name = decl.name;
  else if (decl.type === 'FnDecl') name = decl.name;
  else if (decl.type === 'ClassDecl') name = decl.name;
  else syntaxError('expected a declaration after export', stmt.line);
  if (name === null || name === undefined) {
    syntaxError('export expects a simple name', stmt.line);
  }

  compileStmt(c, decl);

  if (c.exports.some((e) => e.name === name)) {
    syntaxError(`duplicate export '${name}'`, stmt.line);
  }
  const local = resolveLocal(c, name);
  if (!local) syntaxError(`cannot export '${name}'`, stmt.line);
  c.exports.push({ name, slot: local.slot });
}

function compileIf(c, stmt) {
  compileExpr(c, stmt.cond);
  const jumpFalse = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);
  compileStmt(c, stmt.then);

  if (stmt.else) {
    const jumpEnd = c.emit(OP.JUMP, stmt.line, 0);
    c.chunk.code[jumpFalse].a = c.chunk.code.length;
    compileStmt(c, stmt.else);
    c.chunk.code[jumpEnd].a = c.chunk.code.length;
  } else {
    c.chunk.code[jumpFalse].a = c.chunk.code.length;
  }
}

// Creates a loop/switch context. If the loop was preceded by `label:`, the
// pending label is attached so `break label` / `continue label` can find it.
function makeLoopContext(c, handlerDepth, continueTarget, extra = null) {
  const ctx = { breaks: [], continues: [], handlerDepth, continueTarget, ...(extra || {}) };
  if (c.pendingLabel !== null) {
    ctx.label = c.pendingLabel;
    c.pendingLabel = null;
  }
  return ctx;
}

// A labeled block: `name: { ... }`. `break name;` jumps past the block; the
// block is not a loop, so `continue` (labeled or not) skips it.
function compileLabeledBlock(c, stmt) {
  const ctx = makeLoopContext(c, c.handlerDepth, null, { isBlock: true });
  c.loops.push(ctx);
  compileStmt(c, stmt.stmt);
  c.loops.pop();
  const end = c.chunk.code.length;
  for (const j of ctx.breaks) c.chunk.code[j].a = end;
}

function compileWhile(c, stmt) {
  const start = c.chunk.code.length;
  compileExpr(c, stmt.cond);
  const jumpFalse = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);

  const ctx = makeLoopContext(c, c.handlerDepth, start);
  c.loops.push(ctx);
  compileStmt(c, stmt.body);
  c.loops.pop();

  c.emit(OP.JUMP, stmt.line, start);
  const end = c.chunk.code.length;
  c.chunk.code[jumpFalse].a = end;
  for (const j of ctx.breaks) c.chunk.code[j].a = end;
}

// C-style `for (init; cond; update) body`. The init declaration (if any) lives
// in a scope that wraps the whole loop. Note that the loop variable is a single
// cell shared by all iterations (like JS `var`); create a fresh local inside
// the body if each iteration needs its own capture.
function compileFor(c, stmt) {
  c.scopeDepth++;
  if (stmt.init) compileStmt(c, stmt.init);

  const condPos = c.chunk.code.length;
  let jumpFalse = -1;
  if (stmt.cond) {
    compileExpr(c, stmt.cond);
    jumpFalse = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);
  }

  const ctx = makeLoopContext(c, c.handlerDepth, null);
  c.loops.push(ctx);
  compileStmt(c, stmt.body);
  c.loops.pop();

  const updatePos = c.chunk.code.length;
  ctx.continueTarget = updatePos;
  for (const j of ctx.continues) c.chunk.code[j].a = updatePos;
  if (stmt.update) {
    compileExpr(c, stmt.update);
    c.emit(OP.POP, stmt.line);
  }
  c.emit(OP.JUMP, stmt.line, condPos);

  const end = c.chunk.code.length;
  if (jumpFalse >= 0) c.chunk.code[jumpFalse].a = end;
  for (const j of ctx.breaks) c.chunk.code[j].a = end;
  endScope(c);
}

function compileDoWhile(c, stmt) {
  const start = c.chunk.code.length;
  const ctx = makeLoopContext(c, c.handlerDepth, null);
  c.loops.push(ctx);
  compileStmt(c, stmt.body);
  c.loops.pop();

  ctx.continueTarget = c.chunk.code.length;
  for (const j of ctx.continues) c.chunk.code[j].a = ctx.continueTarget;

  compileExpr(c, stmt.cond);
  c.emit(OP.JUMP_IF_TRUE, stmt.line, start);

  const end = c.chunk.code.length;
  for (const j of ctx.breaks) c.chunk.code[j].a = end;
}

// switch (x) { case ...: statements ... default: statements }
//
// The discriminator is evaluated once into a hidden local. Dispatch code is
// emitted first: for every test, compare the discriminator and jump to that
// case group's body. Case bodies follow in source order and fall through
// naturally; `break` jumps past the end of the switch.
function compileSwitch(c, stmt) {
  c.scopeDepth++;
  const discSlot = c.locals.length;
  c.locals.push({ name: '$switch', depth: c.scopeDepth, slot: discSlot, isConst: false });
  if (c.locals.length > c.chunk.maxLocals) c.chunk.maxLocals = c.locals.length;

  compileExpr(c, stmt.disc);
  c.emit(OP.DECLARE_LOCAL, stmt.line, discSlot);

  let defaultIndex = -1;
  for (let i = 0; i < stmt.cases.length; i++) {
    if (stmt.cases[i].isDefault) defaultIndex = i;
  }

  const testJumps = [];
  for (let i = 0; i < stmt.cases.length; i++) {
    const guard = stmt.cases[i].guard;
    for (const test of stmt.cases[i].tests) {
      c.emit(OP.GET_LOCAL, stmt.line, discSlot);
      compileExpr(c, test);
      c.emit(OP.EQ, stmt.line);
      if (guard) {
        // `case v when cond:`: the guard is only evaluated after the
        // discriminant equals `v`; a false guard continues with the next test.
        const skipGuard = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);
        compileExpr(c, guard);
        const guardFailed = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);
        const jump = c.emit(OP.JUMP, stmt.line, 0);
        testJumps.push({ jump, caseIndex: i });
        const nextTest = c.chunk.code.length;
        c.chunk.code[skipGuard].a = nextTest;
        c.chunk.code[guardFailed].a = nextTest;
      } else {
        const jump = c.emit(OP.JUMP_IF_TRUE, stmt.line, 0);
        testJumps.push({ jump, caseIndex: i });
      }
    }
  }
  const fallbackJump = c.emit(OP.JUMP, stmt.line, 0);

  const ctx = makeLoopContext(c, c.handlerDepth, null, { isSwitch: true });
  c.loops.push(ctx);
  const entryIndex = new Array(stmt.cases.length).fill(-1);
  for (let i = 0; i < stmt.cases.length; i++) {
    entryIndex[i] = c.chunk.code.length;
    c.scopeDepth++;
    for (const s of stmt.cases[i].body) compileStmt(c, s);
    endScope(c);
  }
  c.loops.pop();

  const end = c.chunk.code.length;
  c.chunk.code[fallbackJump].a = defaultIndex >= 0 ? entryIndex[defaultIndex] : end;
  for (const { jump, caseIndex } of testJumps) {
    c.chunk.code[jump].a = entryIndex[caseIndex];
  }
  for (const j of ctx.breaks) c.chunk.code[j].a = end;

  endScope(c); // discriminator scope
}

function compileForIn(c, stmt) {
  c.scopeDepth++;
  const iterSlot = c.locals.length;
  c.locals.push({ name: '$iter', depth: c.scopeDepth, slot: iterSlot, isConst: false });
  const indexSlot = c.locals.length;
  c.locals.push({ name: '$index', depth: c.scopeDepth, slot: indexSlot, isConst: false });
  if (c.locals.length > c.chunk.maxLocals) c.chunk.maxLocals = c.locals.length;

  compileExpr(c, stmt.iterable);
  // Custom iterables: instances with an `iter` method are expanded first.
  c.emit(OP.ITER_PREP, stmt.line);
  // Maps and instances are snapshotted once (keys for single-variable loops,
  // [key, value] pairs for `for (k, v in ...)`), which keeps iteration O(n).
  c.emit(stmt.valueName ? OP.ITER_ENTRIES : OP.ITER_KEYS, stmt.line);
  c.emit(OP.DECLARE_LOCAL, stmt.line, iterSlot);
  c.emit(OP.CONST, stmt.line, c.chunk.constant(0));
  c.emit(OP.DECLARE_LOCAL, stmt.line, indexSlot);

  const loopStart = c.chunk.code.length;
  // if (index < len(iterable)) continue else break
  c.emit(OP.GET_LOCAL, stmt.line, indexSlot);
  c.emit(OP.GET_LOCAL, stmt.line, iterSlot);
  c.emit(OP.LEN, stmt.line);
  c.emit(OP.LT, stmt.line);
  const jumpEnd = c.emit(OP.JUMP_IF_FALSE, stmt.line, 0);

  const eachName = stmt.pattern ? `$each${c.tempCounter++}` : stmt.name;
  const isConst = Boolean(stmt.isConst);
  const varSlot = declareLocal(c, eachName, isConst, stmt.line);
  if (stmt.pattern) {
    // Pattern loop variable: read the element into a hidden cell, then
    // destructure it into fresh bindings for this iteration.
    c.emit(OP.GET_LOCAL, stmt.line, iterSlot);
    c.emit(OP.GET_LOCAL, stmt.line, indexSlot);
    c.emit(OP.ITER_GET, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, varSlot);
    emitPatternChildren(c, stmt.pattern, varSlot, isConst, stmt.line);
  } else if (stmt.valueName) {
    const valueSlot = declareLocal(c, stmt.valueName, isConst, stmt.line);
    // ITER_PAIR pushes (key/index, value/element) with the value on top.
    c.emit(OP.GET_LOCAL, stmt.line, iterSlot);
    c.emit(OP.GET_LOCAL, stmt.line, indexSlot);
    c.emit(OP.ITER_PAIR, stmt.line);
    c.emit(OP.DECLARE_LOCAL, stmt.line, valueSlot);
    c.emit(OP.DECLARE_LOCAL, stmt.line, varSlot);
  } else {
    c.emit(OP.GET_LOCAL, stmt.line, iterSlot);
    c.emit(OP.GET_LOCAL, stmt.line, indexSlot);
    c.emit(OP.ITER_GET, stmt.line);
    // A fresh cell per iteration gives each iteration its own loop variable.
    c.emit(OP.DECLARE_LOCAL, stmt.line, varSlot);
  }

  const ctx = makeLoopContext(c, c.handlerDepth, null);
  c.loops.push(ctx);
  compileStmt(c, stmt.body);
  c.loops.pop();

  ctx.continueTarget = c.chunk.code.length;
  for (const j of ctx.continues) c.chunk.code[j].a = ctx.continueTarget;

  c.emit(OP.GET_LOCAL, stmt.line, indexSlot);
  c.emit(OP.CONST, stmt.line, c.chunk.constant(1));
  c.emit(OP.ADD, stmt.line);
  c.emit(OP.SET_LOCAL, stmt.line, indexSlot);
  c.emit(OP.POP, stmt.line);
  c.emit(OP.JUMP, stmt.line, loopStart);

  const end = c.chunk.code.length;
  c.chunk.code[jumpEnd].a = end;
  for (const j of ctx.breaks) c.chunk.code[j].a = end;

  endScope(c); // drops $iter, $index and the loop variable
}

function compileTry(c, stmt) {
  if (!stmt.finallyBlock) {
    compileTryCatch(c, stmt);
    return;
  }
  compileTryFinally(c, stmt);
}

function compileTryCatch(c, stmt) {
  c.scopeDepth++;

  const tryIns = c.emit(OP.TRY, stmt.line, 0, 0);
  c.handlerDepth++;
  compileStmt(c, stmt.tryBlock);
  c.handlerDepth--;
  c.emit(OP.POP_HANDLER, stmt.line);
  const jumpEnd = c.emit(OP.JUMP, stmt.line, 0);

  const catchTarget = c.chunk.code.length;
  c.chunk.code[tryIns].a = catchTarget;

  const bindingName = stmt.catchName ?? `$catch${c.tempCounter++}`;
  const slot = declareLocal(c, bindingName, false, stmt.line);
  c.chunk.code[tryIns].b = slot;
  if (stmt.catchPattern) emitPatternChildren(c, stmt.catchPattern, slot, false, stmt.line);

  compileStmt(c, stmt.catchBlock);
  c.chunk.code[jumpEnd].a = c.chunk.code.length;

  endScope(c);
}

// try / catch? / finally
//
// Layout (H = handler depth on entry):
//
//   TRY_FINALLY Lerr, errSlot        ; H -> H+1
//     [TRY Lcatch, catchSlot]        ; optional, H+1 -> H+2
//       try block
//     POP_HANDLER; JUMP afterCatch
//   Lcatch: (catch var scope) catch block
//   afterCatch:
//   POP_HANDLER                      ; H+1 -> H
//   finally block                    ; normal path
//   JUMP end
//   Lerr: finally block; RETHROW errSlot
//   end:
//
// The raw error object is stored in errSlot by the TRY_FINALLY handler, so the
// rethrow keeps the original error kind and stack trace.
function compileTryFinally(c, stmt) {
  c.scopeDepth++;
  const errSlot = c.locals.length;
  c.locals.push({ name: '$err', depth: c.scopeDepth, slot: errSlot, isConst: false });
  if (c.locals.length > c.chunk.maxLocals) c.chunk.maxLocals = c.locals.length;

  const tryFinally = c.emit(OP.TRY_FINALLY, stmt.line, 0, errSlot);
  c.handlerDepth++;
  c.finallyStack.push({ block: stmt.finallyBlock, handlerDepth: c.handlerDepth });

  if (stmt.catchBlock) {
    const tryCatch = c.emit(OP.TRY, stmt.line, 0, 0);
    c.handlerDepth++;
    compileStmt(c, stmt.tryBlock);
    c.handlerDepth--;
    c.emit(OP.POP_HANDLER, stmt.line);
    const jumpAfterCatch = c.emit(OP.JUMP, stmt.line, 0);

    c.chunk.code[tryCatch].a = c.chunk.code.length;
    c.scopeDepth++;
    const bindingName = stmt.catchName ?? `$catch${c.tempCounter++}`;
    const catchSlot = declareLocal(c, bindingName, false, stmt.line);
    c.chunk.code[tryCatch].b = catchSlot;
    if (stmt.catchPattern) emitPatternChildren(c, stmt.catchPattern, catchSlot, false, stmt.line);
    compileStmt(c, stmt.catchBlock);
    endScope(c);

    c.chunk.code[jumpAfterCatch].a = c.chunk.code.length;
  } else {
    compileStmt(c, stmt.tryBlock);
  }

  // Normal completion.
  c.handlerDepth--;
  c.emit(OP.POP_HANDLER, stmt.line);
  c.finallyStack.pop();
  compileStmt(c, stmt.finallyBlock);
  const jumpEnd = c.emit(OP.JUMP, stmt.line, 0);

  // Exceptional completion.
  c.chunk.code[tryFinally].a = c.chunk.code.length;
  compileStmt(c, stmt.finallyBlock);
  c.emit(OP.RETHROW, stmt.line, errSlot);

  c.chunk.code[jumpEnd].a = c.chunk.code.length;
  endScope(c); // errSlot scope
}

// ------------------------------------------------------------- expressions

function compileExpr(c, node) {
  switch (node.type) {
    case 'Sequence': {
      // Comma list in a for-header: evaluate left to right, keep the last value.
      for (let i = 0; i < node.expressions.length; i++) {
        compileExpr(c, node.expressions[i]);
        if (i < node.expressions.length - 1) c.emit(OP.POP, node.line);
      }
      return;
    }
    case 'NumberLit':
      c.emit(OP.CONST, node.line, c.chunk.constant(node.value));
      return;
    case 'StringLit':
      c.emit(OP.CONST, node.line, c.chunk.constant(node.value));
      return;
    case 'Template': {
      // "" + part1 + part2 ... ; ADD stringifies any non-string operand.
      c.emit(OP.CONST, node.line, c.chunk.constant(''));
      for (const part of node.parts) {
        compileExpr(c, part);
        c.emit(OP.ADD, node.line);
      }
      return;
    }
    case 'BoolLit':
      c.emit(node.value ? OP.TRUE : OP.FALSE, node.line);
      return;
    case 'NilLit':
      c.emit(OP.NIL, node.line);
      return;
    case 'Ident': {
      const r = resolve(c, node.name);
      if (r.kind === 'local') c.emit(OP.GET_LOCAL, node.line, r.slot);
      else if (r.kind === 'upvalue') c.emit(OP.GET_UPVALUE, node.line, r.index);
      else c.emit(OP.GET_GLOBAL, node.line, c.chunk.constant(node.name));
      return;
    }
    case 'ListLit': {
      const hasSpread = node.elements.some((el) => el.type === 'Spread');
      if (!hasSpread) {
        for (const el of node.elements) compileExpr(c, el);
        c.emit(OP.MAKE_LIST, node.line, node.elements.length);
        return;
      }
      c.emit(OP.MAKE_LIST, node.line, 0);
      for (const el of node.elements) {
        if (el.type === 'Spread') {
          compileExpr(c, el.argument);
          c.emit(OP.LIST_SPREAD, el.line);
        } else {
          compileExpr(c, el);
          c.emit(OP.LIST_APPEND, node.line);
        }
      }
      return;
    }
    case 'MapLit': {
      const hasSpread = node.pairs.some((pair) => pair.spread === true);
      if (!hasSpread) {
        for (const pair of node.pairs) {
          compileExpr(c, pair.key);
          compileExpr(c, pair.value);
        }
        c.emit(OP.MAKE_MAP, node.line, node.pairs.length);
        return;
      }
      c.emit(OP.MAKE_MAP, node.line, 0);
      for (const pair of node.pairs) {
        if (pair.spread) {
          compileExpr(c, pair.argument);
          c.emit(OP.MAP_SPREAD, pair.line);
        } else {
          c.emit(OP.DUP, node.line);
          compileExpr(c, pair.key);
          compileExpr(c, pair.value);
          c.emit(OP.INDEX_SET, node.line);
          c.emit(OP.POP, node.line);
        }
      }
      return;
    }
    case 'Unary':
      compileExpr(c, node.operand);
      if (node.op === '-') c.emit(OP.NEG, node.line);
      else if (node.op === '~') c.emit(OP.BIT_NOT, node.line);
      else c.emit(OP.NOT, node.line);
      return;
    case 'Binary': {
      const op = BINARY_OPS[node.op];
      if (op === undefined) throw new Error(`unknown binary operator: ${node.op}`);
      compileExpr(c, node.left);
      compileExpr(c, node.right);
      c.emit(op, node.line);
      return;
    }
    case 'Logical': {
      compileExpr(c, node.left);
      c.emit(OP.DUP, node.line);
      const jump = c.emit(node.op === 'and' ? OP.JUMP_IF_FALSE : OP.JUMP_IF_TRUE, node.line, 0);
      c.emit(OP.POP, node.line);
      compileExpr(c, node.right);
      c.chunk.code[jump].a = c.chunk.code.length;
      return;
    }
    case 'Nullish': {
      compileExpr(c, node.left);
      c.emit(OP.DUP, node.line);
      c.emit(OP.CONST, node.line, c.chunk.constant(null));
      c.emit(OP.EQ, node.line);
      const jump = c.emit(OP.JUMP_IF_FALSE, node.line, 0);
      c.emit(OP.POP, node.line);
      compileExpr(c, node.right);
      c.chunk.code[jump].a = c.chunk.code.length;
      return;
    }
    case 'OptionalProp':
    case 'OptionalIndex': {
      compileExpr(c, node.object);
      c.emit(OP.DUP, node.line);
      c.emit(OP.CONST, node.line, c.chunk.constant(null));
      c.emit(OP.EQ, node.line);
      const get = c.emit(OP.JUMP_IF_FALSE, node.line, 0);
      c.emit(OP.POP, node.line);
      c.emit(OP.NIL, node.line);
      const end = c.emit(OP.JUMP, node.line, 0);
      c.chunk.code[get].a = c.chunk.code.length;
      if (node.type === 'OptionalProp') {
        c.emit(OP.GET_PROP, node.line, c.chunk.constant(node.name));
      } else {
        compileExpr(c, node.index);
        c.emit(OP.INDEX_GET, node.line);
      }
      c.chunk.code[end].a = c.chunk.code.length;
      return;
    }
    case 'Assign':
      compileAssign(c, node);
      return;
    case 'Conditional': {
      compileExpr(c, node.cond);
      const jumpFalse = c.emit(OP.JUMP_IF_FALSE, node.line, 0);
      compileExpr(c, node.then);
      const jumpEnd = c.emit(OP.JUMP, node.line, 0);
      c.chunk.code[jumpFalse].a = c.chunk.code.length;
      compileExpr(c, node.else);
      c.chunk.code[jumpEnd].a = c.chunk.code.length;
      return;
    }
    case 'CompareChain': {
      // `a < b < c`: every operand is evaluated once, the comparisons are
      // short-circuiting, and the result is a boolean.
      const slots = [];
      const emitOperand = (operand) => {
        compileExpr(c, operand);
        const slot = declareLocal(c, `$cmp${c.tempCounter++}`, false, node.line);
        c.emit(OP.DECLARE_LOCAL, node.line, slot);
        slots.push(slot);
      };
      emitOperand(node.operands[0]);
      const falseJumps = [];
      for (let i = 0; i < node.ops.length; i++) {
        emitOperand(node.operands[i + 1]);
        c.emit(OP.GET_LOCAL, node.line, slots[i]);
        c.emit(OP.GET_LOCAL, node.line, slots[i + 1]);
        c.emit(BINARY_OPS[node.ops[i]], node.line);
        falseJumps.push(c.emit(OP.JUMP_IF_FALSE, node.line, 0));
      }
      c.emit(OP.CONST, node.line, c.chunk.constant(true));
      const endJump = c.emit(OP.JUMP, node.line, 0);
      const falseLabel = c.chunk.code.length;
      c.emit(OP.CONST, node.line, c.chunk.constant(false));
      c.chunk.code[endJump].a = c.chunk.code.length;
      for (const jump of falseJumps) c.chunk.code[jump].a = falseLabel;
      return;
    }

    case 'Call': {
      const callee = node.callee;
      const hasSpread = node.args.some((arg) => arg.type === 'Spread');
      if (hasSpread && isSuperCall(node)) {
        syntaxError('spread arguments are not supported in super calls', node.line);
      }
      if (callee.type === 'Ident' && callee.name === 'super') {
        // super(args): call the superclass constructor (method `init`) with
        // `this` prepended. A missing `init` is a no-op at runtime.
        if (c.staticContext) {
          syntaxError("'super(...)' is not allowed in a static method", node.line);
        }
        compileIdentRead(c, callee);
        c.emit(OP.GET_METHOD, node.line, c.chunk.constant('init'));
        compileIdentRead(c, { name: 'this', line: node.line });
        for (const arg of node.args) compileExpr(c, arg);
        c.emit(OP.CALL, node.line, node.args.length + 1);
        return;
      }
      if (
        callee.type === 'Prop' &&
        callee.object.type === 'Ident' &&
        callee.object.name === 'super'
      ) {
        // super.method(args): resolve the method on the superclass (walking
        // its own chain), then call it with `this` as the first argument.
        // In a static context there is no `this`: resolve a static method and
        // pass no receiver.
        compileIdentRead(c, callee.object);
        c.emit(OP.GET_METHOD, node.line, c.chunk.constant(callee.name), c.staticContext ? 1 : 0);
        if (!c.staticContext) {
          compileIdentRead(c, { name: 'this', line: node.line });
        }
        for (const arg of node.args) compileExpr(c, arg);
        c.emit(OP.CALL, node.line, node.args.length + (c.staticContext ? 0 : 1));
        return;
      }
      if (node.optional) {
        // `f?.(args)`: if the callee is nil the call (and its arguments) is
        // skipped and the result is nil.
        compileExpr(c, callee);
        c.emit(OP.DUP, node.line);
        c.emit(OP.CONST, node.line, c.chunk.constant(null));
        c.emit(OP.EQ, node.line);
        const doCall = c.emit(OP.JUMP_IF_FALSE, node.line, 0);
        c.emit(OP.POP, node.line);
        c.emit(OP.NIL, node.line);
        const endCall = c.emit(OP.JUMP, node.line, 0);
        c.chunk.code[doCall].a = c.chunk.code.length;
        if (hasSpread) {
          c.emit(OP.MAKE_LIST, node.line, 0);
          for (const arg of node.args) {
            if (arg.type === 'Spread') {
              compileExpr(c, arg.argument);
              c.emit(OP.LIST_SPREAD, arg.line);
            } else {
              compileExpr(c, arg);
              c.emit(OP.LIST_APPEND, node.line);
            }
          }
          c.emit(OP.CALL_SPREAD, node.line, 0);
        } else {
          for (const arg of node.args) compileExpr(c, arg);
          c.emit(OP.CALL, node.line, node.args.length);
        }
        c.chunk.code[endCall].a = c.chunk.code.length;
        return;
      }

      if (callee.type === 'OptionalProp' || callee.type === 'OptionalIndex') {
        // Optional call: if the base is nil the whole call (including argument
        // evaluation) is skipped and the result is nil.
        compileExpr(c, callee.object);
        c.emit(OP.DUP, node.line);
        c.emit(OP.CONST, node.line, c.chunk.constant(null));
        c.emit(OP.EQ, node.line);
        const doCall = c.emit(OP.JUMP_IF_FALSE, node.line, 0);
        c.emit(OP.POP, node.line);
        c.emit(OP.NIL, node.line);
        const endCall = c.emit(OP.JUMP, node.line, 0);
        c.chunk.code[doCall].a = c.chunk.code.length;

        if (callee.type === 'OptionalProp') {
          c.emit(OP.GET_PROP, node.line, c.chunk.constant(callee.name));
        } else {
          compileExpr(c, callee.index);
          c.emit(OP.INDEX_GET, node.line);
        }
        if (hasSpread) {
          c.emit(OP.MAKE_LIST, node.line, 0);
          for (const arg of node.args) {
            if (arg.type === 'Spread') {
              compileExpr(c, arg.argument);
              c.emit(OP.LIST_SPREAD, arg.line);
            } else {
              compileExpr(c, arg);
              c.emit(OP.LIST_APPEND, node.line);
            }
          }
          c.emit(OP.CALL_SPREAD, node.line, 0);
        } else {
          for (const arg of node.args) compileExpr(c, arg);
          c.emit(OP.CALL, node.line, node.args.length);
        }
        c.chunk.code[endCall].a = c.chunk.code.length;
        return;
      }

      if (hasSpread) {
        // Build the argument list at runtime: [callee, list] + CALL_SPREAD.
        compileExpr(c, node.callee);
        c.emit(OP.MAKE_LIST, node.line, 0);
        for (const arg of node.args) {
          if (arg.type === 'Spread') {
            compileExpr(c, arg.argument);
            c.emit(OP.LIST_SPREAD, arg.line);
          } else {
            compileExpr(c, arg);
            c.emit(OP.LIST_APPEND, node.line);
          }
        }
        c.emit(OP.CALL_SPREAD, node.line, 0);
        return;
      }

      compileExpr(c, node.callee);
      for (const arg of node.args) compileExpr(c, arg);
      c.emit(OP.CALL, node.line, node.args.length);
      return;
    }
    case 'Index':
      compileExpr(c, node.object);
      compileExpr(c, node.index);
      c.emit(OP.INDEX_GET, node.line);
      return;
    case 'Prop':
      if (node.object.type === 'Ident' && node.object.name === 'super') {
        // `super.x` read: resolve on the superclass (getter, then method, or
        // the static variants in a static context).
        compileIdentRead(c, node.object);
        if (c.staticContext) {
          c.emit(OP.SUPER_PROP, node.line, c.chunk.constant(node.name), 1);
        } else {
          compileIdentRead(c, { name: 'this', line: node.line });
          c.emit(OP.SUPER_PROP, node.line, c.chunk.constant(node.name), 0);
        }
        return;
      }
      compileExpr(c, node.object);
      c.emit(OP.GET_PROP, node.line, c.chunk.constant(node.name));
      return;
    case 'Update': {
      // `x++` / `++x` / `obj.x--` / `list[i]++`. Prefix yields the new value,
      // postfix yields the old value.
      const delta = node.op === '++' ? OP.ADD : OP.SUB;
      const target = node.target;
      if (target.type === 'Ident') {
        const r = resolve(c, target.name);
        if (r.isConst) syntaxError(`cannot assign to constant '${target.name}'`, node.line);
        compileIdentRead(c, target);
        if (!node.prefix) c.emit(OP.DUP, node.line);
        c.emit(OP.CONST, node.line, c.chunk.constant(1));
        c.emit(delta, node.line);
        emitIdentStore(c, target.name, r, node.line);
        if (!node.prefix) c.emit(OP.POP, node.line);
        return;
      }
      if (target.type === 'Index') {
        const objSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
        compileExpr(c, target.object);
        c.emit(OP.DECLARE_LOCAL, node.line, objSlot);
        const idxSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
        compileExpr(c, target.index);
        c.emit(OP.DECLARE_LOCAL, node.line, idxSlot);
        const oldSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
        c.emit(OP.GET_LOCAL, node.line, objSlot);
        c.emit(OP.GET_LOCAL, node.line, idxSlot);
        c.emit(OP.INDEX_GET, node.line);
        c.emit(OP.DECLARE_LOCAL, node.line, oldSlot);
        c.emit(OP.GET_LOCAL, node.line, objSlot);
        c.emit(OP.GET_LOCAL, node.line, idxSlot);
        c.emit(OP.GET_LOCAL, node.line, oldSlot);
        c.emit(OP.CONST, node.line, c.chunk.constant(1));
        c.emit(delta, node.line);
        c.emit(OP.INDEX_SET, node.line);
        if (!node.prefix) {
          c.emit(OP.POP, node.line);
          c.emit(OP.GET_LOCAL, node.line, oldSlot);
        }
        return;
      }
      if (target.type === 'Prop') {
        if (
          !c.staticContext &&
          target.object.type === 'Ident' &&
          target.object.name === 'super'
        ) {
          // `super.x++` / `++super.x`: read through the superclass getter,
          // write through SUPER_SET (setter or own field).
          const nameConst = c.chunk.constant(target.name);
          const oldSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
          compileIdentRead(c, target.object);
          compileIdentRead(c, { name: 'this', line: node.line });
          c.emit(OP.SUPER_PROP, node.line, nameConst, 0);
          c.emit(OP.DECLARE_LOCAL, node.line, oldSlot);
          compileIdentRead(c, target.object);
          compileIdentRead(c, { name: 'this', line: node.line });
          c.emit(OP.GET_LOCAL, node.line, oldSlot);
          c.emit(OP.CONST, node.line, c.chunk.constant(1));
          c.emit(delta, node.line);
          c.emit(OP.SUPER_SET, node.line, nameConst);
          if (!node.prefix) {
            c.emit(OP.POP, node.line);
            c.emit(OP.GET_LOCAL, node.line, oldSlot);
          }
          return;
        }
        const objSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
        compileExpr(c, target.object);
        c.emit(OP.DECLARE_LOCAL, node.line, objSlot);
        const oldSlot = declareLocal(c, `$upd${c.tempCounter++}`, false, node.line);
        c.emit(OP.GET_LOCAL, node.line, objSlot);
        c.emit(OP.GET_PROP, node.line, c.chunk.constant(target.name));
        c.emit(OP.DECLARE_LOCAL, node.line, oldSlot);
        c.emit(OP.GET_LOCAL, node.line, objSlot);
        c.emit(OP.GET_LOCAL, node.line, oldSlot);
        c.emit(OP.CONST, node.line, c.chunk.constant(1));
        c.emit(delta, node.line);
        c.emit(OP.SET_PROP, node.line, c.chunk.constant(target.name));
        if (!node.prefix) {
          c.emit(OP.POP, node.line);
          c.emit(OP.GET_LOCAL, node.line, oldSlot);
        }
        return;
      }
      syntaxError('invalid update target', node.line);
    }
    case 'FnExpr': {
      // A named function expression also binds its name in the current scope
      // (so the function can call itself); the expression still yields the
      // function value.
      let slot = -1;
      if (node.name && !isTopLevel(c)) {
        slot = declareLocal(c, node.name, false, node.line);
        // Create the cell before CLOSURE so the function can capture it as an
        // upvalue (recursive calls read it later, after it is filled in).
        c.emit(OP.NIL, node.line);
        c.emit(OP.DECLARE_LOCAL, node.line, slot);
      }
      const fnChunk = compileFunction(c, node, node.name || '<anonymous>');
      c.emit(OP.CLOSURE, node.line, c.chunk.constant(fnChunk));
      if (node.name) {
        if (isTopLevel(c)) {
          c.emit(OP.DUP, node.line);
          c.emit(OP.DEFINE_GLOBAL, node.line, c.chunk.constant(node.name), 0);
        } else {
          c.emit(OP.DUP, node.line);
          c.emit(OP.SET_LOCAL, node.line, slot);
          c.emit(OP.POP, node.line);
        }
      }
      return;
    }
    case 'ClassExpr':
      compileClassValue(c, node);
      return;
    default:
      throw new Error(`unknown expression type: ${node.type}`);
  }
}

function compileIdentRead(c, node) {
  const r = resolve(c, node.name);
  if (r.kind === 'local') c.emit(OP.GET_LOCAL, node.line, r.slot);
  else if (r.kind === 'upvalue') c.emit(OP.GET_UPVALUE, node.line, r.index);
  else c.emit(OP.GET_GLOBAL, node.line, c.chunk.constant(node.name));
}

function compileAssign(c, node) {
  const target = node.target;
  const compound = node.op || null;

  if (compound === '??' || compound === '||' || compound === '&&') {
    compileAssignIf(c, node, compound);
    return;
  }

  if (target.type === 'ListLit' || target.type === 'MapLit') {
    if (compound) syntaxError('invalid assignment target', node.line);
    compilePatternAssign(c, target, node);
    return;
  }

  if (target.type === 'Ident') {
    const r = resolve(c, target.name);
    if (r.isConst) syntaxError(`cannot assign to constant '${target.name}'`, node.line);

    if (compound) {
      compileIdentRead(c, target);
      compileExpr(c, node.value);
      c.emit(BINARY_OPS[compound], node.line);
    } else {
      compileExpr(c, node.value);
    }
    if (r.kind === 'local') c.emit(OP.SET_LOCAL, node.line, r.slot);
    else if (r.kind === 'upvalue') c.emit(OP.SET_UPVALUE, node.line, r.index);
    else c.emit(OP.SET_GLOBAL, node.line, c.chunk.constant(target.name));
    return;
  }

  if (target.type === 'Index') {
    compileExpr(c, target.object);
    compileExpr(c, target.index);
    if (compound) {
      // Evaluate object and index once, read, combine, then write back.
      c.emit(OP.DUP2, node.line);
      c.emit(OP.INDEX_GET, node.line);
      compileExpr(c, node.value);
      c.emit(BINARY_OPS[compound], node.line);
    } else {
      compileExpr(c, node.value);
    }
    c.emit(OP.INDEX_SET, node.line);
    return;
  }

  if (target.type === 'Prop') {
    if (
      !c.staticContext &&
      target.object.type === 'Ident' &&
      target.object.name === 'super'
    ) {
      // `super.x = v`: resolve a setter on the superclass chain with `this`,
      // otherwise assign an own field. Compound forms read through the
      // superclass getter first.
      const nameConst = c.chunk.constant(target.name);
      if (compound) {
        const valSlot = declareLocal(c, `$sup${c.tempCounter++}`, false, node.line);
        compileIdentRead(c, target.object);
        compileIdentRead(c, { name: 'this', line: node.line });
        c.emit(OP.SUPER_PROP, node.line, nameConst, 0);
        compileExpr(c, node.value);
        c.emit(BINARY_OPS[compound], node.line);
        c.emit(OP.DECLARE_LOCAL, node.line, valSlot);
        compileIdentRead(c, target.object);
        compileIdentRead(c, { name: 'this', line: node.line });
        c.emit(OP.GET_LOCAL, node.line, valSlot);
      } else {
        compileIdentRead(c, target.object);
        compileIdentRead(c, { name: 'this', line: node.line });
        compileExpr(c, node.value);
      }
      c.emit(OP.SUPER_SET, node.line, nameConst);
      return;
    }
    compileExpr(c, target.object);
    if (compound) {
      c.emit(OP.DUP, node.line);
      c.emit(OP.GET_PROP, node.line, c.chunk.constant(target.name));
      compileExpr(c, node.value);
      c.emit(BINARY_OPS[compound], node.line);
    } else {
      compileExpr(c, node.value);
    }
    c.emit(OP.SET_PROP, node.line, c.chunk.constant(target.name));
    return;
  }

  syntaxError('invalid assignment target', node.line);
}

// `x ??= expr`: read x; if it is not nil keep it, otherwise evaluate expr and
// store it. The object/index of a Prop/Index target and the right-hand side are
// evaluated at most once; the whole expression yields the resulting value.
// `??=`, `||=` and `&&=`: evaluate the target once and assign the right side
// only when the condition holds (`??`: current value is nil, `||`: falsy,
// `&&`: truthy). The expression yields the current or the assigned value.
function compileAssignIf(c, node, mode) {
  const target = node.target;
  const line = node.line;

  // Called with the duplicated current value on top of the stack: emits the
  // "should assign" test, or nothing for `&&` (the value itself is the test).
  const emitTest = () => {
    if (mode === '??') {
      c.emit(OP.CONST, line, c.chunk.constant(null));
      c.emit(OP.EQ, line);
    } else if (mode === '||') {
      c.emit(OP.NOT, line);
    }
  };

  if (target.type === 'Ident') {
    const r = resolve(c, target.name);
    if (r.isConst) syntaxError(`cannot assign to constant '${target.name}'`, line);
    compileIdentRead(c, target);
    c.emit(OP.DUP, line);
    emitTest();
    const jumpEnd = c.emit(OP.JUMP_IF_FALSE, line, 0);
    c.emit(OP.POP, line);
    compileExpr(c, node.value);
    emitIdentStore(c, target.name, r, line);
    c.chunk.code[jumpEnd].a = c.chunk.code.length;
    return;
  }

  if (target.type === 'Index') {
    const objSlot = declareLocal(c, `$target${c.tempCounter++}`, false, line);
    compileExpr(c, target.object);
    c.emit(OP.DECLARE_LOCAL, line, objSlot);
    const idxSlot = declareLocal(c, `$target${c.tempCounter++}`, false, line);
    compileExpr(c, target.index);
    c.emit(OP.DECLARE_LOCAL, line, idxSlot);
    c.emit(OP.GET_LOCAL, line, objSlot);
    c.emit(OP.GET_LOCAL, line, idxSlot);
    c.emit(OP.INDEX_GET, line);
    c.emit(OP.DUP, line);
    emitTest();
    const jumpEnd = c.emit(OP.JUMP_IF_FALSE, line, 0);
    c.emit(OP.POP, line);
    const valSlot = declareLocal(c, `$target${c.tempCounter++}`, false, line);
    compileExpr(c, node.value);
    c.emit(OP.DECLARE_LOCAL, line, valSlot);
    c.emit(OP.GET_LOCAL, line, objSlot);
    c.emit(OP.GET_LOCAL, line, idxSlot);
    c.emit(OP.GET_LOCAL, line, valSlot);
    c.emit(OP.INDEX_SET, line);
    c.chunk.code[jumpEnd].a = c.chunk.code.length;
    return;
  }

  if (target.type === 'Prop') {
    if (
      !c.staticContext &&
      target.object.type === 'Ident' &&
      target.object.name === 'super'
    ) {
      // `super.x ??= v` (and ||=, &&=): read through the superclass getter,
      // assign through SUPER_SET only when the test passes.
      const nameConst = c.chunk.constant(target.name);
      const valSlot = declareLocal(c, `$target${c.tempCounter++}`, false, line);
      compileIdentRead(c, target.object);
      compileIdentRead(c, { name: 'this', line });
      c.emit(OP.SUPER_PROP, line, nameConst, 0);
      c.emit(OP.DUP, line);
      emitTest();
      const jumpEnd = c.emit(OP.JUMP_IF_FALSE, line, 0);
      c.emit(OP.POP, line);
      compileExpr(c, node.value);
      c.emit(OP.DECLARE_LOCAL, line, valSlot);
      compileIdentRead(c, target.object);
      compileIdentRead(c, { name: 'this', line });
      c.emit(OP.GET_LOCAL, line, valSlot);
      c.emit(OP.SUPER_SET, line, nameConst);
      c.chunk.code[jumpEnd].a = c.chunk.code.length;
      return;
    }
    const objSlot = declareLocal(c, `$target${c.tempCounter++}`, false, line);
    compileExpr(c, target.object);
    c.emit(OP.DECLARE_LOCAL, line, objSlot);
    c.emit(OP.GET_LOCAL, line, objSlot);
    c.emit(OP.GET_PROP, line, c.chunk.constant(target.name));
    c.emit(OP.DUP, line);
    emitTest();
    const jumpEnd = c.emit(OP.JUMP_IF_FALSE, line, 0);
    c.emit(OP.POP, line);
    c.emit(OP.GET_LOCAL, line, objSlot);
    compileExpr(c, node.value);
    c.emit(OP.SET_PROP, line, c.chunk.constant(target.name));
    c.chunk.code[jumpEnd].a = c.chunk.code.length;
    return;
  }

  syntaxError('invalid assignment target', line);
}

// Emits a store into an identifier target, leaving the value on the stack
// (matching the semantics of assignment expressions).
function emitIdentStore(c, name, r, line) {
  if (r.kind === 'local') c.emit(OP.SET_LOCAL, line, r.slot);
  else if (r.kind === 'upvalue') c.emit(OP.SET_UPVALUE, line, r.index);
  else c.emit(OP.SET_GLOBAL, line, c.chunk.constant(name));
}

// Destructuring assignment: `[a, b] = list` and `({x, y} = map)`. The value is
// evaluated once into a hidden local, each target is read out with
// INDEX_GET_SOFT (so missing entries are nil), and the expression evaluates to
// the original value. Nested list/map literals are supported as patterns;
// defaults are a declaration-only feature.
function compilePatternAssign(c, pattern, node) {
  const tempSlot = declareLocal(c, `$assign${c.tempCounter++}`, false, node.line);
  compileExpr(c, node.value);
  c.emit(OP.DECLARE_LOCAL, node.line, tempSlot);
  emitPatternAssignChildren(c, pattern, tempSlot, node.line);
  c.emit(OP.GET_LOCAL, node.line, tempSlot);
}

function emitPatternAssignChildren(c, pattern, sourceSlot, line) {
  if (pattern.type === 'ListLit') {
    for (let i = 0; i < pattern.elements.length; i++) {
      emitPatternAssignOne(c, pattern.elements[i], i, sourceSlot, line);
    }
    return;
  }
  const excluded = [];
  for (const pair of pattern.pairs) {
    if (pair.spread) continue;
    if (pair.key.type !== 'StringLit' && pair.key.type !== 'NumberLit') {
      syntaxError('computed keys are not supported in destructuring assignment', pattern.line);
    }
    excluded.push(pair.key.value);
  }
  for (const pair of pattern.pairs) {
    if (pair.spread) {
      // Rest target in a map destructuring assignment: `({a, ...rest} = obj)`.
      const inner = pair.argument;
      if (inner.type !== 'Ident') syntaxError('rest element target must be a variable', line);
      const r = resolve(c, inner.name);
      if (r.isConst) syntaxError(`cannot assign to constant '${inner.name}'`, inner.line);
      c.emit(OP.GET_LOCAL, line, sourceSlot);
      c.emit(OP.MAP_REST, line, c.chunk.constant(excluded));
      emitIdentStore(c, inner.name, r, line);
      c.emit(OP.POP, line);
      continue;
    }
    emitPatternAssignOne(c, pair.value, pair.key.value, sourceSlot, line);
  }
}

function emitPatternAssignOne(c, target, key, sourceSlot, line) {
  // Default value in a destructuring assignment: `[a, b = 5] = [1]` — the
  // right-hand side is evaluated only when the element is nil.
  if (target.type === 'Assign' && !target.op) {
    c.emit(OP.GET_LOCAL, line, sourceSlot);
    c.emit(OP.CONST, line, c.chunk.constant(key));
    c.emit(OP.INDEX_GET_SOFT, line);
    c.emit(OP.DUP, line);
    c.emit(OP.CONST, line, c.chunk.constant(null));
    c.emit(OP.EQ, line);
    const jumpKeep = c.emit(OP.JUMP_IF_FALSE, line, 0);
    c.emit(OP.POP, line);
    compileExpr(c, target.value);
    c.chunk.code[jumpKeep].a = c.chunk.code.length;
    const inner = target.target;
    if (inner.type === 'Ident') {
      const r = resolve(c, inner.name);
      if (r.isConst) syntaxError(`cannot assign to constant '${inner.name}'`, inner.line);
      emitIdentStore(c, inner.name, r, line);
      c.emit(OP.POP, line);
      return;
    }
    if (inner.type === 'ListLit' || inner.type === 'MapLit') {
      const tempSlot = declareLocal(c, `$assign${c.tempCounter++}`, false, line);
      c.emit(OP.DECLARE_LOCAL, line, tempSlot);
      emitPatternAssignChildren(c, inner, tempSlot, line);
      return;
    }
    syntaxError('invalid destructuring assignment target', line);
  }
  if (target.type === 'Spread') {
    // Rest element in a destructuring assignment: `[a, ...rest] = xs`.
    const inner = target.argument;
    if (inner.type !== 'Ident') syntaxError('rest element target must be a variable', line);
    const r = resolve(c, inner.name);
    if (r.isConst) syntaxError(`cannot assign to constant '${inner.name}'`, inner.line);
    c.emit(OP.GET_LOCAL, line, sourceSlot);
    c.emit(OP.LIST_REST, line, key);
    emitIdentStore(c, inner.name, r, line);
    c.emit(OP.POP, line);
    return;
  }
  if (target.type === 'ListLit' || target.type === 'MapLit') {
    c.emit(OP.GET_LOCAL, line, sourceSlot);
    c.emit(OP.CONST, line, c.chunk.constant(key));
    c.emit(OP.INDEX_GET_SOFT, line);
    const tempSlot = declareLocal(c, `$assign${c.tempCounter++}`, false, line);
    c.emit(OP.DECLARE_LOCAL, line, tempSlot);
    emitPatternAssignChildren(c, target, tempSlot, line);
    return;
  }
  if (target.type !== 'Ident') syntaxError('invalid destructuring assignment target', line);
  const r = resolve(c, target.name);
  if (r.isConst) syntaxError(`cannot assign to constant '${target.name}'`, target.line);
  c.emit(OP.GET_LOCAL, line, sourceSlot);
  c.emit(OP.CONST, line, c.chunk.constant(key));
  c.emit(OP.INDEX_GET_SOFT, line);
  emitIdentStore(c, target.name, r, line);
  c.emit(OP.POP, line);
}
