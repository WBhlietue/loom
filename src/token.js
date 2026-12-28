// Token type constants and the keyword table for Loom.

export const TT = Object.freeze({
  NUMBER: 'number',
  STRING: 'string',
  TEMPLATE: 'template',
  IDENT: 'ident',
  KEYWORD: 'keyword',
  OP: 'op',
  EOF: 'eof',
});

export const KEYWORDS = new Set([
  'let', 'const', 'fn', 'class', 'extends', 'static', 'this', 'super', 'return',
  'import', 'export',
  'if', 'else', 'while', 'do', 'for', 'in',
  'switch', 'case', 'default',
  'break', 'continue',
  'true', 'false', 'nil',
  'and', 'or', 'not',
  'try', 'catch', 'finally', 'throw',
  'defer',
]);
