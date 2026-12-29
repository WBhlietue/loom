// CLI tests: spawn `node bin/loom.mjs ...` and check stdout/stderr/exit codes.
// Run with `node tests/cli.mjs`.

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bin = path.join(root, 'bin', 'loom.mjs');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

let passed = 0;
let failed = 0;
const failures = [];

function run(args, options = {}) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: options.cwd || root,
    input: options.input,
    encoding: 'utf8',
    timeout: 60000,
  });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function check(name, predicate, detail) {
  if (predicate) {
    passed += 1;
  } else {
    failed += 1;
    failures.push(`${name}: ${detail}`);
  }
}

// ---------------------------------------------------------------- basic commands

{
  const r = run(['version']);
  check('version command', r.status === 0 && r.stdout.trim() === `loom ${pkg.version}`, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['help']);
  check('help command', r.status === 0 && r.stdout.includes('Usage:') && r.stdout.includes('loom repl'), `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run([]);
  check('no arguments prints usage', r.status === 0 && r.stdout.includes('Usage:'), `status=${r.status}`);
}

{
  const r = run(['run']);
  check('run without a file', r.status === 1 && r.stderr.includes('missing file'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['definitely-missing.loom']);
  check('missing file', r.status === 1 && r.stderr.includes('no such file'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

// ---------------------------------------------------------------- run

{
  const expected = readFileSync(path.join(root, 'tests', 'expected', 'fib.out'), 'utf8').replace(/\r\n/g, '\n');
  const r = run(['run', 'examples/fib.loom']);
  check('run example output matches golden', r.status === 0 && r.stdout.replace(/\r\n/g, '\n') === expected, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['run', 'examples/stats-lib.loom']);
  check('run on a module file runs it and ignores its exports', r.status === 0 && r.stdout === '', `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['check', 'examples/stats-lib.loom']);
  check('check accepts a module file', r.status === 0 && r.stdout.includes('ok   examples/stats-lib.loom'), `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const expected = readFileSync(path.join(root, 'tests', 'expected', 'fib.out'), 'utf8').replace(/\r\n/g, '\n');
  const r = run(['examples/fib.loom']);
  check('file argument without run', r.status === 0 && r.stdout.replace(/\r\n/g, '\n') === expected, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-error.loom']);
  const ok = r.status === 1 &&
    r.stdout === 'before error\n' &&
    r.stderr.includes('Runtime error: list index 3 out of range') &&
    r.stderr.includes('at boom (line 2)');
  check('runtime error formatting and exit code', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-syntax.loom']);
  const ok = r.status === 1 && r.stderr.includes('Syntax error at line 1');
  check('syntax error formatting and exit code', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-error-fn.loom']);
  const ok = r.status === 1 &&
    r.stderr.includes("Runtime error: undefined variable 'missing'") &&
    r.stderr.includes('at boom (line 2)') &&
    r.stderr.includes('2 |   return missing;');
  check('runtime errors show the offending source line', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval', 'let z = ;']);
  const ok = r.status === 1 &&
    r.stderr.includes('Syntax error at line 1') &&
    r.stderr.includes('1 | let z = ;') &&
    r.stderr.includes('^');
  check('syntax errors show the source line and a caret', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

// ---------------------------------------------------------------- disasm

{
  const r = run(['disasm', 'examples/fib.loom']);
  const ok = r.status === 0 && r.stdout.includes('==') && r.stdout.includes('CALL') && r.stdout.includes('RETURN');
  check('disasm prints bytecode', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout.slice(0, 200))}`);
}

{
  const r = run(['disasm', 'tests/fixtures/index-const.loom']);
  const ok = r.status === 0 && r.stdout.includes('INDEX_CONST') && !r.stdout.includes('INDEX_GET');
  check('disasm shows fused constant indices', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout.slice(0, 300))}`);
}

// ---------------------------------------------------------------- eval

{
  const r = run(['eval', 'print(1 + 2)']);
  check('eval runs code from the command line', r.status === 0 && r.stdout === '3\n', `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval', 'let x = 2; print(x * 3)']);
  check('eval runs multiple statements', r.status === 0 && r.stdout === '6\n', `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['-e', 'print("short")']);
  check('-e is an alias for eval', r.status === 0 && r.stdout === 'short\n', `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['eval', 'error("boom")']);
  check('eval reports runtime errors', r.status === 1 && r.stderr.includes('Runtime error: boom'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval', '1 +']);
  check('eval reports syntax errors', r.status === 1 && r.stderr.includes('Syntax error'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval']);
  check('eval without code', r.status === 1 && r.stderr.includes('loom eval: missing code'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval', 'import { square } from "./tests/fixtures/shapes.loom"; print(square(5))']);
  check('eval resolves relative imports from the current directory', r.status === 0 && r.stdout === '25\n', `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

// ---------------------------------------------------------------- test command

{
  const r = run(['test']);
  const ok = r.status === 0 && r.stdout.includes('ok   tests/loom/basics.loom') && r.stdout.includes('ok   tests/loom/extras.loom') && r.stdout.includes('6 passed, 0 failed');
  check('test command runs tests/loom', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout.slice(0, 200))} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['test', 'tests/fixtures/cli-error.loom']);
  const ok = r.status === 1 && r.stdout.includes('FAIL tests/fixtures/cli-error.loom') &&
    r.stderr.includes('Runtime error') && r.stdout.includes('0 passed, 1 failed');
  check('test command reports runtime failures', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['test', 'tests/fixtures/cli-syntax.loom']);
  const ok = r.status === 1 && r.stdout.includes('FAIL') && r.stderr.includes('Syntax error');
  check('test command reports syntax failures', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['test', 'no-such-directory']);
  const ok = r.status === 1 && r.stderr.includes('no such file');
  check('test command reports missing targets', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

// ---------------------------------------------------------------- repl

{
  const r = run(['repl'], { input: '1 + 2\nprint("hi")\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('3') && r.stdout.includes('hi') && r.stdout.includes('loom>');
  check('repl evaluates expressions and statements', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: 'fn add(a, b) {\nreturn a + b;\n}\nadd(2, 3)\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('5');
  check('repl multi-line function definition', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl', 'tests/fixtures/repl-preload.loom'], { input: 'print(triple(2) + base)\n.exit\n' });
  const ok = r.status === 0 &&
    r.stdout.includes('loaded tests/fixtures/repl-preload.loom') &&
    r.stdout.includes('46');
  check('repl preloads a file given on the command line', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl', 'no-such-file.loom'], { input: '.exit\n' });
  const ok = r.status === 0 && r.stderr.includes("cannot load 'no-such-file.loom'");
  check('repl reports a missing preload file', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: 'let = 1\n1 + 1\n.exit\n' });
  const ok = r.status === 0 && r.stderr.includes('Syntax error') && r.stdout.includes('2');
  check('repl recovers from syntax error', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: 'let zz = 5\n.globals\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('zz');
  check('repl .globals lists bindings', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['repl'], { input: '1 + 1\n' });
  const ok = r.status === 0 && r.stdout.includes('2');
  check('repl exits cleanly on EOF', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['repl'], { input: '.load tests/fixtures/cli-load.loom\ntriple(4)\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('loaded') && r.stdout.includes('12');
  check('repl .load runs a file into the session', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: '.load missing-file.loom\n.exit\n' });
  const ok = r.status === 0 && r.stderr.includes("cannot load 'missing-file.loom'");
  check('repl .load reports missing files', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: '.help\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('.load FILE');
  check('repl .help mentions .load', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['repl'], { input: '.time\n1 + 1\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('timing: on') && r.stdout.includes('2') && /\d+\.\d ms/.test(r.stdout);
  check('repl .time toggles timing output', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['repl'], { input: '.time\n.time\n1 + 1\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('timing: off') && !/\d+\.\d ms/.test(r.stdout);
  check('repl .time can be turned off again', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['repl'], { input: '.help\n.exit\n' });
  const ok = r.status === 0 && r.stdout.includes('.time');
  check('repl .help mentions .time', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

// ------------------------------------------------------------------ exit

{
  const r = run(['run', 'tests/fixtures/cli-exit.loom']);
  const ok = r.status === 3 && r.stdout === 'before\n' && r.stderr === '';
  check('exit sets the process exit code', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['tests/fixtures/cli-exit-default.loom']);
  const ok = r.status === 0 && r.stdout === 'ok\n' && r.stderr === '';
  check('exit() defaults to code 0', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-exit-catch.loom']);
  const ok = r.status === 4 && r.stdout === '' && r.stderr === '';
  check('exit is not catchable', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-exit-finally.loom']);
  const ok = r.status === 5 && r.stdout === '' && r.stderr === '';
  check('exit skips finally blocks', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-exit-bad.loom']);
  const ok = r.status === 1 && r.stderr.includes('exit expects an integer status code');
  check('exit rejects non-integer codes', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['eval', 'print("x"); exit(7);']);
  const ok = r.status === 7 && r.stdout === 'x\n' && r.stderr === '';
  check('exit works in eval', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['test', 'tests/fixtures/cli-exit-zero.loom']);
  const ok = r.status === 0 && r.stdout.includes('ok   tests/fixtures/cli-exit-zero.loom') && r.stdout.includes('1 passed, 0 failed');
  check('loom test treats exit(0) as a pass', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['test', 'tests/fixtures/cli-exit.loom']);
  const ok = r.status === 1 && r.stdout.includes('FAIL tests/fixtures/cli-exit.loom') && r.stderr.includes('exit(3)');
  check('loom test reports a non-zero exit', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

// ------------------------------------------------------------------ input

{
  const r = run(['run', 'tests/fixtures/cli-input.loom'], { input: 'alpha\nbeta' });
  const ok = r.status === 0 && r.stdout === '[alpha] [beta]\nnil\n' && r.stderr === '';
  check('input reads stdin line by line', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-input.loom'], { input: 'alpha\nbeta\n' });
  const ok = r.status === 0 && r.stdout === '[alpha] [beta]\nnil\n';
  check('input ignores one trailing newline', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['run', 'tests/fixtures/cli-input-one.loom']);
  const ok = r.status === 0 && r.stdout === 'v=nil\n';
  check('input returns nil at EOF', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['eval', 'print("v=" + str(input()))'], { input: 'x\n' });
  const ok = r.status === 0 && r.stdout === 'v=x\n';
  check('input works in eval', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

// ------------------------------------------------------------------ host files

{
const tmp = mkdtempSync(path.join(os.tmpdir(), 'loom-cli-files-'));
const r = run(['run', path.join(root, 'tests', 'fixtures', 'cli-files.loom')], { cwd: tmp });
const notes = path.join(tmp, 'notes.txt');
const written = existsSync(notes) ? readFileSync(notes, 'utf8') : null;
const ok = r.status === 0 && r.stdout === 'one\ntwo\nthree\n\ntrue false true\nreset\nagain\n\n' && written === 'reset\nagain\n';
check('writeFile/appendFile/readFile/exists', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)} written=${JSON.stringify(written)}`);
rmSync(tmp, { recursive: true, force: true });
}

{
const r = run(['run', 'tests/fixtures/cli-exists-bad.loom']);
const ok = r.status === 1 && r.stderr.includes('exists expects a string, got number');
check('exists rejects a non-string path', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
const tmp = mkdtempSync(path.join(os.tmpdir(), 'loom-cli-dirs-'));
const r = run(['run', path.join(root, 'tests', 'fixtures', 'cli-dirs.loom')], { cwd: tmp });
const ok = r.status === 0 && r.stdout === '["a.txt", "b.txt", "deeper"]\ntrue\n3\n1\n';
check('makeDir and listDir', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
rmSync(tmp, { recursive: true, force: true });
}

{
const r = run(['run', 'tests/fixtures/cli-dirs-bad.loom']);
const ok = r.status === 1 && r.stderr.includes('listDir expects a string, got number');
check('listDir rejects a non-string path', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
const r = run(['run', 'tests/fixtures/cli-argv.loom', 'a', 'b']);
const ok = r.status === 0 && r.stdout === '["a", "b"]\n["a", "b"]\n2\n';
check('script arguments via argv()', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
const r = run(['tests/fixtures/cli-argv.loom', 'solo']);
const ok = r.status === 0 && r.stdout === '["solo"]\n["solo"]\n1\n';
check('implicit file form passes arguments', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

// ---------------------------------------------------------------- time

{
  const r = run(['test', 'tests/fixtures/cli-asserts.loom']);
  const ok = r.status === 0 && r.stdout.includes('ok   tests/fixtures/cli-asserts.loom (3 asserts)') && r.stdout.includes('1 passed, 0 failed');
  check('test reports the executed assert count', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['test', 'tests/loom']);
  const ok = r.status === 0 && /ok   tests\/loom\/basics\.loom \(\d+ asserts\)/.test(r.stdout) && /\d+ passed, \d+ failed, \d+ asserts/.test(r.stdout);
  check('test summary counts the executed asserts', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout.slice(-120))}`);
}

{
  const r = run(['test', 'tests/fixtures/cli-asserts.loom']);
  const ok = r.status === 0 && r.stdout.includes('1 passed, 0 failed, 3 asserts');
  check('test summary reports the fixture assert count', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['time', 'examples/fib.loom']);
  const ok = r.status === 0 && r.stdout.includes('fib(78) = 8944394323791464') && /loom time: [0-9]+\.[0-9] ms/.test(r.stderr);
  check('time command runs the file and reports ms on stderr', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['time', 'tests/fixtures/cli-argv.loom', 'a', 'b']);
  const ok = r.status === 0 && r.stdout.includes('["a", "b"]') && r.stdout.includes('2') && /loom time: /.test(r.stderr);
  check('time passes script arguments', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
  const r = run(['time']);
  check('time without a file', r.status === 1 && r.stderr.includes('loom time: missing file'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['time', 'no-such-file.loom']);
  check('time reports missing files cleanly', r.status === 1 && r.stderr.includes("no such file 'no-such-file.loom'"), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

// ---------------------------------------------------------------- check

{
  const r = run(['repl'], { input: '1 + 2\n.exit\n' });
  check('repl exits cleanly after .exit', r.status === 0 && !r.stderr.includes('ERR_USE_AFTER_CLOSE'), `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: 'let x = 5\nprint(x)\n.reset\nprint(x)\n.exit\n' });
  const ok = r.stdout.includes('5') && r.stdout.includes('session reset') && r.stderr.includes("undefined variable 'x'");
  check('repl .reset drops globals', ok, `stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
}

{
  const r = run(['repl'], { input: '.help\n.exit\n' });
  check('repl help lists .reset', r.stdout.includes('.reset'), `stdout=${JSON.stringify(r.stdout)}`);
}

{
const r = run(['check', 'examples/fib.loom']);
const ok = r.status === 0 && r.stdout === 'ok   examples/fib.loom\n';
check('check compiles a file', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
const r = run(['check', 'examples/fib.loom', 'examples/astar.loom']);
const ok = r.status === 0 && r.stdout === 'ok   examples/fib.loom\nok   examples/astar.loom\n';
check('check accepts several files', ok, `status=${r.status} stdout=${JSON.stringify(r.stdout)}`);
}

{
const r = run(['check', 'tests/fixtures/cli-syntax.loom']);
const ok = r.status === 1 && r.stderr.includes('Syntax error');
check('check reports syntax errors', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
const r = run(['check']);
const ok = r.status === 1 && r.stderr.includes('loom check: missing file');
check('check without a file', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
const r = run(['check', 'no-such-file.loom']);
const ok = r.status === 1 && r.stderr.includes("no such file 'no-such-file.loom'") && !r.stderr.includes('at ');
check('check reports missing files cleanly', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

{
const r = run(['run', 'no-such-file.loom']);
const ok = r.status === 1 && r.stderr.includes("no such file 'no-such-file.loom'") && !r.stderr.includes('node:fs');
check('run reports missing files cleanly', ok, `status=${r.status} stderr=${JSON.stringify(r.stderr)}`);
}

console.log(`\nLoom CLI: ${passed} passed, ${failed} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
if (failed > 0) process.exitCode = 1;
