// Public API of the Loom language implementation.

import { lex, LoomSyntaxError } from './lexer.js';
import { parse } from './parser.js';
import { compileToChunk, compileModuleToChunk } from './compiler.js';
import { VM, LoomRuntimeError } from './vm.js';
import { LoomExit } from './values.js';

export { VM, LoomSyntaxError, LoomRuntimeError, LoomExit };

export function compileSource(source, options = {}) {
  return compileToChunk(parse(lex(source)), options);
}

export function compileModule(source, options = {}) {
  return compileModuleToChunk(parse(lex(source)), options);
}

// Compiles a file: a program with top-level `export` statements is compiled
// as a module (running it directly just ignores the exports), anything else as
// a script.
export function compileFile(source, options = {}) {
  const program = parse(lex(source));
  const isModule = program.body.some(
    (stmt) => typeof stmt.type === 'string' && stmt.type.startsWith('Export'),
  );
  return isModule
    ? compileModuleToChunk(program, { moduleName: '<module>', ...options })
    : compileToChunk(program, options);
}

// Runs a whole program. Pass options.vm to reuse globals (REPL style).
export function run(source, options = {}) {
  const chunk = compileSource(source, options);
  const vm = options.vm || new VM({ compileSource, ...options });
  const value = vm.interpret(chunk);
  return { value, vm };
}

// Convenience wrapper for tests: never throws, collects stdout.
export function runCapture(source, options = {}) {
  const chunks = [];
  const vm = new VM({
    stdout: (s) => chunks.push(s),
    readFile: options.readFile,
    writeFile: options.writeFile,
    appendFile: options.appendFile,
    fileExists: options.fileExists,
    listDir: options.listDir,
    makeDir: options.makeDir,
    argv: options.argv,
    getEnv: options.getEnv,
    maxFrames: options.maxFrames,
    resolveModule: options.resolveModule,
    compileModule: options.compileModule,
    compileSource: options.compileSource || compileSource,
  });
  try {
    const value = vm.interpret(compileSource(source));
    return { value, output: chunks.join(''), error: null, vm };
  } catch (error) {
    return { value: undefined, output: chunks.join(''), error, vm };
  }
}
