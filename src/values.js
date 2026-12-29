// Runtime value model and helpers shared by the VM and the standard library.

export class Closure {
  constructor(chunk, upvalues) {
    this.chunk = chunk;
    this.upvalues = upvalues; // array of cells: { value }
  }
}

export class NativeFn {
  constructor(name, arity, fn) {
    this.name = name;
    this.arity = arity; // -1 = variadic / checked by hand
    this.fn = fn;
  }
}

// A class value: methods is a Map<string, Closure>, statics holds static
// methods, ctor is the own or inherited `init` method, superclass is null or
// another LoomClass.
export class LoomClass {
  constructor(name, methods, statics = null, superclass = null, getters = null, setters = null, staticGetters = null, staticSetters = null, fieldInits = null, staticFields = null) {
    this.name = name;
    this.methods = methods;
    this.staticMethods = statics || new Map();
    this.superclass = superclass;
    this.getters = getters || new Map();
    this.setters = setters || new Map();
    this.staticGetters = staticGetters || new Map();
    this.staticSetters = staticSetters || new Map();
    // Fast path: a class with no accessors anywhere in its chain can skip the
    // superclass walk on every property read. Accessors are fixed at class
    // creation, so these flags never change.
    this.hasGetters = this.getters.size > 0 || (superclass ? superclass.hasGetters : false);
    this.hasStaticGetters = this.staticGetters.size > 0 || (superclass ? superclass.hasStaticGetters : false);
    this.hasSetters = this.setters.size > 0 || (superclass ? superclass.hasSetters : false);
    this.hasStaticSetters = this.staticSetters.size > 0 || (superclass ? superclass.hasStaticSetters : false);
    this.fieldInits = fieldInits || new Map();
    this.staticFields = staticFields || new Map();
    this.ctor = methods.has('init') ? methods.get('init') : (superclass ? superclass.ctor : null);
  }
}

// An instance: fields live in a plain Map; methods live on the class. The
// method cache holds BoundMethod objects so repeated `obj.m(...)` lookups do
// not allocate a new bound method every time (invalidated when a field with
// the same name is set).
export class LoomInstance {
  constructor(cls) {
    this.cls = cls;
    this.fields = new Map();
    this.methodCache = new Map();
  }
}

// A method closure bound to an instance; calling it prepends `self`.
export class BoundMethod {
  constructor(closure, self) {
    this.closure = closure;
    this.self = self;
  }
}

// Raised by the `exit` builtin. It is a plain JS error (not a LoomThrown or
// LoomRuntimeError), so `try/catch` cannot catch it and `finally` blocks are
// skipped; hosts decide what to do with the code (the CLI sets its exit code).
export class LoomExit extends Error {
  constructor(code) {
    super(`exit(${code})`);
    this.name = 'LoomExit';
    this.code = code;
  }
}

// A snapshot of [key, value] pairs taken at the start of a two-variable
// `for (k, v in map)` loop, so iterating a map or instance is O(n) instead of
// walking its keys on every step.
export class IterPairs {
  constructor(entries) {
    this.entries = entries;
  }
}

export function truthy(value) {
  return value !== false && value !== null;
}

export function typeName(value) {
  if (value === null) return 'nil';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'bool';
  if (Array.isArray(value)) return 'list';
  if (value instanceof Map) return 'map';
  if (value instanceof LoomClass) return 'class';
  if (value instanceof LoomInstance) return 'instance';
  if (value instanceof Closure || value instanceof NativeFn || value instanceof BoundMethod) return 'function';
  return 'unknown';
}

export function formatNumber(n) {
  if (Object.is(n, -0)) return '0';
  if (Number.isNaN(n)) return 'nan';
  if (n === Infinity) return 'inf';
  if (n === -Infinity) return '-inf';
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return String(n);
  return String(n);
}

export function show(value) {
  if (value === null) return 'nil';
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return `[${value.map(repr).join(', ')}]`;
  if (value instanceof Map) {
    const parts = [];
    for (const [k, v] of value) parts.push(`${repr(k)}: ${repr(v)}`);
    return `{${parts.join(', ')}}`;
  }
  if (value instanceof Closure) return `<fn ${value.chunk.name}>`;
  if (value instanceof NativeFn) return `<native ${value.name}>`;
  if (value instanceof LoomClass) return `<class ${value.name}>`;
  if (value instanceof LoomInstance) return `<instance ${value.cls.name}>`;
  if (value instanceof BoundMethod) return `<bound method ${value.closure.chunk.name}>`;
  return String(value);
}

export function repr(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  return show(value);
}

// Structural equality with a cycle guard.
export function equals(a, b, seen = null) {
  if (a === b) return true;
  if (a === null || b === null) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    if (seen === null) seen = new Map();
    const pairs = seen.get(a);
    if (pairs && pairs.has(b)) return true;
    if (pairs) pairs.add(b);
    else seen.set(a, new Set([b]));
    for (let i = 0; i < a.length; i++) {
      if (!equals(a[i], b[i], seen)) return false;
    }
    return true;
  }

  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    if (seen === null) seen = new Map();
    const pairs = seen.get(a);
    if (pairs && pairs.has(b)) return true;
    if (pairs) pairs.add(b);
    else seen.set(a, new Set([b]));
    for (const [k, v] of a) {
      if (!b.has(k)) return false;
      if (!equals(v, b.get(k), seen)) return false;
    }
    return true;
  }

  return false;
}

export function isCallable(value) {
  return value instanceof Closure || value instanceof NativeFn ||
    value instanceof LoomClass || value instanceof BoundMethod;
}

export function callableName(value) {
  if (value instanceof Closure) return value.chunk.name;
  if (value instanceof NativeFn) return value.name;
  if (value instanceof LoomClass) return value.name;
  if (value instanceof BoundMethod) return value.closure.chunk.name;
  return '?';
}
