#!/usr/bin/env node
// Loom command line interface: run | repl | disasm | version | help

import { readFileSync, writeFileSync, appendFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VM, LoomRuntimeError } from '../src/vm.js';
import { compileSource, compileModule, compileFile } from '../src/index.js';
import { LoomSyntaxError } from '../src/lexer.js';
import { disassemble } from '../src/disasm.js';
import { show } from '../src/values.js';
import { LoomExit } from '../src/values.js';

const VERSION = '2.109.0';

// Piping output into another program (e.g. `loom run x.loom | head`) closes
// stdout early; exit quietly instead of crashing with EPIPE.
process.stdout.on('error', (error) => {
  if (error && error.code === 'EPIPE') process.exit(0);
  throw error;
});

function usage() {
  return `Loom ${VERSION} - a small language implemented from scratch

Usage:
  loom <file.loom>            run a program
  loom run <file.loom> [args...]  run a program (extra args are available via argv())
  loom eval "code"            run code given on the command line
  loom repl [file.loom]       interactive prompt (a file is loaded first)
  loom test [dir|files...]    run .loom test files (default: tests/loom)
  loom check <files...>       compile files without running them
  loom time <file> [args...]  run a file and report the elapsed time (stderr)
  loom disasm <file.loom>     print bytecode
  loom version                print version
  loom help                   show this message
`;
}

// Adds the offending source line under an error message. `col` (syntax
// errors) also gets a caret. Only called when the line is known to belong to
// `source` (syntax errors, and runtime errors raised in the main chunk).
function withSourceLine(text, source, line, col) {
  if (!source || !Number.isInteger(line) || line < 1) return text;
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  if (line > lines.length) return text;
  const code = lines[line - 1].replace(/\t/g, ' ');
  const gutter = String(line).padStart(4);
  let out = `${text}\n  ${gutter} | ${code}`;
  if (Number.isInteger(col) && col >= 1) {
    out += `\n  ${' '.repeat(gutter.length)} | ${' '.repeat(col - 1)}^`;
  }
  return out;
}

function formatError(error, source = null, file = null) {
  if (error instanceof LoomExit) {
    return `exit(${error.code})`;
  }
  if (error instanceof LoomSyntaxError) {
    return withSourceLine(`Syntax error at line ${error.line}: ${error.message}`, source, error.line, error.col);
  }
  if (error instanceof LoomRuntimeError) {
    const lines = [`Runtime error: ${error.message}`];
    for (const frame of error.trace) {
      lines.push(`  at ${frame.name} (line ${frame.line})`);
    }
    const text = lines.join('\n');
    const top = error.trace[0];
    // Only frames compiled from the same file as `source` can use its lines;
    // frames from imported modules point at their own files.
    if (top && (top.file === file || (top.file === null && top.name === '<main>'))) {
      return withSourceLine(text, source, top.line);
    }
    return text;
  }
  return `Internal error: ${error && error.stack ? error.stack : error}`;
}

function readProgram(file) {
  const path = resolve(process.cwd(), file);
  return readFileSync(path, 'utf8');
}

// Host callbacks for `import`: resolve a specifier relative to the importing
// file (the `.loom` extension may be omitted) and read its source.
function resolveModule(specifier, fromPath) {
  const baseDir = fromPath ? dirname(fromPath) : process.cwd();
  let target = resolve(baseDir, specifier);
  if (!existsSync(target) && existsSync(target + '.loom')) target += '.loom';
  if (!existsSync(target)) return null;
  return { id: target, source: readFileSync(target, 'utf8') };
}

function runFile(file, { disasm = false, argv = [] } = {}) {
  let source;
  try {
    source = readProgram(file);
  } catch {
    console.error(`loom: no such file '${file}'`);
    process.exitCode = 1;
    return;
  }
  runSource(source, resolve(process.cwd(), file), { disasm, argv });
}

// `loom time <file.loom> [args...]`: run the file and report the elapsed
// wall-clock time on stderr (stdout stays clean for piping).
function timeFile(file, { argv = [] } = {}) {
  let source;
  try {
    source = readProgram(file);
  } catch {
    console.error(`loom: no such file '${file}'`);
    process.exitCode = 1;
    return;
  }
  const started = performance.now();
  runSource(source, resolve(process.cwd(), file), { argv });
  console.error(`loom time: ${(performance.now() - started).toFixed(1)} ms`);
}

// `loom check <files...>`: compile without running, report syntax errors.
function checkFiles(files) {
  let failed = 0;
  for (const file of files) {
    let source = null;
    try {
      source = readProgram(file);
      compileFile(source, { basePath: resolve(process.cwd(), file) });
      console.log(`ok   ${file}`);
    } catch (error) {
      if (error instanceof LoomSyntaxError || error instanceof SyntaxError || error instanceof RangeError) {
        console.error(formatError(error, source, resolve(process.cwd(), file)));
      } else {
        console.error(`loom: no such file '${file}'`);
      }
      failed += 1;
    }
  }
  if (failed > 0) process.exitCode = 1;
}

// `input()` reads stdin line by line. Node has no synchronous line reader, so
// the whole of stdin is slurped on the first call and split into lines; EOF
// yields null (Loom nil).
function makeStdinReader() {
  let lines = null;
  let next = 0;
  return () => {
    if (lines === null) {
      let text = '';
      try {
        text = readFileSync(0, 'utf8');
      } catch {
        text = '';
      }
      // Drop one trailing newline so "a\nb\n" is two lines and an empty stdin
      // is zero lines (both then end in nil at EOF).
      if (text.endsWith('\n')) text = text.slice(0, -1);
      if (text.endsWith('\r')) text = text.slice(0, -1);
      lines = text === '' ? [] : text.split(/\r?\n/);
    }
    if (next >= lines.length) return null;
    return lines[next++];
  };
}

// Compiles and runs source text. `basePath` anchors relative imports (for
// `loom eval` it is `<eval>` in the current directory).
function runSource(source, basePath, { disasm = false, argv = [] } = {}) {
  let chunk;
  try {
    chunk = compileFile(source, { basePath });
  } catch (error) {
    console.error(formatError(error, source, basePath));
    process.exitCode = 1;
    return;
  }

  if (disasm) {
    console.log(disassemble(chunk));
    return;
  }

  const vm = new VM({
    stdout: (s) => process.stdout.write(s),
    readFile: (p) => readFileSync(resolve(process.cwd(), p), 'utf8'),
    writeFile: (p, text) => writeFileSync(resolve(process.cwd(), p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(resolve(process.cwd(), p), text, 'utf8'),
    fileExists: (p) => existsSync(resolve(process.cwd(), p)),
    listDir: (p) => readdirSync(resolve(process.cwd(), p)).sort(),
    makeDir: (p) => mkdirSync(resolve(process.cwd(), p), { recursive: true }),
    readLine: makeStdinReader(),
    argv,
    getEnv: (name) => process.env[name],
    resolveModule,
    compileModule,
    compileSource,
  });

  try {
    vm.interpret(chunk);
  } catch (error) {
    if (error instanceof LoomExit) {
      // `exit(code)`: set the process exit code and stop quietly.
      process.exitCode = error.code;
      return;
    }
    console.error(formatError(error, source, basePath));
    process.exitCode = 1;
  }
}

// -------------------------------------------------------------- loom test

function collectLoomFiles(target) {
  const full = resolve(process.cwd(), target);
  let stat;
  try {
    stat = statSync(full);
  } catch {
    return null;
  }
  if (!stat.isDirectory()) return [full];
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir).sort()) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) walk(p);
      else if (entry.endsWith('.loom')) out.push(p);
    }
  };
  walk(full);
  return out;
}

function runTestFile(full) {
  const source = readFileSync(full, 'utf8');
  const vm = new VM({
    stdout: () => {},
    readFile: (p) => readFileSync(resolve(process.cwd(), p), 'utf8'),
    writeFile: (p, text) => writeFileSync(resolve(process.cwd(), p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(resolve(process.cwd(), p), text, 'utf8'),
    fileExists: (p) => existsSync(resolve(process.cwd(), p)),
    listDir: (p) => readdirSync(resolve(process.cwd(), p)).sort(),
    makeDir: (p) => mkdirSync(resolve(process.cwd(), p), { recursive: true }),
    readLine: makeStdinReader(),
    argv: [],
    resolveModule,
    compileModule,
    compileSource,
  });
  const chunk = compileSource(source, { basePath: full });
  vm.interpret(chunk);
  return vm.assertCount;
}

function runTests(args) {
  const targets = args.length > 0 ? args : ['tests/loom'];
  const files = [];
  for (const target of targets) {
    const found = collectLoomFiles(target);
    if (found === null) {
      console.error(`loom test: no such file or directory '${target}'`);
      process.exitCode = 1;
      return;
    }
    files.push(...found);
  }
  if (files.length === 0) {
    console.error('loom test: no .loom files found');
    process.exitCode = 1;
    return;
  }
  let passed = 0;
  let failed = 0;
  let assertsTotal = 0;
  for (const full of files) {
    const rel = relative(process.cwd(), full).replace(/\\/g, '/');
    try {
      const asserts = runTestFile(full);
      passed += 1;
      assertsTotal += asserts;
      console.log(`ok   ${rel} (${asserts} asserts)`);
    } catch (error) {
      if (error instanceof LoomExit && error.code === 0) {
        passed += 1;
        console.log(`ok   ${rel} (exit 0)`);
      } else {
        failed += 1;
        console.log(`FAIL ${rel}`);
        if (error instanceof LoomExit) console.error(`exit(${error.code})`);
        else console.error(formatError(error));
      }
    }
  }
  const assertsNote = assertsTotal > 0 ? `, ${assertsTotal} asserts` : '';
  console.log(`\n${passed} passed, ${failed} failed${assertsNote}`);
  if (failed > 0) process.exitCode = 1;
}

// The VM used by the REPL: same host callbacks as `loom run`, but stdout
// writes straight to the terminal. `.reset` builds a fresh one.
function makeReplVm() {
  return new VM({
    stdout: (s) => process.stdout.write(s),
    readFile: (p) => readFileSync(resolve(process.cwd(), p), 'utf8'),
    writeFile: (p, text) => writeFileSync(resolve(process.cwd(), p), text, 'utf8'),
    appendFile: (p, text) => appendFileSync(resolve(process.cwd(), p), text, 'utf8'),
    fileExists: (p) => existsSync(resolve(process.cwd(), p)),
    listDir: (p) => readdirSync(resolve(process.cwd(), p)).sort(),
    makeDir: (p) => mkdirSync(resolve(process.cwd(), p), { recursive: true }),
    resolveModule,
    compileModule,
    compileSource,
  });
}

async function repl(files = []) {
  console.log(`Loom ${VERSION} REPL. Type .exit to quit, .help for help.`);
  let vm = makeReplVm();

  // `loom repl file.loom` preloads the file before the prompt (like .load).
  for (const file of files) {
    const full = resolve(process.cwd(), file);
    let source;
    try {
      source = readFileSync(full, 'utf8');
    } catch (error) {
      console.error(`cannot load '${file}': ${error && error.code ? error.code : error}`);
      continue;
    }
    try {
      vm.interpret(compileFile(source, { basePath: full }));
      console.log(`loaded ${file}`);
    } catch (error) {
      console.error(formatError(error, source, full));
    }
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'loom> ',
    historySize: 200,
  });

  let buffer = '';
  let timing = false;
  let closed = false;
  rl.prompt();

  rl.on('line', (line) => {
    // A closed interface (`.exit`, `.quit`, EOF) may still deliver buffered
    // lines; ignore them instead of prompting on a dead readline.
    if (closed) return;
    const trimmed = line.trim();

    if (buffer === '' && trimmed.startsWith('.')) {
      if (trimmed === '.exit' || trimmed === '.quit') {
        rl.close();
        return;
      }
      if (trimmed === '.help') {
        console.log('  .exit      quit\n  .globals   list global names\n  .load FILE load and run a file in this session\n  .time      toggle timing of each evaluation\n  .reset     drop all globals (fresh VM)\n  .clear     clear the input buffer');
        rl.prompt();
        return;
      }
      if (trimmed === '.reset') {
        vm = makeReplVm();
        buffer = '';
        console.log('session reset');
        rl.setPrompt('loom> ');
        rl.prompt();
        return;
      }
      if (trimmed === '.time') {
        timing = !timing;
        console.log(`timing: ${timing ? 'on' : 'off'}`);
        rl.prompt();
        return;
      }
      if (trimmed === '.load' || trimmed.startsWith('.load ')) {
        const file = trimmed.slice(5).trim();
        if (file === '') {
          console.log('usage: .load <file.loom>');
          rl.prompt();
          return;
        }
        const full = resolve(process.cwd(), file);
        let source;
        try {
          source = readFileSync(full, 'utf8');
        } catch (error) {
          console.error(`cannot load '${file}': ${error && error.code ? error.code : error}`);
          rl.prompt();
          return;
        }
        try {
          const chunk = compileSource(source, { basePath: full });
          vm.interpret(chunk);
        } catch (error) {
          console.error(formatError(error, source, full));
        }
        rl.prompt();
        return;
      }
      if (trimmed === '.globals') {
        console.log([...vm.globals.keys()].filter((k) => !k.startsWith('$')).join(', '));
        rl.prompt();
        return;
      }
      if (trimmed === '.clear') {
        buffer = '';
        rl.prompt();
        return;
      }
      console.log(`unknown command ${trimmed}`);
      rl.prompt();
      return;
    }

    buffer += (buffer ? '\n' : '') + line;

    if (trimmed === '' && buffer.trim() === '') {
      rl.prompt();
      return;
    }

    let chunk;
    try {
      chunk = compileSource(buffer, {
        repl: true,
        basePath: resolve(process.cwd(), '<repl>'),
      });
    } catch (error) {
      if (error instanceof LoomSyntaxError && error.eof) {
        rl.setPrompt('... ');
        rl.prompt();
        return;
      }
      console.error(formatError(error, buffer, resolve(process.cwd(), '<repl>')));
      buffer = '';
      rl.setPrompt('loom> ');
      rl.prompt();
      return;
    }

    const evaluated = buffer;
    rl.setPrompt('loom> ');
    buffer = '';

    try {
      const started = timing ? performance.now() : 0;
      const value = vm.interpret(chunk);
      if (value !== null && value !== undefined) console.log(show(value));
      if (timing) console.log(`(${(performance.now() - started).toFixed(1)} ms)`);
    } catch (error) {
      if (error instanceof LoomExit) {
        rl.close();
        process.exitCode = error.code;
        return;
      }
      console.error(formatError(error, evaluated, resolve(process.cwd(), '<repl>')));
    }
    rl.prompt();
  });

  rl.on('close', () => {
    closed = true;
    console.log('');
  });

  await new Promise((resolvePromise) => rl.on('close', resolvePromise));
}

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === 'help' || command === '--help' || command === '-h') {
  process.stdout.write(usage());
} else if (command === 'version' || command === '--version' || command === '-v') {
  console.log(`loom ${VERSION}`);
} else if (command === 'repl') {
  await repl(args.slice(1));
} else if (command === 'eval' || command === '-e') {
  if (args.length < 2) {
    console.error('loom eval: missing code');
    process.exitCode = 1;
  } else {
    runSource(args.slice(1).join(' '), resolve(process.cwd(), '<eval>'));
  }
} else if (command === 'test') {
  runTests(args.slice(1));
} else if (command === 'check') {
  if (!args[1]) {
    console.error('loom check: missing file');
    process.exitCode = 1;
  } else {
    checkFiles(args.slice(1));
  }
} else if (command === 'run') {
  if (!args[1]) {
    console.error('loom run: missing file');
    process.exitCode = 1;
  } else {
    runFile(args[1], { argv: args.slice(2) });
  }
} else if (command === 'time') {
  if (!args[1]) {
    console.error('loom time: missing file');
    process.exitCode = 1;
  } else {
    timeFile(args[1], { argv: args.slice(2) });
  }
} else if (command === 'disasm') {
  if (!args[1]) {
    console.error('loom disasm: missing file');
    process.exitCode = 1;
  } else {
    runFile(args[1], { disasm: true });
  }
} else {
  // Treat the first argument as a file name.
  const file = resolve(process.cwd(), command);
  try {
    readFileSync(file);
  } catch {
    console.error(`loom: no such file '${command}'`);
    console.error(usage());
    process.exitCode = 1;
    process.exit();
  }
  runFile(command, { argv: args.slice(1) });
}
