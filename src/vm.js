// Loom virtual machine: a stack machine with lexical closures and exceptions.
//
// Frames are heap objects in an explicit `frames` stack, so a single JS loop
// executes programs. Exceptions are handled by an explicit handler stack
// (`TRY` / `POP_HANDLER`) which unwinds frames without using the JS stack.
// Native higher-order functions (map, filter, sort, ...) re-enter the VM via
// callValue(), which runs a nested loop limited to the callback's frame.

import { OP } from './opcodes.js';
import {
  Closure,
  NativeFn,
  LoomClass,
  LoomInstance,
  BoundMethod,
  IterPairs,
  typeName,
  show,
  equals,
} from './values.js';
import { installBuiltins } from './builtins.js';

export class LoomRuntimeError extends Error {
  constructor(message, trace) {
    super(message);
    this.name = 'LoomRuntimeError';
    this.trace = trace || [];
  }
}

export class LoomThrown {
  constructor(value, trace) {
    this.value = value;
    this.trace = trace || [];
  }
}

export class VM {
  constructor(options = {}) {
    this.globals = new Map(); // name -> { value, const }
    this.frames = [];
    this.stack = [];
    this.stdout = options.stdout || ((s) => process.stdout.write(s));
    this.readFile = options.readFile || null;
    this.writeFile = options.writeFile || null;
    this.appendFile = options.appendFile || null;
    this.fileExists = options.fileExists || null;
    this.listDir = options.listDir || null;
    this.makeDir = options.makeDir || null;
    this.readLine = options.readLine || null;
    this.randomState = null;
    this.argv = Array.isArray(options.argv) ? options.argv : [];
    this.getEnv = options.getEnv || null;
    this.maxFrames = options.maxFrames || 4000;
    this.startTime = Date.now();
    this.resolveModule = options.resolveModule || null;
    this.compileModule = options.compileModule || null;
    this.compileSource = options.compileSource || null;
    this.moduleCache = new Map();
    this.coverage = options.coverage ? new Map() : null;
    this.assertCount = 0;
    this.noopInit = new NativeFn('init', -1, () => null);
    installBuiltins(this);
  }

  // ---------------------------------------------------------------- entry

  interpret(chunk) {
    if (this.frames.length !== 0) throw new Error('VM is already running');
    const closure = new Closure(chunk, []);
    this.frames.push({
      closure,
      ip: 0,
      argc: 0,
      locals: new Array(chunk.maxLocals),
      stackBase: this.stack.length,
      handlers: [],
    });
    try {
      return this.runLoop(0);
    } catch (e) {
      if (e instanceof LoomThrown) {
        throw new LoomRuntimeError(`uncaught exception: ${show(e.value)}`, e.trace);
      }
      throw e;
    }
  }

  // Calls any callable synchronously. Used by natives (map, sort, ...) and by
  // the CLI, which calls top-level functions by name.
  callValue(fn, args) {
    if (fn instanceof NativeFn) return this.callNative(fn, args);
    if (fn instanceof LoomClass) return this.instantiate(fn, args);
    if (fn instanceof BoundMethod) return this.callValue(fn.closure, [fn.self, ...args]);
    if (fn instanceof Closure) {
      if (args.length < fn.chunk.minArity) this.arityError(fn.chunk, args.length);
      const restSlot = fn.chunk.restSlot;
      if (restSlot < 0 && args.length > fn.chunk.arity) args = args.slice(0, fn.chunk.arity);
      if (this.frames.length >= this.maxFrames) this.fail('stack overflow');
      const frame = {
        closure: fn,
        ip: 0,
        argc: args.length,
        locals: new Array(fn.chunk.maxLocals),
        stackBase: this.stack.length,
        handlers: [],
      };
      for (let i = 0; i < fn.chunk.arity; i++) {
        frame.locals[i] = { value: i < args.length ? args[i] : null };
      }
      if (restSlot >= 0) {
        const rest = [];
        for (let i = fn.chunk.arity; i < args.length; i++) rest.push(args[i]);
        frame.locals[restSlot] = { value: rest };
      }
      this.frames.push(frame);
      return this.runLoop(this.frames.length - 1);
    }
    this.fail(`cannot call value of type ${typeName(fn)}`);
  }

  arityError(chunk, argc) {
    const expected = chunk.minArity === chunk.arity
      ? `${chunk.arity} argument(s)`
      : `at least ${chunk.minArity} argument(s)`;
    this.fail(`'${chunk.name}' expects ${expected} but got ${argc}`);
  }

  callNative(fn, args) {
    // Extra arguments are ignored, like for user functions (so a builtin can
    // be passed to `map`, which supplies (value, index)). Missing arguments
    // are still an error.
    if (fn.arity >= 0 && args.length < fn.arity) {
      this.fail(`'${fn.name}' expects ${fn.arity} argument(s) but got ${args.length}`);
    }
    return fn.fn(this, args);
  }

  // Creates an instance and runs the own or inherited `init` with the instance
  // as its first argument. The constructor's return value is ignored.
  instantiate(cls, args) {
    const instance = new LoomInstance(cls);
    // Field initializers run before the constructor, parent classes first.
    const chain = [];
    let current = cls;
    while (current) {
      chain.push(current);
      current = current.superclass;
    }
    for (let i = chain.length - 1; i >= 0; i--) {
      for (const [name, init] of chain[i].fieldInits) {
        instance.fields.set(name, this.callValue(init, [instance]));
      }
    }
    if (cls.ctor) this.callValue(cls.ctor, [instance, ...args]);
    return instance;
  }

  // Method lookup walks the superclass chain (own methods shadow inherited).
  findMethod(cls, name) {
    let current = cls;
    while (current) {
      if (current.methods.has(name)) return current.methods.get(name);
      current = current.superclass;
    }
    return null;
  }

  // Static method lookup, also walking the superclass chain.
  findStatic(cls, name) {
    let current = cls;
    while (current) {
      if (current.staticMethods.has(name)) return current.staticMethods.get(name);
      current = current.superclass;
    }
    return null;
  }

  // Loads (once), compiles and runs a module. The host supplies the two
  // callbacks: resolveModule(specifier, fromPath) -> { id, source } | null,
  // compileModule(source, options) -> Chunk.
  loadModule(specifier, fromPath) {
    if (!this.resolveModule || !this.compileModule) {
      this.fail('import is not available in this host');
    }
    const resolved = this.resolveModule(specifier, fromPath);
    if (!resolved || typeof resolved.id !== 'string' || typeof resolved.source !== 'string') {
      this.fail(`cannot resolve module '${specifier}'`);
    }
    const cached = this.moduleCache.get(resolved.id);
    if (cached) {
      if (cached.loading) this.fail(`circular import of module '${resolved.id}'`);
      return cached.exports;
    }

    const entry = { loading: true, exports: null };
    this.moduleCache.set(resolved.id, entry);
    try {
      const chunk = this.compileModule(resolved.source, {
        moduleName: resolved.id,
        basePath: resolved.id,
      });
      const exports = this.callValue(new Closure(chunk, []), []);
      if (!(exports instanceof Map)) {
        this.fail(`module '${resolved.id}' did not produce an exports map`);
      }
      entry.exports = exports;
      entry.loading = false;
      return exports;
    } catch (error) {
      this.moduleCache.delete(resolved.id);
      throw error;
    }
  }

  // Compiles and runs a source string in this VM (the val builtin). The host
  // supplies compileSource(source, options) -> Chunk; globals are shared with
  // the caller because the chunk runs in the same VM.
  evaluate(source) {
    if (!this.compileSource) this.fail('eval is not available in this host');
    let chunk;
    try {
      chunk = this.compileSource(source, { repl: true });
    } catch (error) {
      this.fail(`eval: ${error.message}`);
    }
    return this.callValue(new Closure(chunk, []), []);
  }

  // ---------------------------------------------------------- main loop

  runLoop(stopDepth) {
    for (;;) {
      try {
        return this.execute(stopDepth);
      } catch (e) {
        // Both error kinds are thrown as values; only the top-level entry
        // point (interpret) converts an uncaught thrown value into a
        // user-facing error. Nested loops must let values propagate so that
        // a try/catch in an outer frame can still see the original value.
        if (e instanceof LoomThrown || e instanceof LoomRuntimeError) {
          if (this.unwind(e, stopDepth)) continue;
          throw e;
        }
        throw e; // internal JS error (a bug in the VM or in a native)
      }
    }
  }

  execute(stopDepth) {
    let frame = this.frames[this.frames.length - 1];
    let chunk = frame.closure.chunk;
    const stack = this.stack;
    const coverage = this.coverage;

    for (;;) {
      const ins = chunk.code[frame.ip++];

      if (coverage !== null) {
        let hits = coverage.get(chunk);
        if (hits === undefined) {
          hits = new Uint8Array(chunk.code.length);
          coverage.set(chunk, hits);
        }
        hits[frame.ip - 1] = 1;
      }

      switch (ins.op) {
        case OP.CONST:
          stack.push(chunk.constants[ins.a]);
          break;

        case OP.NIL:
          stack.push(null);
          break;

        case OP.TRUE:
          stack.push(true);
          break;

        case OP.FALSE:
          stack.push(false);
          break;

        case OP.POP:
          stack.pop();
          break;

        case OP.DUP:
          stack.push(stack[stack.length - 1]);
          break;

        case OP.DUP2:
          stack.push(stack[stack.length - 2], stack[stack.length - 1]);
          break;

        case OP.DECLARE_LOCAL:
          frame.locals[ins.a] = { value: stack.pop() };
          break;

        case OP.GET_LOCAL: {
          const cell = frame.locals[ins.a];
          if (!cell) this.fail('uninitialized local');
          stack.push(cell.value);
          break;
        }

        case OP.SET_LOCAL:
          frame.locals[ins.a].value = stack[stack.length - 1];
          break;

        case OP.GET_UPVALUE:
          stack.push(frame.closure.upvalues[ins.a].value);
          break;

        case OP.SET_UPVALUE:
          frame.closure.upvalues[ins.a].value = stack[stack.length - 1];
          break;

        case OP.GET_GLOBAL: {
          // Globals live in cells ({ value, const }) so that this instruction
          // can cache the cell after the first lookup. The vm stamp makes a
          // chunk safe to run in more than one VM.
          let cell = ins.cell;
          if (cell === undefined || ins.cellVm !== this) {
            const name = chunk.constants[ins.a];
            cell = this.globals.get(name);
            if (!cell) this.fail(`undefined variable '${name}'`);
            ins.cell = cell;
            ins.cellVm = this;
          }
          stack.push(cell.value);
          break;
        }

        case OP.DEFINE_GLOBAL: {
          const name = chunk.constants[ins.a];
          const value = stack.pop();
          let cell = this.globals.get(name);
          if (cell === undefined) {
            cell = { value, const: false };
            this.globals.set(name, cell);
          } else {
            // Mutate the existing cell so previously cached reads stay valid.
            cell.value = value;
          }
          cell.const = ins.b === 1;
          break;
        }

        case OP.SET_GLOBAL: {
          const name = chunk.constants[ins.a];
          let cell = ins.cell;
          if (cell === undefined || ins.cellVm !== this) {
            cell = this.globals.get(name);
            if (!cell) this.fail(`undefined variable '${name}'`);
            ins.cell = cell;
            ins.cellVm = this;
          }
          if (cell.const) this.fail(`cannot assign to constant '${name}'`);
          cell.value = stack[stack.length - 1];
          break;
        }

        case OP.CLOSURE: {
          const proto = chunk.constants[ins.a];
          const upvalues = proto.upvalues.map((u) =>
            u.isLocal ? frame.locals[u.index] : frame.closure.upvalues[u.index],
          );
          stack.push(new Closure(proto, upvalues));
          break;
        }

        case OP.CALL: {
          const argc = ins.a;
          const base = stack.length - argc; // first argument slot
          const callee = stack[base - 1];
          if (callee instanceof NativeFn) {
            const args = stack.slice(base);
            stack.length = base - 1;
            stack.push(this.callNative(callee, args));
          } else if (callee instanceof LoomClass) {
            const args = stack.slice(base);
            stack.length = base - 1;
            stack.push(this.instantiate(callee, args));
          } else if (callee instanceof BoundMethod) {
            // Direct method frame: prepend the bound `this` instead of
            // allocating an args array and re-entering runLoop through
            // callValue. This is the hot path for `obj.method(...)`.
            const target = callee.closure;
            const calleeChunk = target.chunk;
            const selfArgc = argc + 1;
            if (selfArgc < calleeChunk.minArity) this.arityError(calleeChunk, selfArgc);
            if (this.frames.length >= this.maxFrames) this.fail('stack overflow');
            const next = {
              closure: target,
              ip: 0,
              argc: selfArgc,
              locals: new Array(calleeChunk.maxLocals),
              stackBase: base - 1,
              handlers: [],
            };
            next.locals[0] = { value: callee.self };
            for (let i = 1; i < calleeChunk.arity; i++) {
              next.locals[i] = { value: i - 1 < argc ? stack[base + i - 1] : null };
            }
            if (calleeChunk.restSlot >= 0) {
              const rest = [];
              for (let i = calleeChunk.arity; i < selfArgc; i++) rest.push(stack[base + i - 1]);
              next.locals[calleeChunk.restSlot] = { value: rest };
            }
            stack.length = base - 1;
            this.frames.push(next);
            frame = next;
            chunk = calleeChunk;
          } else if (callee instanceof Closure) {
            const calleeChunk = callee.chunk;
            if (argc < calleeChunk.minArity) this.arityError(calleeChunk, argc);
            if (this.frames.length >= this.maxFrames) this.fail('stack overflow');
            // Arguments are copied straight into cells: no temporary array.
            // Extra arguments are ignored; missing ones become nil cells and
            // default-parameter prologues fill them in if needed.
            const next = {
              closure: callee,
              ip: 0,
              argc,
              locals: new Array(calleeChunk.maxLocals),
              stackBase: base - 1,
              handlers: [],
            };
            for (let i = 0; i < calleeChunk.arity; i++) {
              next.locals[i] = { value: i < argc ? stack[base + i] : null };
            }
            if (calleeChunk.restSlot >= 0) {
              const rest = [];
              for (let i = calleeChunk.arity; i < argc; i++) rest.push(stack[base + i]);
              next.locals[calleeChunk.restSlot] = { value: rest };
            }
            stack.length = base - 1;
            this.frames.push(next);
            frame = next;
            chunk = calleeChunk;
          } else {
            this.fail(`cannot call value of type ${typeName(callee)}`);
          }
          break;
        }

        case OP.ARG_COUNT:
          stack.push(frame.argc);
          break;

        case OP.LIST_APPEND: {
          const value = stack.pop();
          const list = stack[stack.length - 1];
          list.push(value);
          break;
        }

        case OP.LIST_SPREAD: {
          const spread = stack.pop();
          const list = stack[stack.length - 1];
          if (Array.isArray(spread)) {
            for (const v of spread) list.push(v);
          } else if (typeof spread === 'string') {
            for (const ch of spread) list.push(ch);
          } else {
            this.fail(`spread expects a list or string, got ${typeName(spread)}`);
          }
          break;
        }

        case OP.CALL_SPREAD: {
          const fixed = ins.a;
          const spread = stack.pop();
          if (!Array.isArray(spread)) {
            this.fail(`spread arguments must be a list, got ${typeName(spread)}`);
          }
          const base = stack.length - fixed;
          const callee = stack[base - 1];
          const args = stack.slice(base);
          for (const v of spread) args.push(v);
          stack.length = base - 1;
          stack.push(this.callValue(callee, args));
          break;
        }

        case OP.CALL_TAIL: {
          const argc = ins.a;
          const base = stack.length - argc;
          const callee = stack[base - 1];

          if (callee instanceof BoundMethod) {
            // Tail call through a bound method: rebind this frame to the
            // method closure with `this` as its first local.
            const target = callee.closure;
            const calleeChunk = target.chunk;
            const selfArgc = argc + 1;
            if (selfArgc < calleeChunk.minArity) this.arityError(calleeChunk, selfArgc);
            frame.closure = target;
            frame.ip = 0;
            frame.argc = selfArgc;
            frame.locals = new Array(calleeChunk.maxLocals);
            frame.handlers = [];
            frame.locals[0] = { value: callee.self };
            for (let i = 1; i < calleeChunk.arity; i++) {
              frame.locals[i] = { value: i - 1 < argc ? stack[base + i - 1] : null };
            }
            if (calleeChunk.restSlot >= 0) {
              const rest = [];
              for (let i = calleeChunk.arity; i < selfArgc; i++) rest.push(stack[base + i - 1]);
              frame.locals[calleeChunk.restSlot] = { value: rest };
            }
            stack.length = frame.stackBase;
            chunk = calleeChunk;
            break;
          }

          if (callee instanceof Closure) {
            const calleeChunk = callee.chunk;
            if (argc < calleeChunk.minArity) this.arityError(calleeChunk, argc);
            // Proper tail call: reuse this frame for the callee.
            frame.closure = callee;
            frame.ip = 0;
            frame.argc = argc;
            frame.locals = new Array(calleeChunk.maxLocals);
            frame.handlers = [];
            for (let i = 0; i < calleeChunk.arity; i++) {
              frame.locals[i] = { value: i < argc ? stack[base + i] : null };
            }
            if (calleeChunk.restSlot >= 0) {
              const rest = [];
              for (let i = calleeChunk.arity; i < argc; i++) rest.push(stack[base + i]);
              frame.locals[calleeChunk.restSlot] = { value: rest };
            }
            stack.length = frame.stackBase;
            chunk = calleeChunk;
            break;
          }

          if (callee instanceof NativeFn) {
            const args = stack.slice(base);
            stack.length = base - 1;
            stack.push(this.callNative(callee, args));
          } else if (callee instanceof LoomClass) {
            const args = stack.slice(base);
            stack.length = base - 1;
            stack.push(this.instantiate(callee, args));
          } else {
            this.fail(`cannot call value of type ${typeName(callee)}`);
          }

          // The call already produced the return value: return it from the
          // current frame, exactly like OP.RETURN would.
          const value = stack.pop();
          const finished = frame;
          this.frames.pop();
          stack.length = finished.stackBase;
          if (this.frames.length === stopDepth) return value;
          stack.push(value);
          frame = this.frames[this.frames.length - 1];
          chunk = frame.closure.chunk;
          break;
        }

        case OP.RETURN: {
          const value = stack.pop();
          const finished = frame;
          this.frames.pop();
          stack.length = finished.stackBase;
          if (this.frames.length === stopDepth) return value;
          stack.push(value);
          frame = this.frames[this.frames.length - 1];
          chunk = frame.closure.chunk;
          break;
        }

        case OP.JUMP:
          frame.ip = ins.a;
          break;

        case OP.JUMP_IF_FALSE: {
          const v = stack.pop();
          if (v === false || v === null) frame.ip = ins.a;
          break;
        }

        case OP.JUMP_IF_TRUE: {
          const v = stack.pop();
          if (v !== false && v !== null) frame.ip = ins.a;
          break;
        }

        case OP.MAKE_LIST: {
          const n = ins.a;
          const items = stack.slice(stack.length - n);
          stack.length -= n;
          stack.push(items);
          break;
        }

        case OP.MAKE_MAP: {
          const n = ins.a;
          const start = stack.length - n * 2;
          const map = new Map();
          for (let i = start; i < stack.length; i += 2) map.set(stack[i], stack[i + 1]);
          stack.length = start;
          stack.push(map);
          break;
        }

        case OP.LIST_REST: {
          // `[a, ...rest] = xs`: slice the source from index `a` onwards.
          const value = stack.pop();
          if (Array.isArray(value)) stack.push(value.slice(ins.a));
          else if (typeof value === 'string') stack.push(value.slice(ins.a));
          else this.fail(`rest element expects a list or string, got ${typeName(value)}`);
          break;
        }

        case OP.RUN_DEFERS: {
          // Run deferred closures (registered by `defer`) in reverse order.
          const defers = stack.pop();
          if (Array.isArray(defers)) {
            for (let i = defers.length - 1; i >= 0; i--) this.callValue(defers[i], []);
          }
          break;
        }

        case OP.ITER_PREP: {
          // Custom iterables: an instance whose class has an `iter` method is
          // replaced by the value that method returns; everything else is left
          // as is.
          const value = stack.pop();
          if (value instanceof LoomInstance) {
            const method = this.findMethod(value.cls, 'iter');
            if (method) {
              stack.push(this.callValue(method, [value]));
              break;
            }
          }
          stack.push(value);
          break;
        }

        case OP.ITER_KEYS: {
          // Snapshot the keys of a map/instance once, so single-variable
          // `for..in` over maps is O(n) instead of O(n^2).
          const value = stack.pop();
          if (value instanceof Map) stack.push(Array.from(value.keys()));
          else if (value instanceof LoomInstance) stack.push(Array.from(value.fields.keys()));
          else stack.push(value);
          break;
        }

        case OP.ITER_ENTRIES: {
          // Snapshot [key, value] pairs for two-variable `for (k, v in ...)`.
          const value = stack.pop();
          if (value instanceof Map) stack.push(new IterPairs(Array.from(value.entries())));
          else if (value instanceof LoomInstance) stack.push(new IterPairs(Array.from(value.fields.entries())));
          else stack.push(value);
          break;
        }

        case OP.MAP_REST: {
          // `{a, ...rest} = obj`: copy the source without the excluded keys.
          const source = stack.pop();
          if (!(source instanceof Map)) this.fail(`map rest expects a map, got ${typeName(source)}`);
          const excluded = chunk.constants[ins.a];
          const out = new Map();
          for (const [key, value] of source) {
            if (!excluded.includes(key)) out.set(key, value);
          }
          stack.push(out);
          break;
        }

        case OP.MAP_SPREAD: {
          // `{...base, a: 1}`: merge the map on top of the stack into the map
          // below it; later entries win.
          const source = stack.pop();
          const target = stack[stack.length - 1];
          if (!(source instanceof Map)) {
            this.fail(`map spread expects a map, got ${typeName(source)}`);
          }
          for (const [key, value] of source) target.set(key, value);
          break;
        }

        case OP.MAP_MERGE: {
          // Merge the map on top of the stack into the map below it, keeping
          // existing keys (explicit exports win over `export *`).
          const source = stack.pop();
          const target = stack[stack.length - 1];
          if (!(source instanceof Map)) {
            this.fail(`export * expects a module map, got ${typeName(source)}`);
          }
          for (const [key, value] of source) {
            if (!target.has(key)) target.set(key, value);
          }
          break;
        }

        case OP.MAKE_CLASS: {
          const staticFieldInits = stack.pop();
          const staticSetters = stack.pop();
          const staticGetters = stack.pop();
          const statics = stack.pop();
          const fields = stack.pop();
          const setters = stack.pop();
          const getters = stack.pop();
          const methods = stack.pop();
          const superclass = stack.pop();
          if (superclass !== null && !(superclass instanceof LoomClass)) {
            this.fail(`superclass must be a class, got ${typeName(superclass)}`);
          }
          const staticFields = new Map();
          for (const [name, init] of staticFieldInits) {
            staticFields.set(name, this.callValue(init, []));
          }
          stack.push(new LoomClass(chunk.constants[ins.a], methods, statics, superclass, getters, setters, staticGetters, staticSetters, fields, staticFields));
          break;
        }

        case OP.INDEX_GET: {
          const index = stack.pop();
          const object = stack.pop();
          stack.push(this.indexGet(object, index));
          break;
        }

        case OP.INDEX_CONST: {
          // `obj[<constant>]`: the index comes from the constant pool, so the
          // optimizer can drop the separate CONST instruction.
          const object = stack.pop();
          const key = chunk.constants[ins.a];
          if (typeof key === 'number' && Number.isInteger(key) && key >= 0) {
            if (Array.isArray(object) || typeof object === 'string') {
              if (key < object.length) {
                stack.push(object[key]);
                break;
              }
            }
          }
          if (object instanceof Map) {
            const value = object.get(key);
            stack.push(value === undefined ? null : value);
            break;
          }
          stack.push(this.indexGet(object, key));
          break;
        }

        case OP.INDEX_GET_SOFT: {
          const index = stack.pop();
          const object = stack.pop();
          stack.push(this.indexGetSoft(object, index));
          break;
        }

        case OP.INDEX_SET: {
          const value = stack.pop();
          const index = stack.pop();
          const object = stack.pop();
          this.indexSet(object, index, value);
          stack.push(value);
          break;
        }

        case OP.GET_PROP: {
          const object = stack.pop();
          const name = chunk.constants[ins.a];
          if (object instanceof Map) {
            // One hash lookup instead of has()+get() (Loom values are never
            // JS `undefined`, so `undefined` means "missing").
            const value = object.get(name);
            stack.push(value === undefined ? null : value);
            break;
          }
          stack.push(this.getProp(object, name));
          break;
        }

        case OP.SUPER_PROP: {
          const name = chunk.constants[ins.a];
          if (ins.b) {
            const cls = stack.pop();
            if (!(cls instanceof LoomClass)) this.fail(`super must be a class, got ${typeName(cls)}`);
            const getter = this.findStaticGetter(cls, name);
            if (getter) {
              stack.push(this.callValue(getter, []));
              break;
            }
            const field = this.findStaticField(cls, name);
            if (field) {
              stack.push(field.value);
              break;
            }
            const staticMethod = this.findStatic(cls, name);
            if (staticMethod) {
              stack.push(staticMethod);
              break;
            }
            this.fail(`class ${cls.name} has no static property '${name}'`);
            break;
          }
          const self = stack.pop();
          const cls = stack.pop();
          if (!(cls instanceof LoomClass)) this.fail(`super must be a class, got ${typeName(cls)}`);
          const getter = this.findGetter(cls, name);
          if (getter) {
            stack.push(this.callValue(getter, [self]));
            break;
          }
          const method = this.findMethod(cls, name);
          if (method) {
            stack.push(new BoundMethod(method, self));
            break;
          }
          this.fail(`class ${cls.name} has no property '${name}'`);
          break;
        }

        case OP.SUPER_SET: {
          const name = chunk.constants[ins.a];
          const value = stack.pop();
          const self = stack.pop();
          const cls = stack.pop();
          if (!(cls instanceof LoomClass)) this.fail(`super must be a class, got ${typeName(cls)}`);
          if (!(self instanceof LoomInstance)) this.fail('super assignment requires an instance');
          const setter = this.findSetter(cls, name);
          if (setter) {
            this.callValue(setter, [self, value]);
            stack.push(value);
            break;
          }
          if (this.findGetter(cls, name)) {
            this.fail(`cannot set property '${name}' on instance (it has a getter but no setter)`);
          }
          self.fields.set(name, value);
          self.methodCache.delete(name);
          stack.push(value);
          break;
        }

        case OP.GET_METHOD: {
          const cls = stack.pop();
          if (!(cls instanceof LoomClass)) {
            this.fail(`super must be a class, got ${typeName(cls)}`);
          }
          const methodName = chunk.constants[ins.a];
          if (ins.b) {
            // Static context: `super.method(...)` resolves static methods.
            const staticMethod = this.findStatic(cls, methodName);
            if (staticMethod) stack.push(staticMethod);
            else this.fail(`class ${cls.name} has no static method '${methodName}'`);
            break;
          }
          const method = this.findMethod(cls, methodName);
          if (method) stack.push(method);
          else if (methodName === 'init') stack.push(this.noopInit);
          else this.fail(`class ${cls.name} has no method '${methodName}'`);
          break;
        }

        case OP.SET_PROP: {
          const value = stack.pop();
          const object = stack.pop();
          this.setProp(object, chunk.constants[ins.a], value);
          stack.push(value);
          break;
        }

        case OP.ADD: {
          const b = stack.pop();
          const a = stack.pop();
          // Numeric and string fast paths avoid the helper call for the common cases.
          if (typeof a === 'number' && typeof b === 'number') stack.push(a + b);
          else if (typeof a === 'string' && typeof b === 'string') stack.push(a + b);
          else stack.push(this.add(a, b));
          break;
        }

        case OP.SUB: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a !== 'number' || typeof b !== 'number') {
            this.fail(`cannot subtract ${typeName(b)} from ${typeName(a)}`);
          }
          stack.push(a - b);
          break;
        }

        case OP.ADD_LOCAL_IMM: {
          const cell = frame.locals[ins.a];
          if (!cell) this.fail('uninitialized local');
          if (typeof cell.value === 'number') cell.value += ins.b;
          else cell.value = this.add(cell.value, ins.b);
          break;
        }

        case OP.SUB_LOCAL_IMM: {
          const cell = frame.locals[ins.a];
          if (!cell) this.fail('uninitialized local');
          if (typeof cell.value !== 'number') {
            this.fail(`cannot subtract ${typeName(ins.b)} from ${typeName(cell.value)}`);
          }
          cell.value -= ins.b;
          break;
        }

        case OP.ADD_GLOBAL_IMM: {
          let cell = ins.cell;
          if (cell === undefined || ins.cellVm !== this) {
            const name = chunk.constants[ins.a];
            cell = this.globals.get(name);
            if (!cell) this.fail(`undefined variable '${name}'`);
            ins.cell = cell;
            ins.cellVm = this;
          }
          if (cell.const) this.fail(`cannot assign to constant '${chunk.constants[ins.a]}'`);
          if (typeof cell.value === 'number') cell.value += ins.b;
          else cell.value = this.add(cell.value, ins.b);
          break;
        }

        case OP.SUB_GLOBAL_IMM: {
          let cell = ins.cell;
          if (cell === undefined || ins.cellVm !== this) {
            const name = chunk.constants[ins.a];
            cell = this.globals.get(name);
            if (!cell) this.fail(`undefined variable '${name}'`);
            ins.cell = cell;
            ins.cellVm = this;
          }
          if (cell.const) this.fail(`cannot assign to constant '${chunk.constants[ins.a]}'`);
          if (typeof cell.value !== 'number') {
            this.fail(`cannot subtract ${typeName(ins.b)} from ${typeName(cell.value)}`);
          }
          cell.value -= ins.b;
          break;
        }

        case OP.POW: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a !== 'number' || typeof b !== 'number') {
            this.fail(`cannot raise ${typeName(a)} to the power of ${typeName(b)}`);
          }
          stack.push(Math.pow(a, b));
          break;
        }

        case OP.MUL: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a === 'number' && typeof b === 'number') stack.push(a * b);
          else stack.push(this.multiply(a, b));
          break;
        }

        case OP.DIV: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a !== 'number' || typeof b !== 'number') {
            this.fail(`cannot divide ${typeName(a)} by ${typeName(b)}`);
          }
          if (b === 0) this.fail('division by zero');
          stack.push(a / b);
          break;
        }

        case OP.MOD: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a !== 'number' || typeof b !== 'number') {
            this.fail(`cannot compute ${typeName(a)} mod ${typeName(b)}`);
          }
          if (b === 0) this.fail('modulo by zero');
          stack.push(a % b);
          break;
        }

        case OP.NEG: {
          const v = stack.pop();
          if (typeof v !== 'number') this.fail(`cannot negate ${typeName(v)}`);
          stack.push(-v);
          break;
        }

        case OP.NOT: {
          const v = stack.pop();
          stack.push(v === false || v === null);
          break;
        }

        case OP.EQ: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a === 'number' && typeof b === 'number') stack.push(a === b);
          else stack.push(equals(a, b));
          break;
        }

        case OP.NEQ: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a === 'number' && typeof b === 'number') stack.push(a !== b);
          else stack.push(!equals(a, b));
          break;
        }

        case OP.LT:
        case OP.LE:
        case OP.GT:
        case OP.GE: {
          const b = stack.pop();
          const a = stack.pop();
          if (typeof a === 'number' && typeof b === 'number') {
            if (ins.op === OP.LT) stack.push(a < b);
            else if (ins.op === OP.LE) stack.push(a <= b);
            else if (ins.op === OP.GT) stack.push(a > b);
            else stack.push(a >= b);
          } else {
            stack.push(this.compare(a, b, ins.op));
          }
          break;
        }

        case OP.IN: {
          const haystack = stack.pop();
          const needle = stack.pop();
          stack.push(this.hasMember(needle, haystack));
          break;
        }

        case OP.BIT_AND:
        case OP.BIT_OR:
        case OP.BIT_XOR:
        case OP.SHL:
        case OP.SHR:
        case OP.USHR: {
          const b = stack.pop();
          const a = stack.pop();
          stack.push(this.bitwise(a, b, ins.op));
          break;
        }

        case OP.BIT_NOT: {
          const v = stack.pop();
          if (typeof v !== 'number' || !Number.isInteger(v)) {
            this.fail(`bitwise operators require integers, got ${typeName(v)}`);
          }
          stack.push(~v);
          break;
        }

        case OP.LEN: {
          const v = stack.pop();
          if (Array.isArray(v) || typeof v === 'string') stack.push(v.length);
          else if (v instanceof Map) stack.push(v.size);
          else stack.push(this.lengthOf(v));
          break;
        }

        case OP.ITER_PAIR: {
          const index = stack.pop();
          const object = stack.pop();
          if (object instanceof IterPairs) {
            const pair = object.entries[index];
            stack.push(pair[0], pair[1]);
          } else if (Array.isArray(object) || typeof object === 'string') {
            stack.push(index, object[index]);
          } else if (object instanceof Map || object instanceof LoomInstance) {
            const keys = object instanceof Map ? object.keys() : object.fields.keys();
            let i = 0;
            let key = null;
            for (const k of keys) {
              if (i === index) { key = k; break; }
              i++;
            }
            stack.push(key);
            if (object instanceof Map) stack.push(object.has(key) ? object.get(key) : null);
            else stack.push(object.fields.has(key) ? object.fields.get(key) : null);
          } else {
            this.fail(`cannot iterate over value of type ${typeName(object)}`);
          }
          break;
        }

        case OP.ITER_GET: {
          const index = stack.pop();
          const object = stack.pop();
          if (Array.isArray(object) || typeof object === 'string') stack.push(object[index]);
          else stack.push(this.iterGet(object, index));
          break;
        }

        case OP.THROW: {
          const v = stack.pop();
          throw new LoomThrown(v, this.captureTrace());
        }

        case OP.IMPORT: {
          const specifier = chunk.constants[ins.a];
          const fromPath = chunk.constants[ins.b];
          stack.push(this.loadModule(specifier, fromPath));
          break;
        }

        case OP.TRY:
          frame.handlers.push({ catchPc: ins.a, stackHeight: stack.length, slot: ins.b, raw: false });
          break;

        case OP.TRY_FINALLY:
          frame.handlers.push({ catchPc: ins.a, stackHeight: stack.length, slot: ins.b, raw: true });
          break;

        case OP.POP_HANDLER:
          frame.handlers.pop();
          break;

        case OP.RETHROW: {
          const cell = frame.locals[ins.a];
          const error = cell ? cell.value : null;
          if (error instanceof LoomThrown || error instanceof LoomRuntimeError) throw error;
          throw new LoomThrown(error, this.captureTrace());
        }

        default:
          this.fail(`unknown opcode ${ins.op}`);
      }
    }
  }

  // ----------------------------------------------------------- unwinding

  unwind(err, stopDepth) {
    while (this.frames.length > stopDepth) {
      const frame = this.frames[this.frames.length - 1];
      if (frame.handlers.length > 0) {
        const handler = frame.handlers.pop();
        this.stack.length = handler.stackHeight;
        let value;
        if (handler.raw) {
          // A finally handler receives the error object itself so that RETHROW
          // can preserve its kind and trace after the finally block has run.
          value = err;
        } else if (err instanceof LoomThrown) value = err.value;
        else if (err instanceof LoomRuntimeError) value = err.message;
        else value = String(err);
        frame.locals[handler.slot] = { value };
        frame.ip = handler.catchPc;
        return true;
      }
      this.frames.pop();
      this.stack.length = frame.stackBase;
    }
    return false;
  }

  captureTrace() {
    const trace = [];
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const frame = this.frames[i];
      const code = frame.closure.chunk.code;
      const ins = code[Math.max(0, Math.min(frame.ip - 1, code.length - 1))];
      trace.push({
        file: frame.closure.chunk.file || null,
        name: frame.closure.chunk.name,
        line: ins ? ins.line : 0,
      });
    }
    return trace;
  }

  fail(message) {
    throw new LoomRuntimeError(message, this.captureTrace());
  }

  // -------------------------------------------------------- value semantics

  add(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a + b;
    if (typeof a === 'string' || typeof b === 'string') return this.stringify(a) + this.stringify(b);
    if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
    this.fail(`cannot add ${typeName(a)} and ${typeName(b)}`);
  }

  // String representation used by `str()`, `print()`, `error()` and string
  // concatenation. Instances whose class defines a `str` method use it;
  // everything else falls back to show().
  stringify(value) {
    if (value instanceof LoomInstance) {
      const method = this.findMethod(value.cls, 'str');
      if (method) {
        const result = this.callValue(method, [value]);
        if (typeof result !== 'string') {
          this.fail(`str method of ${value.cls.name} must return a string, got ${typeName(result)}`);
        }
        return result;
      }
    }
    return show(value);
  }

  multiply(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a * b;
    if (typeof a === 'string' && typeof b === 'number') return this.repeatString(a, b);
    if (typeof a === 'number' && typeof b === 'string') return this.repeatString(b, a);
    this.fail(`cannot multiply ${typeName(a)} and ${typeName(b)}`);
  }

  repeatString(s, n) {
    if (!Number.isInteger(n) || n < 0) this.fail('string repetition count must be a non-negative integer');
    if (s.length * n > 50_000_000) this.fail('string repetition result is too large');
    return s.repeat(n);
  }

  compare(a, b, op) {
    const ok =
      (typeof a === 'number' && typeof b === 'number') ||
      (typeof a === 'string' && typeof b === 'string');
    if (!ok) this.fail(`cannot compare ${typeName(a)} with ${typeName(b)}`);
    switch (op) {
      case OP.LT: return a < b;
      case OP.LE: return a <= b;
      case OP.GT: return a > b;
      case OP.GE: return a >= b;
    }
    return false;
  }

  // Bitwise operations work on 32-bit signed integers (JavaScript semantics).
  bitwise(a, b, op) {
    if (
      typeof a !== 'number' || typeof b !== 'number' ||
      !Number.isInteger(a) || !Number.isInteger(b)
    ) {
      this.fail(`bitwise operators require integers, got ${typeName(a)} and ${typeName(b)}`);
    }
    switch (op) {
      case OP.BIT_AND: return a & b;
      case OP.BIT_OR: return a | b;
      case OP.BIT_XOR: return a ^ b;
      case OP.SHL: return a << b;
      case OP.SHR: return a >> b;
      case OP.USHR: return a >>> b;
    }
    return 0;
  }

  lengthOf(value) {
    if (Array.isArray(value) || typeof value === 'string') return value.length;
    if (value instanceof Map) return value.size;
    if (value instanceof LoomInstance) return value.fields.size;
    if (value instanceof IterPairs) return value.entries.length;
    this.fail(`value of type ${typeName(value)} has no length`);
  }

  // Used by `for ... in`: lists/strings iterate elements, maps iterate keys.
  iterGet(object, index) {
    if (Array.isArray(object)) return object[index];
    if (typeof object === 'string') return object[index];
    if (object instanceof Map || object instanceof LoomInstance) {
      const keys = object instanceof Map ? object.keys() : object.fields.keys();
      let i = 0;
      for (const key of keys) {
        if (i === index) return key;
        i++;
      }
      return null;
    }
    this.fail(`cannot iterate over value of type ${typeName(object)}`);
  }

  indexGet(object, index) {
    if (Array.isArray(object)) {
      const i = this.normalizeIndex(index, object.length, 'list');
      return object[i];
    }
    if (typeof object === 'string') {
      const i = this.normalizeIndex(index, object.length, 'string');
      return object[i];
    }
    if (object instanceof Map) {
      const value = object.get(index);
      return value === undefined ? null : value;
    }
    if (object instanceof LoomInstance) {
      const value = object.fields.get(index);
      return value === undefined ? null : value;
    }
    this.fail(`cannot index value of type ${typeName(object)}`);
  }

  // Like indexGet, but out-of-range list/string indices and non-integer
  // indices yield nil. Used by destructuring patterns so missing elements are
  // allowed (and can be filled by defaults).
  indexGetSoft(object, index) {
    if (Array.isArray(object) || typeof object === 'string') {
      if (typeof index !== 'number' || !Number.isInteger(index)) return null;
      let i = index;
      if (i < 0) i += object.length;
      if (i < 0 || i >= object.length) return null;
      return object[i];
    }
    if (object instanceof Map) return object.has(index) ? object.get(index) : null;
    if (object instanceof LoomInstance) return object.fields.has(index) ? object.fields.get(index) : null;
    this.fail(`cannot index value of type ${typeName(object)}`);
  }

  // `needle in haystack`: map key, instance field, list element (deep
  // equality), or string substring.
  hasMember(needle, haystack) {
    if (haystack instanceof Map) return haystack.has(needle);
    if (haystack instanceof LoomInstance) {
      return haystack.fields.has(needle) || this.findGetter(haystack.cls, needle) !== null || this.findSetter(haystack.cls, needle) !== null;
    }
    if (haystack instanceof LoomClass) {
      if (needle === 'name') return true;
      return this.findStaticField(haystack, needle) !== null || this.findStaticGetter(haystack, needle) !== null || this.findStatic(haystack, needle) !== null;
    }
    if (Array.isArray(haystack)) {
      for (const item of haystack) if (equals(item, needle)) return true;
      return false;
    }
    if (typeof haystack === 'string') {
      if (typeof needle !== 'string') {
        this.fail(`string membership expects a string, got ${typeName(needle)}`);
      }
      return haystack.includes(needle);
    }
    this.fail(`'in' expects a map, instance, list or string on the right, got ${typeName(haystack)}`);
  }

  indexSet(object, index, value) {
    if (Array.isArray(object)) {
      const i = this.normalizeIndex(index, object.length, 'list');
      object[i] = value;
      return;
    }
    if (object instanceof Map) {
      object.set(index, value);
      return;
    }
    if (object instanceof LoomInstance) {
      object.fields.set(index, value);
      object.methodCache.delete(index);
      return;
    }
    this.fail(`cannot assign to an index of ${typeName(object)}`);
  }

  normalizeIndex(index, length, what) {
    if (typeof index !== 'number' || !Number.isInteger(index)) {
      this.fail(`${what} index must be an integer, got ${typeName(index)}`);
    }
    let i = index;
    if (i < 0) i += length;
    if (i < 0 || i >= length) this.fail(`${what} index ${index} out of range`);
    return i;
  }

  // Accessor lookup walks the superclass chain (own accessors shadow inherited).
  findGetter(cls, name) {
    let current = cls;
    while (current) {
      if (current.getters.has(name)) return current.getters.get(name);
      current = current.superclass;
    }
    return null;
  }

  // Combined setter/getter lookup cached per class (accessors are fixed when
  // the class is created), so a property write does one cache lookup instead
  // of two superclass walks.
  findAccessors(cls, name) {
    let cache = cls.accessorCache;
    if (cache === undefined) cache = cls.accessorCache = new Map();
    let entry = cache.get(name);
    if (entry === undefined) {
      entry = { setter: this.findSetter(cls, name), getter: this.findGetter(cls, name) };
      cache.set(name, entry);
    }
    return entry;
  }

  findSetter(cls, name) {
    let current = cls;
    while (current) {
      if (current.setters.has(name)) return current.setters.get(name);
      current = current.superclass;
    }
    return null;
  }

  // Static field lookup (walking the superclass chain).
  findStaticField(cls, name) {
    let current = cls;
    while (current) {
      if (current.staticFields.has(name)) return { value: current.staticFields.get(name) };
      current = current.superclass;
    }
    return null;
  }

  // Static accessor lookup (walking the superclass chain).
  findStaticGetter(cls, name) {
    let current = cls;
    while (current) {
      if (current.staticGetters.has(name)) return current.staticGetters.get(name);
      current = current.superclass;
    }
    return null;
  }

  findStaticSetter(cls, name) {
    let current = cls;
    while (current) {
      if (current.staticSetters.has(name)) return current.staticSetters.get(name);
      current = current.superclass;
    }
    return null;
  }

  getProp(object, name) {
    if (object instanceof LoomInstance) {
      if (object.cls.hasGetters) {
        const getter = this.findGetter(object.cls, name);
        if (getter) return this.callValue(getter, [object]);
      }
      // Loom values are never JS undefined, so one Map lookup is enough.
      const field = object.fields.get(name);
      if (field !== undefined) return field;
      let bound = object.methodCache.get(name);
      if (bound === undefined) {
        const method = this.findMethod(object.cls, name);
        if (!method) this.fail(`value of type instance has no property '${name}'`);
        bound = new BoundMethod(method, object);
        object.methodCache.set(name, bound);
      }
      return bound;
    }
    if (object instanceof LoomClass) {
      if (name === 'name') return object.name;
      // Static getters run on every read; then static methods (walking the
      // superclass chain), then instance methods are exposed raw for
      // `super`-style resolution.
      const staticField = this.findStaticField(object, name);
      if (staticField) return staticField.value;
      const staticGetter = this.findStaticGetter(object, name);
      if (staticGetter) return this.callValue(staticGetter, []);
      const staticMethod = this.findStatic(object, name);
      if (staticMethod) return staticMethod;
      const method = this.findMethod(object, name);
      if (method) return method;
      this.fail(`class ${object.name} has no property '${name}'`);
    }
    if (object instanceof Map) return object.has(name) ? object.get(name) : null;
    if (Array.isArray(object) || typeof object === 'string') {
      if (name === 'length') return object.length;
      this.fail(`value of type ${typeName(object)} has no property '${name}'`);
    }
    if (object instanceof Closure) {
      if (name === 'name') return object.chunk.name;
      if (name === 'arity') return object.chunk.arity;
      this.fail(`function has no property '${name}'`);
    }
    if (object instanceof NativeFn) {
      if (name === 'name') return object.name;
      if (name === 'arity') return object.arity;
      this.fail(`function has no property '${name}'`);
    }
    this.fail(`value of type ${typeName(object)} has no property '${name}'`);
  }

  setProp(object, name, value) {
    if (object instanceof Map) {
      object.set(name, value);
      return;
    }
    if (object instanceof LoomInstance) {
      if (object.cls.hasGetters || object.cls.hasSetters) {
        const accessors = this.findAccessors(object.cls, name);
        if (accessors.setter) {
          this.callValue(accessors.setter, [object, value]);
          return;
        }
        if (accessors.getter) this.fail(`cannot set property '${name}' on instance (it has a getter but no setter)`);
      }
      object.fields.set(name, value);
      if (object.methodCache.size > 0) object.methodCache.delete(name);
      return;
    }
    if (object instanceof LoomClass) {
      const setter = this.findStaticSetter(object, name);
      if (setter) {
        this.callValue(setter, [value]);
        return;
      }
      if (this.findStaticField(object, name)) {
        // Assigning an inherited static field creates an own field on this class.
        object.staticFields.set(name, value);
        return;
      }
      this.fail(`cannot set property '${name}' on class ${object.name}`);
    }
    this.fail(`cannot set property '${name}' on ${typeName(object)}`);
  }
}
