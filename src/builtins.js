// Loom standard library. Every builtin is an ordinary native function value.

import {
  NativeFn,
  LoomInstance,
  LoomClass,
  LoomExit,
  truthy,
  typeName,
  show,
  isCallable,
  equals,
} from './values.js';

// `%g`-style formatting: keep the significant digits produced by toPrecision
// but drop trailing zeros in the fraction (and a trailing decimal point).
function trimPrecision(text) {
  const match = text.match(/^(-?)(\d+)(?:\.(\d+))?(e[+-]\d+)?$/);
  if (!match) return text;
  const [, sign, int, frac, exp] = match;
  const trimmed = frac === undefined ? '' : frac.replace(/0+$/, '');
  return sign + int + (trimmed ? '.' + trimmed : '') + (exp || '');
}
function toList(vm, value, what) {
  if (!Array.isArray(value)) vm.fail(`${what} expects a list, got ${typeName(value)}`);
  return value;
}

function toString(vm, value, what) {
  if (typeof value !== 'string') vm.fail(`${what} expects a string, got ${typeName(value)}`);
  return value;
}

function toNumber(vm, value, what) {
  if (typeof value !== 'number') vm.fail(`${what} expects a number, got ${typeName(value)}`);
  return value;
}

function normalizeSliceIndex(i, len) {
  if (i < 0) i += len;
  return Math.max(0, Math.min(len, i));
}

function defaultCompare(vm, a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  vm.fail(`cannot compare ${typeName(a)} with ${typeName(b)}`);
}

function flattenMinMax(vm, args) {
  let values = args;
  if (args.length === 1 && Array.isArray(args[0])) values = args[0];
  if (values.length === 0) vm.fail('min/max expects at least one value');
  for (const v of values) {
    if (typeof v !== 'number') vm.fail(`min/max expects numbers, got ${typeName(v)}`);
  }
  return values;
}

export function installBuiltins(vm) {
  const def = (name, arity, fn) => {
    vm.globals.set(name, { value: new NativeFn(name, arity, fn), const: false });
  };

  // ------------------------------------------------------------- core

  def('print', -1, (vm, args) => {
    vm.stdout(args.map((value) => vm.stringify(value)).join(' ') + '\n');
    return null;
  });

  def('input', 0, (vm) => {
    if (!vm.readLine) vm.fail('input is not available in this host');
    return vm.readLine();
  });

  def('len', 1, (vm, [value]) => {
    if (Array.isArray(value) || typeof value === 'string') return value.length;
    if (value instanceof Map) return value.size;
    if (value instanceof LoomInstance) return value.fields.size;
    vm.fail(`len expects a list, string, map or instance, got ${typeName(value)}`);
  });

  def('str', 1, (vm, [value]) => vm.stringify(value));

  def('exit', -1, (vm, args) => {
    if (args.length > 1) vm.fail('exit expects at most 1 argument');
    let code = 0;
    if (args.length === 1) {
      if (typeof args[0] !== 'number' || !Number.isInteger(args[0])) {
        vm.fail('exit expects an integer status code');
      }
      code = args[0];
    }
    throw new LoomExit(code);
  });

  def('format', -1, (vm, args) => {
    if (args.length < 1) vm.fail('format expects at least 1 argument');
    const template = args[0];
    if (typeof template !== 'string') vm.fail('format expects a string as its first argument');
    let out = '';
    let next = 1; // next positional argument
    let placeholder = 0; // 1-based placeholder counter for error messages
    for (let i = 0; i < template.length; i++) {
      const ch = template[i];
      if (ch === '{') {
        if (template[i + 1] === '{') {
          out += '{';
          i += 1;
          continue;
        }
        const close = template.indexOf('}', i + 1);
        if (close === -1) vm.fail("format: unmatched '{' in template");
        const body = template.slice(i + 1, close);
        placeholder += 1;
        // body = [index] [':' spec] ; spec = ('0' digits) | [align] digits
        let spec = '';
        const colon = body.indexOf(':');
        const head = colon === -1 ? body : body.slice(0, colon);
        if (colon !== -1) spec = body.slice(colon + 1);
        let value;
        if (head === '') {
          if (next >= args.length) vm.fail(`format: missing argument for placeholder #${placeholder}`);
          value = args[next];
          next += 1;
        } else if (/^\d+$/.test(head)) {
          const at = Number(head) + 1;
          if (at >= args.length) vm.fail(`format: missing argument for placeholder #${placeholder}`);
          value = args[at];
        } else {
          vm.fail(`format: unknown placeholder '{${body}}'`);
        }
        let text = vm.stringify(value);
        if (spec !== '') {
          // spec = [sign][0][align][width][.precision][x|X|b|o|f|e|g|d]
          const m = spec.match(/^([+ ]?)(0?)([<>^]?)(\d*)(?:\.(\d+))?([xXbofegd])?$/);
          if (!m) vm.fail(`format: bad format spec '${spec}'`);
          const sign = m[1];
          const fill = m[2] === '0' ? '0' : ' ';
          const align = m[3] || '>';
          const widthText = m[4];
          const precisionText = m[5];
          const type = m[6];
          if (widthText === '' && precisionText === undefined && type === undefined) {
            vm.fail(`format: bad format spec '${spec}'`);
          }
          if (type === 'e' || type === 'g') {
            if (typeof value !== 'number') vm.fail(`format: type '${type}' requires a number`);
            const digits = precisionText === undefined ? 6 : Number(precisionText);
            if (digits > 100) vm.fail('format: precision must be at most 100');
            text = type === 'e' ? value.toExponential(digits) : trimPrecision(value.toPrecision(Math.max(1, digits)));
          } else if (precisionText !== undefined || type === 'f') {
            if (typeof value !== 'number') vm.fail('format: precision requires a number');
            const digits = precisionText === undefined ? 6 : Number(precisionText);
            if (digits > 100) vm.fail('format: precision must be at most 100');
            text = value.toFixed(digits);
          } else if (type === 'x' || type === 'X' || type === 'b' || type === 'o') {
            if (typeof value !== 'number' || !Number.isInteger(value)) {
              vm.fail(`format: type '${type}' requires an integer`);
            }
            const radix = type === 'b' ? 2 : type === 'o' ? 8 : 16;
            text = value.toString(radix);
            if (type === 'X') text = text.toUpperCase();
          } else if (type === 'd') {
            if (typeof value !== 'number' || !Number.isInteger(value)) {
              vm.fail("format: type 'd' requires an integer");
            }
          }
          if (sign !== '') {
            if (typeof value !== 'number') vm.fail('format: sign flag requires a number');
            if (!text.startsWith('-')) text = sign + text;
          }
          const width = widthText === '' ? 0 : Number(widthText);
          if (width > text.length) {
            const pad = width - text.length;
            const signed = text.startsWith('-') || text.startsWith('+') || text.startsWith(' ');
            if (fill === '0' && align === '>' && signed) {
              // Zero padding goes after the sign: "-00042", not "000-42".
              text = text[0] + '0'.repeat(pad) + text.slice(1);
            } else if (align === '<') text = text + fill.repeat(pad);
            else if (align === '>') text = fill.repeat(pad) + text;
            else text = fill.repeat(Math.floor(pad / 2)) + text + fill.repeat(Math.ceil(pad / 2));
          }
        }
        out += text;
        i = close;
      } else if (ch === '}') {
        if (template[i + 1] === '}') {
          out += '}';
          i += 1;
          continue;
        }
        vm.fail("format: unmatched '}' in template");
      } else {
        out += ch;
      }
    }
    return out;
  });

  def('num', 1, (vm, [value]) => {
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'string') {
      const n = Number(value.trim());
      if (Number.isNaN(n)) vm.fail(`cannot convert '${value}' to a number`);
      return n;
    }
    vm.fail(`cannot convert ${typeName(value)} to a number`);
  });

  // `parseInt(text, radix = 10)`: strict integer parsing in bases 2..36. Unlike
  // `num` it never guesses: every character must be a digit of the base.
  def('parseInt', 1, (vm, [value, radix]) => {
    if (typeof value !== 'string') vm.fail('parseInt expects a string');
    const base = radix === undefined || radix === null ? 10 : radix;
    if (typeof base !== 'number' || !Number.isInteger(base) || base < 2 || base > 36) {
      vm.fail('parseInt radix must be an integer between 2 and 36');
    }
    let text = value.trim().toLowerCase();
    if (text.startsWith('+')) text = text.slice(1);
    const negative = text.startsWith('-');
    let body = negative ? text.slice(1) : text;
    // An explicit base prefix must match the radix: 0x for 16, 0b for 2, 0o
    // for 8 (base 10 stays strict, so "0x10" is not a decimal number).
    const prefix = base === 16 ? '0x' : base === 2 ? '0b' : base === 8 ? '0o' : null;
    if (prefix && body.startsWith(prefix)) body = body.slice(2);
    const digits = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base);
    if (body === '' || [...body].some((ch) => !digits.includes(ch))) {
      vm.fail(`cannot parse '${value}' as a base ${base} integer`);
    }
    const magnitude = Number.parseInt(body, base);
    return negative ? -magnitude : magnitude;
  });

  // `eval(source)`: compile and run a source string in the current VM. The
  // chunk shares this VM's globals, so `eval("let x = 1")` defines `x` for the
  // caller. The host must provide `compileSource`; the playground does not.
  def('eval', 1, (vm, [source]) => {
    if (typeof source !== 'string') vm.fail('eval expects a string');
    return vm.evaluate(source);
  });

  // `type` reports the name of a value's type.
  def('type', 1, (vm, [value]) => typeName(value));

  def('instanceOf', 2, (vm, [value, cls]) => {
    if (!(cls instanceof LoomClass)) vm.fail('instanceOf expects a class as its second argument');
    let current = value instanceof LoomInstance ? value.cls : null;
    while (current) {
      if (current === cls) return true;
      current = current.superclass;
    }
    return false;
  });

  def('assert', -1, (vm, args) => {
    vm.assertCount += 1;
    if (args.length < 1) vm.fail('assert expects at least one argument');
    if (!truthy(args[0])) vm.fail(args.length > 1 ? show(args[1]) : 'assertion failed');
    return null;
  });

  def('error', 1, (vm, [value]) => {
    vm.fail(vm.stringify(value));
  });

  def('stackTrace', 0, (vm) => {
    // The current call stack, innermost frame first, formatted exactly like
    // the `at name (line N)` lines printed under a runtime error.
    return vm.captureTrace().map((entry) => `at ${entry.name} (line ${entry.line})`);
  });

  def('clock', 0, (vm) => (Date.now() - vm.startTime) / 1000);
  // `env(name, fallback = nil)`: read an environment variable from the host.
  // A missing variable yields the fallback (nil by default).
  def('env', 1, (vm, [name, fallback]) => {
    if (typeof name !== 'string') vm.fail('env expects a string');
    if (!vm.getEnv) vm.fail('environment variables are not available in this host');
    const value = vm.getEnv(name);
    if (value === undefined || value === null) return fallback === undefined ? null : fallback;
    return value;
  });

  def('argv', 0, (vm) => (Array.isArray(vm.argv) ? vm.argv.slice() : []));

  // ---------------------------------------------------------------- JSON

  def('parseJson', 1, (vm, [text]) => {
    const source = toString(vm, text, 'parseJson');
    let parsed;
    try {
      parsed = JSON.parse(source);
    } catch (error) {
      vm.fail(`invalid JSON: ${error.message}`);
    }
    const convert = (value) => {
      if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
        return value;
      }
      if (Array.isArray(value)) return value.map(convert);
      const map = new Map();
      for (const [key, item] of Object.entries(value)) map.set(key, convert(item));
      return map;
    };
    return convert(parsed);
  });

  def('toJson', -1, (vm, args) => {
    if (args.length < 1 || args.length > 2) vm.fail('toJson expects 1 or 2 arguments');
    const indent = args.length === 2 ? args[1] : undefined;
    let space;
    if (indent !== undefined && indent !== null) {
      if (typeof indent === 'number') space = Math.max(0, Math.min(10, Math.trunc(indent)));
      else if (typeof indent === 'string') space = indent;
      else vm.fail('toJson indent must be a number or string');
    }
    const seen = new Set();
    const convert = (value) => {
      if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) vm.fail('cannot serialize non-finite number to JSON');
        return value;
      }
      if (Array.isArray(value) || value instanceof Map) {
        if (seen.has(value)) vm.fail('cannot serialize circular structure to JSON');
        seen.add(value);
        let result;
        if (Array.isArray(value)) {
          result = value.map(convert);
        } else {
          result = {};
          for (const [key, item] of value) result[show(key)] = convert(item);
        }
        seen.delete(value);
        return result;
      }
      if (value instanceof LoomInstance) {
        if (seen.has(value)) vm.fail('cannot serialize circular structure to JSON');
        seen.add(value);
        // A `toJson()` method (no parameters) overrides the default mapping of
        // the instance's fields to a JSON object.
        const method = vm.findMethod(value.cls, 'toJson');
        let result;
        if (method) {
          result = convert(vm.callValue(method, [value]));
        } else {
          result = {};
          for (const [key, item] of value.fields) result[String(key)] = convert(item);
        }
        seen.delete(value);
        return result;
      }
      vm.fail(`cannot serialize ${typeName(value)} to JSON`);
    };
    return JSON.stringify(convert(args[0]), null, space);
  });

  // ---------------------------------------------------------- collections

  def('push', -1, (vm, args) => {
    if (args.length < 1) vm.fail('push expects a list');
    const list = toList(vm, args[0], 'push');
    for (let i = 1; i < args.length; i++) list.push(args[i]);
    return list;
  });

  def('pop', 1, (vm, [value]) => {
    const list = toList(vm, value, 'pop');
    if (list.length === 0) vm.fail('pop from empty list');
    return list.pop();
  });

  def('keys', 1, (vm, [value]) => {
    if (value instanceof Map) return [...value.keys()];
    if (value instanceof LoomInstance) return [...value.fields.keys()];
    vm.fail(`keys expects a map or instance, got ${typeName(value)}`);
  });

  def('values', 1, (vm, [value]) => {
    if (value instanceof Map) return [...value.values()];
    if (value instanceof LoomInstance) return [...value.fields.values()];
    vm.fail(`values expects a map or instance, got ${typeName(value)}`);
  });

  def('has', 2, (vm, [container, key]) => {
    if (container instanceof Map) return container.has(key);
    if (container instanceof LoomInstance) return container.fields.has(key);
    if (Array.isArray(container)) return typeof key === 'number' && Number.isInteger(key) && key >= -container.length && key < container.length;
    if (typeof container === 'string') return typeof key === 'number' && Number.isInteger(key) && key >= -container.length && key < container.length;
    vm.fail(`has expects a map, list, string or instance, got ${typeName(container)}`);
  });

  def('del', 2, (vm, [map, key]) => {
    if (map instanceof LoomInstance) return map.fields.delete(key);
    if (!(map instanceof Map)) vm.fail(`del expects a map or instance, got ${typeName(map)}`);
    return map.delete(key);
  });

  def('range', -1, (vm, args) => {
    let start = 0;
    let end;
    let step = 1;
    if (args.length === 1) {
      end = toNumber(vm, args[0], 'range');
    } else if (args.length === 2) {
      start = toNumber(vm, args[0], 'range');
      end = toNumber(vm, args[1], 'range');
    } else if (args.length === 3) {
      start = toNumber(vm, args[0], 'range');
      end = toNumber(vm, args[1], 'range');
      step = toNumber(vm, args[2], 'range');
    } else {
      vm.fail('range expects 1 to 3 arguments');
    }
    if (step === 0) vm.fail('range step must not be zero');
    const out = [];
    if (step > 0) {
      for (let i = start; i < end; i += step) out.push(i);
    } else {
      for (let i = start; i > end; i += step) out.push(i);
    }
    if (out.length > 10_000_000) vm.fail('range result is too large');
    return out;
  });

  def('slice', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('slice expects 2 or 3 arguments');
    const [value, rawStart, rawEnd] = args;
    const len = Array.isArray(value) || typeof value === 'string' ? value.length : -1;
    if (len < 0) vm.fail(`slice expects a list or string, got ${typeName(value)}`);
    const start = normalizeSliceIndex(toNumber(vm, rawStart, 'slice'), len);
    const end = rawEnd === undefined || rawEnd === null
      ? len
      : normalizeSliceIndex(toNumber(vm, rawEnd, 'slice'), len);
    return value.slice(start, Math.max(start, end));
  });

  def('sort', -1, (vm, args) => {
    if (args.length < 1 || args.length > 2) vm.fail('sort expects 1 or 2 arguments');
    const copy = toList(vm, args[0], 'sort').slice();
    const cmp = args[1];
    if (cmp === undefined || cmp === null) {
      copy.sort((a, b) => defaultCompare(vm, a, b));
    } else {
      if (!isCallable(cmp)) vm.fail('sort comparator must be a function');
      copy.sort((a, b) => {
        const r = vm.callValue(cmp, [a, b]);
        if (typeof r !== 'number') vm.fail('sort comparator must return a number');
        return r;
      });
    }
    return copy;
  });

  // ---------------------------------------------------- higher-order helpers

  def('map', 2, (vm, [list, fn]) => {
    toList(vm, list, 'map');
    if (!isCallable(fn)) vm.fail('map expects a function');
    const out = new Array(list.length);
    for (let i = 0; i < list.length; i++) out[i] = vm.callValue(fn, [list[i], i]);
    return out;
  });

  def('filter', 2, (vm, [list, fn]) => {
    toList(vm, list, 'filter');
    if (!isCallable(fn)) vm.fail('filter expects a function');
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (truthy(vm.callValue(fn, [list[i], i]))) out.push(list[i]);
    }
    return out;
  });

  def('reduce', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('reduce expects 2 or 3 arguments');
    const list = toList(vm, args[0], 'reduce');
    const fn = args[1];
    if (!isCallable(fn)) vm.fail('reduce expects a function');
    let acc;
    let start;
    if (args.length === 3) {
      acc = args[2];
      start = 0;
    } else {
      if (list.length === 0) vm.fail('reduce of empty list without initial value');
      acc = list[0];
      start = 1;
    }
    for (let i = start; i < list.length; i++) acc = vm.callValue(fn, [acc, list[i], i]);
    return acc;
  });

  def('find', 2, (vm, [list, fn]) => {    toList(vm, list, 'find');
    if (!isCallable(fn)) vm.fail('find expects a function');
    for (let i = 0; i < list.length; i++) {
      if (truthy(vm.callValue(fn, [list[i], i]))) return list[i];
    }
    return null;
  });

  def('any', 2, (vm, [list, fn]) => {
    toList(vm, list, 'any');
    if (!isCallable(fn)) vm.fail('any expects a function');
    for (let i = 0; i < list.length; i++) {
      if (truthy(vm.callValue(fn, [list[i], i]))) return true;
    }
    return false;
  });

  def('all', 2, (vm, [list, fn]) => {
    toList(vm, list, 'all');
    if (!isCallable(fn)) vm.fail('all expects a function');
    for (let i = 0; i < list.length; i++) {
      if (!truthy(vm.callValue(fn, [list[i], i]))) return false;
    }
    return true;
  });

  def('flatMap', 2, (vm, [list, fn]) => {
    toList(vm, list, 'flatMap');
    if (!isCallable(fn)) vm.fail('flatMap expects a function');
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const mapped = vm.callValue(fn, [list[i], i]);
      if (Array.isArray(mapped)) {
        for (const item of mapped) out.push(item);
      } else {
        out.push(mapped);
      }
    }
    return out;
  });

  def('partition', 2, (vm, [list, fn]) => {
    toList(vm, list, 'partition');
    if (!isCallable(fn)) vm.fail('partition expects a function');
    const yes = [];
    const no = [];
    for (let i = 0; i < list.length; i++) {
      if (truthy(vm.callValue(fn, [list[i], i]))) yes.push(list[i]);
      else no.push(list[i]);
    }
    return [yes, no];
  });

  def('findLast', 2, (vm, [list, fn]) => {
    toList(vm, list, 'findLast');
    if (!isCallable(fn)) vm.fail('findLast expects a function');
    for (let i = list.length - 1; i >= 0; i--) {
      if (truthy(vm.callValue(fn, [list[i], i]))) return list[i];
    }
    return null;
  });

  def('findLastIndex', 2, (vm, [list, fn]) => {
    toList(vm, list, 'findLastIndex');
    if (!isCallable(fn)) vm.fail('findLastIndex expects a function');
    for (let i = list.length - 1; i >= 0; i--) {
      if (truthy(vm.callValue(fn, [list[i], i]))) return i;
    }
    return -1;
  });

  def('sumBy', 2, (vm, [list, fn]) => {
    toList(vm, list, 'sumBy');
    if (!isCallable(fn)) vm.fail('sumBy expects a function');
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const value = vm.callValue(fn, [list[i], i]);
      if (typeof value !== 'number') vm.fail(`sumBy expects fn to return numbers, got ${typeName(value)}`);
      total += value;
    }
    return total;
  });

  def('sum', 1, (vm, [list]) => {
    toList(vm, list, 'sum');
    let total = 0;
    for (const value of list) {
      if (typeof value !== 'number') vm.fail(`sum expects numbers, got ${typeName(value)}`);
      total += value;
    }
    return total;
  });

  def('avg', 1, (vm, [list]) => {
    toList(vm, list, 'avg');
    if (list.length === 0) vm.fail('avg of empty list');
    let total = 0;
    for (const value of list) total += toNumber(vm, value, 'avg');
    return total / list.length;
  });

  def('count', 2, (vm, [list, value]) => {
    if (typeof list === 'string') {
      // Counting a substring: non-overlapping occurrences.
      const needle = toString(vm, value, 'count');
      if (needle === '') vm.fail('count pattern must not be empty');
      let n = 0;
      let at = list.indexOf(needle);
      while (at !== -1) {
        n += 1;
        at = list.indexOf(needle, at + needle.length);
      }
      return n;
    }
    toList(vm, list, 'count');
    let n = 0;
    for (const item of list) if (equals(item, value)) n += 1;
    return n;
  });

  def('flatten', -1, (vm, args) => {
    if (args.length < 1 || args.length > 2) vm.fail('flatten expects 1 or 2 arguments');
    const list = toList(vm, args[0], 'flatten');
    const depth = args.length === 2 ? toNumber(vm, args[1], 'flatten') : 1;
    if (!Number.isInteger(depth) || depth < 0) vm.fail('flatten depth must be a non-negative integer');
    const out = [];
    const walk = (items, d) => {
      for (const item of items) {
        if (Array.isArray(item) && d > 0) walk(item, d - 1);
        else out.push(item);
      }
    };
    walk(list, depth);
    return out;
  });

  def('entries', 1, (vm, [value]) => {
    if (value instanceof Map) return [...value.entries()].map(([k, v]) => [k, v]);
    if (value instanceof LoomInstance) return [...value.fields.entries()].map(([k, v]) => [k, v]);
    vm.fail(`entries expects a map or instance, got ${typeName(value)}`);
  });

  def('fromEntries', 1, (vm, [pairs]) => {
    toList(vm, pairs, 'fromEntries');
    const map = new Map();
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length < 2) vm.fail('fromEntries expects a list of [key, value] pairs');
      map.set(pair[0], pair[1]);
    }
    return map;
  });

  def('findIndex', 2, (vm, [list, fn]) => {
    toList(vm, list, 'findIndex');
    if (!isCallable(fn)) vm.fail('findIndex expects a function');
    for (let i = 0; i < list.length; i++) {
      if (truthy(vm.callValue(fn, [list[i], i]))) return i;
    }
    return -1;
  });

  def('unique', -1, (vm, [list, keyFn]) => {
    toList(vm, list, 'unique');
    const withKey = keyFn !== undefined && keyFn !== null;
    if (withKey && !isCallable(keyFn)) vm.fail('unique key must be a function');
    const out = [];
    const seen = new Set();
    const objects = [];
    for (let i = 0; i < list.length; i++) {
      const value = list[i];
      const key = withKey ? vm.callValue(keyFn, [value, i]) : value;
      // Primitives go through a Set; lists/maps are compared with `equals`
      // (deep, matching `==`), instances/functions by reference.
      const primitive = key === null || typeof key === 'number' || typeof key === 'string' || typeof key === 'boolean';
      if (primitive) {
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(value);
      } else {
        if (objects.some((item) => equals(item, key))) continue;
        objects.push(key);
        out.push(value);
      }
    }
    return out;
  });

  def('sortBy', 2, (vm, [list, keyFn]) => {
    toList(vm, list, 'sortBy');
    if (!isCallable(keyFn)) vm.fail('sortBy expects a function');
    // Keys are numbers, strings, or lists of those compared element by
    // element (so `[last, first]` gives a multi-key sort).
    const compareKeys = (a, b) => {
      if (Array.isArray(a) && Array.isArray(b)) {
        const n = Math.min(a.length, b.length);
        for (let i = 0; i < n; i++) {
          const r = compareKeys(a[i], b[i]);
          if (r !== 0) return r;
        }
        return a.length - b.length;
      }
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      if (typeof a === 'string' && typeof b === 'string') {
        return a < b ? -1 : a > b ? 1 : 0;
      }
      vm.fail(
        `sortBy keys must be numbers, strings or lists of those, got ${typeName(a)} and ${typeName(b)}`,
      );
    };
    const keyed = list.map((value, i) => ({ value, key: vm.callValue(keyFn, [value, i]) }));
    keyed.sort((a, b) => compareKeys(a.key, b.key));
    return keyed.map((entry) => entry.value);
  });

  def('groupBy', 2, (vm, [list, keyFn]) => {
    toList(vm, list, 'groupBy');
    if (!isCallable(keyFn)) vm.fail('groupBy expects a function');
    const out = new Map();
    // Primitive keys group by value; list/map keys group by deep equality
    // (like `unique`), keeping the first key instance in the result map.
    const containerKeys = [];
    for (let i = 0; i < list.length; i++) {
      const key = vm.callValue(keyFn, [list[i], i]);
      const primitive = key === null || typeof key === 'number' || typeof key === 'string' || typeof key === 'boolean';
      if (primitive) {
        let bucket = out.get(key);
        if (!bucket) {
          bucket = [];
          out.set(key, bucket);
        }
        bucket.push(list[i]);
      } else {
        let entry = containerKeys.find((candidate) => equals(candidate.key, key));
        if (!entry) {
          entry = { key, bucket: [] };
          containerKeys.push(entry);
          out.set(key, entry.bucket);
        }
        entry.bucket.push(list[i]);
      }
    }
    return out;
  });

  def('chunk', 2, (vm, [list, rawSize]) => {
    toList(vm, list, 'chunk');
    const size = toNumber(vm, rawSize, 'chunk');
    if (!Number.isInteger(size) || size <= 0) vm.fail('chunk size must be a positive integer');
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  });

  def('zip', -1, (vm, args) => {
    if (args.length < 2) vm.fail('zip expects at least two lists');
    for (const arg of args) toList(vm, arg, 'zip');
    let len = args[0].length;
    for (const arg of args) if (arg.length < len) len = arg.length;
    const out = [];
    for (let i = 0; i < len; i++) out.push(args.map((arg) => arg[i]));
    return out;
  });

  // `windows(list, n)`: consecutive n-element sublists. A window longer than
  // the list yields no windows (the result is empty).
  def('windows', 2, (vm, [value, rawCount]) => {
    const list = toList(vm, value, 'windows');
    if (typeof rawCount !== 'number' || !Number.isInteger(rawCount) || rawCount <= 0) {
      vm.fail('windows expects a positive integer window size');
    }
    const out = [];
    for (let i = 0; i + rawCount <= list.length; i++) out.push(list.slice(i, i + rawCount));
    return out;
  });

  // `unzip(rows)`: transpose a list of lists; like `zip`, the shortest row
  // decides the number of columns.
  def('unzip', 1, (vm, [value]) => {
    const rows = toList(vm, value, 'unzip');
    if (rows.length === 0) return [];
    let columns = Infinity;
    for (const row of rows) {
      const list = toList(vm, row, 'unzip');
      if (list.length < columns) columns = list.length;
    }
    const out = [];
    for (let i = 0; i < columns; i++) out.push(rows.map((row) => row[i]));
    return out;
  });

  // `at` supports negative indices (from the end); out of range yields nil.
  def('at', 2, (vm, [value, rawIndex]) => {
    const len = Array.isArray(value) || typeof value === 'string' ? value.length : -1;
    if (len < 0) vm.fail(`at expects a list or string, got ${typeName(value)}`);
    const index = toNumber(vm, rawIndex, 'at');
    if (!Number.isInteger(index)) vm.fail('at expects an integer index');
    const i = index < 0 ? len + index : index;
    if (i < 0 || i >= len) return null;
    return value[i];
  });

  def('first', 1, (vm, [value]) => {
    if (Array.isArray(value) || typeof value === 'string') return value.length > 0 ? value[0] : null;
    vm.fail(`first expects a list or string, got ${typeName(value)}`);
  });

  def('last', 1, (vm, [value]) => {
    if (Array.isArray(value) || typeof value === 'string') return value.length > 0 ? value[value.length - 1] : null;
    vm.fail(`last expects a list or string, got ${typeName(value)}`);
  });

  def('take', 2, (vm, [value, rawCount]) => {
    const len = Array.isArray(value) || typeof value === 'string' ? value.length : -1;
    if (len < 0) vm.fail(`take expects a list or string, got ${typeName(value)}`);
    const n = Math.max(0, Math.min(len, Math.trunc(toNumber(vm, rawCount, 'take'))));
    return value.slice(0, n);
  });

  def('drop', 2, (vm, [value, rawCount]) => {
    const len = Array.isArray(value) || typeof value === 'string' ? value.length : -1;
    if (len < 0) vm.fail(`drop expects a list or string, got ${typeName(value)}`);
    const n = Math.max(0, Math.min(len, Math.trunc(toNumber(vm, rawCount, 'drop'))));
    return value.slice(n);
  });

  // takeWhile / dropWhile: split at the first element where `fn` is falsy
  // (works on lists and strings, like take/drop).
  def('takeWhile', 2, (vm, [value, fn]) => {
    const isString = typeof value === 'string';
    if (!isString && !Array.isArray(value)) {
      vm.fail(`takeWhile expects a list or string, got ${typeName(value)}`);
    }
    if (!isCallable(fn)) vm.fail('takeWhile expects a function');
    const items = isString ? Array.from(value) : value;
    const out = [];
    for (let i = 0; i < items.length; i++) {
      if (!truthy(vm.callValue(fn, [items[i], i]))) break;
      out.push(items[i]);
    }
    return isString ? out.join('') : out;
  });

  def('dropWhile', 2, (vm, [value, fn]) => {
    const isString = typeof value === 'string';
    if (!isString && !Array.isArray(value)) {
      vm.fail(`dropWhile expects a list or string, got ${typeName(value)}`);
    }
    if (!isCallable(fn)) vm.fail('dropWhile expects a function');
    const items = isString ? Array.from(value) : value;
    let i = 0;
    while (i < items.length && truthy(vm.callValue(fn, [items[i], i]))) i++;
    return isString ? items.slice(i).join('') : items.slice(i);
  });

  def('insert', 3, (vm, [list, rawIndex, value]) => {
    toList(vm, list, 'insert');
    let index = toNumber(vm, rawIndex, 'insert');
    if (!Number.isInteger(index)) vm.fail('insert index must be an integer');
    if (index < 0) index = Math.max(0, list.length + index);
    if (index > list.length) index = list.length;
    list.splice(index, 0, value);
    return list;
  });

  def('removeAt', 2, (vm, [list, rawIndex]) => {
    toList(vm, list, 'removeAt');
    let index = toNumber(vm, rawIndex, 'removeAt');
    if (!Number.isInteger(index)) vm.fail('removeAt index must be an integer');
    if (index < 0) index += list.length;
    if (index < 0 || index >= list.length) vm.fail('removeAt index out of range');
    return list.splice(index, 1)[0];
  });

  def('minBy', 2, (vm, [list, keyFn]) => {
    toList(vm, list, 'minBy');
    if (!isCallable(keyFn)) vm.fail('minBy expects a function');
    let best = null;
    let bestKey = null;
    let first = true;
    for (let i = 0; i < list.length; i++) {
      const key = vm.callValue(keyFn, [list[i], i]);
      if (first || key < bestKey) {
        best = list[i];
        bestKey = key;
        first = false;
      }
    }
    return best;
  });

  def('maxBy', 2, (vm, [list, keyFn]) => {
    toList(vm, list, 'maxBy');
    if (!isCallable(keyFn)) vm.fail('maxBy expects a function');
    let best = null;
    let bestKey = null;
    let first = true;
    for (let i = 0; i < list.length; i++) {
      const key = vm.callValue(keyFn, [list[i], i]);
      if (first || key > bestKey) {
        best = list[i];
        bestKey = key;
        first = false;
      }
    }
    return best;
  });

  def('merge', -1, (vm, args) => {
    if (args.length < 1) vm.fail('merge expects at least one map');
    const out = new Map();
    for (const map of args) {
      if (!(map instanceof Map)) vm.fail(`merge expects maps, got ${typeName(map)}`);
      for (const [key, value] of map) out.set(key, value);
    }
    return out;
  });

  def('mapValues', 2, (vm, [map, fn]) => {
    if (!(map instanceof Map)) vm.fail(`mapValues expects a map, got ${typeName(map)}`);
    if (!isCallable(fn)) vm.fail('mapValues expects a function');
    const out = new Map();
    for (const [key, value] of map) out.set(key, vm.callValue(fn, [value, key]));
    return out;
  });

  def('mapKeys', 2, (vm, [map, fn]) => {
    if (!(map instanceof Map)) vm.fail(`mapKeys expects a map, got ${typeName(map)}`);
    if (!isCallable(fn)) vm.fail('mapKeys expects a function');
    const out = new Map();
    for (const [key, value] of map) out.set(vm.callValue(fn, [key, value]), value);
    return out;
  });

  // -------------------------------------------------------------- strings

  def('join', -1, (vm, args) => {
    if (args.length < 1 || args.length > 2) vm.fail('join expects 1 or 2 arguments');
    const list = toList(vm, args[0], 'join');
    const sep = args.length === 2 ? toString(vm, args[1], 'join') : '';
    return list.map((v) => show(v)).join(sep);
  });

  def('split', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('split expects 2 or 3 arguments');
    const value = toString(vm, args[0], 'split');
    const sep = toString(vm, args[1], 'split');
    let limit = -1;
    if (args.length === 3) {
      const n = toNumber(vm, args[2], 'split');
      if (!Number.isInteger(n) || n < 0) vm.fail('split limit must be a non-negative integer');
      limit = n;
    }
    let parts;
    if (sep === '') parts = Array.from(value);
    else parts = value.split(sep);
    return limit >= 0 ? parts.slice(0, limit) : parts;
  });

  def('upper', 1, (vm, [value]) => toString(vm, value, 'upper').toUpperCase());
  def('lower', 1, (vm, [value]) => toString(vm, value, 'lower').toLowerCase());
  def('trim', 1, (vm, [value]) => toString(vm, value, 'trim').trim());
  def('trimStart', 1, (vm, [value]) => toString(vm, value, 'trimStart').trimStart());
  def('trimEnd', 1, (vm, [value]) => toString(vm, value, 'trimEnd').trimEnd());

  def('padStart', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('padStart expects 2 or 3 arguments');
    const value = toString(vm, args[0], 'padStart');
    const target = toNumber(vm, args[1], 'padStart');
    const pad = args.length === 3 ? toString(vm, args[2], 'padStart') : ' ';
    if (pad === '') vm.fail('padStart pad must not be empty');
    if (!Number.isInteger(target) || target < 0) vm.fail('padStart length must be a non-negative integer');
    if (value.length >= target) return value;
    let filler = '';
    while (filler.length < target - value.length) filler += pad;
    return filler.slice(0, target - value.length) + value;
  });

  def('padEnd', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('padEnd expects 2 or 3 arguments');
    const value = toString(vm, args[0], 'padEnd');
    const target = toNumber(vm, args[1], 'padEnd');
    const pad = args.length === 3 ? toString(vm, args[2], 'padEnd') : ' ';
    if (pad === '') vm.fail('padEnd pad must not be empty');
    if (!Number.isInteger(target) || target < 0) vm.fail('padEnd length must be a non-negative integer');
    if (value.length >= target) return value;
    let filler = '';
    while (filler.length < target - value.length) filler += pad;
    return value + filler.slice(0, target - value.length);
  });

  def('chars', 1, (vm, [value]) => Array.from(toString(vm, value, 'chars')));

  def('ord', 1, (vm, [value]) => {
    toString(vm, value, 'ord');
    if (value.length === 0) vm.fail('ord expects a non-empty string');
    return value.codePointAt(0);
  });

  def('chr', 1, (vm, [value]) => {
    const n = toNumber(vm, value, 'chr');
    if (!Number.isInteger(n) || n < 0 || n > 0x10ffff) vm.fail('chr expects a valid code point');
    return String.fromCodePoint(n);
  });

  // Lists support prefix/suffix checks with a list argument (deep equality).
  def('starts', 2, (vm, [value, prefix]) => {
    if (Array.isArray(value)) {
      const wanted = toList(vm, prefix, 'starts');
      if (wanted.length > value.length) return false;
      for (let i = 0; i < wanted.length; i++) if (!equals(value[i], wanted[i])) return false;
      return true;
    }
    toString(vm, value, 'starts');
    toString(vm, prefix, 'starts');
    return value.startsWith(prefix);
  });

  def('ends', 2, (vm, [value, suffix]) => {
    if (Array.isArray(value)) {
      const wanted = toList(vm, suffix, 'ends');
      if (wanted.length > value.length) return false;
      const offset = value.length - wanted.length;
      for (let i = 0; i < wanted.length; i++) if (!equals(value[offset + i], wanted[i])) return false;
      return true;
    }
    toString(vm, value, 'ends');
    toString(vm, suffix, 'ends');
    return value.endsWith(suffix);
  });

  def('contains', 2, (vm, [value, needle]) => {
    if (Array.isArray(value)) return value.some((item) => equals(item, needle));
    if (value instanceof Map) return value.has(needle);
    toString(vm, value, 'contains');
    toString(vm, needle, 'contains');
    return value.includes(needle);
  });

  def('replace', 3, (vm, [value, search, replacement]) => {
    toString(vm, value, 'replace');
    toString(vm, search, 'replace');
    toString(vm, replacement, 'replace');
    if (search === '') vm.fail('replace pattern must not be empty');
    return value.split(search).join(replacement);
  });

  def('replaceFirst', 3, (vm, [value, search, replacement]) => {
    toString(vm, value, 'replaceFirst');
    toString(vm, search, 'replaceFirst');
    toString(vm, replacement, 'replaceFirst');
    if (search === '') vm.fail('replaceFirst pattern must not be empty');
    const at = value.indexOf(search);
    if (at < 0) return value;
    return value.slice(0, at) + replacement + value.slice(at + search.length);
  });

  def('lines', 1, (vm, [value]) => toString(vm, value, 'lines').split(/\r?\n/));

  def('repeat', 2, (vm, [value, rawCount]) => {
    const count = toNumber(vm, rawCount, 'repeat');
    if (!Number.isInteger(count) || count < 0) vm.fail('repeat count must be a non-negative integer');
    if (Array.isArray(value)) {
      // A list repeats by concatenating copies of itself.
      if (value.length * count > 10000000) vm.fail('repeat result is too large');
      const out = [];
      for (let i = 0; i < count; i++) for (const item of value) out.push(item);
      return out;
    }
    const text = toString(vm, value, 'repeat');
    if (text.length * count > 10000000) vm.fail('repeat result is too large');
    return text.repeat(count);
  });

  def('indexOf', -1, (vm, args) => {
    if (args.length < 2 || args.length > 3) vm.fail('indexOf expects 2 or 3 arguments');
    if (Array.isArray(args[0])) {
      // Lists are searched with deep equality (matching `==`).
      const list = args[0];
      let start = args.length === 3 ? Math.trunc(toNumber(vm, args[2], 'indexOf')) : 0;
      if (start < 0) start = Math.max(0, list.length + start);
      for (let i = start; i < list.length; i++) if (equals(list[i], args[1])) return i;
      return -1;
    }
    const value = toString(vm, args[0], 'indexOf');
    const needle = toString(vm, args[1], 'indexOf');
    const start = args.length === 3 ? toNumber(vm, args[2], 'indexOf') : 0;
    return value.indexOf(needle, start);
  });

  def('lastIndexOf', 2, (vm, [value, needle]) => {
    if (Array.isArray(value)) {
      for (let i = value.length - 1; i >= 0; i--) if (equals(value[i], needle)) return i;
      return -1;
    }
    toString(vm, value, 'lastIndexOf');
    toString(vm, needle, 'lastIndexOf');
    return value.lastIndexOf(needle);
  });

  def('reverse', 1, (vm, [value]) => {
    if (Array.isArray(value)) return value.slice().reverse();
    if (typeof value === 'string') return Array.from(value).reverse().join('');
    vm.fail(`reverse expects a list or string, got ${typeName(value)}`);
  });

  // ---------------------------------------------------------------- math

  def('abs', 1, (vm, [x]) => Math.abs(toNumber(vm, x, 'abs')));
  def('floor', 1, (vm, [x]) => Math.floor(toNumber(vm, x, 'floor')));
  def('ceil', 1, (vm, [x]) => Math.ceil(toNumber(vm, x, 'ceil')));
  def('round', 1, (vm, [x]) => Math.round(toNumber(vm, x, 'round')));
  def('sqrt', 1, (vm, [x]) => Math.sqrt(toNumber(vm, x, 'sqrt')));
  def('pow', 2, (vm, [x, y]) => Math.pow(toNumber(vm, x, 'pow'), toNumber(vm, y, 'pow')));
  def('sin', 1, (vm, [x]) => Math.sin(toNumber(vm, x, 'sin')));
  def('cos', 1, (vm, [x]) => Math.cos(toNumber(vm, x, 'cos')));
  def('tan', 1, (vm, [x]) => Math.tan(toNumber(vm, x, 'tan')));
  def('atan2', 2, (vm, [y, x]) => Math.atan2(toNumber(vm, y, 'atan2'), toNumber(vm, x, 'atan2')));
  def('log', 1, (vm, [x]) => Math.log(toNumber(vm, x, 'log')));
  def('exp', 1, (vm, [x]) => Math.exp(toNumber(vm, x, 'exp')));
  def('log2', 1, (vm, [x]) => Math.log2(toNumber(vm, x, 'log2')));
  def('log10', 1, (vm, [x]) => Math.log10(toNumber(vm, x, 'log10')));
  def('asin', 1, (vm, [x]) => Math.asin(toNumber(vm, x, 'asin')));
  def('acos', 1, (vm, [x]) => Math.acos(toNumber(vm, x, 'acos')));
  def('atan', 1, (vm, [x]) => Math.atan(toNumber(vm, x, 'atan')));
  def('hypot', -1, (vm, args) => {
    if (args.length < 1) vm.fail('hypot expects at least one argument');
    let sum = 0;
    for (const value of args) {
      const n = toNumber(vm, value, 'hypot');
      sum += n * n;
    }
    return Math.sqrt(sum);
  });
  // `random()` is Math.random unless `seedRandom(n)` installed a deterministic
  // Park–Miller generator on the VM (products stay below 2^53).
  def('random', 0, (vm) => {
    if (vm.randomState === null || vm.randomState === undefined) return Math.random();
    vm.randomState = (vm.randomState * 48271) % 2147483647;
    return vm.randomState / 2147483647;
  });

  def('seedRandom', 1, (vm, [seed]) => {
    const n = toNumber(vm, seed, 'seedRandom');
    if (!Number.isInteger(n)) vm.fail('seedRandom expects an integer');
    let state = ((n % 2147483647) + 2147483647) % 2147483647;
    if (state === 0) state = 1;
    vm.randomState = state;
    return null;
  });

  def('sign', 1, (vm, [x]) => Math.sign(toNumber(vm, x, 'sign')));
  def('trunc', 1, (vm, [x]) => Math.trunc(toNumber(vm, x, 'trunc')));
  def('clamp', 3, (vm, [x, lo, hi]) => {
    const value = toNumber(vm, x, 'clamp');
    const low = toNumber(vm, lo, 'clamp');
    const high = toNumber(vm, hi, 'clamp');
    if (low > high) vm.fail('clamp expects low <= high');
    return value < low ? low : value > high ? high : value;
  });

  def('toFixed', 2, (vm, [x, digits]) => {
    const value = toNumber(vm, x, 'toFixed');
    const places = toNumber(vm, digits, 'toFixed');
    if (!Number.isInteger(places) || places < 0 || places > 100) {
      vm.fail('toFixed expects an integer digit count between 0 and 100');
    }
    return value.toFixed(places);
  });

  def('min', -1, (vm, args) => {
    const values = flattenMinMax(vm, args);
    let best = values[0];
    for (let i = 1; i < values.length; i++) if (values[i] < best) best = values[i];
    return best;
  });

  def('max', -1, (vm, args) => {
    const values = flattenMinMax(vm, args);
    let best = values[0];
    for (let i = 1; i < values.length; i++) if (values[i] > best) best = values[i];
    return best;
  });

  // ------------------------------------------------------------ host I/O

  vm.globals.set('PI', { value: Math.PI, const: false });

  if (vm.readFile) {
    def('readFile', 1, (vm, [path]) => vm.readFile(toString(vm, path, 'readFile')));
    def('exists', 1, (vm, [path]) => {
      const target = toString(vm, path, 'exists');
      if (!vm.fileExists) vm.fail('exists is not available in this host');
      return vm.fileExists(target);
    });
    def('listDir', 1, (vm, [path]) => {
      const dir = toString(vm, path, 'listDir');
      if (!vm.listDir) vm.fail('listDir is not available in this host');
      return vm.listDir(dir);
    });
  }
  if (vm.writeFile) {
    def('writeFile', 2, (vm, [path, text]) => {
      vm.writeFile(toString(vm, path, 'writeFile'), toString(vm, text, 'writeFile'));
      return null;
    });
    def('appendFile', 2, (vm, [path, text]) => {
      if (!vm.appendFile) vm.fail('appendFile is not available in this host');
      vm.appendFile(toString(vm, path, 'appendFile'), toString(vm, text, 'appendFile'));
      return null;
    });
    def('makeDir', 1, (vm, [path]) => {
      const dir = toString(vm, path, 'makeDir');
      if (!vm.makeDir) vm.fail('makeDir is not available in this host');
      vm.makeDir(dir);
      return null;
    });
  }
}
