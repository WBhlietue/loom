// Loom test suite. Run with: node tests/run.mjs
// Tests are grouped by language area; each case is a small Loom program whose
// printed output (or expected error substring) is compared exactly.

import { runCapture, compileSource, compileModule, VM } from '../src/index.js';
import { LoomSyntaxError } from '../src/lexer.js';
import { LoomRuntimeError } from '../src/vm.js';
import { OP } from '../src/opcodes.js';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, source, expected, options) {
  const { output, error } = runCapture(source, options);
  if (error) {
    failed++;
    failures.push(`${name}: unexpected ${error.name}: ${error.message}`);
    return;
  }
  if (output !== expected) {
    failed++;
    failures.push(`${name}:\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(output)}`);
    return;
  }
  passed++;
}

function checkValue(name, source, expected) {
  check(name, `print(${source});`, `${expected}\n`);
}

function checkError(name, source, substring) {
  const { error } = runCapture(source);
  if (!error) {
    failed++;
    failures.push(`${name}: expected an error but program succeeded`);
    return;
  }
  if (!(error instanceof LoomSyntaxError || error instanceof LoomRuntimeError)) {
    failed++;
    failures.push(`${name}: expected a Loom error, got internal ${error.name}: ${error.message}`);
    return;
  }
  if (!String(error.message).includes(substring)) {
    failed++;
    failures.push(`${name}: expected error containing ${JSON.stringify(substring)}, got ${JSON.stringify(error.message)}`);
    return;
  }
  passed++;
}

function checkReplValue(name, source, expected) {
  let vm;
  let value;
  try {
    vm = new VM({ stdout: () => {} });
    value = vm.interpret(compileSource(source, { repl: true }));
  } catch (error) {
    failed++;
    failures.push(`${name}: unexpected error: ${error.message}`);
    return;
  }
  if (value !== expected) {
    failed++;
    failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(value)}`);
    return;
  }
  passed++;
}

// ------------------------------------------------------------ literals

check('numbers', 'print(1); print(1.5); print(.5); print(1e3); print(2.5e-1);', '1\n1.5\n0.5\n1000\n0.25\n');
check('strings', 'print("hello"); print(\'world\'); print("a\\tb\\n");', 'hello\nworld\na\tb\n\n');
check('booleans and nil', 'print(true); print(false); print(nil);', 'true\nfalse\nnil\n');
check('negative zero', 'print(-0); print(0.1 + 0.2);', '0\n0.30000000000000004\n');

// ------------------------------------------------------------- arithmetic

check('precedence', 'print(1 + 2 * 3); print((1 + 2) * 3); print(10 - 4 - 3); print(2 * 3 % 4);', '7\n9\n3\n2\n');
check('unary', 'print(-2 * 3); print(-(2 + 3)); print(!false); print(!0); print(not nil);', '-6\n-5\ntrue\nfalse\ntrue\n');
check('division', 'print(7 / 2); print(7 % 3); print(-7 % 3);', '3.5\n1\n-1\n');
check('comparisons', 'print(1 < 2); print(2 <= 2); print(3 > 4); print(4 >= 4); print("a" < "b"); print(1 == 1); print(1 != 2);', 'true\ntrue\nfalse\ntrue\ntrue\ntrue\ntrue\n');
checkValue('string concat', '"ab" + "cd"', 'abcd');
checkValue('string number concat', '"x=" + 3', 'x=3');
checkValue('number string concat', '3 + "x"', '3x');
checkValue('string repeat', '"ab" * 3', 'ababab');
checkValue('list concat', '[1, 2] + [3]', '[1, 2, 3]');
check('logic short circuit', 'let called = 0; fn side() { called = called + 1; return true; } print(false and side()); print(true or side()); print(called);', 'false\ntrue\n0\n');
check('logic values', 'print(0 or 5); print(nil or 5); print(false and 5); print(true and 5);', '0\n5\nfalse\n5\n');

// ------------------------------------------------------------- variables

check('let and assignment', 'let x = 1; x = x + 1; print(x);', '2\n');
check('const', 'const c = 10; print(c * 2);', '20\n');
checkError('assign to const', 'const c = 1; c = 2;', 'constant');
checkError('assign to local const', 'fn f() { const c = 1; c = 2; } f();', 'constant');
check('top level redefinition', 'let x = 1; let x = 2; print(x);', '2\n');
checkError('duplicate local', 'fn f() { let a = 1; let a = 2; } f();', 'already declared');
check('block shadowing allowed', 'fn f() { let a = 1; { let a = 2; print(a); } print(a); } f();', '2\n1\n');
check('shadowing in nested block', 'fn f() { let a = 1; { let b = 2; print(a + b); } print(a); } f();', '3\n1\n');
check('speculative assignment', 'let a = 1; let b = 2; a = b = 7; print(a); print(b);', '7\n7\n');
check('assignment is expression', 'let a = 1; print(a = 5); print(a);', '5\n5\n');

// --------------------------------------------------------- control flow

check('if else', 'let x = 2; if (x == 1) { print("one"); } else if (x == 2) { print("two"); } else { print("other"); }', 'two\n');
check('if single statement', 'let x = 1; if (x) print("yes"); else print("no");', 'yes\n');
check('truthiness', 'if (0) print("zero is truthy"); if ("") print("empty string is truthy"); if (nil) print("bad"); if (false) print("bad");', 'zero is truthy\nempty string is truthy\n');
check('while loop', 'let i = 0; while (i < 3) { print(i); i = i + 1; }', '0\n1\n2\n');
check('while break continue', 'let i = 0; while (i < 10) { i = i + 1; if (i % 2 == 0) continue; if (i > 7) break; print(i); }', '1\n3\n5\n7\n');
check('for in list', 'for (x in [10, 20, 30]) print(x);', '10\n20\n30\n');
check('for in string', 'for (ch in "abc") print(ch);', 'a\nb\nc\n');
check('for in map', 'let m = {a: 1, b: 2}; let total = 0; for (k in m) total = total + m[k]; print(total);', '3\n');
check('for break continue', 'for (x in [1, 2, 3, 4, 5, 6]) { if (x == 2) continue; if (x == 5) break; print(x); }', '1\n3\n4\n');
check('nested loops', 'for (i in [1, 2]) for (j in [10, 20]) print(i * j);', '10\n20\n20\n40\n');
check('loop closures', 'let fs = []; for (i in [1, 2, 3]) { push(fs, fn() { return i; }); } print(fs[0]()); print(fs[1]()); print(fs[2]());', '1\n2\n3\n');

// ------------------------------------------------------------ functions

check('function basics', 'fn add(a, b) { return a + b; } print(add(2, 3));', '5\n');
check('implicit nil return', 'fn f() {} print(f());', 'nil\n');
check('recursion', 'fn fact(n) { if (n <= 1) return 1; return n * fact(n - 1); } print(fact(10));', '3628800\n');
check('mutual recursion', 'fn isEven(n) { if (n == 0) return true; return isOdd(n - 1); } fn isOdd(n) { if (n == 0) return false; return isEven(n - 1); } print(isEven(10)); print(isOdd(7));', 'true\ntrue\n');
check('closure counter', 'fn makeCounter() { let n = 0; return fn() { n = n + 1; return n; }; } let c = makeCounter(); print(c()); print(c()); print(c());', '1\n2\n3\n');
check('closures share cells', 'fn makePair() { let n = 0; return [fn() { n = n + 1; }, fn() { return n; }]; } let p = makePair(); p[0](); p[0](); print(p[1]());', '2\n');
check('nested closures', 'fn outer() { let x = 10; fn mid() { fn inner() { return x; } return inner(); } return mid(); } print(outer());', '10\n');
check('closure captures parameter', 'fn makeAdder(a) { return fn(b) { return a + b; }; } print(makeAdder(3)(4));', '7\n');
check('local recursive lambda', 'fn test() { let fact = fn(n) { if (n < 2) return 1; return n * fact(n - 1); }; return fact(6); } print(test());', '720\n');
check('function value', 'fn twice(f, x) { return f(f(x)); } fn inc(x) { return x + 1; } print(twice(inc, 5));', '7\n');
check('functions are first class', 'let fs = [fn(x) { return x * 2; }, fn(x) { return x + 1; }]; print(fs[0](5)); print(fs[1](5));', '10\n6\n');
check('mutual recursion top level', 'fn a(n) { if (n == 0) return 1; return b(n - 1); } fn b(n) { if (n == 0) return 0; return a(n - 1); } print(a(5)); print(a(4));', '0\n1\n');
checkError('wrong arity', 'fn f(a) { return a; } f();', 'expects 1');
checkError('call non function', 'let x = 1; x();', 'cannot call');

// ---------------------------------------------------------- collections

check('list literal and indexing', 'let l = [1, "two", true, nil]; print(l[0]); print(l[1]); print(l[2]); print(l[3]); print(l[-1]); print(l.length);', '1\ntwo\ntrue\nnil\nnil\n4\n');
check('list mutation', 'let l = [1, 2, 3]; l[1] = 20; l[-1] = 30; print(l); print(push(l, 4)); print(pop(l)); print(l);', '[1, 20, 30]\n[1, 20, 30, 4]\n4\n[1, 20, 30]\n');
check('list equality', 'print([1, [2, 3]] == [1, [2, 3]]); print([1, 2] == [1, 3]); print({a: 1} == {a: 1});', 'true\nfalse\ntrue\n');
check('map literal and access', 'let m = {a: 1, "b c": 2, 3: "three"}; print(m.a); print(m["b c"]); print(m[3]); print(m.missing); print(len(m));', '1\n2\nthree\nnil\n3\n');
check('map mutation', 'let m = {a: 1}; m.b = 2; m["c"] = 3; print(m.a + m.b + m.c); print(has(m, "a")); print(del(m, "a")); print(has(m, "a")); print(len(m));', '6\ntrue\ntrue\nfalse\n2\n');
check('keys and values', 'let m = {a: 1, b: 2}; print(keys(m)); print(values(m));', '["a", "b"]\n[1, 2]\n');
check('list of maps', 'let rows = [{n: 1}, {n: 2}]; print(rows[1].n); rows[1].n = 5; print(rows[1].n);', '2\n5\n');
check('string indexing', 'let s = "abc"; print(s[0]); print(s[-1]); print(s.length);', 'a\nc\n3\n');
checkError('index out of range', 'let l = [1]; print(l[5]);', 'out of range');
checkError('non integer index', 'let l = [1]; print(l[0.5]);', 'integer');
checkError('index non list', 'let x = 5; print(x[0]);', 'cannot index');

// ---------------------------------------------------------- exceptions

check('throw and catch', 'try { throw "boom"; } catch (e) { print("caught " + e); }', 'caught boom\n');
check('runtime error caught', 'try { let x = 1 / 0; } catch (e) { print("caught: " + e); }', 'caught: division by zero\n');
check('catch resumes', 'try { error("x"); } catch (e) { print(e); } print("after");', 'x\nafter\n');
check('throw non string', 'try { throw [1, 2]; } catch (e) { print(e); }', '[1, 2]\n');
checkError('uncaught message', 'throw "boom";', 'uncaught exception: boom');
check('try without error', 'try { print("ok"); } catch (e) { print("bad"); } print("done");', 'ok\ndone\n');
check('throw inside function', 'fn f() { throw "deep"; } try { f(); } catch (e) { print(e); }', 'deep\n');
check('nested try', 'try { try { throw "inner"; } catch (e) { print("inner:" + e); throw "outer"; } } catch (e) { print("outer:" + e); }', 'inner:inner\nouter:outer\n');
check('error in catch handler', 'try { try { throw "a"; } catch (e) { throw "b"; } } catch (e) { print(e); }', 'b\n');
check('break inside try inside loop', 'for (x in [1, 2, 3]) { try { if (x == 2) break; } catch (e) { print("bad"); } print(x); } print("end");', '1\nend\n');
check('continue inside try', 'let out = []; for (x in [1, 2, 3]) { try { if (x == 2) continue; push(out, x); } catch (e) {} } print(out);', '[1, 3]\n');
check('return inside try', 'fn f() { try { return 1; } catch (e) { return 2; } } print(f());', '1\n');
check('throw through native callback', 'try { map([1], fn(x) { throw "e"; }); } catch (e) { print(e); }', 'e\n');
check('try inside callback', 'print(map([1, 2], fn(x) { try { if (x == 2) throw "e"; } catch (e) { return "caught"; } return x; }));', '[1, "caught"]\n');
check('sort comparator error caught', 'try { sort([2, 1], fn(a, b) { throw "cmp"; }); } catch (e) { print(e); }', 'cmp\n');

// Runtime errors carry a stack trace with function names and line numbers.
{
  const vm = new VM({ stdout: () => {} });
  let error = null;
  try {
    vm.interpret(compileSource('fn inner() {\n  error("boom");\n}\nfn outer() {\n  inner();\n}\nouter();'));
  } catch (e) {
    error = e;
  }
  const trace = error ? error.trace.map((f) => `${f.name}:${f.line}`).join(' < ') : '';
  const expected = 'inner:2 < outer:5 < <main>:7';
  if (error && error.message === 'boom' && trace === expected) passed++;
  else {
    failed++;
    failures.push(`stack trace: expected ${JSON.stringify(expected)} (boom), got ${JSON.stringify(trace)} (${error && error.message})`);
  }
}

// ------------------------------------------------------------- stdlib

check('map builtin', 'print(map([1, 2, 3], fn(x) { return x * x; }));', '[1, 4, 9]\n');
check('map with index', 'print(map(["a", "b"], fn(x, i) { return x + i; }));', '["a0", "b1"]\n');
check('filter builtin', 'print(filter([1, 2, 3, 4, 5, 6], fn(x) { return x % 2 == 0; }));', '[2, 4, 6]\n');
check('reduce builtin', 'print(reduce([1, 2, 3, 4], fn(a, b) { return a + b; })); print(reduce([1, 2, 3], fn(a, b) { return a + b; }, 10));', '10\n16\n');
check('find any all', 'print(find([1, 2, 3, 4], fn(x) { return x > 2; })); print(any([1, 2], fn(x) { return x > 1; })); print(all([1, 2], fn(x) { return x > 1; }));', '3\ntrue\nfalse\n');
check('sort numbers', 'print(sort([3, 1, 2]));', '[1, 2, 3]\n');
check('sort strings', 'print(sort(["b", "a", "c"]));', '["a", "b", "c"]\n');
check('sort comparator', 'print(sort([1, 3, 2], fn(a, b) { return b - a; }));', '[3, 2, 1]\n');
check('sort does not mutate', 'let l = [3, 1, 2]; sort(l); print(l);', '[3, 1, 2]\n');
check('range variants', 'print(range(4)); print(range(2, 5)); print(range(5, 0, -2));', '[0, 1, 2, 3]\n[2, 3, 4]\n[5, 3, 1]\n');
check('slice list', 'print(slice([1, 2, 3, 4], 1, 3)); print(slice([1, 2, 3, 4], -2)); print(slice("hello", 1, 4));', '[2, 3]\n[3, 4]\nell\n');
check('join split', 'print(join([1, 2, 3], "-")); print(split("a,b,c", ",")); print(split("abc", ""));', '1-2-3\n["a", "b", "c"]\n["a", "b", "c"]\n');
check('string helpers', 'print(upper("ab")); print(lower("AB")); print(trim("  x  ")); print(chars("hi")); print(ord("A")); print(chr(66));', 'AB\nab\nx\n["h", "i"]\n65\nB\n');
check('string search helpers', 'print(starts("hello", "he")); print(ends("hello", "lo")); print(contains("hello", "ell"));', 'true\ntrue\ntrue\n');
check('math helpers', 'print(abs(-3)); print(floor(2.7)); print(ceil(2.1)); print(round(2.5)); print(sqrt(16)); print(pow(2, 10)); print(min(3, 1, 2)); print(max([3, 9, 2]));', '3\n2\n3\n3\n4\n1024\n1\n9\n');
check('type builtin', 'print(type(1)); print(type("s")); print(type([])); print(type({})); print(type(nil)); print(type(true)); print(type(fn() {}));', 'number\nstring\nlist\nmap\nnil\nbool\nfunction\n');
check('str builtin', 'print(str(42)); print(str([1, "a"])); print(str(nil));', '42\n[1, "a"]\nnil\n');
check('num builtin', 'print(num("42")); print(num("3.5") + 1); print(num(true));', '42\n4.5\n1\n');
checkError('num invalid', 'print(num("abc"));', 'convert');

// ------------------------------------------------------------- syntax

checkError('missing semicolon', 'print(1) print(2)', "';'");
checkError('unterminated string', 'print("abc);', 'unterminated string');
checkError('unterminated block', 'fn f() { print(1);', 'end of input');
checkError('unexpected token', 'let = 1;', 'expected variable name');
checkError('bad assignment target', '(1 + 2) = 3;', 'invalid assignment target');
checkError('break outside loop', 'break;', 'outside of a loop');
checkError('continue outside loop', 'continue;', 'outside of a loop');
check('comments', '// hello\nprint(1); /* block\ncomment */ print(2);', '1\n2\n');
check('empty statements', ';;; print(1);;;', '1\n');

// --------------------------------------------------------------- REPL

checkReplValue('repl expression value', '1 + 2', 3);
checkReplValue('repl last statement value', 'let a = 5; a * 2', 10);
checkReplValue('repl assignment value', 'let a = 1; a = 9', 9);

// A VM can be reused across compilations; globals persist like in the REPL.
{
  const vm = new VM({ stdout: () => {} });
  vm.interpret(compileSource('let counter = 10;', { repl: true }));
  vm.interpret(compileSource('counter = counter + 1;', { repl: true }));
  const value = vm.interpret(compileSource('counter * 2', { repl: true }));
  if (value === 22) passed++;
  else {
    failed++;
    failures.push(`repl globals persist: expected 22, got ${JSON.stringify(value)}`);
  }
}

// -------------------------------------------- 1.1: bitwise / ternary / compound

check('bitwise operators', 'print(6 & 3); print(6 | 3); print(6 ^ 3); print(1 << 4); print(16 >> 2); print(~5); print(-1 & 255);', '2\n7\n5\n16\n4\n-6\n255\n');
check('bitwise precedence', 'print(1 + 2 << 3); print(1 | 2 & 4); print(2 * 3 & 7); print(5 ^ 1 | 2); print(16 >> 1 + 1);', '24\n1\n6\n6\n4\n');
checkError('bitwise requires integers', 'print(1.5 & 2);', 'integers');
checkError('bitwise requires numbers', 'print("a" | 1);', 'integers');

check('conditional expression', 'print(1 < 2 ? "yes" : "no"); print(false ? 1 : 2); print(nil ? 1 : 2);', 'yes\n2\n2\n');
check('conditional nested', 'print(false ? 1 : true ? 2 : 3); print(true ? false ? "a" : "b" : "c");', '2\nb\n');
check('conditional with calls', 'let x = 0; x = true ? 5 : 6; print(x); let y = 1; print(y > 0 ? y + 1 : y - 1);', '5\n2\n');
check('conditional short circuits', 'let n = 0; fn side() { n = n + 1; return true; } print(true ? 1 : side()); print(false ? side() : 2); print(n);', '1\n2\n0\n');
check('conditional precedence with or', 'print(false or true ? "a" : "b"); print(false ? "c" : false or true ? "d" : "e");', 'a\nd\n');
check('conditional with collections', 'print(true ? {a: 1} : {b: 2}); print(false ? [1] : [2, 3]);', '{"a": 1}\n[2, 3]\n');

check('compound assignment', 'let x = 5; x += 2; x *= 3; x -= 1; x /= 2; x %= 4; print(x);', '2\n');
check('compound bitwise assignment', 'let x = 6; x &= 3; print(x); x |= 8; print(x); x ^= 1; print(x); x <<= 2; print(x); x >>= 1; print(x);', '2\n10\n11\n44\n22\n');
check('compound string assignment', 'let s = "ab"; s += "cd"; print(s);', 'abcd\n');
check('compound on list element', 'let l = [1, 2]; l[0] += 10; l[1] *= 3; print(l);', '[11, 6]\n');
check('compound on map property', 'let m = {a: 1}; m.a += 5; m["b"] = 2; m["b"] *= 4; print(m);', '{"a": 6, "b": 8}\n');
check('compound on upvalue', 'fn make() { let n = 1; let inc = fn() { n += 5; return n; }; inc(); return n; } print(make());', '6\n');
check('compound is an expression', 'let x = 1; let y = (x += 2); print(x, y);', '3 3\n');
check('compound with conditional rhs', 'let x = 1; x += true ? 2 : 3; print(x);', '3\n');
checkError('compound on const', 'const c = 1; c += 2;', 'constant');
checkError('compound on local const', 'fn f() { const c = 1; c *= 2; } f();', 'constant');

// ------------------------------------------------------------- finally (1.3)

check('try finally without catch', 'try { print("t"); } finally { print("f"); }', 't\nf\n');
check('try catch finally', 'try { throw "e"; } catch (e) { print("c:" + e); } finally { print("f"); }', 'c:e\nf\n');
check('try finally error propagation', 'try { try { throw "e"; } finally { print("f"); } } catch (e) { print("c:" + e); }', 'f\nc:e\n');
check('finally runs with runtime error', 'try { try { let x = 1 / 0; } finally { print("f"); } } catch (e) { print("c:" + e); }', 'f\nc:division by zero\n');
check('finally on return', 'fn f() { try { return 1; } finally { print("f"); } } print(f());', 'f\n1\n');
check('finally return overrides', 'fn f() { try { return 1; } finally { return 2; } } print(f());', '2\n');
check('finally throw overrides return', 'fn f() { try { return 1; } finally { throw "x"; } } try { print(f()); } catch (e) { print("c:" + e); }', 'c:x\n');
check('finally on break', 'for (x in [1, 2, 3]) { try { if (x == 2) break; print(x); } finally { print("f" + x); } } print("end");', '1\nf1\nf2\nend\n');
check('finally on continue', 'for (x in [1, 2, 3]) { try { if (x == 2) continue; print(x); } finally { print("f" + x); } }', '1\nf1\nf2\n3\nf3\n');
check('finally on break inside catch', 'for (x in [1, 2, 3]) { try { throw x; } catch (e) { if (e == 2) break; print(e); } finally { print("f" + x); } } print("end");', '1\nf1\nf2\nend\n');
check('nested finally order on return', 'fn f() { try { try { return 1; } finally { print("inner"); } } finally { print("outer"); } } print(f());', 'inner\nouter\n1\n');
check('nested finally order on error', 'try { try { try { throw "e"; } finally { print("a"); } } finally { print("b"); } } catch (e) { print("c:" + e); }', 'a\nb\nc:e\n');
check('nested finally order on break', 'for (x in [1, 2]) { try { try { break; } finally { print("inner"); } } finally { print("outer"); } } print("end");', 'inner\nouter\nend\n');
check('return value evaluated before finally', 'fn f() { let x = 0; try { return x; } finally { x = 5; print(x); } } print(f());', '5\n0\n');
check('finally with catch rethrow', 'try { try { throw "a"; } catch (e) { throw "b"; } finally { print("f"); } } catch (e) { print("c:" + e); }', 'f\nc:b\n');
check('finally with nested loops inside', 'try { for (x in range(3)) { print(x); } } finally { print("f"); }', '0\n1\n2\nf\n');
check('finally with local variables', 'try { print("t"); } finally { let a = 1; let b = 2; print(a + b); }', 't\n3\n');
check('finally not skipped by throw in catch', 'try { try { throw "a"; } catch (e) { throw "b"; } finally { print("f"); } } catch (e) { print(e); } print("after");', 'f\nb\nafter\n');
checkError('try without catch or finally', 'try { print(1); }', "expected 'catch' or 'finally'");
checkError('catch variable not visible in finally', 'try { throw "e"; } catch (e) { } finally { print(e); }', "undefined variable 'e'");

{
  const r = runCapture('try { let x = 1 / 0; } finally { print("f"); }');
  if (r.output === 'f\n' && r.error instanceof LoomRuntimeError && r.error.message === 'division by zero') passed++;
  else {
    failed++;
    failures.push(`finally rethrow keeps runtime error: got output ${JSON.stringify(r.output)} error ${r.error && r.error.message}`);
  }
}

{
  const r = runCapture('try { print("a"); } finally { print("b"); } throw "after";');
  if (r.output === 'a\nb\n' && r.error && r.error.message.includes('after')) passed++;
  else {
    failed++;
    failures.push(`finally leaves no stale handler: got output ${JSON.stringify(r.output)} error ${r.error && r.error.message}`);
  }
}

// ------------------------------------------------------ do/while (1.4)

check('do while basic', 'let i = 0; do { print(i); i += 1; } while (i < 3);', '0\n1\n2\n');
check('do while runs once when condition is false', 'let i = 0; do { print("once"); } while (false); print(i);', 'once\n0\n');
check('do while break continue', 'let i = 0; do { i += 1; if (i == 2) continue; if (i == 4) break; print(i); } while (i < 10);', '1\n3\n');
check('do while nested', 'let i = 0; do { let j = 0; do { print(i * 10 + j); j += 1; } while (j < 2); i += 1; } while (i < 2);', '0\n1\n10\n11\n');
check('do while with finally on continue', 'let i = 0; do { i += 1; try { if (i == 2) continue; print(i); } finally { print("f" + i); } } while (i < 3);', '1\nf1\nf2\n3\nf3\n');

// --------------------------------------------------------- switch (1.4)

check('switch basic', 'let x = 2; switch (x) { case 1: print("one"); break; case 2: print("two"); break; default: print("other"); }', 'two\n');
check('switch default', 'let x = 9; switch (x) { case 1: print("one"); break; default: print("other"); }', 'other\n');
check('switch no match no default', 'switch (5) { case 1: print("one"); break; } print("after");', 'after\n');
check('switch fallthrough', 'let x = 1; switch (x) { case 1: print("one"); case 2: print("two"); break; default: print("other"); }', 'one\ntwo\n');
check('switch default fallthrough', 'let x = 5; switch (x) { default: print("default"); case 1: print("one"); break; case 2: print("two"); }', 'default\none\n');
check('switch strings', 'let day = "tue"; switch (day) { case "mon": print(1); break; case "tue": print(2); break; default: print(0); }', '2\n');
check('switch multiple labels', 'let x = 2; switch (x) { case 1: case 2: print("small"); break; default: print("big"); }', 'small\n');
check('switch on booleans and nil', 'switch (nil) { case false: print("f"); break; case nil: print("nil"); break; default: print("d"); }', 'nil\n');
check('switch expression evaluated once', 'let calls = 0; fn value() { calls += 1; return 2; } switch (value()) { case 1: print(1); break; case 2: print(2); break; case 2: print("dup"); break; } print(calls);', '2\n1\n');
check('switch in loop with continue', 'for (x in [1, 2, 3, 4]) { switch (x) { case 2: continue; case 3: print("three"); break; default: print(x); } }', '1\nthree\n4\n');
check('switch break exits only the switch', 'for (x in [1, 2, 3]) { switch (x) { case 2: break; default: print(x); } print("after" + x); }', '1\nafter1\nafter2\n3\nafter3\n');
check('nested switch', 'let a = 1; let b = 2; switch (a) { case 1: switch (b) { case 2: print("12"); break; default: print("1?"); } break; default: print("?"); }', '12\n');
check('switch with finally on break', 'for (x in [1, 2, 3]) { try { switch (x) { case 2: break; default: print(x); } print("in" + x); } finally { print("f" + x); } }', '1\nin1\nf1\nin2\nf2\n3\nin3\nf3\n');
check('empty switch', 'switch (1) {} print("ok");', 'ok\n');
checkError('duplicate default', 'switch (1) { default: print(1); default: print(2); }', 'duplicate default');
checkError('continue inside switch outside loop', 'switch (1) { case 1: continue; }', "'continue' outside of a loop");

// -------------------------------------------------- string interpolation (1.5)

check('template basic', 'let name = "Loom"; print("hello ${name}!");', 'hello Loom!\n');
check('template expressions', 'let a = 2; let b = 3; print("${a} + ${b} = ${a + b}");', '2 + 3 = 5\n');
check('template nested calls', 'fn sq(x) { return x * x; } print("sq=${sq(4)}");', 'sq=16\n');
check('template multiple and literals', 'let s = "x"; print("a${s}b${s}c");', 'axbxc\n');
check('template converts values', 'print("${[1, 2]} ${nil} ${true}");', '[1, 2] nil true\n');
check('template with map literal', 'let m = {a: 5}; print("${m.a}");', '5\n');
check('template with conditional', 'let n = 3; print("${n % 2 == 0 ? "even" : "odd"}");', 'odd\n');
check('template with escaped dollar', 'print("\\${not} ${1}");', '${not} 1\n');
check('template nested template', 'let x = "X"; print("outer ${"inner ${x}"} end");', 'outer inner X end\n');
check('template with newline in expression', 'print("${1 +\n2}");', '3\n');
check('template with braces inside expression', 'let m = {a: 1}; print("${{a: 2}.a} ${m.a}");', '2 1\n');
check('template with comments in expression', 'print("${1 + /* c */ 2} ${3 // x\n}");', '3 3\n');
check('single-quoted strings do not interpolate', "let x = 1; print('${x}');", '${x}\n');
check('dollar without brace is literal', 'print("$ {} $x");', '$ {} $x\n');
checkError('template empty expression', 'print("${}");', 'unexpected end of input');
checkError('template unterminated expression', 'print("a ${1 + 2");', 'unterminated');

{
  const r = runCapture('let a = 1;\nlet b = "${missing}";');
  const line = r.error && r.error.trace && r.error.trace[0] && r.error.trace[0].line;
  if (r.error instanceof LoomRuntimeError && line === 2) passed++;
  else {
    failed++;
    failures.push(`template error line: expected runtime error at line 2, got ${r.error && r.error.message} line ${line}`);
  }
}

// ------------------------------------------------------------ classes (1.6)

check('class basic', 'class Point { init(x, y) { this.x = x; this.y = y; } sum() { return this.x + this.y; } } let p = Point(2, 3); print(p.x, p.y, p.sum());', '2 3 5\n');
check('class methods are bound', 'class C { init() { this.n = 0; } inc() { this.n += 1; return this.n; } } let c = C(); let f = c.inc; print(f()); print(f()); print(c.n);', '1\n2\n2\n');
check('class without init', 'class A { hi() { return "hi"; } } let a = A(); print(a.hi());', 'hi\n');
check('method calls method', 'class A { init() { this.v = 10; } get() { return this.v; } double() { return this.get() * 2; } } print(A().double());', '20\n');
check('multiple instances are independent', 'class Counter { init() { this.n = 0; } inc() { this.n += 1; return this.n; } } let a = Counter(); let b = Counter(); a.inc(); a.inc(); print(a.n, b.n);', '2 0\n');
check('class values are first class', 'class A { init() { this.x = 1; } } let K = A; let a = K(); print(a.x);', '1\n');
check('class field shadows method', 'class A { m() { return 1; } } let a = A(); print(a.m()); a.m = 5; print(a.m);', '1\n5\n');
check('class init args', 'class A { init(a) { this.a = a; } } print(A(7).a);', '7\n');
check('class init return value ignored', 'class A { init() { this.x = 1; return 99; } } print(A().x);', '1\n');
check('this inside nested closure', 'class A { init() { this.n = 1; } make() { return fn() { this.n += 1; return this.n; }; } } let a = A(); let f = a.make(); print(f(), f());', '2 3\n');
check('class name visible in methods', 'class A { make() { return A; } } print(type(A().make()));', 'class\n');
check('type of class and instance', 'class A {} print(type(A)); print(type(A()));', 'class\ninstance\n');
check('instance as map-like', 'class A { init() { this.a = 1; this.b = 2; } } let x = A(); print(len(x)); print(keys(x)); print(has(x, "a")); x["c"] = 3; print(x.c);', '2\n["a", "b"]\ntrue\n3\n');
check('for over instance keys', 'class A { init() { this.a = 1; this.b = 2; } } let x = A(); let t = 0; for (k in x) t += x[k]; print(t);', '3\n');
check('class in local scope', 'fn make() { class A { init(v) { this.v = v; } } return A(5); } print(make().v);', '5\n');
check('method recursion', 'class A { init() { this.n = 0; } rec(x) { if (x == 0) return 0; return x + this.rec(x - 1); } } print(A().rec(4));', '10\n');
check('garbage collection friendly closure method', 'class A { init() { this.n = 0; } counter() { return fn() { this.n += 1; return this.n; }; } } let c = A().counter(); print(c(), c());', '1 2\n');
check('print instance and class', 'class A {} print(A()); print(A);', '<instance A>\n<class A>\n');
checkError('method not found', 'class A {} let a = A(); a.nope();', 'no property');
checkError('this outside class', 'print(this);', "undefined variable 'this'");
checkError('class keyword cannot be variable', 'let class = 1;', 'expected variable name');

// -------------------------------------------------------- inheritance (1.10)

check('class inheritance', 'class A { init() { this.x = 1; } getX() { return this.x; } } class B extends A { double() { return this.getX() * 2; } } let b = B(); print(b.x); print(b.getX()); print(b.double());', '1\n1\n2\n');
check('inherited constructor', 'class A { init(x) { this.x = x; } } class B extends A { } let b = B(5); print(b.x);', '5\n');
check('super constructor', 'class A { init(x) { this.x = x; } } class B extends A { init(x, y) { super(x); this.y = y; } sum() { return this.x + this.y; } } let b = B(3, 4); print(b.sum());', '7\n');
check('super method call', 'class A { greet() { return "A"; } } class B extends A { greet() { return super.greet() + "B"; } } print(B().greet());', 'AB\n');
check('override chain', 'class A { who() { return "A"; } } class B extends A { who() { return "B"; } } class C extends B { } print(C().who());', 'B\n');
check('super method through defining class chain', 'class A { name() { return "A"; } } class B extends A { name() { return "B"; } } class C extends B { name() { return super.name() + "C"; } } print(C().name());', 'BC\n');
check('super with base class from a variable', 'class A { init() { this.v = 1; } } let Base = A; class B extends Base { init() { super(); this.v += 10; } } print(B().v);', '11\n');
check('inheritance keeps own fields', 'class A { init() { this.n = 1; } } class B extends A { init() { super(); this.n += 1; } } print(B().n);', '2\n');
check('super method in loop', 'class A { pair() { return [1, 2]; } } class B extends A { sum() { let t = 0; for (x in super.pair()) t += x; return t; } } print(B().sum());', '3\n');
check('methods lookup walks the chain', 'class A { hi() { return "hi"; } } class B extends A {} class C extends B {} print(C().hi());', 'hi\n');
check('inherited instance type', 'class A {} class B extends A {} let b = B(); print(type(b)); print(type(B));', 'instance\nclass\n');
checkError('superclass must be a class', 'let X = 1; class B extends X {}', 'superclass must be a class');
checkError('super outside class', 'super();', "undefined variable 'super'");
checkError('super method missing', 'class A {} class B extends A { m() { return super.nope(); } } B().m();', 'has no method');

// ------------------------------------------------------------ optimizer (1.11)

{
  const chunk = compileSource('print(1 + 2 * 3); print("a" + "b"); print(-5); print(!true);');
  const ops = new Set(chunk.code.map((ins) => ins.op));
  const constants = chunk.constants;
  const ok = !ops.has(OP.MUL) && !ops.has(OP.ADD) && !ops.has(OP.NEG) && !ops.has(OP.NOT) &&
    constants.includes(7) && constants.includes('ab') && constants.includes(-5) && constants.includes(false);
  if (ok) passed++;
  else {
    failed++;
    failures.push(`optimizer constant folding: ops=${[...ops].join(',')} constants=${JSON.stringify(constants)}`);
  }
}

{
  // Division by zero must NOT be folded: the runtime error has to survive.
  const chunk = compileSource('print(1 / 0);');
  const ops = chunk.code.map((ins) => ins.op);
  const r = runCapture('print(1 / 0);');
  if (ops.includes(OP.DIV) && r.error instanceof LoomRuntimeError && r.error.message === 'division by zero') passed++;
  else {
    failed++;
    failures.push(`optimizer keeps division by zero: ops=${ops.join(',')} error=${r.error && r.error.message}`);
  }
}

{
  // `push constant; pop` pairs are deleted.
  const chunk = compileSource('1 + 2;');
  const ops = chunk.code.map((ins) => ins.op);
  const ok = !ops.includes(OP.CONST) && !ops.includes(OP.ADD) && !ops.includes(OP.POP);
  if (ok) passed++;
  else {
    failed++;
    failures.push(`optimizer removes constant+pop: ops=${ops.join(',')}`);
  }
}

{
  // Jump threading and jump-to-next removal leave a verified program intact.
  const source = 'let n = 0; for (i in [1, 2, 3]) { if (i == 2) { n += 10; } else { n += 1; } } print(n);';
  const chunk = compileSource(source);
  const r = runCapture(source);
  if (!r.error && r.output === '12\n' && chunk.code.every((ins) => ins.op !== undefined)) passed++;
  else {
    failed++;
    failures.push(`optimizer control flow: output=${JSON.stringify(r.output)} error=${r.error && r.error.message}`);
  }
}

{
  // Folding shortens code before a TRY; its catch target must be remapped too.
  const source = 'print(1 + 2 * 3); try { throw "e"; } catch (e) { print("c:" + e); } print(4);';
  const r = runCapture(source);
  if (!r.error && r.output === '7\nc:e\n4\n') passed++;
  else {
    failed++;
    failures.push(`optimizer remaps try targets: output=${JSON.stringify(r.output)} error=${r.error && r.error.message}`);
  }
}

// -------------------------------------------------------- stdlib extras (1.12)

check('replace builtin', 'print(replace("a-b-c", "-", "+")); print(replace("aaa", "a", "aa"));', 'a+b+c\naaaaaa\n');
check('indexOf builtin', 'print(indexOf("hello", "l")); print(indexOf("hello", "l", 3)); print(indexOf("hello", "z")); print(lastIndexOf("banana", "an"));', '2\n3\n-1\n3\n');
check('reverse builtin', 'print(reverse([1, 2, 3])); print(reverse("abc")); let l = [1, 2]; reverse(l); print(l);', '[3, 2, 1]\ncba\n[1, 2]\n');
check('sum builtin', 'print(sum([1, 2, 3])); print(sum([])); print(sum([0.5, 0.25]));', '6\n0\n0.75\n');
check('flatten builtin', 'print(flatten([1, [2, [3]], 4])); print(flatten([1, [2, [3]], 4], 2)); print(flatten([1, 2]));', '[1, 2, [3], 4]\n[1, 2, 3, 4]\n[1, 2]\n');
check('entries and fromEntries', 'let m = {a: 1, b: 2}; print(entries(m)); let n = fromEntries([["x", 10], ["y", 20]]); print(n); print(n.y);', '[["a", 1], ["b", 2]]\n{"x": 10, "y": 20}\n20\n');
check('toFixed builtin', 'print(toFixed(3.14159, 2)); print(toFixed(1, 3)); print(toFixed(2.5, 0));', '3.14\n1.000\n3\n');
check('sign trunc clamp', 'print(sign(-3)); print(sign(0)); print(sign(5)); print(trunc(2.9)); print(trunc(-2.9)); print(clamp(15, 0, 10)); print(clamp(-5, 0, 10)); print(clamp(5, 0, 10));', '-1\n0\n1\n2\n-2\n10\n0\n5\n');
checkError('replace empty pattern', 'print(replace("abc", "", "x"));', 'must not be empty');
checkError('flatten depth type', 'print(flatten([1], -1));', 'non-negative');
checkError('clamp order', 'print(clamp(1, 5, 2));', 'low <= high');
checkError('reverse type', 'print(reverse(5));', 'expects a list or string');

// ---------------------------------------------- two-variable for-in (1.13)

check('for with index and value', 'let out = []; for (i, x in ["a", "b"]) push(out, i + ":" + x); print(out);', '["0:a", "1:b"]\n');
check('for with key and value on map', 'let out = []; for (k, v in {a: 1, b: 2}) push(out, k + "=" + v); print(out);', '["a=1", "b=2"]\n');
check('for two variables over string', 'for (i, ch in "hi") print(i, ch);', '0 h\n1 i\n');
check('for two variables closures', 'let fs = []; for (i, x in ["a", "b"]) push(fs, fn() { return i + ":" + x; }); print(fs[0](), fs[1]());', '0:a 1:b\n');
check('for two variables break continue', 'for (i, x in [10, 20, 30, 40]) { if (i == 1) continue; if (i == 3) break; print(i, x); }', '0 10\n2 30\n');
check('for two variables over instance', 'class A { init() { this.a = 1; this.b = 2; } } let out = []; for (k, v in A()) push(out, k + v); print(out);', '["a1", "b2"]\n');
checkError('for two variables duplicate name', 'for (x, x in [1]) print(x);', 'already declared');
checkError('for two variables non iterable', 'for (a, b in 5) print(a);', 'no length');

// --------------------------------------------------------- destructuring (1.15)

check('list destructuring', 'let [a, b, c] = [1, 2, 3]; print(a, b, c);', '1 2 3\n');
check('list destructuring from string', 'let [x, y] = "hi"; print(x, y);', 'h i\n');
check('map destructuring', 'let {x, y} = {x: 10, y: 20}; print(x + y);', '30\n');
check('map destructuring missing key', 'let {a, b} = {a: 1}; print(a, b);', '1 nil\n');
check('destructuring ignores extra values', 'let [a] = [1, 2, 3]; print(a);', '1\n');
check('const destructuring', 'const [a, b] = [1, 2]; print(a + b);', '3\n');
check('destructuring evaluates initializer once', 'let calls = 0; fn make() { calls += 1; return [1, 2]; } let [a, b] = make(); print(a, b, calls);', '1 2 1\n');
check('destructuring inside function', 'fn f() { let [a, b] = [1, 2]; let {x} = {x: 3}; return a + b + x; } print(f());', '6\n');
check('multiple destructuring in one scope', 'let [a, b] = [1, 2]; let [c, d] = [3, 4]; print(a + b + c + d);', '10\n');
check('empty list pattern', 'let [] = [1, 2]; print("ok");', 'ok\n');
check('destructuring inside loop body', 'let out = []; for (x in [[1, 2], [3, 4]]) { let [a, b] = x; push(out, a + b); } print(out);', '[3, 7]\n');
checkError('const destructuring assignment', 'const [a] = [1]; a = 2;', 'constant');
checkError('duplicate pattern variable', 'fn f() { let [a, a] = [1, 2]; } f();', 'already declared');
checkError('list destructuring type error', 'let [a] = 5;', 'cannot index');

{
  let error = null;
  try {
    compileModule('export let [a] = [1];');
  } catch (e) {
    error = e;
  }
  if (error instanceof LoomSyntaxError && error.message.includes('simple name')) passed++;
  else {
    failed++;
    failures.push(`export of destructuring: got ${error && error.message}`);
  }
}

// ------------------------------------------------------------ tail calls (1.17)

check('tail recursion deep', 'fn sum(n, acc) { if (n == 0) return acc; return sum(n - 1, acc + n); } print(sum(100000, 0));', '5000050000\n');
check('tail recursion string', 'fn loop(n) { if (n == 0) return "done"; return loop(n - 1); } print(loop(100000));', 'done\n');
check('tail recursion fib', 'fn fib(n, a, b) { if (n == 0) return a; return fib(n - 1, b, a + b); } print(fib(60, 0, 1));', '1548008755920\n');
check('mutual tail recursion', 'fn even(n) { if (n == 0) return true; return odd(n - 1); } fn odd(n) { if (n == 0) return false; return even(n - 1); } print(even(100000), odd(100000));', 'true false\n');
check('tail call to native', 'fn f(x) { return str(x); } print(f(5));', '5\n');
check('tail call to class', 'class A { init(v) { this.v = v; } } fn make(v) { return A(v); } print(make(3).v);', '3\n');
check('tail call to bound method', 'class A { init() { this.n = 7; } get() { return this.n; } } fn callIt(a) { return a.get(); } print(callIt(A()));', '7\n');
check('tail call does not bypass catch', 'fn g() { throw "e"; } fn f() { try { return g(); } catch (e) { return "caught:" + e; } } print(f());', 'caught:e\n');
check('tail call does not bypass finally', 'fn g() { return 1; } fn f() { try { return g(); } finally { print("f"); } } print(f());', 'f\n1\n');
checkError('non-tail recursion still overflows', 'fn bad(n) { if (n == 0) return 0; return 1 + bad(n - 1); } bad(20000);', 'stack overflow');
checkError('tail call wrong arity', 'fn f(a, b) { return a; } fn g() { return f(1); } g();', 'expects 2');

// ------------------------------------------------- global cell cache (1.18)

check('global read after redefinition', 'let x = 1; print(x); let x = 2; print(x); print(x);', '1\n2\n2\n');
checkError('global const assignment', 'const c = 1; c += 1;', 'constant');

{
  // A compiled chunk must not reuse a cached global cell from another VM.
  const out1 = [];
  const vm1 = new VM({ stdout: (s) => out1.push(s) });
  vm1.interpret(compileSource('let x = 7;'));
  const chunk = compileSource('print(x);');
  vm1.interpret(chunk);

  const out2 = [];
  const vm2 = new VM({ stdout: (s) => out2.push(s) });
  let error = null;
  try {
    vm2.interpret(chunk);
  } catch (e) {
    error = e;
  }
  if (out1.join('') === '7\n' && error instanceof LoomRuntimeError && error.message.includes("undefined variable 'x'")) {
    passed++;
  } else {
    failed++;
    failures.push(`global cache is per VM: out1=${JSON.stringify(out1.join(''))} error=${error && error.message}`);
  }
}

{
  // REPL-style: globals persist across separate compilations.
  const out = [];
  const vm = new VM({ stdout: (s) => out.push(s) });
  vm.interpret(compileSource('let y = 1;', { repl: true }));
  vm.interpret(compileSource('let y = 2;', { repl: true }));
  vm.interpret(compileSource('print(y);', { repl: true }));
  if (out.join('') === '2\n') passed++;
  else {
    failed++;
    failures.push(`REPL global redefinition: output=${JSON.stringify(out.join(''))}`);
  }
}

// ---------------------------------------------------- default parameters (1.19)

check('default parameter basic', 'fn f(a, b = 2) { return a + b; } print(f(1)); print(f(1, 5));', '3\n6\n');
check('default parameter from earlier param', 'fn f(a, b = a * 2, c = b + 1) { return [a, b, c]; } print(f(3)); print(f(1, 10));', '[3, 6, 7]\n[1, 10, 11]\n');
check('default parameter last', 'fn f(a = 1, b = 2) { return a * 10 + b; } print(f()); print(f(5)); print(f(5, 6));', '12\n52\n56\n');
check('default parameter required after default', 'fn f(a = 1, b) { return a + b; } print(f(2, 3));', '5\n');
checkError('required after default needs arg', 'fn f(a = 1, b) { return a + b; } f(2);', 'expects 2');
check('default parameter in method', 'class A { init(x, y = 10) { this.v = x + y; } } print(A(1).v); print(A(1, 2).v);', '11\n3\n');
check('default parameter references this', 'class A { init() { this.base = 5; } add(x, y = this.base) { return x + y; } } print(A().add(2));', '7\n');
check('default parameter evaluated per call', 'let n = 0; fn next() { n += 1; return n; } fn f(x = next()) { return x; } print(f(), f(), f(9), n);', '1 2 9 2\n');
check('default parameter not evaluated when supplied', 'let n = 0; fn next() { n += 1; return n; } fn f(x = next()) { return x; } print(f(7), n);', '7 0\n');
check('default parameter with tail call', 'fn f(a, b = 10) { if (a <= 0) return b; return f(a - 1, b + 1); } print(f(3));', '13\n');
check('default parameter arity property', 'fn f(a, b = 2) { return a; } print(f.arity);', '2\n');
check('default parameter in closure', 'fn make(base = 5) { return fn(x = base) { return x; }; } print(make()(), make()(9));', '5 9\n');

// ------------------------------------------------------ rest parameters (1.20)

check('rest parameters basic', 'fn f(a, ...rest) { return rest; } print(f(1)); print(f(1, 2, 3));', '[]\n[2, 3]\n');
check('rest parameters only', 'fn f(...xs) { return xs; } print(f()); print(f(1, "a", true));', '[]\n[1, "a", true]\n');
check('rest parameters sum', 'fn sum(...xs) { let t = 0; for (x in xs) t += x; return t; } print(sum(1, 2, 3, 4)); print(sum());', '10\n0\n');
check('rest with defaults', 'fn f(a, b = 2, ...rest) { return [a, b, rest]; } print(f(1)); print(f(1, 3, 4, 5));', '[1, 2, []]\n[1, 3, [4, 5]]\n');
check('rest in method', 'class A { init(...xs) { this.n = len(xs); } total(...xs) { return sum(xs); } } let a = A(1, 2, 3); print(a.n); print(a.total(4, 5));', '3\n9\n');
check('rest does not include this', 'class A { init(...xs) { this.xs = xs; } } print(A(1, 2).xs);', '[1, 2]\n');
check('rest with tail call', 'fn f(n, acc, ...rest) { if (n == 0) return acc + len(rest); return f(n - 1, acc + 1, "x"); } print(f(100000, 0));', '100001\n');
check('rest arity property', 'fn f(a, b, ...rest) {} print(f.arity);', '2\n');
check('rest parameter used by apply', 'fn apply(f, ...args) { return f(args[0], args[1]); } print(apply(fn(a, b) { return a * b; }, 3, 4));', '12\n');
checkError('rest parameter must be last', 'fn f(...a, b) {}', 'rest parameter must be the last parameter');

// ---------------------------------------------------------- spread calls (1.21)

check('spread arguments', 'fn sum(...xs) { let t = 0; for (x in xs) t += x; return t; } let a = [1, 2, 3]; print(sum(...a)); print(sum(0, ...a, 10));', '6\n16\n');
check('spread string', 'fn f(...xs) { return xs; } print(f(..."hi"));', '["h", "i"]\n');
check('spread into fixed params', 'fn f(a, b, c) { return a + b + c; } let xs = [2, 3]; print(f(1, ...xs));', '6\n');
check('spread into builtins', 'let xs = [1, 2]; print(max(...xs), min(...xs));', '2 1\n');
check('spread with rest interaction', 'fn f(a, ...rest) { return [a, rest]; } print(f(...[1, 2, 3]));', '[1, [2, 3]]\n');
check('spread evaluates once', 'let calls = 0; fn make() { calls += 1; return [1, 2]; } fn f(...xs) { return xs; } print(f(0, ...make()), calls);', '[0, 1, 2] 1\n');
check('spread empty list', 'fn f(...xs) { return xs; } print(f(...[]));', '[]\n');
check('spread in method call', 'class A { init() { this.v = 3; } add(x, y) { return this.v + x + y; } } print(A().add(...[1, 2]));', '6\n');
check('spread return call', 'fn g(a, b) { return a + b; } fn f(xs) { return g(...xs); } print(f([2, 3]));', '5\n');
checkError('spread expects list or string', 'fn f(...xs) { return xs; } f(...5);', 'spread expects');

// --------------------------------------------------------- static methods (1.22)

check('static method basic', 'class A { static make(x) { return x * 2; } } print(A.make(21));', '42\n');
check('static method calls another static', 'class A { static one() { return 1; } static two() { return A.one() + 1; } } print(A.two());', '2\n');
check('static and instance methods may share a name', 'class A { init() { this.x = 5; } get() { return this.x; } static get() { return 99; } } print(A().get()); print(A.get());', '5\n99\n');
check('static constructor helper', 'class A { init(v) { this.v = v; } static of(v) { return A(v); } } print(A.of(7).v);', '7\n');
check('static method inherited', 'class A { static s() { return "A"; } } class B extends A {} print(B.s());', 'A\n');
check('static method with rest', 'class A { static sum(...xs) { return sum(xs); } } print(A.sum(1, 2, 3));', '6\n');
checkError('static method not on instance', 'class A { static s() { return 1; } } A().s();', 'no property');
checkError('static method cannot use this', 'class A { static f() { return this.x; } } A.f();', "undefined variable 'this'");

// -------------------------------------------------------- stdlib extras (1.23)

check('findIndex builtin', 'print(findIndex([1, 2, 3, 4], fn(x) { return x > 2; })); print(findIndex([1, 2], fn(x) { return x > 9; }));', '2\n-1\n');
check('unique builtin', 'print(unique([1, 2, 1, 3, 2])); print(unique(["a", "b", "a"]));', '[1, 2, 3]\n["a", "b"]\n');
check('sortBy builtin', 'print(sortBy(["bbb", "a", "cc"], fn(s) { return len(s); })); print(sortBy([3, 1, 2], fn(x) { return x; }));', '["a", "cc", "bbb"]\n[1, 2, 3]\n');
check('sortBy is stable', 'print(sortBy([[1, "a"], [0, "b"], [1, "c"]], fn(p) { return p[0]; }));', '[[0, "b"], [1, "a"], [1, "c"]]\n');
check('groupBy builtin', 'let g = groupBy(["apple", "ant", "bee", "bat"], fn(w) { return w[0]; }); print(g.a); print(g.b);', '["apple", "ant"]\n["bee", "bat"]\n');
check('chunk builtin', 'print(chunk([1, 2, 3, 4, 5], 2)); print(chunk([], 2)); print(chunk([1], 5));', '[[1, 2], [3, 4], [5]]\n[]\n[[1]]\n');
check('zip builtin', 'print(zip([1, 2, 3], ["a", "b"])); print(zip([1, 2], [3, 4], [5, 6]));', '[[1, "a"], [2, "b"]]\n[[1, 3, 5], [2, 4, 6]]\n');
check('take and drop builtin', 'print(take([1, 2, 3, 4], 2)); print(drop([1, 2, 3, 4], 2)); print(take("hello", 3)); print(drop("hello", 3));', '[1, 2]\n[3, 4]\nhel\nlo\n');
check('take and drop clamp', 'print(take([1, 2], 10)); print(drop([1, 2], 10)); print(take([1, 2], -1));', '[1, 2]\n[]\n[]\n');
check('merge builtin', 'let m = merge({a: 1}, {b: 2}, {a: 3}); print(m); print(len(m));', '{"a": 3, "b": 2}\n2\n');
check('padStart padEnd builtin', 'print(padStart("7", 3, "0")); print(padEnd("x", 4, ".")); print(padStart("abc", 2));', '007\nx...\nabc\n');
check('pad with multi-char fill', 'print(padStart("a", 6, "xy")); print(padEnd("a", 6, "xy"));', 'xyxyxa\naxyxyx\n');
check('trimStart trimEnd', 'print("[" + trimStart("  hi  ") + "]"); print("[" + trimEnd("  hi  ") + "]");', '[hi  ]\n[  hi]\n');
checkError('chunk size must be positive', 'print(chunk([1, 2], 0));', 'positive integer');
checkError('zip needs lists', 'print(zip([1], 5));', 'expects a list');
checkError('merge needs maps', 'print(merge({a: 1}, 5));', 'expects maps');
checkError('padStart empty pad', 'print(padStart("a", 3, ""));', 'must not be empty');
checkError('sortBy key type', 'print(sortBy([1, "a"], fn(x) { return x; }));', 'keys must be');

// ------------------------------- destructuring assignment / shorthand (1.24)

check('map shorthand literal', 'let x = 1; let y = 2; print({x, y});', '{"x": 1, "y": 2}\n');
check('list destructuring assignment', 'let a = 0; let b = 0; [a, b] = [1, 2]; print(a, b);', '1 2\n');
check('map destructuring assignment', 'let x = 0; let y = 0; ({x, y} = {x: 3, y: 4}); print(x, y);', '3 4\n');
check('destructuring assignment is an expression', 'let a = 0; let b = 0; let r = ([a, b] = [7, 8]); print(a, b, r);', '7 8 [7, 8]\n');
check('destructuring assignment evaluates rhs once', 'let n = 0; fn make() { n += 1; return [1, 2]; } let a = 0; let b = 0; [a, b] = make(); print(a, b, n);', '1 2 1\n');
check('destructuring assignment from string', 'let a = ""; let b = ""; [a, b] = "hi"; print(a + b);', 'hi\n');
check('destructuring assignment to globals', 'let g1 = 0; let g2 = 0; fn f() { [g1, g2] = [5, 6]; } f(); print(g1, g2);', '5 6\n');
check('destructuring assignment in function locals', 'fn f() { let a = 0; let b = 0; [a, b] = [3, 4]; return a * b; } print(f());', '12\n');
checkError('const target in destructuring assignment', 'fn f() { const a = 1; [a] = [2]; } f();', 'constant');
checkError('global const target in destructuring assignment', 'const a = 1; [a] = [2];', 'constant');
check('nested destructuring assignment', 'let a = 0; let b = 0; let c = 0; [[a], [b, c]] = [[1], [2, 3]]; print(a, b, c);', '1 2 3\n');
// ------------------------------------------- destructuring assignment defaults (1.66)

check('destructuring assignment default when missing', 'let a = 0; let b = 0; [a, b = 5] = [1]; print(a, b);', '1 5\n');
check('destructuring assignment default when present', 'let a = 0; let b = 0; [a, b = 5] = [1, 2]; print(a, b);', '1 2\n');
check('destructuring assignment default triggers on nil', 'let a = 0; let b = 0; [a, b = 5] = [1, nil]; print(a, b);', '1 5\n');
check('destructuring assignment default keeps false', 'let a = 0; let b = 0; [a, b = 5] = [1, false]; print(a, b);', '1 false\n');
check('destructuring assignment default in map pattern', 'let x = 0; let z = 0; ({x, y: z = 9} = {x: 1}); print(x, z);', '1 9\n');
check('destructuring assignment default is lazy', 'let a = 0; let b = 0; let n = 0; fn bump() { n += 1; return 42; } [a, b = bump()] = [7]; print(b, n); [a, b = bump()] = [7, 8]; print(b, n);', '42 1\n8 1\n');
check('destructuring assignment default can use earlier variables', 'let c = 3; let d = 0; [c, d = c * 2] = [3]; print(c, d);', '3 6\n');
check('nested destructuring assignment defaults', 'let c = 0; let d = 0; [[c], [d = 11]] = [[4], []]; print(c, d);', '4 11\n');
checkError('destructuring assignment default const target', 'const c = 1; let a = 0; [a, c = 2] = [1, 2];', 'cannot assign to constant');
check('destructuring declaration defaults still work', 'let [a, b = 5] = [1]; print(a, b);', '1 5\n');
checkError('destructuring assignment type error', 'let a = 0; [a] = 5;', 'cannot index');
checkError('compound assignment to pattern', 'let a = 0; [a] += 1;', 'invalid assignment target');

// ------------------------------------------------------ C-style for loop (1.27)

check('c-style for loop', 'let s = 0; for (let i = 0; i < 5; i += 1) { s += i; } print(s);', '10\n');
check('for loop init expression', 'let i = 0; for (i = 0; i < 3; i += 1) { print(i); } print(i);', '0\n1\n2\n3\n');
check('for loop with break and continue', 'let out = []; for (let i = 0; i < 10; i += 1) { if (i % 2 == 0) continue; if (i > 7) break; push(out, i); } print(out);', '[1, 3, 5, 7]\n');
check('for loop empty parts', 'let n = 0; for (;;) { n += 1; if (n == 3) break; } print(n);', '3\n');
check('for loop condition only', 'let i = 0; for (; i < 3; i += 1) { print(i); }', '0\n1\n2\n');
check('for loop init let is scoped', 'let i = 99; for (let i = 0; i < 2; i += 1) { } print(i);', '99\n');
check('for loop update expression', 'let s = 0; for (let i = 1; i <= 4; i = i * 2) { s += i; } print(s);', '7\n');
check('for loop body closure shares variable', 'let fns = []; for (let i = 0; i < 3; i += 1) { push(fns, fn() { return i; }); } print(fns[0](), fns[1](), fns[2]());', '3 3 3\n');
check('for loop return inside', 'fn f(n) { for (let i = 0; i < n; i += 1) { if (i == 3) return i * 10; } return -1; } print(f(10)); print(f(2));', '30\n-1\n');
check('for loop nested', 'let n = 0; for (let i = 0; i < 3; i += 1) { for (let j = 0; j < 3; j += 1) { n += 1; } } print(n);', '9\n');
check('for loop single statement body', 'for (let i = 0; i < 2; i += 1) print(i);', '0\n1\n');
check('for loop with destructuring init', 'let s = 0; for (let [a, b] = [1, 2]; a < 5; a += 1) { s += a + b; } print(s);', '18\n');

// --------------------------------------------------- method calls (1.28)

check('tail call through a method', 'class A { init(n) { this.n = n; } down() { if (this.n <= 0) return "done"; this.n -= 1; return this.down(); } } print(A(100000).down());', 'done\n');
check('tail call through method keeps this and rest', 'class A { init() { this.t = 1; } go(n, ...xs) { if (n == 0) return len(xs) + this.t; return this.go(n - 1, "a"); } } print(A().go(100000));', '2\n');
check('method call default parameters', 'class A { init() { this.base = 10; } add(x, y = this.base) { return x + y; } } print(A().add(5), A().add(5, 1));', '15 6\n');

// ------------------------------------------- instance method cache (1.31)

check('field shadows method name', 'class A { init() { this.go = fn() { return "field"; }; } go() { return "method"; } } print(A().go());', 'field\n');
check('setting a field invalidates the cached method', 'class A { v() { return "method"; } } let a = A(); print(a.v()); a.v = fn() { return "shadow"; }; print(a.v());', 'method\nshadow\n');
check('deleting a field restores the method', 'class A { init() { this.f = 1; } v() { return "method"; } } let a = A(); print(a.f); del(a, "f"); print(has(a, "f")); print(a.v());', '1\nfalse\nmethod\n');
check('repeated method lookups still work', 'class A { n() { return 7; } } let a = A(); let total = 0; for (let i = 0; i < 1000; i += 1) { total += a.n(); } print(total);', '7000\n');
check('inherited method stays cached correctly', 'class A { hi() { return "A"; } } class B extends A {} let b = B(); print(b.hi(), b.hi());', 'A A\n');
check('method cache does not confuse instances', 'class A { init(v) { this.v = v; } get() { return this.v; } } let x = A(1); let y = A(2); print(x.get(), y.get(), x.get());', '1 2 1\n');
check('bound method identity is stable', 'class A { m() { return 1; } } let a = A(); print(a.m == a.m);', 'true\n');
check('deleting a shadowing field restores the method', 'class A { init() { this.v = 1; } v() { return "method"; } } let a = A(); print(a.v); del(a, "v"); print(type(a.v) == "fn" or a.v() == "method");', '1\ntrue\n');
checkError('calling a shadowing non-callable field fails', 'class A { go() { return 1; } } let a = A(); a.go = 5; a.go();', 'cannot call');

// -------------------------------------- nested patterns and defaults (1.33)

check('nested list destructuring', 'let [[a, b], [c, d]] = [[1, 2], [3, 4]]; print(a + b + c + d);', '10\n');
check('nested map destructuring', 'let {p: {x, y}, q: [a, b]} = {p: {x: 1, y: 2}, q: [3, 4]}; print(x + y + a + b);', '10\n');
check('mixed nested destructuring', 'let [first, {x, y}] = [0, {x: 5, y: 6}]; print(first, x, y);', '0 5 6\n');
check('list default when missing', 'let [a, b = 20] = [1]; print(a, b);', '1 20\n');
check('list default when nil', 'let [a, b = 20] = [1, nil]; print(a, b);', '1 20\n');
check('list default not used when present', 'let [a = 5] = [7]; print(a);', '7\n');
check('map default when key missing', 'let {x = 1, y = 2} = {y: 20}; print(x, y);', '1 20\n');
check('map default on nested pattern', 'let {x: {a = 9}} = {x: {}}; print(a);', '9\n');
check('nested pattern default value', 'let {p: {x} = {x: 9}} = {}; print(x);', '9\n');
check('default expression sees earlier bindings', 'let [a, b = a * 2] = [5]; print(a, b);', '5 10\n');
check('default expression evaluated once', 'let n = 0; fn next() { n += 1; return n; } let [a = next(), b = next()] = []; print(a, b, n);', '1 2 2\n');
check('default not evaluated when present', 'let n = 0; fn next() { n += 1; return n; } let [a = next()] = [9]; print(a, n);', '9 0\n');
check('destructuring missing values bind nil', 'let [a, b] = [1]; let {x, y} = {}; print(a, b, x, y);', '1 nil nil nil\n');
check('const nested destructuring', 'const {p: [a, b]} = {p: [1, 2]}; print(a + b);', '3\n');
check('map pattern shorthand with default', 'let {a = 1, b} = {b: 5}; print(a, b);', '1 5\n');
check('destructuring assignment missing value is nil', 'let a = 0; let b = 0; [a, b] = [1]; print(a, b);', '1 nil\n');
checkError('nested duplicate pattern variable', 'fn f() { let [[a], a] = [[1], 2]; } f();', 'already declared');
checkError('nested pattern on nil fails', 'let [a, {x}] = [1];', 'cannot index');

// ---------------------------------------- destructuring parameters (1.35)

check('list pattern parameter', 'fn f([a, b]) { return a + b; } print(f([1, 2]));', '3\n');
check('map pattern parameter', 'fn f({x, y = 5}) { return x + y; } print(f({x: 1}));', '6\n');
check('lambda pattern parameter', 'let h = fn([a], {b}) { return a * b; }; print(h([3], {b: 4}));', '12\n');
check('nested pattern parameter', 'fn f([[a], b]) { return a + b; } print(f([[1], 2]));', '3\n');
check('pattern parameter default value', 'fn f([a, b] = [1, 2]) { return a + b; } print(f()); print(f([10, 20]));', '3\n30\n');
check('pattern parameter in method', 'class A { init([x, y]) { this.v = x + y; } } print(A([1, 2]).v);', '3\n');
check('default sees destructured earlier parameter', 'fn f([a], b = a * 2) { return a + b; } print(f([3]));', '9\n');
check('pattern parameter with rest', 'fn f([a], ...rest) { return [a, rest]; } print(f([1], 2, 3));', '[1, [2, 3]]\n');
check('pattern parameter arity', 'fn f([a], b) { return a + b; } print(f.arity);', '2\n');
checkError('pattern parameter missing arg errors', 'fn f([a]) { return a; } f();', 'expects 1');
checkError('pattern parameter wrong type', 'fn f([a]) { return a; } f(5);', 'cannot index');
checkError('duplicate variable in pattern parameter', 'fn f([a, a]) { return a; } f([1, 2]);', 'already declared');
checkError('rest parameter must be an identifier', 'fn f(...[a]) { return a; }', 'rest parameter name');

// ------------------------------------------ increment fusion (1.37)

{
  const chunk = compileSource('let n = 0; n = n + 1; n += 2; n = n - 1; print(n);');
  const ops = new Set(chunk.code.map((ins) => ins.op));
  const ok = ops.has(OP.ADD_GLOBAL_IMM) && ops.has(OP.SUB_GLOBAL_IMM) &&
    !ops.has(OP.ADD) && !ops.has(OP.SUB);
  if (ok) passed++;
  else {
    failed++;
    failures.push(`optimizer fuses global increments: ops=${[...ops].join(',')}`);
  }
}

{
  const chunk = compileSource('fn f() { let x = 0; x = x + 1; return x; } print(f());');
  let fused = false;
  for (const c of chunk.constants) {
    if (c && Array.isArray(c.code)) {
      for (const ins of c.code) if (ins.op === OP.ADD_LOCAL_IMM) fused = true;
    }
  }
  if (fused) passed++;
  else {
    failed++;
    failures.push('optimizer fuses local increments');
  }
}

{
  // `return x = x + 1` keeps the value: the fusion only applies to statement
  // form (followed by POP), so the value must still be produced.
  const r = runCapture('fn f(x) { return x = x + 1; } print(f(4));');
  if (!r.error && r.output === '5\n') passed++;
  else {
    failed++;
    failures.push(`fused increment keeps value: output=${JSON.stringify(r.output)} error=${r.error && r.error.message}`);
  }
}

check('increment fusion string concat', 'let s = "x"; s = s + 1; print(s);', 'x1\n');
check('increment fusion subtraction', 'let n = 5; n = n - 2; print(n);', '3\n');
check('increment fusion in loop', 'let out = []; for (let i = 0; i < 3; i = i + 1) { push(out, i); } print(out);', '[0, 1, 2]\n');
checkError('fused subtraction type error', 'let s = "a"; s = s - 1;', 'cannot subtract number from string');
checkError('fused global const assignment', 'const c = 1; c = c + 1;', 'constant');

// ------------------------------------------- nullish coalescing (1.38)

check('nullish coalescing with nil', 'print(nil ?? 5);', '5\n');
check('nullish coalescing keeps falsy values', 'print(0 ?? 5); print("" ?? "x"); print(false ?? true);', '0\n\nfalse\n');
check('nullish coalescing with value', 'print(7 ?? 5);', '7\n');
check('nullish chain', 'print(nil ?? nil ?? 3);', '3\n');
check('nullish short-circuits', 'let n = 0; fn bump() { n += 1; return 1; } print(2 ?? bump()); print(n);', '2\n0\n');
check('nullish evaluates right when nil', 'let n = 0; fn bump() { n += 1; return n; } print(nil ?? bump(), n);', '1 1\n');
check('nullish with or precedence', 'print(nil ?? false or 9);', '9\n');
check('nullish in map access', 'let m = {a: 1}; print(m.b ?? "missing");', 'missing\n');
check('nullish with function default', 'fn f(x) { return x ?? "none"; } print(f(nil), f(0));', 'none 0\n');
check('nullish vs or', 'print(nil or 5); print(false or 5); print(false ?? 5);', '5\n5\nfalse\n');

// ------------------------------------------- membership operator in (1.39)

check('in map', 'print("a" in {a: 1, b: 2}); print("c" in {a: 1});', 'true\nfalse\n');
check('in instance field', 'class A { init() { this.x = 1; } } let a = A(); print("x" in a); print("y" in a);', 'true\nfalse\n');
check('in list deep equality', 'print([1, 2] in [[1, 2], [3]]); print(2 in [1, 2, 3]); print(4 in [1, 2]);', 'true\ntrue\nfalse\n');
check('in string substring', 'print("ell" in "hello"); print("z" in "hello");', 'true\nfalse\n');
check('in precedence with arithmetic', 'print(1 + 1 in [2]);', 'true\n');
check('in with not', 'print(not ("z" in [1, 2]));', 'true\n');
check('in with equality precedence', 'print(2 in [1, 2] == true);', 'true\n');
checkError('in on number right side', 'print(1 in 5);', "'in' expects");
checkError('string in with non-string needle', 'print(5 in "abc");', 'string membership expects a string');

// ------------------------------------------- optional chaining (1.41)

check('optional property on map', 'let m = {a: 1}; print(m?.a); print({}?.a);', '1\nnil\n');
check('optional property on nil', 'let m = nil; print(m?.a);', 'nil\n');
check('optional chaining chain', 'let c = {db: {host: "x"}}; print(c?.db?.host); print({}?.db?.host);', 'x\nnil\n');
check('optional method call', 'class A { init() { this.v = 5; } get() { return this.v; } } let a = A(); print(a?.get()); let n = nil; print(n?.get() ?? "none");', '5\nnone\n');
check('optional call skips args when nil', 'let calls = 0; fn bump() { calls += 1; return 0; } class A { init() { this.v = 5; } get(x) { return this.v + x; } } let n = nil; print(n?.get(bump()) ?? "none", calls); print(A()?.get(1));', 'none 0\n6\n');
check('optional index', 'let xs = [10, 20]; print(xs?.[1]); let n = nil; print(n?.[0]); print(n?.[0] ?? "none");', '20\nnil\nnone\n');
check('optional call with spread', 'class A { init() { this.v = 2; } add(a, b) { return this.v + a + b; } } let xs = [3, 4]; print(A()?.add(...xs)); let n = nil; print(n?.add(...xs) ?? "none");', '9\nnone\n');
check('optional index on string', 'let s = "abc"; print(s?.[1]);', 'b\n');
checkError('optional access on non-nil wrong type', 'let n = 5; print(n?.x);', 'has no property');

// ------------------------------------------- optional catch binding (1.42)

check('catch without binding', 'try { throw "x"; } catch { print("caught"); }', 'caught\n');
check('catch without binding runtime error', 'try { let xs = []; print(xs[0]); } catch { print("nope"); }', 'nope\n');
check('catch without binding with finally', 'try { throw "e"; } catch { print("c"); } finally { print("f"); }', 'c\nf\n');
check('catch without binding leaves no variable', 'fn f() { try { throw 1; } catch { } return "ok"; } print(f());', 'ok\n');
check('try finally without catch still works', 'try { print("t"); } finally { print("f"); }', 't\nf\n');
check('catch with binding still works', 'try { throw 7; } catch (e) { print(e); }', '7\n');

// ------------------------------------------- optimizer target safety (1.42)

check(
  'constant folding respects jump targets',
  'print((0 ?? 5) == 0); print((false ? 1 : 2) + 3); print((nil ?? 5) == 5);',
  'true\n5\ntrue\n',
);

// ------------------------------------------- labeled loops (1.47)

check('labeled break from nested loops', 'let out = []; outer: for (let i = 0; i < 3; i += 1) { for (let j = 0; j < 3; j += 1) { if (i == 1 and j == 1) break outer; push(out, [i, j]); } } print(out);', '[[0, 0], [0, 1], [0, 2], [1, 0]]\n');
check('labeled continue', 'let out = []; outer: for (let i = 0; i < 3; i += 1) { for (let j = 0; j < 3; j += 1) { if (j == 1) continue outer; push(out, [i, j]); } } print(out);', '[[0, 0], [1, 0], [2, 0]]\n');
check('labeled while', 'let i = 0; outer: while (i < 5) { i += 1; if (i == 3) break outer; } print(i);', '3\n');
check('labeled for-in', 'let found = []; outer: for (a in [[1, 2], [3, 4], [5]]) { for (b in a) { if (b == 4) break outer; push(found, b); } } print(found);', '[1, 2, 3]\n');
check('labeled loop with finally', 'let log = []; outer: for (let i = 0; i < 3; i += 1) { try { for (let j = 0; j < 2; j += 1) { if (i == 1 and j == 1) break outer; push(log, i * 10 + j); } } finally { push(log, "f" + str(i)); } } print(log);', '[0, 1, "f0", 10, "f1"]\n');
check('unlabeled break still works', 'let n = 0; for (let i = 0; i < 5; i += 1) { if (i == 2) break; n += 1; } print(n);', '2\n');
checkError('undefined label in break', 'while (false) { } break nope;', "undefined label 'nope'");
checkError('undefined label in continue', 'for (let i = 0; i < 1; i += 1) { continue nope; }', "undefined label 'nope'");
checkError('label only on loops or blocks', 'label: let x = 1;', 'labels can only be used on loops or blocks');

// ------------------------------------------- nullish assignment (1.48)

check('nullish assignment on nil', 'let x = nil; x ??= 5; print(x);', '5\n');
check('nullish assignment keeps non-nil', 'let x = 3; x ??= 5; print(x);', '3\n');
check('nullish assignment keeps falsy non-nil', 'let x = 0; x ??= 5; let y = false; y ??= true; let z = ""; z ??= "x"; print(x, y, "[" + z + "]");', '0 false []\n');
check('nullish assignment short-circuits', 'let n = 0; fn bump() { n += 1; return 9; } let x = 1; x ??= bump(); print(x, n);', '1 0\n');
check('nullish assignment evaluates rhs when nil', 'let n = 0; fn bump() { n += 1; return 9; } let x = nil; x ??= bump(); print(x, n);', '9 1\n');
check('nullish assignment expression value', 'let x = nil; let r = (x ??= 7); print(x, r);', '7 7\n');
check('nullish assignment chained', 'let x = nil; let y = nil; x ??= y ??= 3; print(x, y); let a = 1; let b = nil; a ??= b ??= 3; print(a, b);', '3 3\n1 nil\n');
check('nullish assignment on map property', 'let m = {a: nil}; m.a ??= 3; m.a ??= 4; print(m.a);', '3\n');
check('nullish assignment on map property false', 'let m = {a: false}; m.a ??= 5; print(m.a);', 'false\n');
check('nullish assignment on index', 'let xs = [nil, 2]; xs[0] ??= 5; xs[1] ??= 5; print(xs);', '[5, 2]\n');
check('nullish assignment prop object evaluated once', 'let calls = 0; let m = {a: nil}; fn getm() { calls += 1; return m; } getm().a ??= 5; print(m.a, calls);', '5 1\n');
check('nullish assignment index evaluates once', 'let calls = 0; let xs = [nil]; fn getl() { calls += 1; return xs; } getl()[0] ??= 7; print(xs, calls);', '[7] 1\n');
check('nullish assignment local', 'fn f() { let x = nil; x ??= 9; return x; } print(f());', '9\n');
check('nullish assignment on upvalue', 'fn make() { let x = nil; fn set(v) { x ??= v; return x; } set(4); set(5); return x; } print(make());', '4\n');
checkError('nullish assignment const target', 'const c = nil; c ??= 1;', 'constant');

// ------------------------------------------- pattern for-in (1.53)

check('list pattern in for-in', 'let out = []; for ([a, b] in [[1, 2], [3, 4]]) push(out, a + b); print(out);', '[3, 7]\n');
check('map pattern in for-in', 'let out = []; for ({x, y} in [{x: 1, y: 2}, {x: 3, y: 4}]) push(out, x * y); print(out);', '[2, 12]\n');
check('nested pattern in for-in', 'let out = []; for ([[a], {b}] in [[[1], {b: 2}], [[3], {b: 4}]]) push(out, a + b); print(out);', '[3, 7]\n');
check('pattern in for-in with defaults', 'let out = []; for ([a, b = 5] in [[1], [2, 3]]) push(out, a * b); print(out);', '[5, 6]\n');
check('pattern in for-in fresh bindings per iteration', 'let fns = []; for ([a] in [[1], [2], [3]]) push(fns, fn() { return a; }); print(fns[0](), fns[1](), fns[2]());', '1 2 3\n');
check('pattern in for-in over strings', 'let out = []; for ([c] in ["ab", "cd"]) push(out, c); print(out);', '["a", "c"]\n');
checkError('pattern in for-in non-destructurable element', 'for ([a] in [1, 2]) print(a);', 'cannot index');
check('two-variable for-in still works', 'let out = []; for (i, v in ["a", "b"]) push(out, [i, v]); print(out);', '[[0, "a"], [1, "b"]]\n');
check('for-in single variable still works', 'let out = []; for (v in [1, 2]) push(out, v); print(out);', '[1, 2]\n');

// ------------------------------------------- JSON builtins (1.55)

check('parseJson object', 'let v = parseJson("{\\"a\\": 1, \\"b\\": [true, null]}"); print(v.a, v.b[0], v.b[1], len(keys(v)));', '1 true nil 2\n');
check('parseJson numbers', 'let v = parseJson("[-1.5e2, 0, 3.25]"); print(v);', '[-150, 0, 3.25]\n');
check('parseJson nested', 'let v = parseJson("{\\"x\\": {\\"y\\": [1, {\\"z\\": 2}]}}"); print(v.x.y[1].z);', '2\n');
check('parseJson string escapes', 'let v = parseJson("\\"a\\\\u0042c\\\\n\\""); print(v);', 'aBc\n\n');
check('toJson basic', 'print(toJson({a: 1, b: [true, nil], c: "hi"}));', '{"a":1,"b":[true,null],"c":"hi"}\n');
check('toJson pretty with number indent', 'print(toJson([1, 2], 2));', '[\n  1,\n  2\n]\n');
check('toJson pretty with string indent', 'print(toJson([1], "--"));', '[\n--1\n]\n');
check('toJson string escaping', 'print(toJson("a\\"b\\n"));', '"a\\"b\\n"\n');
check('toJson non-string map keys', 'print(toJson({1: "a", true: "b"}));', '{"1":"a","true":"b"}\n');
check('JSON round trip', 'let text = toJson({list: [1, 2, {nested: true}], name: "loom"}); let back = parseJson(text); print(back.list[2].nested, back.name, toJson(back) == text);', 'true loom true\n');
checkError('toJson without arguments', 'toJson();', 'toJson expects');
checkError('toJson rejects functions', 'toJson(print);', 'cannot serialize');
checkError('toJson rejects circular structure', 'let a = []; push(a, a); toJson(a);', 'circular');
checkError('parseJson rejects invalid input', 'parseJson("{bad}");', 'invalid JSON');
checkError('parseJson rejects trailing comma', 'parseJson("[1,]");', 'invalid JSON');
checkError('parseJson requires a string', 'parseJson(42);', 'parseJson');

// ------------------------------------------- getters and setters (1.57)

check('getter basic', 'class P { init(x) { this._x = x; } get x() { return this._x * 2; } } let p = P(5); print(p.x);', '10\n');
check('getter computes every access', 'class C { init() { this.n = 0; } get next() { this.n += 1; return this.n; } } let c = C(); print(c.next, c.next, c.n);', '1 2 2\n');
check('getter in expressions', 'class P { init(n) { this._n = n; } get n() { return this._n; } } print(P(3).n + 1);', '4\n');
check('setter and getter pair', 'class P { init(x) { this._x = x; } get x() { return this._x; } set x(v) { this._x = v + 1; } } let p = P(1); p.x = 10; print(p.x);', '11\n');
check('setter assignment expression value', 'class P { set x(v) { this._x = v * 2; } get x() { return this._x; } } let p = P(); let r = (p.x = 5); print(r, p.x);', '5 10\n');
check('getter inherited', 'class A { init(v) { this._v = v; } get v() { return this._v; } } class B extends A { } print(B(4).v);', '4\n');
check('setter inherited', 'class A { set v(x) { this._v = x * 10; } get v() { return this._v; } } class B extends A { } let b = B(); b.v = 2; print(b.v);', '20\n');
check('getter uses methods and fields', 'class P { init(name) { this.name = name; } upper() { return this.name + "!"; } get loud() { return this.upper(); } } print(P("loom").loud);', 'loom!\n');
check('getter visible to in', 'class P { get x() { return 1; } } let p = P(); print("x" in p, "y" in p);', 'true false\n');
check('getters coexist with methods and statics', 'class P { init(v) { this._v = v; } get v() { return this._v; } double() { return this.v * 2; } static make(n) { return P(n); } } print(P.make(3).double());', '6\n');
check('getter this inside closure', 'class P { init(v) { this._v = v; } get getter() { return fn() { return this._v; }; } } let f = P(9).getter; print(f());', '9\n');
checkError('getter-only property cannot be set', 'class P { get x() { return 1; } } let p = P(); p.x = 2;', 'getter but no setter');
checkError('getter with parameters is rejected', 'class P { get x(a) { return 1; } }', 'getter must have no parameters');
checkError('setter with two parameters is rejected', 'class P { set x(a, b) { } }', 'setter must have exactly one parameter');
check('static getter', 'class C { static get version() { return 3; } } print(C.version);', '3\n');
check('static getter and setter via closure', 'let store = 0; class C { static get n() { return store; } static set n(v) { store = v * 2; } } C.n = 4; print(C.n, store);', '8 8\n');
check('static getter inherited', 'class A { static get v() { return 1; } } class B extends A { } print(B.v);', '1\n');
check('static setter inherited', 'let s = 0; class A { static set v(x) { s = x + 1; } static get v() { return s; } } class B extends A { } B.v = 5; print(B.v);', '6\n');
check('static accessor visible to in', 'class C { static get v() { return 1; } } print("v" in C, "w" in C);', 'true false\n');
check('static getter wins over static method of same name', 'class C { static get v() { return 1; } static v() { return 2; } } print(C.v);', '1\n');
checkError('setting unknown class property still fails', 'class C { } C.x = 1;', 'cannot set property');
checkError('static getter with parameters is rejected', 'class C { static get x(a) { return 1; } }', 'getter must have no parameters');

// ------------------------------------------- class expressions (1.62)

check('anonymous class expression', 'let C = class { init(v) { this.v = v; } get() { return this.v; } }; print(C(3).get());', '3\n');
check('named class expression display name', 'let C = class Named { }; print(C.name);', 'Named\n');
check('anonymous class expression name', 'let C = class { }; print(C.name);', 'anonymous\n');
check('class expression with extends', 'let A = class { m() { return 1; } }; let B = class extends A { }; print(B().m());', '1\n');
check('class expression returned from function', 'fn make() { return class { m() { return 42; } }; } print(make()().m());', '42\n');
check('class expression in list', 'let cs = [class { m() { return 1; } }, class { m() { return 2; } }]; print(cs[0]().m(), cs[1]().m());', '1 2\n');
check('class expression with getters and statics', 'let C = class { init(n) { this._n = n; } get n() { return this._n; } static zero() { return C(0); } }; print(C.zero().n, C(5).n);', '0 5\n');
checkError('class expression name is not bound', 'let C = class Named { }; print(Named);', 'undefined variable');

// ------------------------------------------- more builtins (1.63)

check('avg', 'print(avg([1, 2, 3, 4]));', '2.5\n');
check('count', 'print(count([1, 2, 1, 3, 1], 1), count(["a", "b"], "a"), count([[1], [2]], [2]));', '3 1 1\n');
check('minBy', 'print(minBy([{n: 3}, {n: 1}, {n: 2}], fn(x) { return x.n; }).n);', '1\n');
check('maxBy', 'print(maxBy(["aa", "b", "cccc"], fn(s) { return len(s); }));', 'cccc\n');
check('minBy on empty list is nil', 'print(minBy([], fn(x) { return x; }));', 'nil\n');
check('mapValues', 'let m = mapValues({a: 1, b: 2}, fn(v, k) { return k + str(v * 10); }); print(m.a, m.b);', 'a10 b20\n');
check('mapKeys', 'let m = mapKeys({a: 1, b: 2}, fn(k) { return upper(k); }); print(m.A, m.B, len(keys(m)));', '1 2 2\n');
check('minBy/maxBy call callback with index', 'print(minBy([5, 1], fn(v, i) { return i; }), maxBy([5, 1], fn(v, i) { return i; }));', '5 1\n');
checkError('avg of empty list', 'avg([]);', 'avg of empty list');
checkError('avg expects a list', 'avg(1);', 'avg expects a list');
checkError('mapValues expects a map', 'mapValues([1], fn(v) { return v; });', 'mapValues expects a map');
checkError('minBy expects a function', 'minBy([1], 2);', 'minBy expects a function');

// ------------------------------------------- named function expressions (1.64)

check('named function expression recurses', 'let f = fn fact(n) { if (n <= 1) return 1; return n * fact(n - 1); }; print(f(5), fact(5));', '120 120\n');
check('named function expression keeps function name', 'let f = fn named(x) { return x; }; print(f.name, f(1));', 'named 1\n');
check('named function expression inside a function', 'fn outer() { let g = fn inner(n) { return n == 0 ? 0 : n + inner(n - 1); }; return g(4); } print(outer());', '10\n');
check('named function expression as immediate call', 'print((fn add(a, b) { return a + b; })(2, 3));', '5\n');
check('named function expression closure over outer local', 'fn make(n) { let f = fn rec(x) { return x == 0 ? n : rec(x - 1); }; return f; } print(make(7)(3));', '7\n');
check('anonymous function expression still works', 'let f = fn(x) { return x * 2; }; print(f(4), f.name);', '8 <anonymous>\n');
check('named function expression binds locally, not globally', 'let fact = 1; fn t() { let f = fn fact(n) { return n <= 1 ? 1 : n * fact(n - 1); }; return f(4); } print(t(), fact);', '24 1\n');
checkError('named function expression is not hoisted', 'print(fact); let f = fn fact(n) { return n; };', 'undefined variable');

// ------------------------------------------- spread in list/map literals (1.65)

check('list literal spread', 'let xs = [1, 2]; print([0, ...xs, 3]);', '[0, 1, 2, 3]\n');
check('list literal spread of string', 'print([..."ab", "c"]);', '["a", "b", "c"]\n');
check('list literal spread order', 'let calls = []; fn add(x) { push(calls, x); return x; } print([add(1), ...[add(2), add(3)], add(4)], calls);', '[1, 2, 3, 4] [1, 2, 3, 4]\n');
check('list literal empty spread', 'print([...[], 5]);', '[5]\n');
check('map literal spread', 'let base = {a: 1, b: 2}; print({...base, b: 3, c: 4});', '{"a": 1, "b": 3, "c": 4}\n');
check('map literal later spread wins', 'print({a: 1, ...{a: 2}});', '{"a": 2}\n');
check('map literal multiple spreads', 'print({...{a: 1}, ...{b: 2}, a: 3});', '{"a": 3, "b": 2}\n');
check('map literal spread then string key', 'let m = {x: 1}; print({...m, "y": 2});', '{"x": 1, "y": 2}\n');
check('nested spread literals', 'print([[1, ...[2, 3]], {a: 1, ...{b: 2}}]);', '[[1, 2, 3], {"a": 1, "b": 2}]\n');
check('spread in function argument still works', 'fn f(a, b, c) { return a + b + c; } print(f(1, ...[2, 3]));', '6\n');
check('spread expression evaluated once per occurrence', 'let n = 0; fn src() { n += 1; return [1, 2]; } print([...src(), ...src()], n);', '[1, 2, 1, 2] 2\n');
check('destructuring still works after spread support', 'let [a, b] = [1, 2]; let {x} = {x: 5}; print(a, b, x);', '1 2 5\n');
checkError('list spread of a number is rejected', 'print([...1]);', 'spread expects a list or string');
checkError('map spread of a number is rejected', 'print({...1});', 'map spread expects a map');

// ------------------------------------------- rest in destructuring (1.67)

check('rest in destructuring declaration', 'let [a, ...rest] = [1, 2, 3, 4]; print(a, rest);', '1 [2, 3, 4]\n');
check('rest in destructuring declaration empty', 'let [a, ...rest] = [9]; print(a, rest);', '9 []\n');
check('rest in destructuring declaration missing', 'let [a, ...rest] = []; print(a, rest);', 'nil []\n');
check('rest from a string', 'let [c0, c1, ...chars] = "hello"; print(c0, c1, chars);', 'h e llo\n');
check('rest in destructuring assignment', 'let p = 0; let q = 0; [p, ...q] = [5, 6, 7]; print(p, q);', '5 [6, 7]\n');
check('rest with default before it', 'let [a = 1, ...rest] = [nil, 2, 3]; print(a, rest);', '1 [2, 3]\n');
check('rest in for-in pattern', 'for ([h, ...t] in [[1, 2, 3], [4, 5]]) print(h, t);', '1 [2, 3]\n4 [5]\n');
check('rest in parameter pattern', 'fn f([head, ...others]) { return len(others); } print(f([1, 2, 3, 4]));', '3\n');
check('nested rest in destructuring declaration', 'let [[a, ...r1], ...r2] = [[1, 2, 3], 4, 5]; print(a, r1, r2);', '1 [2, 3] [4, 5]\n');
check('rest element does not alias source', 'let xs = [1, 2, 3]; let [a, ...rest] = xs; push(rest, 9); print(xs, rest);', '[1, 2, 3] [2, 3, 9]\n');
check('destructuring assignment expression value with rest', 'let a = 0; let rest = []; let r = ([a, ...rest] = [1, 2]); print(a, rest, r);', '1 [2] [1, 2]\n');
checkError('rest element must be last', 'let [...a, b] = [1, 2];', 'rest element must be the last');
checkError('rest in destructuring assignment must be a variable', 'let a = 0; [a, ...[b]] = [1, 2];', 'rest element target must be a variable');

// ------------------------------------------- map rest (1.68)

check('map rest declaration', 'let {a, ...rest} = {a: 1, b: 2, c: 3}; print(a, rest);', '1 {"b": 2, "c": 3}\n');
check('map rest empty', 'let {a, ...rest} = {a: 1}; print(rest);', '{}\n');
check('map rest numeric key', 'let {a, ...rest} = {a: 1, 2: "x"}; print(rest);', '{2: "x"}\n');
check('map rest assignment', 'let a = 0; let rest = {}; ({a, ...rest} = {a: 5, b: 6}); print(a, rest);', '5 {"b": 6}\n');
check('map rest in for-in pattern', 'for ({a, ...rest} in [{a: 1, b: 2}, {a: 3}]) print(a, rest);', '1 {"b": 2}\n3 {}\n');
check('map rest in parameter pattern', 'fn f({a, ...rest}) { return len(keys(rest)); } print(f({a: 1, b: 2, c: 3}));', '2\n');
check('nested map rest', 'let {p: {x, ...r1}, ...r2} = {p: {x: 1, y: 2}, z: 3}; print(x, r1, r2);', '1 {"y": 2} {"z": 3}\n');
check('map rest does not alias source', 'let src = {a: 1, b: 2}; let {a, ...copy} = src; copy.b = 9; print(src.b, copy.b);', '2 9\n');
check('map rest with rename', 'let {a: first, ...rest} = {a: 1, b: 2}; print(first, rest);', '1 {"b": 2}\n');
check('map rest expression value', 'let a = 0; let rest = {}; let r = ({a, ...rest} = {a: 1, b: 2}); print(a, rest, r);', '1 {"b": 2} {"a": 1, "b": 2}\n');
checkError('map rest must be last', 'let {...r, a} = {a: 1};', 'rest element must be the last pattern element');
checkError('map rest target must be a variable', 'let a = 0; ({a, ...[b]} = {a: 1, b: 2});', 'rest element target must be a variable');
checkError('map rest expects a map', 'let {a, ...rest} = [1, 2];', 'map rest expects a map');

// ------------------------------------------- computed map keys (1.69)

check('computed key in map literal', 'let k = "x"; print({[k]: 1});', '{"x": 1}\n');
check('computed key expression', 'print({["a" + "b"]: 2});', '{"ab": 2}\n');
check('computed numeric keys', 'let n = 3; print({[n]: "num", [n + 1]: "next"});', '{3: "num", 4: "next"}\n');
check('computed boolean key', 'let key = true; print({[key]: 1});', '{true: 1}\n');
check('computed key evaluated once', 'let calls = 0; fn key() { calls += 1; return "k"; } let m = {[key()]: 1}; print(m.k, calls);', '1 1\n');
check('computed key with spread', 'let base = {a: 1}; let k = "b"; print({...base, [k]: 2});', '{"a": 1, "b": 2}\n');
check('computed key overrides earlier', 'let k = "a"; print({a: 1, [k]: 2});', '{"a": 2}\n');
check('literal key overrides computed', 'let k = "a"; print({[k]: 2, a: 1});', '{"a": 1}\n');
check('shorthand still works next to computed keys', 'let x = 5; let k = "y"; print({x, [k]: 6});', '{"x": 5, "y": 6}\n');
check('destructuring with renamed keys still works', 'let a1 = 0; let b1 = 0; ({a: a1, b: b1} = {a: 1, b: 2}); print(a1, b1);', '1 2\n');
check('map literal without computed keys unchanged', 'print({a: 1, b: 2});', '{"a": 1, "b": 2}\n');
checkError('computed key in destructuring assignment', 'let x = 0; let k = "a"; ({[k]: x} = {a: 1});', 'computed keys are not supported in destructuring assignment');

// ------------------------------------------- string/list extras (1.72)

check('replaceFirst', 'print(replaceFirst("a-b-c", "-", "+"));', 'a+b-c\n');
check('replaceFirst missing', 'print(replaceFirst("abc", "z", "!"));', 'abc\n');
check('replace replaces all (regression)', 'print(replace("a-b-c", "-", "+"));', 'a+b+c\n');
check('lines', 'print(lines("a\\nb\\r\\nc"));', '["a", "b", "c"]\n');
check('lines single', 'print(lines("only"));', '["only"]\n');
check('lines trailing newline', 'print(len(lines("a\\n")));', '2\n');
check('repeat', 'print(repeat("ab", 3));', 'ababab\n');
check('repeat zero', 'print("[" + repeat("x", 0) + "]");', '[]\n');
check('insert', 'let xs = [1, 3]; insert(xs, 1, 2); print(xs);', '[1, 2, 3]\n');
check('insert at end', 'let xs = [1]; insert(xs, 99, 2); print(xs);', '[1, 2]\n');
check('insert negative index', 'let xs = [1, 2]; insert(xs, -1, 9); print(xs);', '[1, 9, 2]\n');
check('removeAt', 'let xs = [1, 2, 3]; let v = removeAt(xs, 1); print(xs, v);', '[1, 3] 2\n');
check('removeAt negative', 'let xs = [1, 2, 3]; print(removeAt(xs, -1), xs);', '3 [1, 2]\n');
checkError('removeAt out of range', 'let xs = [1]; removeAt(xs, 5);', 'removeAt index out of range');
checkError('repeat negative count', 'repeat("a", -1);', 'repeat count must be a non-negative integer');
checkError('repeat too large', 'repeat("a", 20000000);', 'repeat result is too large');
checkError('insert non-integer index', 'let xs = [1]; insert(xs, 1.5, 2);', 'insert index must be an integer');

// ------------------------------------------- class field initializers (1.76)

check('field initializers', 'class P { x = 1; y = 2; } let p = P(); print(p.x, p.y);', '1 2\n');
check('field initializer expression sees globals', 'let n = 10; class C { a = n + 1; } print(C().a);', '11\n');
check('field initializer runs before init', 'class Q { x = 1; init(v) { this.x = v; } } print(Q(5).x);', '5\n');
check('field initializer can use this', 'class R { a = 2; b = this.a * 3; } print(R().b);', '6\n');
check('field initializer order', 'class F { a = 1; b = this.a + 1; c = this.b + 1; } print(F().c);', '3\n');
check('inherited field initializers', 'class A { x = 1; } class B extends A { y = 2; } let b = B(); print(b.x, b.y);', '1 2\n');
check('child field overrides parent field', 'class A2 { x = 1; } class B2 extends A2 { x = 9; } print(B2().x);', '9\n');
check('field initializer in class expression', 'let CE = class { v = 7; }; print(CE().v);', '7\n');
check('field initializer creates fresh values per instance', 'class G { list = []; } let g1 = G(); let g2 = G(); push(g1.list, 1); print(len(g2.list), len(g1.list));', '0 1\n');
check('field plus getter', 'class H { n = 2; get double() { return this.n * 2; } } print(H().double);', '4\n');
check('field initializer can call a method', 'class M { v = this.make(); make() { return 5; } } print(M().v);', '5\n');
check('init without fields still works', 'class N { init() { this.x = 3; } } print(N().x);', '3\n');
check('static field', 'class C { static x = 1; } print(C.x);', '1\n');
check('static field mutated by static method', 'class D { static n = 0; static inc() { D.n += 1; return D.n; } } print(D.inc(), D.inc(), D.n);', '1 2 2\n');
check('static field initializer sees outer scope', 'let base = 10; class E { static size = base * 2; } print(E.size);', '20\n');
check('static field holds one shared value', 'class F { static items = []; } push(F.items, 1); print(F.items);', '[1]\n');
check('static field inherited', 'class A { static v = 1; } class B extends A { } print(B.v);', '1\n');
check('static field assignment', 'class G { static n = 0; } G.n = 5; print(G.n);', '5\n');
check('assigning an inherited static field shadows it', 'class A2 { static v = 1; } class B2 extends A2 { } B2.v = 2; print(A2.v, B2.v);', '1 2\n');
check('static field visible to in', 'class C { static x = 1; } print("x" in C, "y" in C);', 'true false\n');
check('static field wins over a static getter of the same name', 'class C { static x = 1; static get x() { return 2; } } print(C.x);', '1\n');
check('static field initializers run in order at class creation', 'let n = 0; fn bump() { n += 1; return n; } class C { static a = bump(); static b = bump(); } print(C.a, C.b, n);', '1 2 2\n');
checkError('accessors cannot have initializers', 'class C { get x = 1; }', 'accessors cannot have initializers');

// ------------------------------------------- defer (1.77)

check('defer runs in LIFO order at function exit', 'fn f() { defer print("a"); defer print("b"); print("body"); } f();', 'body\nb\na\n');
check('defer runs on early return', 'fn f() { defer print("cleanup"); print("before"); return 1; } print(f());', 'before\ncleanup\n1\n');
check('defer sees variables at exit time', 'fn f() { let x = 1; defer print(x); x = 2; } f();', '2\n');
check('defer runs when an exception propagates', 'fn f() { defer print("cleanup"); throw "boom"; } try { f(); } catch (e) { print("caught " + e); }', 'cleanup\ncaught boom\n');
check('defer ordering with an inner try/finally', 'let order = []; fn f() { defer push(order, 1); defer push(order, 2); try { defer push(order, 3); return; } finally { push(order, 4); } } f(); print(order);', '[4, 3, 2, 1]\n');
check('defer in a for-in loop registers each iteration', 'let out = []; fn f() { for (v in [0, 1, 2]) defer push(out, v); } f(); print(out);', '[2, 1, 0]\n');
check('defer inside a block runs at function exit', 'fn f() { if (true) { defer print("later"); } print("now"); } f();', 'now\nlater\n');
check('defer belongs to the nearest function', 'fn outer() { fn inner() { defer print("inner defer"); } inner(); print("outer body"); } outer();', 'inner defer\nouter body\n');
checkError('defer at top level is rejected', 'defer print("x");', 'only allowed inside a function');
check('defer expression is not evaluated at registration', 'let n = 0; fn bump() { n += 1; return n; } fn f() { defer bump(); print("body " + str(n)); } f(); print(n);', 'body 0\n1\n');
check('multiple defers with a return value', 'fn f() { defer print("d1"); defer print("d2"); return 5; } print(f());', 'd2\nd1\n5\n');

// ------------------------------------------- ++/-- operators (1.80)

check('postfix increment returns the old value', 'let x = 1; print(x++, x);', '1 2\n');
check('prefix increment returns the new value', 'let x = 1; print(++x, x);', '2 2\n');
check('postfix and prefix decrement', 'let y = 5; print(y--, y, --y);', '5 4 3\n');
check('increment in while loop', 'let i = 0; let total = 0; while (i < 5) { total += i; i++; } print(total, i);', '10 5\n');
check('postfix operands evaluated left to right', 'let a = 0; let b = a++ + a++; print(a, b);', '2 1\n');
check('postfix on a map property', 'let m = {n: 1}; print(m.n++, m.n, ++m.n);', '1 2 3\n');
check('postfix on a list element', 'let xs = [1]; print(xs[0]++, xs[0], ++xs[0]);', '1 2 3\n');
check('increment through a closure (upvalue)', 'let u = 0; let f = fn() { u++; return u; }; print(f(), f());', '1 2\n');
check('increment in for update clause', 'let k = 0; for (; k < 3; k++) print(k);', '0\n1\n2\n');
check('postfix on property returns old value', 'let o = {n: 2}; let r = o.n++; print(r, o.n);', '2 3\n');
check('decrement property', 'let o = {n: 2}; o.n--; print(o.n);', '1\n');
check('increment as a statement', 'let x = 1; x++; x++; x++; print(x);', '4\n');
check('increment compound expression', 'let q = 1; print(q++ + q++);', '3\n');
check('increment local inside function', 'fn f() { let x = 10; x--; return x; } print(f());', '9\n');
check('increment property in loop', 'let m = {n: 0}; for (let i = 0; i < 3; i++) m.n++; print(m.n);', '3\n');
checkError('increment of a constant', 'const k = 1; k++;', 'cannot assign to constant');
checkError('increment of a non-target', '1++;', 'invalid update target');

// ------------------------------------------- higher-order builtins (1.81)

check('flatMap flattens list results', 'print(flatMap([1, 2, 3], fn(x) { return [x, x * 10]; }));', '[1, 10, 2, 20, 3, 30]\n');
check('flatMap keeps non-list results', 'print(flatMap([1, 2], fn(x) { return x; }));', '[1, 2]\n');
check('flatMap passes the index', 'print(flatMap(["a", "b"], fn(s, i) { return [s + i]; }));', '["a0", "b1"]\n');
check('flatMap on empty list', 'print(flatMap([], fn(x) { return [x]; }));', '[]\n');
check('partition', 'let parts = partition([1, 2, 3, 4, 5], fn(x) { return x % 2 == 0; }); print(parts[0], parts[1]);', '[2, 4] [1, 3, 5]\n');
check('partition with empty list', 'print(partition([], fn(x) { return true; }));', '[[], []]\n');
check('findLast', 'print(findLast([1, 2, 3, 4], fn(x) { return x % 2 == 0; }));', '4\n');
check('findLast with no match is nil', 'print(findLast([1, 3], fn(x) { return x % 2 == 0; }));', 'nil\n');
check('findLast passes the index', 'print(findLast([1, 2, 3], fn(x, i) { return i < 2; }));', '2\n');
check('findLastIndex', 'print(findLastIndex([1, 2, 3, 4], fn(x) { return x % 2 == 0; }));', '3\n');
check('findLastIndex with no match is -1', 'print(findLastIndex([1, 3], fn(x) { return x % 2 == 0; }));', '-1\n');
check('sumBy', 'print(sumBy([{n: 1}, {n: 2}, {n: 3}], fn(o) { return o.n; }));', '6\n');
check('sumBy on empty list', 'print(sumBy([], fn(x) { return x; }));', '0\n');
checkError('flatMap expects a list', 'flatMap(1, fn(x) { return x; });', 'flatMap expects a list');
checkError('partition expects a function', 'partition([1], 2);', 'partition expects a function');
checkError('findLastIndex expects a function', 'findLastIndex([1], 2);', 'findLastIndex expects a function');
checkError('sumBy expects numbers from the callback', 'sumBy([1], fn(x) { return "a"; });', 'sumBy expects fn to return numbers');

// ------------------------------------------- string concat fast path (1.82)

check('string plus string', 'print("a" + "b");', 'ab\n');
check('string plus number still stringifies', 'print("x" + 1, 1 + "x");', 'x1 1x\n');
check('list concatenation still works', 'print([1] + [2]);', '[1, 2]\n');
check('string concatenation in a loop', 'let s = ""; for (let i = 0; i < 3; i += 1) s += "ab"; print(s);', 'ababab\n');

// ------------------------------------------- custom str method (1.83)

check('custom str method used by print', 'class P { init(x) { this.x = x; } str() { return "P(" + str(this.x) + ")"; } } print(P(3));', 'P(3)\n');
check('custom str method used by str()', 'class P { init(x) { this.x = x; } str() { return "P(" + str(this.x) + ")"; } } print(str(P(3)));', 'P(3)\n');
check('custom str method used by string concatenation', 'class P { str() { return "P"; } } print("value: " + P());', 'value: P\n');
check('custom str method used by string interpolation', 'class P { str() { return "P"; } } print("${P()}!");', 'P!\n');
check('print with several custom-str arguments', 'class P { init(x) { this.x = x; } str() { return "P" + str(this.x); } } print(P(1), P(2));', 'P1 P2\n');
check('custom str method on a class expression', 'let Q = class { str() { return "Q!"; } }; print(Q());', 'Q!\n');
check('custom str method is inherited', 'class A { str() { return "A"; } } class B extends A { } print(B());', 'A\n');
check('custom str method sees instance fields', 'class C { init(n) { this.n = n; } str() { return "C" + str(this.n); } } print(C(7));', 'C7\n');
check('instances without str keep the default representation', 'class R { } print(R());', '<instance R>\n');
check('lists of instances use the default representation', 'class P { str() { return "P"; } } print([P()]);', '[<instance P>]\n');
check('error() uses the custom str method', 'class P { str() { return "P"; } } try { error(P()); } catch (e) { print("caught " + e); }', 'caught P\n');
checkError('str method must return a string', 'class Bad { str() { return 1; } } print(Bad());', 'str method of Bad must return a string');
checkError('str method errors propagate', 'class Bad { str() { error("nope"); } } print(Bad());', 'nope');
check('str on maps unchanged', 'print(str({a: 1}));', '{"a": 1}\n');
check('str on primitives unchanged', 'print(str(12) + "!", str(true), str(nil));', '12! true nil\n');

// ------------------------------------------- logical assignment (1.84)

check('||= assigns when nil', 'let a = nil; a ||= 5; print(a);', '5\n');
check('||= keeps a truthy value', 'let a = 1; a ||= 5; print(a);', '1\n');
check('||= treats false as falsy', 'let a = false; a ||= 7; print(a);', '7\n');
check('||= treats 0 as truthy (Loom truthiness)', 'let a = 0; a ||= 7; print(a);', '0\n');
check('&&= assigns when truthy', 'let a = 1; a &&= 9; print(a);', '9\n');
check('&&= keeps nil', 'let a = nil; a &&= 9; print(a);', 'nil\n');
check('&&= treats 0 as truthy', 'let a = 0; a &&= 9; print(a);', '9\n');
check('||= on a property', 'let m = {a: nil}; m.a ||= 3; print(m.a);', '3\n');
check('&&= on a property', 'let m = {a: 1}; m.a &&= 3; print(m.a);', '3\n');
check('&&= keeps a false property', 'let m = {a: false}; m.a &&= 3; print(m.a);', 'false\n');
check('||= on a list element', 'let l = [nil]; l[0] ||= 2; print(l[0]);', '2\n');
check('&&= on a list element', 'let l = [1]; l[0] &&= 5; print(l);', '[5]\n');
check('||= evaluates the object once', 'let calls = 0; let mm = {a: 1}; fn get() { calls += 1; return mm; } get().a ||= 2; print(calls, mm.a);', '1 1\n');
check('||= does not evaluate the right side when truthy', 'let n = 0; fn bump() { n += 1; return 9; } let t = 1; t ||= bump(); print(n, t);', '0 1\n');
check('&&= evaluates the right side when truthy', 'let n = 0; fn bump() { n += 1; return 9; } let t = 5; t &&= bump(); print(n, t);', '1 9\n');
check('&&= does not evaluate the right side when falsy', 'let n = 0; fn bump() { n += 1; return 9; } let t = nil; t &&= bump(); print(n, t);', '0 nil\n');
check('assignment expression value of ||=', 'let v = nil; print(v ||= 4);', '4\n');
check('assignment expression value of &&= keeps old value', 'let v = nil; print(v &&= 4);', 'nil\n');
check('||= result value when kept', 'let v = 1; print(v ||= 9);', '1\n');
checkError('||= cannot assign to a top-level constant', 'const k = nil; k ||= 2;', 'cannot assign to constant');
checkError('&&= cannot assign to a local constant', 'fn f() { const k = 1; k &&= 2; } f();', 'cannot assign to constant');

// ------------------------------------------- multiple declarators (1.86)

check('let with several declarators', 'let a = 1, b = 2; print(a, b);', '1 2\n');
check('const with several declarators', 'const x = 1, y = 2; print(x + y);', '3\n');
check('later declarators see earlier ones', 'let a = 1, b = a + 1; print(b);', '2\n');
check('destructuring among declarators', 'let [a, b] = [3, 4], c = 5; print(a, b, c);', '3 4 5\n');
check('defaults in a destructuring declarator', 'let [a, b = 9] = [1], c = 2; print(a, b, c);', '1 9 2\n');
check('multi-declarator inside a function', 'fn f() { let i = 1, j = 2; return i + j; } print(f());', '3\n');
check('closure in a later declarator', 'let a = 1, b = fn() { return a + 1; }; print(b());', '2\n');
check('multi-declarator for loop init', 'for (let i = 0, lim = 3; i < lim; i += 1) print(i);', '0\n1\n2\n');
check('map pattern among declarators', 'let {x, y} = {x: 1, y: 2}, z = 3; print(x, y, z);', '1 2 3\n');
check('mixed let and const declarators', 'let a = 1, b = 2; const c = a + b; print(c);', '3\n');
checkError('const declarator cannot be reassigned', 'let a = 1; const b = 2, c = 3; b = 9;', 'cannot assign to constant');

// ------------------------------------------- instanceOf builtin (1.87)

check('instanceOf basic', 'class A { } print(instanceOf(A(), A));', 'true\n');
check('instanceOf walks the superclass chain', 'class A { } class B extends A { } print(instanceOf(B(), A));', 'true\n');
check('instanceOf is not symmetric', 'class A { } class B extends A { } print(instanceOf(A(), B));', 'false\n');
check('instanceOf deep chain', 'class A { } class B extends A { } class C extends B { } print(instanceOf(C(), A), instanceOf(C(), B), instanceOf(C(), C));', 'true true true\n');
check('instanceOf on non-instances', 'class A { } print(instanceOf(1, A), instanceOf(nil, A), instanceOf("x", A), instanceOf({}, A), instanceOf([], A));', 'false false false false false\n');
check('instanceOf on a class value is false', 'class A { } print(instanceOf(A, A));', 'false\n');
check('instanceOf with a class expression', 'let CE = class { }; print(instanceOf(CE(), CE));', 'true\n');
check('instanceOf result of a static factory', 'class D { static make() { return D(); } } print(instanceOf(D.make(), D));', 'true\n');
check('instanceOf on instances with fields', 'class A { init() { this.x = 1; } } print(instanceOf(A(), A));', 'true\n');
check('instanceOf false for an unrelated class', 'class A { } class B { } print(instanceOf(A(), B));', 'false\n');
checkError('instanceOf expects a class', 'class A { } instanceOf(A(), 1);', 'instanceOf expects a class as its second argument');
checkError('instanceOf expects a class argument', 'instanceOf(1, 2);', 'instanceOf expects a class as its second argument');

// ------------------------------------------- multi-value case labels (1.88)

check('case with several values', 'let x = 2; switch (x) { case 1, 2: print("small"); break; default: print("other"); }', 'small\n');
check('case with several values falls back to default', 'let x = 3; switch (x) { case 1, 2: print("small"); break; default: print("other"); }', 'other\n');
check('case with string values', 'let s = "b"; switch (s) { case "a", "b", "c": print("letter"); break; }', 'letter\n');
check('case values are expressions', 'let n = 4; switch (n) { case 2 * 2, 5: print("hit"); break; default: print("miss"); }', 'hit\n');
check('case list falls through to the next case', 'let f = 1; switch (f) { case 1, 2: print("a"); case 3: print("b"); break; default: print("d"); }', 'a\nb\n');
check('case values are evaluated until the first match', 'let calls = 0; fn bump(v) { calls += 1; return v; } switch (2) { case bump(1), bump(2), bump(3): print("hit"); break; } print(calls);', 'hit\n2\n');
check('case list with three values', 'let x = 2; switch (x) { case 1, 2, 3: print("in range"); break; case 4: print("four"); break; }', 'in range\n');
check('case list does not match other values', 'let x = 9; switch (x) { case 1, 2, 3: print("low"); break; default: print("high"); }', 'high\n');
checkError('case list with a trailing comma', 'switch (1) { case 1,: print("x"); }', "unexpected ':'");

// ------------------------------------------- declared for-in variables (1.91)

check('for (let v in list)', 'for (let v in [1, 2, 3]) print(v);', '1\n2\n3\n');
check('for (const v in list)', 'for (const v in [4, 5]) print(v);', '4\n5\n');
check('for (let i, v in list) gives index and value', 'for (let i, v in ["a", "b"]) print(i, v);', '0 a\n1 b\n');
check('for (let [a, b] in pairs)', 'for (let [a, b] in [[1, 2], [3, 4]]) print(a + b);', '3\n7\n');
check('for (const {x} in maps)', 'for (const {x} in [{x: 1}, {x: 2}]) print(x);', '1\n2\n');
check('declared for-in variable is fresh per iteration', 'let fns = []; for (let v in [1, 2, 3]) { push(fns, fn() { return v; }); } print(fns[0](), fns[1](), fns[2]());', '1 2 3\n');
check('declared for-in variable does not leak', 'let v = 9; for (let v in [1, 2]) { } print(v);', '9\n');
checkError('const for-in variable is immutable', 'for (const v in [1, 2]) { v = 3; }', 'cannot assign to constant');
check('let for-in variable is assignable', 'for (let v in [1, 2]) { v = v * 10; print(v); }', '10\n20\n');
check('C-style for with let still works', 'for (let i = 0; i < 3; i += 1) print("c" + str(i));', 'c0\nc1\nc2\n');
check('C-style for with multiple declarators still works', 'for (let i = 0, lim = 3; i < lim; i += 1) print("m" + str(i));', 'm0\nm1\nm2\n');
check('for (let v in map) iterates keys', 'let m = {a: 1, b: 2}; let out = []; for (let k in m) push(out, k); sort(out); print(out);', '["a", "b"]\n');

// ------------------------------------------- format builtin (1.92)

check('format with positional placeholders', 'print(format("Hello {}, you have {} messages", "Ada", 3));', 'Hello Ada, you have 3 messages\n');
check('format with several placeholders', 'print(format("{} + {} = {}", 1, 2, 3));', '1 + 2 = 3\n');
check('format without placeholders', 'print(format("no placeholders"));', 'no placeholders\n');
check('format with explicit indexes', 'print(format("{1} before {0}", "a", "b"));', 'b before a\n');
check('format with escaped braces', 'print(format("{{literal}}"));', '{literal}\n');
check('format stringifies values', 'print(format("{}", nil), format("{}", true), format("{}", [1, 2]));', 'nil true [1, 2]\n');
check('format uses custom str methods', 'class P { str() { return "P!"; } } print(format("p={}", P()));', 'p=P!\n');
check('format ignores extra arguments', 'print(format("{}", "x", "extra"));', 'x\n');
check('format with adjacent placeholders', 'print(format("{}{}{}", "a", "b", "c"));', 'abc\n');
checkError('format missing an argument', 'format("{} {}", 1);', 'format: missing argument for placeholder #2');
checkError('format missing the first argument', 'format("{}");', 'format: missing argument for placeholder #1');
checkError('format with an unmatched open brace', 'format("{", 1);', "format: unmatched '{' in template");
checkError('format with an unmatched close brace', 'format("}");', "format: unmatched '}' in template");
checkError('format with an unknown placeholder', 'format("{x}", 1);', "format: unknown placeholder '{x}'");
checkError('format expects a string template', 'format(1);', 'format expects a string as its first argument');
checkError('format expects at least one argument', 'format();', 'format expects at least 1 argument');

// ------------------------------------------- custom iterables (1.93)

check('for-in over an instance with iter()', 'class Range { init(n) { this.n = n; } iter() { let out = []; for (let i = 0; i < this.n; i += 1) push(out, i); return out; } } let sum = 0; for (let x in Range(4)) sum += x; print(sum);', '6\n');
check('custom iterable with the plain for-in form', 'class Range { init(n) { this.n = n; } iter() { let out = []; for (let i = 0; i < this.n; i += 1) push(out, i); return out; } } for (x in Range(3)) print(x);', '0\n1\n2\n');
check('custom iterable with two loop variables', 'class Range { init(n) { this.n = n; } iter() { let out = []; for (let i = 0; i < this.n; i += 1) push(out, i); return out; } } for (i, x in Range(3)) print(i, x);', '0 0\n1 1\n2 2\n');
check('iter() may return a string', 'class S { iter() { return "abc"; } } for (ch in S()) print(ch);', 'a\nb\nc\n');
check('iter() is called once per loop', 'let calls = 0; class C { iter() { calls += 1; return [1, 2]; } } for (x in C()) { } print(calls);', '1\n');
check('iter() may return a map (iterates keys)', 'class M { iter() { return {a: 1, b: 2}; } } let out = []; for (k in M()) push(out, k); print(out);', '["a", "b"]\n');
check('iter() errors propagate', 'class B { iter() { error("no iter"); } } try { for (x in B()) { } } catch (e) { print("caught " + e); }', 'caught no iter\n');
checkError('iter() result must be iterable', 'class N { iter() { return 42; } } for (x in N()) { }', 'has no length');
check('iter() sees instance fields', 'class Two { init(a, b) { this.a = a; this.b = b; } iter() { return [this.a, this.b]; } } let out = []; for (v in Two(3, 4)) push(out, v); print(out);', '[3, 4]\n');
check('plain lists and maps still iterate', 'for (x in [1, 2]) print(x); for (k in {a: 1}) print(k);', '1\n2\na\n');
check('iter() with a class expression', 'let R = class { iter() { return [7, 8]; } }; let out = []; for (v in R()) push(out, v); print(out);', '[7, 8]\n');

// ------------------------------------------- static super calls (1.94)

check('static super method call', 'class A { static m() { return 1; } } class B extends A { static m() { return super.m() + 1; } } print(B.m());', '2\n');
check('static super walks the chain', 'class A { static m() { return "a"; } } class B extends A { } class C extends B { static m() { return super.m() + "c"; } } print(C.m());', 'ac\n');
check('static super through two levels', 'class A { static m() { return 1; } } class B extends A { static m() { return super.m() * 10; } } class C extends B { static m() { return super.m() + 5; } } print(C.m());', '15\n');
check('static super with arguments', 'class A { static add(a, b) { return a + b; } } class B extends A { static add(a, b) { return super.add(a, b) * 2; } } print(B.add(1, 2));', '6\n');
check('static getter can use super', 'class A { static get v() { return 1; } } class B extends A { static get v2() { return super.v + 1; } } print(B.v2);', '2\n');
check('static field initializer can call super', 'class A { static m() { return 1; } } class B extends A { static v = super.m(); } print(B.v);', '1\n');
check('static super method as a value', 'class A { static m() { return 3; } } class B extends A { static f() { let g = super.m; return g() + 1; } } print(B.f());', '4\n');
check('instance super call still passes this', 'class A { init(x) { this.x = x; } m() { return this.x; } } class B extends A { m() { return super.m() + 1; } } print(B(1).m());', '2\n');
check('nested closure in a static method inherits static context', 'class A { static m() { return 5; } } class B extends A { static f() { let g = fn() { return super.m() + 1; }; return g(); } } print(B.f());', '6\n');
checkError('static super cannot call an instance method', 'class A { m() { return 1; } } class B extends A { static m() { return super.m(); } } B.m();', "has no static method 'm'");
checkError('super(...) is rejected in static methods', 'class A { init() { } } class B extends A { static make() { super(); } }', "'super(...)' is not allowed in a static method");

// ------------------------------------------- destructuring catch (1.95)

check('catch with a map pattern', 'try { throw {code: 42}; } catch ({code}) { print(code); }', '42\n');
check('catch with a list pattern', 'try { throw [1, 2]; } catch ([a, b]) { print(a + b); }', '3\n');
check('catch with several keys', 'try { throw {code: 1, msg: "x"}; } catch ({code, msg}) { print(code, msg); }', '1 x\n');
check('catch with a nested pattern', 'try { throw {a: [7, 8]}; } catch ({a: [x, y]}) { print(x, y); }', '7 8\n');
check('catch pattern defaults', 'try { throw {}; } catch ({code = 0}) { print(code); }', '0\n');
check('catch pattern with finally', 'try { throw {code: 5}; } catch ({code}) { print(code); } finally { print("done"); }', '5\ndone\n');
check('catch pattern with rest', 'try { throw {code: 1, extra: 2}; } catch ({code, ...rest}) { print(code, rest); }', '1 {"extra": 2}\n');
check('catch with a plain name still works', 'try { throw "x"; } catch (e) { print(e); }', 'x\n');
check('catch without a binding still works', 'try { throw 1; } catch { print("caught"); }', 'caught\n');
check('catch list pattern on a runtime error string', 'try { error("boom"); } catch ([ch]) { print(ch); }', 'b\n');
check('catch map pattern on a runtime error string', 'try { error("boom"); } catch ({code = "?"}) { print(code); }', '?\n');
check('catch pattern inside a function', 'fn f() { try { throw {n: 3}; } catch ({n}) { return n * 2; } } print(f());', '6\n');
check('catch pattern with a loop over a field', 'try { throw {items: [1, 2]}; } catch ({items}) { let total = 0; for (v in items) total += v; print(total); }', '3\n');

// ------------------------------------------- exit builtin (1.96)

{
  const r = runCapture('exit(3);');
  if (r.error && r.error.name === 'LoomExit' && r.error.code === 3 && r.output === '') passed++;
  else { failed++; failures.push(`exit(3) raises LoomExit: ${r.error && r.error.name} ${JSON.stringify(r.output)}`); }
}
{
  const r = runCapture('try { exit(3); } catch (e) { print("caught"); }');
  if (r.error && r.error.name === 'LoomExit' && r.output === '') passed++;
  else { failed++; failures.push(`exit is not catchable: ${r.error && r.error.name} ${JSON.stringify(r.output)}`); }
}
{
  const r = runCapture('try { exit(5); } finally { print("finally"); }');
  if (r.error && r.error.name === 'LoomExit' && r.output === '') passed++;
  else { failed++; failures.push(`exit skips finally: ${r.error && r.error.name} ${JSON.stringify(r.output)}`); }
}
{
  const r = runCapture('fn f() { defer print("deferred"); exit(2); } f();');
  if (r.error && r.error.name === 'LoomExit' && r.error.code === 2 && r.output === '') passed++;
  else { failed++; failures.push(`exit skips defer: ${r.error && r.error.name} ${JSON.stringify(r.output)}`); }
}
checkError('exit rejects a non-integer code', 'exit("x");', 'exit expects an integer status code');
checkError('exit accepts at most one argument', 'exit(1, 2);', 'exit expects at most 1 argument');
checkError('input is not available without a host reader', 'input();', 'input is not available in this host');
{
  const r = runCapture('let r = exit();');
  if (r.error && r.error.name === 'LoomExit' && r.error.code === 0) passed++;
  else { failed++; failures.push(`exit() defaults to 0: ${r.error && r.error.name}`); }
}

// ------------------------------------------- uninitialized let (1.99)

check('let without initializer starts as nil', 'let x; print(x);', 'nil\n');
check('let without initializer is assignable', 'let x; x = 5; print(x);', '5\n');
check('uninitialized let among multiple declarators', 'let a, b = 2; print(a, b);', 'nil 2\n');
check('let x; inside a function', 'fn f() { let y; if (true) y = 1; return y; } print(f());', '1\n');
check('uninitialized let in a loop init', 'for (let i; false; ) { } print("done");', 'done\n');
check('uninitialized let is nil inside a map', 'let x; let m = {v: x}; print(m.v);', 'nil\n');
check('uninitialized let then assignment', 'let x; let y = 2; x = y; print(x);', '2\n');
checkError('const requires an initializer', 'const k;', "'const' declarations must be initialized");
checkError('destructuring requires an initializer', 'let [a, b];', 'destructuring declarations require an initializer');
checkError('map destructuring requires an initializer', 'let {x};', 'destructuring declarations require an initializer');

// ------------------------------------------- format specs (2.1)

check('format right alignment', 'print("[" + format("{:>6}", "ab") + "]");', '[    ab]\n');
check('format left alignment', 'print("[" + format("{:<6}", "ab") + "]");', '[ab    ]\n');
check('format center alignment', 'print("[" + format("{:^6}", "ab") + "]");', '[  ab  ]\n');
check('format width defaults to right alignment', 'print("[" + format("{:6}", "ab") + "]");', '[    ab]\n');
check('format zero padding for numbers', 'print("[" + format("{:04}", 42) + "]");', '[0042]\n');
check('format aligns numbers', 'print("[" + format("{:>4}", 7) + "]");', '[   7]\n');
check('format indexes with specs', 'print("[" + format("{0:>6}|{1:<6}|", "a", "b") + "]");', '[     a|b     |]\n');
check('format never truncates', 'print("[" + format("{:>2}", "abc") + "]");', '[abc]\n');
check('format specs use custom str methods', 'class P { str() { return "P"; } } print("[" + format("{:>4}", P()) + "]");', '[   P]\n');
check('format centers odd padding', 'print("[" + format("{:^5}", "x") + "]");', '[  x  ]\n');
check('format spec on a list value', 'print("[" + format("{:>6}", [1, 2]) + "]");', '[[1, 2]]\n');
check('format without a spec still works', 'print(format("{}", 3));', '3\n');
checkError('format rejects a bad spec', 'format("{:z}", 1);', "format: bad format spec 'z'");
checkError('format rejects an unknown placeholder', 'format("{x}", 1);', "format: unknown placeholder '{x}'");

// ------------------------------------------- split limit, contains (2.4)

check('split with a limit', 'print(split("a,b,c", ",", 2));', '["a", "b"]\n');
check('split with limit 1', 'print(split("a,b,c", ",", 1));', '["a"]\n');
check('split with limit 0', 'print(split("a,b,c", ",", 0));', '[]\n');
check('split limit larger than parts', 'print(split("a,b,c", ",", 10));', '["a", "b", "c"]\n');
check('split with empty separator and a limit', 'print(split("abc", "", 2));', '["a", "b"]\n');
check('split without a limit is unchanged', 'print(split("a,b,c", ","));', '["a", "b", "c"]\n');
checkError('split rejects a negative limit', 'split("a", ",", -1);', 'split limit must be a non-negative integer');
checkError('split rejects a fractional limit', 'split("a", ",", 1.5);', 'split limit must be a non-negative integer');
checkError('split rejects a non-numeric limit', 'split("a", ",", "x");', 'split expects a number, got string');
checkError('split expects 2 or 3 arguments', 'split("a");', 'split expects 2 or 3 arguments');
check('contains on a list', 'print(contains([1, 2, 3], 2), contains([1, 2, 3], 9));', 'true false\n');
check('contains uses deep equality on lists', 'print(contains([[1, 2]], [1, 2]));', 'true\n');
check('contains on a map checks keys', 'print(contains({a: 1}, "a"), contains({a: 1}, "b"));', 'true false\n');
check('contains on strings is unchanged', 'print(contains("hello", "ell"), contains("hello", "xyz"));', 'true false\n');
checkError('contains expects a string, list or map', 'contains(1, 1);', 'contains expects a string');

// ------------------------------------------- map iteration snapshot (2.6)

check('for-in over a map snapshot is stable when the map grows', 'let seen = []; let m = {a: 1, b: 2}; for (k in m) { push(seen, k); m["z"] = 9; } print(seen, len(m));', '["a", "b"] 3\n');
check('two-variable map loop snapshot', 'let out = []; let m = {a: 1}; for (k, v in m) { push(out, k + "=" + str(v)); m["b"] = 2; } print(out);', '["a=1"]\n');
check('map snapshot survives deletion', 'let seen = []; let m = {a: 1, b: 2}; for (k in m) { push(seen, k); del(m, "b"); } print(seen, len(m));', '["a", "b"] 1\n');
check('instance field snapshot', 'class B { x = 1; } let b = B(); let seen = []; for (k in b) { push(seen, k); b.y = 2; } print(seen, len(b));', '["x"] 2\n');
check('two-variable instance loop', 'class A { x = 1; y = 2; } for (k, v in A()) print(k, v);', 'x 1\ny 2\n');
check('two-variable map loop order', 'for (k, v in {a: 1, b: 2}) print(k, v);', 'a 1\nb 2\n');
check('two-variable list loop unchanged', 'for (i, v in ["a", "b"]) print(i, v);', '0 a\n1 b\n');
check('two-variable string loop unchanged', 'for (i, ch in "ab") print(i, ch);', '0 a\n1 b\n');
check('single-variable map loop yields keys', 'let keysOut = []; for (k in {a: 1, b: 2}) push(keysOut, k); print(keysOut);', '["a", "b"]\n');

// ------------------------------------------- keyword property names (2.7)

check('keyword property names after a dot', 'let o = {default: 1, in: 2, class: 3}; print(o.default, o.in, o.class);', '1 2 3\n');
check('keyword property with optional chaining', 'let o = {default: 5}; print(o?.default, nil?.default);', '5 nil\n');
check('keyword property assignment', 'let o = {}; o.default = 7; print(o.default);', '7\n');
check('keyword property via computed key', 'let o = {}; o["if"] = 1; print(o.if);', '1\n');

// ------------------------------------------- toJson for instances (2.9)

check('toJson serializes instance fields', 'class A { x = 1; y = "two"; } print(toJson(A()));', '{"x":1,"y":"two"}\n');
check('toJson serializes nested instance fields', 'class B { items = [1, 2]; } print(toJson(B()));', '{"items":[1,2]}\n');
check('toJson uses a toJson() method when present', 'class C { x = 1; toJson() { return {kind: "c", v: this.x}; } } print(toJson(C()));', '{"kind":"c","v":1}\n');
check('toJson method may return a list', 'class D { toJson() { return [1, 2]; } } print(toJson(D()));', '[1,2]\n');
check('toJson method is inherited', 'class Base { toJson() { return "base"; } } class Sub extends Base { } print(toJson(Sub()));', '"base"\n');
checkError('toJson detects cycles through instance fields', 'class N { } let n = N(); n.self = n; toJson(n);', 'cannot serialize circular structure to JSON');
checkError('toJson method errors propagate', 'class E { toJson() { error("nope"); } } toJson(E());', 'nope');
check('toJson with indent on an instance', 'class A { x = 1; } print(toJson(A(), 0));', '{"x":1}\n');

// ------------------------------------------- optional calls (2.10)

check('optional call on nil yields nil', 'let f = nil; print(f?.());', 'nil\n');
check('optional call skips argument evaluation', 'let calls = 0; fn bump() { calls += 1; return 1; } let f = nil; print(f?.(bump()), calls);', 'nil 0\n');
check('optional call on a function', 'let g = fn(x) { return x * 2; }; print(g?.(21));', '42\n');
check('optional call keeps optional method calls working', 'class C { v = 3; get() { return this.v; } } print(C()?.get());', '3\n');
check('optional method call on nil', 'let o = nil; print(o?.get());', 'nil\n');
check('optional call skips spread arguments', 'let f = nil; print(f?.(...[1, 2]));', 'nil\n');
check('optional call with spread arguments', 'let h = fn(a, b) { return a + b; }; print(h?.(...[1, 2]));', '3\n');
checkError('optional call on a non-callable value', 'let bad = 5; bad?.(1);', 'cannot call value of type number');
check('optional property chain still short-circuits one step', 'let p = nil; print(p?.x);', 'nil\n');

// ------------------------------------------- numeric literal forms (2.13)

check('hex literals', 'print(0x10, 0xFF, 0xff, 0X1A);', '16 255 255 26\n');
check('binary literals', 'print(0b1010, 0B11);', '10 3\n');
check('octal literals', 'print(0o17, 0O10);', '15 8\n');
check('decimal separators', 'print(1_000_000);', '1000000\n');
check('separators in all bases', 'print(1_000.5, 0xFF_FF, 0b1010_1010, 0o1_7);', '1000.5 65535 170 15\n');
check('separators in exponents', 'print(1e3, 1_0e2, 1.5e1_0);', '1000 1000 15000000000\n');
check('radix literals in expressions', 'print(0x10 + 1, -0x10, .5, 1.);', '17 -16 0.5 1\n');
checkError('hex literal needs digits', '0x;', 'missing digits in hexadecimal literal');
checkError('binary literal needs digits', '0b;', 'missing digits in binary literal');
checkError('binary literal rejects digit 2', '0b102;', "invalid digit '2' in binary literal");
checkError('octal literal rejects digit 8', '0o18;', "invalid digit '8' in octal literal");
checkError('separator at the end is rejected', '1_;', 'invalid numeric separator');
checkError('double separator is rejected', '1__0;', 'invalid numeric separator');
checkError('separator before the dot is rejected', '1_.5;', 'invalid numeric separator');
checkError('separator right after the prefix is rejected', '0x_1;', 'invalid numeric separator');

// ------------------------------------------- labeled blocks (2.14)

check('labeled block breaks out', 'lbl: { print("in"); break lbl; print("unreachable"); } print("after");', 'in\nafter\n');
check('labeled block break from a loop', 'lbl: { for (let k = 0; k < 5; k += 1) { if (k == 2) break lbl; print(k); } print("unreachable"); } print("done");', '0\n1\ndone\n');
check('nested labeled blocks', 'outer: { inner: { print("a"); break outer; } print("b"); } print("c");', 'a\nc\n');
check('labeled loop still works', 'outer: for (let i = 0; i < 3; i += 1) { for (let j = 0; j < 3; j += 1) { if (j == 1) break outer; print(i, j); } }', '0 0\n');
check('break inside a labeled block inside a loop', 'for (let i = 0; i < 2; i += 1) { blk: { if (i == 1) break blk; print("i=" + str(i)); } print("tail " + str(i)); }', 'i=0\ntail 0\ntail 1\n');
check('switch inside a labeled block keeps break semantics', 'lbl: { switch (1) { case 1: print("one"); break; } print("after switch"); break lbl; print("unreachable"); }', 'one\nafter switch\n');
checkError('break without a label cannot target a block', 'lbl: { break; }', "'break' outside of a loop or switch");
checkError('continue cannot target a block label', 'lbl: { continue lbl; }', "'continue' cannot target block label 'lbl'");
checkError('continue without a label skips blocks', 'lbl: { continue; }', "'continue' outside of a loop");

// ------------------------------------------- at/first/last (2.15)

check('at indexes lists with negative indices', 'print(at([10, 20, 30], 1), at([10, 20, 30], -1), at([10, 20, 30], -3));', '20 30 10\n');
check('at returns nil out of range', 'print(at([10], 5), at([10], -5));', 'nil nil\n');
check('at indexes strings', 'print(at("abc", 1), at("abc", -1), at("", 0));', 'b c nil\n');
check('first and last on lists and strings', 'print(first([1, 2, 3]), last([1, 2, 3]), first("abc"), last("abc"));', '1 3 a c\n');
check('first and last on empty values', 'print(first([]), last([]), first(""), last(""));', 'nil nil nil nil\n');
check('at composes with further indexing', 'print(at([[1, 2], [3, 4]], -1)[0]);', '3\n');
checkError('at expects an integer index', 'at([1], 1.5);', 'at expects an integer index');
checkError('at expects a numeric index', 'at([1], "x");', 'at expects a number, got string');
checkError('at expects a list or string', 'at(1, 0);', 'at expects a list or string, got number');
checkError('first expects a list or string', 'first(1);', 'first expects a list or string, got number');
checkError('last expects a list or string', 'last({});', 'last expects a list or string, got map');

// ------------------------------------------- single-lookup map access (2.16)

check('nil map values stay nil', 'let m = {a: nil}; print(m.a, m["a"], m.a == nil);', 'nil nil true\n');
check('missing map keys stay nil', 'let m = {a: 1}; print(m.zz, m["zz"]);', 'nil nil\n');
check('nil instance fields stay nil', 'class A { x = nil; } print(A().x, A().x == nil);', 'nil true\n');
check('has still sees nil values', 'print(has({a: nil}, "a"), has({}, "a"));', 'true false\n');
check('map keys of other types still work', 'let m = {}; m[1] = "one"; m[true] = "yes"; print(m[1], m[true], m[2]);', 'one yes nil\n');

// ------------------------------------------- constant index fusion (2.17)

check('constant indices on lists and strings', 'print([10, 20, 30][1], "abc"[2], {a: 1}["a"]);', '20 c 1\n');
check('negative constant indices fall back', 'print([1, 2, 3][-1], "abc"[-1]);', '3 c\n');
check('dynamic indices still work', 'let k = 1; print([10, 20][k]);', '20\n');
check('nested constant indices', 'print([[1, 2], [3, 4]][1][0]);', '3\n');
checkError('constant index out of range still fails', '[1, 2][5];', 'list index 5 out of range');
check('map constant keys', 'let m = {a: 1}; print(m["a"], m["b"]);', '1 nil\n');

// ------------------------------------------- seeded random (2.19)

check('seeded random is deterministic', 'seedRandom(12345); print(toFixed(random(), 6), toFixed(random(), 6), toFixed(random(), 6));', '0.277490 0.725585 0.697913\n');
check('reseeding repeats the sequence', 'seedRandom(12345); let a = random(); seedRandom(12345); let b = random(); print(a == b);', 'true\n');
check('different seeds differ', 'seedRandom(7); let c = random(); seedRandom(8); let d = random(); print(c == d);', 'false\n');
check('random stays in [0, 1)', 'seedRandom(99); let ok = true; for (let i = 0; i < 100; i += 1) { let r = random(); if (r < 0 or r >= 1) ok = false; } print(ok);', 'true\n');
check('negative seeds work', 'seedRandom(-5); print(toFixed(random(), 4));', '0.9999\n');
check('zero seed is normalized', 'seedRandom(0); print(toFixed(random(), 4));', '0.0000\n');
check('seedRandom returns nil', 'print(seedRandom(1));', 'nil\n');
checkError('seedRandom expects an integer', 'seedRandom(1.5);', 'seedRandom expects an integer');
checkError('seedRandom expects a number', 'seedRandom("x");', 'seedRandom expects a number, got string');

// ------------------------------------------- unique uses deep equality (2.21)

check('unique dedupes primitives', 'print(unique([1, 2, 2, 3, 1]));', '[1, 2, 3]\n');
check('unique compares lists deeply', 'print(unique([[1, 2], [1, 2], [3]]));', '[[1, 2], [3]]\n');
check('unique compares maps deeply', 'print(unique([{a: 1}, {a: 1}, {b: 2}]));', '[{"a": 1}, {"b": 2}]\n');
check('unique keeps nil/false/0 distinct', 'print(unique([nil, nil, false, 0]));', '[nil, false, 0]\n');
check('unique keeps distinct instances', 'class P { x = 1; } print(len(unique([P(), P()])));', '2\n');
check('unique keeps the first occurrence order', 'print(unique(["b", "a", "b", "c"]));', '["b", "a", "c"]\n');
check('unique handles strings', 'print(unique(["a", "b", "a"]));', '["a", "b"]\n');

// ------------------------------------------- math additions (2.22)

check('log and exp', 'print(toFixed(log(1), 4), toFixed(log(2.718281828459045), 4), toFixed(exp(1), 6));', '0.0000 1.0000 2.718282\n');
check('log2 and log10', 'print(log2(8), log10(1000));', '3 3\n');
check('inverse trig', 'print(toFixed(asin(0), 4), toFixed(acos(1), 4), toFixed(atan(1), 4));', '0.0000 0.0000 0.7854\n');
check('hypot', 'print(hypot(3, 4), hypot(1, 2, 2));', '5 3\n');
check('hypot of one argument', 'print(hypot(-5));', '5\n');
checkError('log expects a number', 'log("x");', 'log expects a number, got string');
checkError('hypot needs an argument', 'hypot();', 'hypot expects at least one argument');
checkError('asin expects a number', 'asin();', "expects 1 argument(s) but got 0");

// ------------------------------------------- audit coverage helpers (2.23)

check('tan and atan2', 'print(toFixed(tan(0), 4), toFixed(atan2(1, 1), 4));', '0.0000 0.7854\n');
check('clock returns elapsed seconds', 'let a = clock(); let b = clock(); print(b >= a and a >= 0);', 'true\n');

// ------------------------------------------- switch guards (2.26)

check('switch guard true matches', 'let x = 2; switch (x) { case 1 when false: print("a"); break; case 2 when true: print("b"); break; default: print("d"); }', 'b\n');
check('switch guard false falls through to default', 'switch (2) { case 2 when false: print("a"); break; default: print("d"); }', 'd\n');
check('switch guard sees outer variables', 'let n = 5; switch (3) { case 3 when n > 4: print("big"); break; case 3 when n < 4: print("small"); break; }', 'big\n');
check('switch guard with several labels', 'switch (2) { case 1, 2 when 1 == 2: print("no"); break; case 1, 2 when 2 == 2: print("yes"); break; }', 'yes\n');
check('switch guard is not evaluated when the value differs', 'let hits = 0; fn g() { hits += 1; return true; } switch (9) { case 1 when g(): print("x"); break; default: print("d"); } print(hits);', 'd\n0\n');
check('switch without a guard still matches', 'switch (1) { case 1: print("plain"); break; }', 'plain\n');
check('switch guard false continues to the next label', 'switch (3) { case 3 when false: print("no"); break; case 3: print("second"); break; }', 'second\n');

// ------------------------------------------- accessor lookup cache (2.30)

check('setters still run on assignment', 'class A { init() { this._v = 0; } get v() { return this._v; } set v(x) { this._v = x * 2; } } let a = A(); a.v = 5; print(a.v, a._v);', '10 10\n');
check('inherited setters still run', 'class Base { set v(x) { this._v = x + 1; } } class Sub extends Base { } let s = Sub(); s.v = 3; print(s._v);', '4\n');
checkError('getter-only properties still reject assignment', 'class A { get v() { return 1; } } let a = A(); a.v = 2;', "cannot set property 'v' on instance (it has a getter but no setter)");
checkError('inherited getter-only properties still reject assignment', 'class Base { get v() { return 1; } } class Sub extends Base { } let s = Sub(); s.v = 2;', "cannot set property 'v' on instance (it has a getter but no setter)");
check('assigning a field invalidates the cached bound method', 'class A { m() { return 1; } } let a = A(); print(a.m()); a.m = fn() { return 2; }; print(a.m());', '1\n2\n');
check('field writes keep their value', 'class A { x = 0; } let a = A(); a.x = 7; a.x += 1; print(a.x);', '8\n');

// ------------------------------------------- format precision (2.31)

check('format precision', 'print(format("{:.2}", 3.14159));', '3.14\n');
check('format precision rounds', 'print(format("{:.0}", 2.5));', '3\n');
check('format precision on an integer', 'print(format("{:.2}", 1));', '1.00\n');
check('format width and precision', 'print("[" + format("{:8.2}", 3.14159) + "]");', '[    3.14]\n');
check('format left align with precision', 'print("[" + format("{:<8.2}", 3.14159) + "]");', '[3.14    ]\n');
check('format zero fill with precision', 'print("[" + format("{:08.2}", 3.14159) + "]");', '[00003.14]\n');
check('format center with precision', 'print("[" + format("{:^8.2}", 3.14159) + "]");', '[  3.14  ]\n');
check('format width and zero fill still work', 'print("[" + format("{:>6}", "ab") + "]", "[" + format("{:04}", 42) + "]");', '[    ab] [0042]\n');
checkError('format precision needs a number', 'format("{:.2}", "abc");', 'format: precision requires a number');
checkError('format precision rejects nil', 'format("{:.2}", nil);', 'format: precision requires a number');
checkError('format spec without width or precision', 'format("{:0}", 1);', "format: bad format spec '0'");
checkError('format spec with a bare dot', 'format("{:.}", 1);', "format: bad format spec '.'");

// ------------------------------------------- format types (2.32)

check('format hex and binary types', 'print(format("{:x}", 255), format("{:X}", 255), format("{:b}", 5), format("{:o}", 64));', 'ff FF 101 100\n');
check('format zero fill with hex', 'print("[" + format("{:04x}", 255) + "]");', '[00ff]\n');
check('format width with hex', 'print("[" + format("{:>6x}", 255) + "]");', '[    ff]\n');
check('format fixed type', 'print(format("{:f}", 1), format("{:.2f}", 3.14159));', '1.000000 3.14\n');
check('format precision without type still works', 'print(format("{:.2}", 3.14159));', '3.14\n');
check('format hex of zero', 'print(format("{:x}", 0), format("{:b}", 0));', '0 0\n');
checkError('format hex needs an integer', 'format("{:x}", 1.5);', "format: type 'x' requires an integer");
checkError('format hex needs a number', 'format("{:x}", "a");', "format: type 'x' requires an integer");
checkError('format fixed needs a number', 'format("{:f}", "a");', 'format: precision requires a number');
checkError('format rejects an unknown type', 'format("{:z}", 1);', "format: bad format spec 'z'");

// ------------------------------------------- format e / g types (2.96)
check('format e uses exponential notation', 'print(format("{:e}", 12345.678), format("{:.2e}", 12345.678));', '1.234568e+4 1.23e+4\n');
check('format e handles small numbers', 'print(format("{:e}", 0.000123));', '1.230000e-4\n');
check('format g keeps significant digits', 'print(format("{:g}", 12345.678), format("{:.3g}", 12345.678));', '12345.7 1.23e+4\n');
check('format g trims trailing zeros', 'print(format("{:g}", 1.5), format("{:g}", 0.000123), format("{:g}", 1000000));', '1.5 0.000123 1e+6\n');
check('format e/g respect width and alignment', 'print("[" + format("{:10.2e}", 12345.678) + "]", "[" + format("{:<8g}", 1.5) + "]");', '[   1.23e+4] [1.5     ]\n');
checkError('format e needs a number', 'format("{:e}", "x");', "format: type 'e' requires a number");
checkError('format g needs a number', 'format("{:g}", true);', "format: type 'g' requires a number");

// ------------------------------------------- string/list helpers (2.33)

check('count counts substring occurrences', 'print(count("banana", "an"), count("banana", "a"), count("abc", "z"));', '2 3 0\n');
check('count does not overlap', 'print(count("aaa", "aa"));', '1\n');
check('count on lists still works', 'print(count([1, 2, 1], 1));', '2\n');
checkError('count needs a non-empty pattern', 'count("abc", "");', 'count pattern must not be empty');
checkError('count pattern must be a string', 'count("abc", 1);', 'count expects a string, got number');
check('starts and ends with lists', 'print(starts([1, 2, 3], [1, 2]), starts([1, 2, 3], [2]), ends([1, 2, 3], [2, 3]), ends([1, 2, 3], [1]));', 'true false true false\n');
check('starts and ends with an empty list', 'print(starts([1, 2, 3], []), ends([1, 2, 3], []));', 'true true\n');
check('starts and ends use deep equality', 'print(starts([[1, 2], 3], [[1, 2]]), ends([[1, 2], 3], [[1, 2]]));', 'true false\n');
check('starts and ends on strings unchanged', 'print(starts("hello", "he"), ends("hello", "lo"));', 'true true\n');
checkError('starts with a list needs a list prefix', 'starts([1], 1);', 'starts expects a list, got number');

// ------------------------------------------- super property reads (2.34)

check('super reads a getter', 'class Base { get label() { return "base"; } } class Sub extends Base { get label() { return "sub"; } test() { return super.label; } } print(Sub().test(), Sub().label);', 'base sub\n');
check('super getter sees this', 'class Base { init() { this.v = 2; } get double() { return this.v * 2; } } class Sub extends Base { init() { super(); this.v = 5; } test() { return super.double; } } print(Sub().test());', '10\n');
check('super method read returns a bound method', 'class Base { greet() { return "hi"; } } class Sub extends Base { test() { let f = super.greet; return f(); } } print(Sub().test());', 'hi\n');
check('super walks multiple levels', 'class A { get v() { return 1; } } class B extends A { } class C extends B { test() { return super.v; } } print(C().test());', '1\n');
check('super static getter, field and method', 'class SBase { static n = 3; static get kind() { return "B"; } static make() { return "made"; } } class SSub extends SBase { static test() { let f = super.make; return super.kind + "/" + str(super.n) + "/" + f(); } } print(SSub.test());', 'B/3/made\n');
checkError('super read of a missing instance member', 'class X { } class Y extends X { test() { return super.nope; } } Y().test();', "class X has no property 'nope'");
checkError('super read of a missing static member', 'class X2 { } class Y2 extends X2 { static test() { return super.nope; } } Y2.test();', "class X2 has no static property 'nope'");
check('super calls still work', 'class Base { greet() { return "hi"; } } class Sub extends Base { greet() { return super.greet() + "!"; } } print(Sub().greet());', 'hi!\n');
check('super(...) still works', 'class Base { init() { this.v = 1; } } class Sub extends Base { init() { super(); this.v += 1; } } print(Sub().v);', '2\n');

// ------------------------------------------- super assignments (2.36)

check('super assignment calls the superclass setter', 'class B { init() { this._v = 0; } get v() { return this._v; } set v(x) { this._v = x * 2; } } class S extends B { test() { super.v = 4; return this._v; } } print(S().test());', '8\n');
check('compound super assignment reads through the superclass getter', 'class B2 { init() { this._v = 8; } get v() { return this._v; } set v(x) { this._v = x * 2; } } class S2 extends B2 { test() { super.v += 3; return this._v; } } print(S2().test());', '22\n');
check('super assignment to an unknown property sets an own field', 'class N { init() { } } class NS extends N { test() { super.nope = 9; return this.nope; } } print(NS().test());', '9\n');
check('super assignment yields the assigned value', 'class B3 { init() { this._v = 0; } set v(x) { this._v = x; } } class S3 extends B3 { test() { return (super.v = 5); } } print(S3().test());', '5\n');
checkError('super assignment to a getter-only property fails', 'class G { get only() { return 1; } } class GS extends G { test() { super.only = 2; } } GS().test();', "cannot set property 'only' on instance (it has a getter but no setter)");
check('super static assignment still sets the parent static field', 'class P { static n = 1; } class C extends P { static test() { super.n = 5; return super.n; } } print(C.test(), P.n);', '5 5\n');

// ------------------------------------------- super update / assign-if (2.37)

check('super postfix increment', 'class B { init() { this._v = 5; } get v() { return this._v; } set v(x) { this._v = x * 2; } } class S extends B { post() { let old = super.v++; return [old, this._v]; } } print(S().post());', '[5, 12]\n');
check('super prefix increment', 'class B2 { init() { this._v = 5; } get v() { return this._v; } set v(x) { this._v = x * 2; } } class S2 extends B2 { pre() { let now = ++super.v; return [now, this._v]; } } print(S2().pre());', '[6, 12]\n');
check('super ??= assigns when nil', 'class B3 { init() { this._w = nil; } get w() { return this._w; } set w(x) { this._w = x; } } class S3 extends B3 { test() { super.w ??= 4; let a = this._w; super.w ??= 5; return [a, this._w]; } } print(S3().test());', '[4, 4]\n');
check('super ||= assigns when falsy', 'class B4 { init() { this._w = false; } get w() { return this._w; } set w(x) { this._w = x; } } class S4 extends B4 { test() { super.w ||= 7; return this._w; } } print(S4().test());', '7\n');
check('super &&= assigns when truthy', 'class B5 { init() { this._w = 4; } get w() { return this._w; } set w(x) { this._w = x; } } class S5 extends B5 { test() { super.w &&= 8; return this._w; } } print(S5().test());', '8\n');
check('super &&= skips when nil', 'class B6 { init() { this._w = nil; } get w() { return this._w; } set w(x) { this._w = x; } } class S6 extends B6 { test() { super.w &&= 8; return this._w; } } print(S6().test());', 'nil\n');

// ------------------------------------------- multi-line strings (2.41)

check('multi-line string keeps newlines', 'let s = """line 1\nline 2"""; print(s);', 'line 1\nline 2\n');
check('multi-line string keeps surrounding spaces', 'print("[" + """  x  """ + "]");', '[  x  ]\n');
check('multi-line string escapes still work', 'print("""tab\\there""");', 'tab\there\n');
check('multi-line string interpolates', 'let n = 3; print("""n=${n}\nnext""");', 'n=3\nnext\n');
check('multi-line string holds quotes', 'print("""he said "hi" and \'bye\'""");', 'he said "hi" and \'bye\'\n');
check('empty multi-line string', 'print("[" + """""" + "]");', '[]\n');
check('multi-line string with interpolation at both ends', 'let a = "a"; let b = "b"; print("""${a}${b}""");', 'ab\n');
checkError('single-quoted strings cannot span lines', "let s = 'a\nb';", 'unterminated string');
checkError('unterminated multi-line string', 'let s = """abc\ndef";', 'unterminated string');

// ------------------------------------------- chained comparisons (2.45)

check('chained ordering comparisons', 'print(1 < 2 < 3, 3 < 2 < 1, 1 < 2 > 3, 1 <= 1 <= 1);', 'true false false true\n');
check('chained equality comparisons', 'print(1 == 1 == 1, 1 == 2 == 3, 1 != 2 != 3);', 'true false true\n');
check('chained comparisons evaluate the middle operand once', 'let calls = 0; fn bump() { calls += 1; return 2; } print(1 < bump() < 5, calls);', 'true 1\n');
check('chained comparisons short-circuit', 'let calls = 0; fn bump() { calls += 1; return 2; } print(5 < bump() < 9, calls);', 'false 1\n');
check('chained comparisons with variables', 'let x = 5; print(1 < x < 10);', 'true\n');
check('mixed precedence is unchanged', 'print(1 < 2 == true, 1 < 5 == true);', 'true true\n');
check('chained string comparisons', 'print("a" < "b" < "c", "b" < "a" < "c");', 'true false\n');
check('chained comparisons inside a function', 'fn between(n) { return 0 <= n <= 10; } print(between(5), between(11), between(-1));', 'true false false\n');
check('chained comparisons in a condition', 'let out = []; for (i in [0, 1, 2, 3]) if (0 < i < 3) push(out, i); print(out);', '[1, 2]\n');

// ------------------------------------------- exponentiation operator (2.46)

check('power operator', 'print(2 ** 10, 3 ** 3);', '1024 27\n');
check('power is right associative', 'print(2 ** 3 ** 2);', '512\n');
check('power binds tighter than multiplication', 'print(1 + 2 ** 3 * 2);', '17\n');
check('unary minus applies after power', 'print(-2 ** 2, (-2) ** 2);', '-4 4\n');
check('power with variables', 'let b = 2; print(b ** 10);', '1024\n');
check('power with negative and fractional exponents', 'print(2 ** -1, 2 ** 0.5);', '0.5 1.4142135623730951\n');
check('power with zero', 'print(2 ** 0, 0 ** 0);', '1 1\n');
check('power folds constants', 'print(2 ** 10); let x = 2 ** 5; print(x);', '1024\n32\n');
check('power matches pow()', 'print(2 ** 10 == pow(2, 10), 2.5 ** 2);', 'true 6.25\n');
checkError('power needs numbers', 'print("a" ** 2);', 'cannot raise string to the power of number');
checkError('power rejects a string exponent', 'print(2 ** "a");', 'cannot raise number to the power of string');

// ------------------------------------------- power assignment and not-in (2.47)

check('power assignment', 'let x = 3; x **= 2; print(x);', '9\n');
check('power assignment on a property', 'let m = {n: 2}; m.n **= 3; print(m.n);', '8\n');
check('power assignment on an index', 'let xs = [2]; xs[0] **= 4; print(xs[0]);', '16\n');
check('power assignment yields the value', 'let x = 2; print(x **= 3);', '8\n');
check('not in for lists', 'print(2 not in [1, 3], 2 not in [1, 2]);', 'true false\n');
check('not in for strings', 'print("a" not in "abc", "z" not in "abc");', 'false true\n');
check('not in for maps', 'print("a" not in {a: 1}, "b" not in {a: 1});', 'false true\n');
check('not in binds looser than arithmetic', 'print(1 + 2 not in [1, 2]);', 'true\n');
check('not in inside a condition', 'let out = []; for (x in [1, 2, 3]) if (x not in [2]) push(out, x); print(out);', '[1, 3]\n');
check('not in with a computed right side', 'let xs = [1, 2]; let ys = [3]; print(2 not in xs, 2 not in ys);', 'false true\n');

// ------------------------------------------- && and || aliases (2.48)

check('&& and || aliases', 'print(true && false, true || false, nil || 5, false || "x");', 'false true 5 x\n');
check('&& and || return operands', 'let a = 1; let b = 0; print(a && b, a || b);', '0 1\n');
check('&& short-circuits', 'let calls = 0; fn bump() { calls += 1; return true; } print(false && bump(), calls);', 'false 0\n');
check('|| short-circuits', 'let calls = 0; fn bump() { calls += 1; return true; } print(true || bump(), calls);', 'true 0\n');
check('&& and || precedence', 'print(true && false || true);', 'true\n');
check('&& with comparisons', 'print(1 < 2 && 2 < 3, 1 > 2 || 3 > 2);', 'true true\n');
check('! works with &&', 'print(!(true && false));', 'true\n');

// ------------------------------------------- stackTrace builtin (2.49)

check('stackTrace reports frames innermost first', 'fn inner() { return stackTrace(); } fn outer() { let t = inner(); return t; } let t = outer(); print(len(t), t[0], t[1], t[2]);', '3 at inner (line 1) at outer (line 1) at <main> (line 1)\n');
check('stackTrace at top level', 'print(len(stackTrace()), stackTrace()[0]);', '1 at <main> (line 1)\n');
check('stackTrace inside a method', 'class A { m() { return stackTrace(); } } let t = A().m(); print(t[0]);', 'at A.m (line 1)\n');
check('stackTrace with tail calls', 'fn inner() { return stackTrace(); } fn outer() { return inner(); } print(len(outer()));', '2\n');
check('stackTrace returns a fresh list', 'let a = stackTrace(); push(a, "x"); print(len(stackTrace()));', '1\n');
check('stackTrace after a throw still works', 'fn boom() { throw "x"; } try { boom(); } catch (e) { print(len(stackTrace()), stackTrace()[0]); }', '1 at <main> (line 1)\n');

// ------------------------------------------- lenient builtin arity (2.54)

check('builtins ignore extra arguments', 'print(str(1, 2), len([1], 2));', '1 1\n');
check('map with a builtin function', 'print(map([1, 2, 3], str));', '["1", "2", "3"]\n');
check('map with upper', 'print(map(["a", "b"], upper));', '["A", "B"]\n');
check('map with num', 'print(map(["1", "2"], num));', '[1, 2]\n');
checkError('missing builtin arguments still fail', 'str();', "'str' expects 1 argument(s) but got 0");
checkError('len without arguments still fails', 'len();', "'len' expects 1 argument(s) but got 0");
check('assert with its message still works', 'assert(1 == 1, "ok"); print("done");', 'done\n');

// ------------------------------------------- sortBy with list keys (2.56)

check('sortBy compares list keys element by element', 'print(sortBy([[2, "b"], [1, "z"], [1, "a"]], fn(x) { return x; }));', '[[1, "a"], [1, "z"], [2, "b"]]\n');
check('sortBy multi-key sort', 'let people = [{last: "B", first: "x"}, {last: "A", first: "y"}, {last: "A", first: "b"}]; print(map(sortBy(people, fn(p) { return [p.last, p.first]; }), fn(p) { return p.last + p.first; }));', '["Ab", "Ay", "Bx"]\n');
check('sortBy shorter list key comes first', 'print(sortBy([[1], [1, 2], [0, 9]], fn(x) { return x; }));', '[[0, 9], [1], [1, 2]]\n');
check('sortBy nested list keys', 'print(sortBy([[[2]], [[1, 5]]], fn(x) { return x; }));', '[[[1, 5]], [[2]]]\n');
check('sortBy still sorts numbers and strings', 'print(sortBy([3, 1, 2], fn(x) { return x; }), sortBy(["b", "a"], fn(x) { return x; }));', '[1, 2, 3] ["a", "b"]\n');
checkError('sortBy rejects mixed list key types', 'print(sortBy([[1], ["a"]], fn(x) { return x; }));', 'sortBy keys must be numbers, strings or lists of those');

// ------------------------------------------- takeWhile / dropWhile (2.58)

check('takeWhile stops at the first false', 'print(takeWhile([1, 2, 3, 4, 1], fn(x) { return x < 3; }));', '[1, 2]\n');
check('dropWhile skips the prefix', 'print(dropWhile([1, 2, 3, 4, 1], fn(x) { return x < 3; }));', '[3, 4, 1]\n');
check('takeWhile with an always-false predicate', 'print(takeWhile([1, 2], fn(x) { return x > 5; }));', '[]\n');
check('dropWhile with an always-false predicate', 'print(dropWhile([1, 2], fn(x) { return x > 5; }));', '[1, 2]\n');
check('takeWhile passes the index', 'print(takeWhile([5, 5, 5], fn(x, i) { return i < 2; }));', '[5, 5]\n');
check('takeWhile and dropWhile work on strings', 'print(takeWhile("aaabbc", fn(c) { return c == "a"; }), dropWhile("aaabbc", fn(c) { return c == "a"; }));', 'aaa bbc\n');
check('takeWhile on an empty list', 'print(takeWhile([], fn(x) { return true; }));', '[]\n');
checkError('takeWhile needs a list or string', 'takeWhile(5, fn(x) { return true; });', 'takeWhile expects a list or string, got number');
checkError('dropWhile needs a function', 'dropWhile([1], 5);', 'dropWhile expects a function');

// ------------------------------------------- unique with a key function (2.59)

check('unique without a key still dedupes', 'print(unique([1, 2, 1, 3]), unique([[1], [1], [2]]));', '[1, 2, 3] [[1], [2]]\n');
check('unique with a key function', 'print(unique([{id: 1}, {id: 2}, {id: 1}], fn(u) { return u.id; }));', '[{"id": 1}, {"id": 2}]\n');
check('unique keeps the first element of each key', 'print(map(unique([{id: 1, n: "a"}, {id: 1, n: "b"}], fn(u) { return u.id; }), fn(u) { return u.n; }));', '["a"]\n');
check('unique key function gets the index', 'print(unique([5, 5, 5], fn(x, i) { return i % 2; }));', '[5, 5]\n');
check('unique compares list keys deeply', 'print(unique([[1], [1], [2]], fn(x) { return x; }));', '[[1], [2]]\n');
checkError('unique key must be a function', 'unique([1], 5);', 'unique key must be a function');
check('unique with a key on an empty list', 'print(unique([], fn(x) { return x; }));', '[]\n');

// ------------------------------------------- repeat/indexOf on lists (2.63)

check('repeat on a list', 'print(repeat([1, 2], 3));', '[1, 2, 1, 2, 1, 2]\n');
check('repeat edge cases', 'print(repeat([], 5), repeat([1], 0), repeat("ab", 3));', '[] [] ababab\n');
checkError('repeat rejects a negative count', 'repeat([1], -1);', 'repeat count must be a non-negative integer');
checkError('repeat still needs a string or list', 'repeat(5, 2);', 'repeat expects a string, got number');
check('indexOf on a list', 'print(indexOf([1, 2, 3], 2), indexOf([1, 2, 3], 9), indexOf("abc", "b"));', '1 -1 1\n');
check('indexOf compares list elements deeply', 'print(indexOf([[1], [2]], [2]));', '1\n');
check('indexOf list start index', 'print(indexOf([1, 2, 1], 1, 1), indexOf([1, 2], 2, 5));', '2 -1\n');
check('lastIndexOf on a list', 'print(lastIndexOf([1, 2, 1], 1), lastIndexOf("abcb", "b"));', '2 3\n');

// ------------------------------------------- groupBy deep container keys (2.64)

check('groupBy groups list keys deeply', 'let g = groupBy([[1, 2], [1, 3], [2, 4]], fn(x) { return [x[0]]; }); print(len(keys(g)), keys(g));', '2 [[1], [2]]\n');
check('groupBy keeps the first key instance', 'print(groupBy([[1, 2], [1, 3], [2, 4]], fn(x) { return [x[0]]; }));', '{[1]: [[1, 2], [1, 3]], [2]: [[2, 4]]}\n');
check('groupBy primitive keys unchanged', 'print(groupBy([[1, 2], [1, 3], [2, 4]], fn(x) { return x[0]; }));', '{1: [[1, 2], [1, 3]], 2: [[2, 4]]}\n');
check('groupBy instance keys compare by reference', 'class A { } let a = A(); let b = A(); print(len(keys(groupBy([1, 2, 3], fn(i) { return i < 3 ? a : b; }))));', '2\n');
check('groupBy map keys compare deeply', 'print(len(keys(groupBy([1, 2, 3], fn(i) { return {"k": i % 2}; }))));', '2\n');
checkError('groupBy still needs a function', 'groupBy([1], 5);', 'groupBy expects a function');

// ------------------------------------------- comma lists in for headers (2.66)

check('for update comma list', 'let j = 0; for (let i = 0; i < 3; i += 1, j += 1) { } print(j);', '3\n');
check('for update comma list runs left to right', 'let s = ""; for (let i = 0; i < 3; i += 1, s += "x") { } print(s);', 'xxx\n');
check('for update comma list can call functions', 'let out = []; for (let i = 0; i < 3; i += 1, push(out, i)) { } print(out);', '[1, 2, 3]\n');
check('for init comma list', 'let i = 0; let j = 0; for (i = 0, j = 3; i < j; i += 1, j -= 1) print(i, j);', '0 3\n1 2\n');
check('for declaration list still works', 'for (let i = 0, j = 2; i < 2; i += 1) print(i, j);', '0 2\n1 2\n');
checkError('comma is not a general operator', 'print((1, 2));', "expected ')' but found ','");

// ------------------------------------------- unsigned right shift (2.68)

check('unsigned shift keeps values non-negative', 'print(0xFFFFFFFF >>> 1, -1 >>> 1, -1 >> 1);', '2147483647 2147483647 -1\n');
check('unsigned shift of small numbers', 'print(8 >>> 1, 8 >> 1, 16 >>> 2 >>> 1);', '4 4 2\n');
check('unsigned shift precedence', 'print(1 + 7 >>> 1, -8 >>> 2);', '4 1073741822\n');
check('unsigned shift assignment', 'let x = -1; x >>>= 1; print(x);', '2147483647\n');
check('unsigned shift assignment on properties and fields', 'let m = {"a": -1}; m.a >>>= 1; let xs = [-1]; xs[0] >>>= 1; print(m.a, xs[0]);', '2147483647 2147483647\n');
check('unsigned shift is folded as a constant', 'print(0xFFFFFFFF >>> 0);', '4294967295\n');
checkError('unsigned shift needs integers', 'print("a" >>> 1);', 'bitwise operators require integers');
checkError('unsigned shift needs integer values', 'print(1.5 >>> 1);', 'bitwise operators require integers');
check('unsigned shift works in a function', 'fn hi(x) { return x >>> 16; } print(hi(0x12345678));', '4660\n');

// ------------------------------------------- shebang line (2.71)

check('shebang line is ignored', '#!/usr/bin/env loom\nprint("hi");', 'hi\n');
check('shebang keeps line numbers', '#!/usr/bin/env loom\nprint(stackTrace()[0]);', 'at <main> (line 2)\n');
check('shebang-only file is empty', '#!/usr/bin/env loom', '');
checkError('shebang is only special on the first line', 'print("a");\n#!/usr/bin/env loom', "unexpected character '#'");
check('shebang with code after it', '#!/usr/bin/env loom\nlet x = 1 + 1;\nprint(x);', '2\n');

// ------------------------------------------- defer blocks (2.87)

check('defer block runs multiple statements', 'fn f() { defer { print("a"); print("b"); } print("body"); } f();', 'body\na\nb\n');
check('defer block runs on return', 'fn f() { defer { print("d"); } return 1; } print(f());', 'd\n1\n');
check('defer block runs on throw', 'fn g() { defer { print("on exit"); } error("boom"); } try { g(); } catch (e) { print("caught " + str(e)); }', 'on exit\ncaught boom\n');
check('defer blocks run LIFO', 'fn h() { defer { print("first registered"); } defer { print("second registered"); } } h();', 'second registered\nfirst registered\n');
check('defer block sees exit-time values', 'fn h() { let x = 1; defer { print("x = " + str(x)); } x = 42; } h();', 'x = 42\n');
check('defer expression still works', 'fn f() { defer print("cleanup"); print("body"); } f();', 'body\ncleanup\n');

// ------------------------------------------- parseInt (2.90)

check('parseInt parses with a radix', 'print(parseInt("ff", 16), parseInt("1010", 2), parseInt(" z ", 36), parseInt("+10", 8), parseInt("-1f", 16));', '255 10 35 8 -31\n');
check('parseInt defaults to base 10', 'print(parseInt("42"), parseInt(" -7 "), parseInt("0"));', '42 -7 0\n');
checkError('parseInt rejects digits outside the radix', 'parseInt("zz", 16);', "cannot parse 'zz' as a base 16 integer");
checkError('parseInt needs a string', 'parseInt(10);', 'parseInt expects a string');
checkError('parseInt radix must be 2..36', 'parseInt("10", 1);', 'parseInt radix must be an integer between 2 and 36');
checkError('parseInt rejects an empty string', 'parseInt("", 2);', "cannot parse '' as a base 2 integer");
check('map(xs, num) still works', 'print(map(["1", "2", "3"], num));', '[1, 2, 3]\n');

// ------------------------------------------- windows / unzip (2.99)
check('windows yields consecutive sublists', 'print(windows([1, 2, 3, 4], 2));', '[[1, 2], [2, 3], [3, 4]]\n');
check('windows of size 1 and of size larger than the list', 'print(windows([1, 2, 3], 1), windows([1, 2, 3], 5), windows([], 2));', '[[1], [2], [3]] [] []\n');
checkError('windows needs a positive window size', 'windows([1, 2], 0);', 'windows expects a positive integer window size');
checkError('windows needs a list', 'windows("abc", 2);', 'windows expects a list');
check('unzip transposes rows', 'print(unzip([[1, "a"], [2, "b"]]));', '[[1, 2], ["a", "b"]]\n');
check('unzip of zip round-trips', 'let a = [1, 2, 3]; let b = ["x", "y", "z"]; print(unzip(zip(a, b)) == [a, b]);', 'true\n');
check('unzip uses the shortest row', 'print(unzip([[1, 2], [3]]), unzip([]));', '[[1, 3]] []\n');
checkError('unzip needs a list of lists', 'unzip([1, 2]);', 'unzip expects a list');

// ------------------------------------------- format sign flag and d type (2.101)
check('format + flag adds a sign', 'print(format("{:+d}", 5), format("{:+d}", -5));', '+5 -5\n');
check('format space flag pads positive numbers', 'print("[" + format("{: d}", 7) + "]");', '[ 7]\n');
check('format sign with zero padding', 'print(format("{:+06d}", 42), format("{:+5d}", 42));', '+00042   +42\n');
check('format sign with precision', 'print(format("{:+.2f}", 3.14159), format("{:+.2f}", -1.5));', '+3.14 -1.50\n');
check('format zero padding goes after the sign', 'print(format("{:06}", -42), format("{:06.2f}", -3.5));', '-00042 -03.50\n');
check('format d type requires an integer', 'print(format("{:d}", 42), format("{:d}", -7));', '42 -7\n');
checkError('format d type rejects fractions', 'format("{:d}", 1.5);', "format: type 'd' requires an integer");
checkError('format sign flag needs a number', 'format("{:+6}", "x");', 'format: sign flag requires a number');
checkError('format rejects a lone sign spec', 'format("{:+}", 1);', "format: bad format spec '+'");

// ------------------------------------------- eval (2.105)
check('eval evaluates an expression', 'print(eval("1 + 2"));', '3\n');
check('eval sees globals', 'let x = 10; print(eval("x * 2"));', '20\n');
check('eval can define globals', 'eval("let y = 5;"); print(y);', '5\n');
check('eval returns the last expression value', 'print(eval("fn f(a) { return a + 1; } f(41)"));', '42\n');
check('eval of an empty string is nil', 'print(eval(""));', 'nil\n');
check('eval errors are catchable', "try { eval(\"fn g() { error('boom'); } g()\"); } catch (e) { print(\"caught: \" + str(e)); }", 'caught: boom\n');
check('eval syntax errors are catchable', 'try { eval("1 +"); } catch (e) { print(starts(str(e), "eval: ")); }', 'true\n');
check('eval nests', "print(eval(\"eval('2 + 2')\"));", '4\n');
checkError('eval expects a string', 'eval(5);', 'eval expects a string');

check('parseInt accepts a matching base prefix', 'print(parseInt("0x10", 16), parseInt("0b101", 2), parseInt("0o17", 8), parseInt("-0xff", 16));', '16 5 15 -255\n');
checkError('parseInt rejects a prefix that does not match the radix', 'parseInt("0x10");', "cannot parse '0x10' as a base 10 integer");
checkError('parseInt rejects a dangling prefix', 'parseInt("0x", 16);', "cannot parse '0x' as a base 16 integer");

// ------------------------------------------- env (2.109)
check('env reads host variables', 'print(env("LOOM_TEST"), env("LOOM_TEST", "fallback"), env("LOOM_NOPE", "fallback"), env("LOOM_NOPE"));', 'yes yes fallback nil\n', { getEnv: (name) => (name === 'LOOM_TEST' ? 'yes' : undefined) });
checkError('env needs a host', 'env("LOOM_TEST");', 'environment variables are not available in this host');
checkError('env needs a string', 'env(1);', 'env expects a string');

// ------------------------------------------- string escapes (2.111)
check('hex and unicode escapes', 'print("\\x41\\x42", "\\u0043", "\\u{41}", "\\u{1F600}");', 'AB C A \u{1F600}\n');
check('C escapes b/f/v', 'print("\\b\\f\\v" == "\\u0008\\u000c\\u000b");', 'true\n');
check('escapes work in triple-quoted strings', 'print("""\\x41\\u{42}""");', 'AB\n');
checkError('invalid hex escape', 'print("\\x4");', "invalid x escape");
checkError('unicode escape out of range', 'print("\\u{110000}");', 'unicode escape out of range');
checkError('invalid unicode escape', 'print("\\u{}");', 'invalid unicode escape');
checkError('short unicode escape', 'print("\\u12");', "invalid u escape");

// -------------------------------------------------------------- summary

console.log(`\nLoom test suite: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('');
  for (const f of failures) console.log('  FAIL ' + f);
  process.exitCode = 1;
} else {
  console.log('All tests passed.');
}
