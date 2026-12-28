// Token type constants and the keyword table for Loom.

export const TT = Object.freeze({
  NUMBER: 'number',
  STRING: 'string',
  IDENT: 'ident',
  KEYWORD: 'keyword',
  OP: 'op',
  EOF: 'eof',
});

export const KEYWORDS = new Set([
  'let', 'const', 'fn', 'return',
  'if', 'else', 'while', 'for', 'in',
  'break', 'continue',
  'true', 'false', 'nil',
  'and', 'or', 'not',
  'try', 'catch', 'finally', 'throw',
]);
