// Loom lexer: turns source text into a flat token stream.
// Newlines are just whitespace; statements are terminated with semicolons.

import { TT, KEYWORDS } from './token.js';

export class LoomSyntaxError extends Error {
  constructor(message, line, col, eof = false) {
    super(message);
    this.name = 'LoomSyntaxError';
    this.line = line;
    this.col = col;
    this.eof = eof;
  }
}

// Longest operators first so that "==" wins over "=".
const OPERATORS = [
  '...',
  '||=', '&&=',
  '<<=', '>>=', '>>>=' , '**=',
  '==', '!=', '<=', '>=', '??=', '??', '?.', '||', '&&',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '<<', '>>>', '>>', '**',
  '++', '--',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~',
  '(', ')', '{', '}', '[', ']', ',', ';', ':', '.', '?',
];

export function lex(source) {
  let src = source.replace(/\r\n?/g, '\n');
  // A leading shebang line (`#!/usr/bin/env loom run`) is ignored. It is
  // replaced by an empty line so every following line keeps its number.
  if (src.startsWith('#!')) {
    const newline = src.indexOf('\n');
    src = newline < 0 ? '' : src.slice(newline);
  }
  const tokens = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  let col = 1;

  const fail = (message, l = line, c = col) => {
    throw new LoomSyntaxError(message, l, c);
  };

  // Skip over a quoted string starting at `index` (the quote character).
  // Double-quoted strings may contain `${ ... }` interpolations; nested
  // templates are handled by calling back into scanExpression.
  function skipQuoted(index) {
    const quote = src[index];
    let j = index + 1;
    while (j < n) {
      const ch = src[j];
      if (ch === '\\') { j += 2; continue; }
      if (ch === quote) return j + 1;
      if (ch === '\n') return -1;
      if (quote === '"' && ch === '$' && src[j + 1] === '{') {
        const after = scanExpression(j + 2);
        if (after < 0) return -1;
        j = after;
        continue;
      }
      j++;
    }
    return -1;
  }

  // Scan an expression starting just after `${`; returns the index just past
  // the matching `}` (brace depth 0) or -1 if the input ends first. Strings
  // and comments inside the expression are skipped so braces in them do not
  // confuse the depth counter.
  function scanExpression(index) {
    let j = index;
    let depth = 0;
    while (j < n) {
      const ch = src[j];
      if (ch === '"' || ch === "'") {
        const after = skipQuoted(j);
        if (after < 0) return -1;
        j = after;
        continue;
      }
      if (ch === '/' && src[j + 1] === '/') {
        while (j < n && src[j] !== '\n') j++;
        continue;
      }
      if (ch === '/' && src[j + 1] === '*') {
        j += 2;
        while (j < n && !(src[j] === '*' && src[j + 1] === '/')) j++;
        if (j >= n) return -1;
        j += 2;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        if (depth === 0) return j + 1;
        depth--;
      }
      j++;
    }
    return -1;
  }

  // Reads exactly `count` hex digits starting at src[i]; fails with `label`
  // when one is missing or is not a hex digit.
  function readHexDigits(count, label) {
    let text = '';
    for (let k = 0; k < count; k++) {
      if (i >= n) fail(`unterminated ${label} escape`, line, col);
      text += src[i];
      i++;
      col++;
    }
    if (!/^[0-9a-fA-F]+$/.test(text)) fail(`invalid ${label} escape '\\${label}${text}'`, line, col - count);
    return text;
  }

  // `\u{...}` (1..6 hex digits) or `\uHHHH`.
  function readUnicodeEscape() {
    if (src[i] === '{') {
      const startCol = col;
      i++;
      col++;
      let text = '';
      while (i < n && src[i] !== '}') {
        text += src[i];
        i++;
        col++;
      }
      if (i >= n) fail('unterminated unicode escape', line, startCol);
      i++;
      col++;
      if (!/^[0-9a-fA-F]{1,6}$/.test(text)) fail(`invalid unicode escape '\\u{${text}}'`, line, startCol);
      const code = Number.parseInt(text, 16);
      if (code > 0x10ffff) fail(`unicode escape out of range '\\u{${text}}'`, line, startCol);
      return String.fromCodePoint(code);
    }
    const text = readHexDigits(4, 'u');
    return String.fromCodePoint(Number.parseInt(text, 16));
  }

  // Decodes the escape sequence starting at src[i] (just past the backslash)
  // and advances past it. `\xHH`, `\uHHHH` and `\u{...}` cover characters that
  // cannot be typed directly; `\b`, `\f` and `\v` are the remaining C escapes.
  function decodeEscape() {
    const esc = src[i];
    i++;
    col++;
    switch (esc) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '\r';
      case 'b': return '\b';
      case 'f': return '\f';
      case 'v': return '\v';
      case '\\': return '\\';
      case '"': return '"';
      case "'": return "'";
      case '$': return '$';
      case '0': return '\0';
      case 'x': return String.fromCharCode(Number.parseInt(readHexDigits(2, 'x'), 16));
      case 'u': return readUnicodeEscape();
      default: fail(`unknown escape sequence '\\${esc}'`, line, col - 2);
    }
  }

  while (i < n) {
    const c = src[i];

    if (c === ' ' || c === '\t' || c === '\n') {
      if (c === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
      continue;
    }

    // line comment
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }

    // block comment
    if (c === '/' && src[i + 1] === '*') {
      const startLine = line;
      i += 2;
      col += 2;
      let closed = false;
      while (i < n) {
        if (src[i] === '*' && src[i + 1] === '/') {
          i += 2;
          col += 2;
          closed = true;
          break;
        }
        if (src[i] === '\n') {
          line++;
          col = 1;
        } else {
          col++;
        }
        i++;
      }
      if (!closed) fail('unterminated block comment', startLine, 1);
      continue;
    }

    // numbers: 123, 1.5, .5, 1e9, 2.5e-3, 0xFF, 0b1010, 0o17, 1_000_000
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      const startCol = col;
      let value;
      const base = c === '0' ? src[i + 1] : undefined;
      if (base === 'x' || base === 'X' || base === 'b' || base === 'B' || base === 'o' || base === 'O') {
        const kind = base.toLowerCase();
        const digits = kind === 'x' ? /[0-9a-fA-F]/ : kind === 'b' ? /[01]/ : /[0-7]/;
        const radix = kind === 'x' ? 16 : kind === 'b' ? 2 : 8;
        const name = kind === 'x' ? 'hexadecimal' : kind === 'b' ? 'binary' : 'octal';
        i += 2;
        col += 2;
        let text = '';
        for (;;) {
          const ch = src[i];
          if (ch !== undefined && digits.test(ch)) {
            text += ch;
            i++;
            col++;
            continue;
          }
          if (ch === '_') {
            const prev = text[text.length - 1];
            const next = src[i + 1];
            if (prev === undefined || !digits.test(prev) || next === undefined || !digits.test(next)) {
              fail('invalid numeric separator', line, col);
            }
            i++;
            col++;
            continue;
          }
          break;
        }
        if (text === '') fail(`missing digits in ${name} literal`, line, startCol);
        if (src[i] !== undefined && /[0-9A-Za-z_]/.test(src[i])) {
          fail(`invalid digit '${src[i]}' in ${name} literal`, line, col);
        }
        value = parseInt(text, radix);
      } else {
        const loose = /^(?:\d[\d_]*(?:\.\d*[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?/.exec(src.slice(i));
        const text = loose[0];
        const strict = /^(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?$/;
        if (!strict.test(text)) fail('invalid numeric separator', line, startCol);
        value = Number(text.replace(/_/g, ''));
        i += text.length;
        col += text.length;
      }
      tokens.push({ type: TT.NUMBER, value, line, col: startCol });
      continue;
    }

    // strings: single-quoted strings are plain; double-quoted strings support
    // `${expr}` interpolation.
    if (c === '"' || c === "'") {
      const quote = c;
      const startLine = line;
      const startCol = col;
      // `"""..."""` is a multi-line string: it may span lines, and `${}`
      // interpolation works just like in a normal double-quoted string.
      const triple = quote === '"' && src[i + 1] === '"' && src[i + 2] === '"';
      i += triple ? 3 : 1;
      col += triple ? 3 : 1;

      if (quote === "'") {
        let value = '';
        let closed = false;
        while (i < n) {
          const ch = src[i];
          if (ch === "'") {
            i++;
            col++;
            closed = true;
            break;
          }
          if (ch === '\n') fail('unterminated string', startLine, startCol);
          if (ch === '\\') {
            i++;
            col++;
            if (i >= n) fail('unterminated string', startLine, startCol);
            value += decodeEscape();
            continue;
          }
          value += ch;
          i++;
          col++;
        }
        if (!closed) fail('unterminated string', startLine, startCol);
        tokens.push({ type: TT.STRING, value, line: startLine, col: startCol });
        continue;
      }

      // double-quoted string / template literal
      let buf = '';
      const parts = [];
      let hasExpr = false;
      let closed = false;

      while (i < n) {
        const ch = src[i];
        if (triple ? (ch === '"' && src[i + 1] === '"' && src[i + 2] === '"') : ch === '"') {
          i += triple ? 3 : 1;
          col += triple ? 3 : 1;
          closed = true;
          break;
        }
        if (ch === '\n') {
          if (!triple) fail('unterminated string', startLine, startCol);
          line++;
          col = 1;
          buf += ch;
          i++;
          continue;
        }
        if (ch === '\\') {
          i++;
          col++;
          if (i >= n) fail('unterminated string', startLine, startCol);
          buf += decodeEscape();
          continue;
        }

        if (ch === '$' && src[i + 1] === '{') {
          hasExpr = true;
          if (buf.length > 0) {
            parts.push({ kind: 'literal', value: buf });
            buf = '';
          }
          i += 2;
          col += 2;

          const exprStartIndex = i;
          const exprStartLine = line;
          const end = scanExpression(i);
          if (end < 0) fail('unterminated string interpolation', startLine, startCol);

          const exprText = src.slice(exprStartIndex, end - 1); // without the closing '}'
          const consumed = src.slice(exprStartIndex, end); // including it
          for (let k = 0; k < consumed.length; k++) {
            if (consumed[k] === '\n') {
              line++;
              col = 1;
            } else {
              col++;
            }
          }

          let exprTokens;
          try {
            exprTokens = lex(exprText);
          } catch (e) {
            if (e instanceof LoomSyntaxError) e.line += exprStartLine - 1;
            throw e;
          }
          for (const tok of exprTokens) tok.line += exprStartLine - 1;
          parts.push({ kind: 'expr', tokens: exprTokens });
          i = end;
          continue;
        }

        buf += ch;
        i++;
        col++;
      }
      if (!closed) fail('unterminated string', startLine, startCol);

      if (!hasExpr) {
        tokens.push({ type: TT.STRING, value: buf, line: startLine, col: startCol });
      } else {
        if (buf.length > 0) parts.push({ kind: 'literal', value: buf });
        tokens.push({ type: TT.TEMPLATE, value: parts, line: startLine, col: startCol });
      }
      continue;
    }

    // identifiers and keywords
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      const type = KEYWORDS.has(word) ? TT.KEYWORD : TT.IDENT;
      tokens.push({ type, value: word, line, col });
      col += j - i;
      i = j;
      continue;
    }

    // operators and punctuation
    let op = null;
    for (const candidate of OPERATORS) {
      if (src.startsWith(candidate, i)) {
        op = candidate;
        break;
      }
    }
    if (op !== null) {
      tokens.push({ type: TT.OP, value: op, line, col });
      i += op.length;
      col += op.length;
      continue;
    }

    fail(`unexpected character '${c}'`);
  }

  tokens.push({ type: TT.EOF, value: null, line, col });
  return tokens;
}
