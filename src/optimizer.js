// Peephole optimizer for Loom bytecode chunks.
//
// Runs after compilation (and recursively over function chunks) and applies:
//   * constant folding for primitive operands, never folding an expression
//     that would throw at runtime (e.g. division by zero, type errors);
//   * deletion of "push constant-like value; pop" pairs;
//   * increment fusion: GET x; CONST k; ADD/SUB; SET x; POP -> x +=/-= k
//     (ADD/SUB_LOCAL_IMM / ADD/SUB_GLOBAL_IMM);
//   * jump threading (jump -> jump) and removal of jumps to the next
//     instruction.
//
// Jump targets are absolute instruction indices, so every removal rebuilds an
// old-index -> new-index mapping and rewrites jump operands. The fold/delete
// pass repeats to a fixpoint so that nested constant expressions fold fully.

import { OP } from './opcodes.js';
import { show } from './values.js';

const FOLDABLE_BINARY = new Set([
  OP.ADD, OP.SUB, OP.MUL, OP.DIV, OP.MOD, OP.POW,
  OP.BIT_AND, OP.BIT_OR, OP.BIT_XOR, OP.SHL, OP.SHR, OP.USHR,
  OP.EQ, OP.NEQ, OP.LT, OP.LE, OP.GT, OP.GE,
]);

const FOLDABLE_UNARY = new Set([OP.NEG, OP.NOT, OP.BIT_NOT]);

function makeConst(chunk, value, line) {
  return { op: OP.CONST, a: chunk.constant(value), b: 0, line };
}

function constValueOf(chunk, ins) {
  switch (ins.op) {
    case OP.CONST: return { ok: true, value: chunk.constants[ins.a] };
    case OP.TRUE: return { ok: true, value: true };
    case OP.FALSE: return { ok: true, value: false };
    case OP.NIL: return { ok: true, value: null };
    default: return { ok: false, value: null };
  }
}

function isPrimitive(value) {
  return value === null || typeof value === 'number' ||
    typeof value === 'string' || typeof value === 'boolean';
}

function foldBinary(chunk, a, b, op, line) {
  let value;
  let ok = false;

  switch (op) {
    case OP.ADD:
      if (typeof a === 'number' && typeof b === 'number') {
        value = a + b;
        ok = true;
      } else if (typeof a === 'string' || typeof b === 'string') {
        value = show(a) + show(b);
        ok = true;
      }
      break;
    case OP.SUB:
      if (typeof a === 'number' && typeof b === 'number') {
        value = a - b;
        ok = true;
      }
      break;
    case OP.MUL:
      if (typeof a === 'number' && typeof b === 'number') {
        value = a * b;
        ok = true;
      }
      break;
    case OP.DIV:
      if (typeof a === 'number' && typeof b === 'number' && b !== 0) {
        value = a / b;
        ok = true;
      }
      break;
    case OP.MOD:
      if (typeof a === 'number' && typeof b === 'number' && b !== 0) {
        value = a % b;
        ok = true;
      }
      break;
    case OP.POW:
      if (typeof a === 'number' && typeof b === 'number') {
        value = Math.pow(a, b);
        ok = true;
      }
      break;
    case OP.BIT_AND:
    case OP.BIT_OR:
    case OP.BIT_XOR:
    case OP.SHL:
    case OP.SHR:
    case OP.USHR:
      if (typeof a === 'number' && typeof b === 'number' &&
          Number.isInteger(a) && Number.isInteger(b)) {
        if (op === OP.BIT_AND) value = a & b;
        else if (op === OP.BIT_OR) value = a | b;
        else if (op === OP.BIT_XOR) value = a ^ b;
        else if (op === OP.SHL) value = a << b;
        else if (op === OP.SHR) value = a >> b;
        else value = a >>> b;
        ok = true;
      }
      break;
    case OP.EQ:
    case OP.NEQ:
      if (isPrimitive(a) && isPrimitive(b)) {
        const equal = a === b;
        value = op === OP.EQ ? equal : !equal;
        ok = true;
      }
      break;
    case OP.LT:
    case OP.LE:
    case OP.GT:
    case OP.GE:
      if (
        (typeof a === 'number' && typeof b === 'number') ||
        (typeof a === 'string' && typeof b === 'string')
      ) {
        if (op === OP.LT) value = a < b;
        else if (op === OP.LE) value = a <= b;
        else if (op === OP.GT) value = a > b;
        else value = a >= b;
        ok = true;
      }
      break;
  }

  return ok ? makeConst(chunk, value, line) : null;
}

function foldUnary(chunk, value, op, line) {
  let result;
  let ok = false;
  if (op === OP.NEG && typeof value === 'number') {
    result = -value;
    ok = true;
  } else if (op === OP.NOT) {
    result = value === false || value === null;
    ok = true;
  } else if (op === OP.BIT_NOT && typeof value === 'number' && Number.isInteger(value)) {
    result = ~value;
    ok = true;
  }
  return ok ? makeConst(chunk, result, line) : null;
}

function isJumpOp(ins) {
  return ins.op === OP.JUMP || ins.op === OP.JUMP_IF_FALSE || ins.op === OP.JUMP_IF_TRUE;
}

// Matches `GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP` and returns the
// fused instruction, or null. `k` must be a number.
function fuseIncrement(chunk, code, i) {
  if (i + 4 >= code.length) return null;
  const load = code[i];
  const constant = code[i + 1];
  const arithmetic = code[i + 2];
  const store = code[i + 3];
  const pop = code[i + 4];

  if (load.op !== OP.GET_LOCAL && load.op !== OP.GET_GLOBAL) return null;
  if (arithmetic.op !== OP.ADD && arithmetic.op !== OP.SUB) return null;
  if (load.op === OP.GET_LOCAL && store.op !== OP.SET_LOCAL) return null;
  if (load.op === OP.GET_GLOBAL && store.op !== OP.SET_GLOBAL) return null;
  if (store.a !== load.a) return null;
  if (pop.op !== OP.POP) return null;

  const k = constValueOf(chunk, constant);
  if (!k.ok || typeof k.value !== 'number') return null;

  const isAdd = arithmetic.op === OP.ADD;
  const isLocal = load.op === OP.GET_LOCAL;
  const op = isLocal
    ? (isAdd ? OP.ADD_LOCAL_IMM : OP.SUB_LOCAL_IMM)
    : (isAdd ? OP.ADD_GLOBAL_IMM : OP.SUB_GLOBAL_IMM);
  return { op, a: load.a, b: k.value, line: load.line };
}

// Instructions whose `a` operand is an absolute instruction index. TRY and
// TRY_FINALLY also carry a catch target there and must be remapped whenever
// the code shrinks, otherwise a catch handler would jump into the middle of
// the shifted code.
function hasTarget(ins) {
  return isJumpOp(ins) || ins.op === OP.TRY || ins.op === OP.TRY_FINALLY;
}

export function optimizeChunk(chunk) {
  // Optimize nested function chunks first.
  for (const constant of chunk.constants) {
    if (constant && typeof constant === 'object' && Array.isArray(constant.code)) {
      optimizeChunk(constant);
    }
  }

  // ------------------------------------------------- fold / delete fixpoint

  for (let pass = 0; pass < 16; pass++) {
    const old = chunk.code;
    const map = new Array(old.length).fill(0);
    const next = [];
    let changed = false;
    let i = 0;

    // Instruction indices that are jump/handler targets. A fusion must not
    // swallow a target in the middle of its pattern (jumping into the middle
    // of x = x + 1 would otherwise change behaviour).
    const targets = new Set();
    for (const ins of old) {
      if (hasTarget(ins)) targets.add(ins.a);
    }

    while (i < old.length) {
      const ins = old[i];
      const va = constValueOf(chunk, ins);

      // GET_LOCAL/GLOBAL x; CONST k; ADD/SUB; SET x; POP  ->  x +=/-= k
      if (
        (ins.op === OP.GET_LOCAL || ins.op === OP.GET_GLOBAL) &&
        i + 4 < old.length &&
        !targets.has(i + 1) && !targets.has(i + 2) && !targets.has(i + 3) && !targets.has(i + 4)
      ) {
        const fused = fuseIncrement(chunk, old, i);
        if (fused !== null) {
          for (let k = i; k <= i + 4; k++) map[k] = next.length;
          next.push(fused);
          i += 5;
          changed = true;
          continue;
        }
      }

      // CONST k (number/string); INDEX_GET  ->  INDEX_CONST (k stays in the
      // constant pool, the separate push is dropped).
      if (
        ins.op === OP.CONST &&
        (typeof va.value === 'number' || typeof va.value === 'string') &&
        i + 1 < old.length &&
        !targets.has(i + 1) &&
        old[i + 1].op === OP.INDEX_GET
      ) {
        map[i] = next.length;
        map[i + 1] = next.length;
        next.push({ op: OP.INDEX_CONST, a: ins.a, line: ins.line });
        i += 2;
        changed = true;
        continue;
      }

      // `push constant-like; pop` has no observable effect. Do not delete when
      // a jump lands on the POP: that would skip the pop of a value the jump
      // path pushed.
      if (va.ok && i + 1 < old.length && old[i + 1].op === OP.POP && !targets.has(i + 1)) {
        map[i] = next.length;
        map[i + 1] = next.length;
        i += 2;
        changed = true;
        continue;
      }

      // CONST-like; CONST-like; binary-op. Never fold across a jump target in
      // the middle of the pattern (a jump may land on the second operand, as
      // in `(x ?? 5) == 0`).
      if (va.ok && i + 2 < old.length && !targets.has(i + 1) && !targets.has(i + 2)) {
        const vb = constValueOf(chunk, old[i + 1]);
        if (vb.ok && FOLDABLE_BINARY.has(old[i + 2].op)) {
          const folded = foldBinary(chunk, va.value, vb.value, old[i + 2].op, ins.line);
          if (folded !== null) {
            map[i] = next.length;
            map[i + 1] = next.length;
            map[i + 2] = next.length;
            next.push(folded);
            i += 3;
            changed = true;
            continue;
          }
        }
      }

      // CONST-like; unary-op
      if (va.ok && i + 1 < old.length && !targets.has(i + 1) && FOLDABLE_UNARY.has(old[i + 1].op)) {
        const folded = foldUnary(chunk, va.value, old[i + 1].op, ins.line);
        if (folded !== null) {
          map[i] = next.length;
          map[i + 1] = next.length;
          next.push(folded);
          i += 2;
          changed = true;
          continue;
        }
      }

      map[i] = next.length;
      next.push(ins);
      i += 1;
    }

    for (const ins of next) {
      if (hasTarget(ins) && map[ins.a] !== undefined) ins.a = map[ins.a];
    }
    chunk.code = next;
    if (!changed) break;
  }

  // ------------------------------------------ jump threading and cleanup

  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    const code = chunk.code;

    for (const ins of code) {
      if (!hasTarget(ins)) continue;
      let target = ins.a;
      let guard = 0;
      while (code[target] && code[target].op === OP.JUMP && guard++ < 64) {
        target = code[target].a;
      }
      if (target !== ins.a) {
        ins.a = target;
        changed = true;
      }
    }

    const mapping = new Array(code.length).fill(0);
    const rebuilt = [];
    for (let k = 0; k < code.length; k++) {
      const ins = code[k];
      mapping[k] = rebuilt.length;
      if (ins.op === OP.JUMP && ins.a === k + 1) continue;
      rebuilt.push(ins);
    }
    if (rebuilt.length !== code.length) {
      for (const ins of rebuilt) {
        if (hasTarget(ins) && mapping[ins.a] !== undefined) ins.a = mapping[ins.a];
      }
      chunk.code = rebuilt;
      changed = true;
    }

    if (!changed) break;
  }

  return chunk;
}
