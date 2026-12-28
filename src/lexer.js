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
  '<<=', '>>=',
  '==', '!=', '<=', '>=',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '<<', '>>',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~',
  '(', ')', '{', '}', '[', ']', ',', ';', ':', '.', '?',
];

export function lex(source) {
  const src = source.replace(/\r\n?/g, '\n');
  const tokens = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  let col = 1;

  const fail = (message, l = line, c = col) => {
    throw new LoomSyntaxError(message, l, c);
  };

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

    // numbers: 123, 1.5, .5, 1e9, 2.5e-3
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      const text = match[0];
      tokens.push({ type: TT.NUMBER, value: Number(text), line, col });
      i += text.length;
      col += text.length;
      continue;
    }

    // strings
    if (c === '"' || c === "'") {
      const quote = c;
      const startLine = line;
      const startCol = col;
      i++;
      col++;
      let value = '';
      let closed = false;
      while (i < n) {
        const ch = src[i];
        if (ch === quote) {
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
          const esc = src[i];
          i++;
          col++;
          switch (esc) {
            case 'n': value += '\n'; break;
            case 't': value += '\t'; break;
            case 'r': value += '\r'; break;
            case '\\': value += '\\'; break;
            case '"': value += '"'; break;
            case "'": value += "'"; break;
            case '0': value += '\0'; break;
            default: fail(`unknown escape sequence '\\${esc}'`, line, col - 2);
          }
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
