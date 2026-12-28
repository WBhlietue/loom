// Human-readable bytecode disassembler, used by `loom disasm` and by tests.

import { OP, OP_NAMES } from './opcodes.js';
import { Chunk } from './compiler.js';

const WITH_A = new Set([
  OP.CONST, OP.GET_LOCAL, OP.SET_LOCAL, OP.DECLARE_LOCAL, OP.GET_UPVALUE, OP.SET_UPVALUE,
  OP.GET_GLOBAL, OP.DEFINE_GLOBAL, OP.SET_GLOBAL, OP.CLOSURE, OP.CALL, OP.JUMP,
  OP.JUMP_IF_FALSE, OP.JUMP_IF_TRUE, OP.MAKE_LIST, OP.MAKE_MAP, OP.GET_PROP, OP.SET_PROP,
  OP.TRY,
]);
const WITH_B = new Set([OP.DEFINE_GLOBAL, OP.TRY]);

function operandText(ins) {
  const parts = [];
  if (WITH_A.has(ins.op)) parts.push(`a=${ins.a}`);
  if (WITH_B.has(ins.op)) parts.push(`b=${ins.b}`);
  return parts.join(' ');
}

export function disassemble(chunk, indent = '') {
  const lines = [];
  lines.push(`${indent}== ${chunk.name} (arity=${chunk.arity}, locals=${chunk.maxLocals}, upvalues=${chunk.upvalues.length}) ==`);

  for (let i = 0; i < chunk.code.length; i++) {
    const ins = chunk.code[i];
    const name = OP_NAMES[ins.op] || `UNKNOWN(${ins.op})`;
    let extra = '';
    if (ins.op === 14 || ins.op === 0) {
      const c = chunk.constants[ins.a];
      if (c instanceof Chunk) extra = ` <chunk ${c.name}>`;
      else extra = ` ${JSON.stringify(c)}`;
    } else if (ins.op === 11 || ins.op === 12 || ins.op === 13 || ins.op === 24 || ins.op === 25 || ins.op === 76 || ins.op === 77 || ins.op === 78) {
      extra = ` ${JSON.stringify(chunk.constants[ins.a])}`;
    }
    const ops = operandText(ins);
    lines.push(`${indent}${String(i).padStart(4)} ${String(ins.line).padStart(4)}  ${name.padEnd(14)} ${ops}${extra}`);
  }

  for (const constant of chunk.constants) {
    if (constant instanceof Chunk) {
      lines.push('');
      lines.push(disassemble(constant, indent + '  '));
    }
  }

  return lines.join('\n');
}
