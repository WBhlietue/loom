// Loom parser: recursive-descent + Pratt expression parser producing a plain AST.

import { lex, LoomSyntaxError } from './lexer.js';

const INFIX = {
  '=': { prec: 1, rightAssoc: true, kind: 'assign', op: null },
  '+=': { prec: 1, rightAssoc: true, kind: 'assign', op: '+' },
  '-=': { prec: 1, rightAssoc: true, kind: 'assign', op: '-' },
  '*=': { prec: 1, rightAssoc: true, kind: 'assign', op: '*' },
  '/=': { prec: 1, rightAssoc: true, kind: 'assign', op: '/' },
  '%=': { prec: 1, rightAssoc: true, kind: 'assign', op: '%' },
  '&=': { prec: 1, rightAssoc: true, kind: 'assign', op: '&' },
  '|=': { prec: 1, rightAssoc: true, kind: 'assign', op: '|' },
  '^=': { prec: 1, rightAssoc: true, kind: 'assign', op: '^' },
  '<<=': { prec: 1, rightAssoc: true, kind: 'assign', op: '<<' },
  '>>=': { prec: 1, rightAssoc: true, kind: 'assign', op: '>>' },
  '>>>=': { prec: 1, rightAssoc: true, kind: 'assign', op: '>>>' },
  '??=': { prec: 1, rightAssoc: true, kind: 'assign', op: '??' },
  '||=': { prec: 1, rightAssoc: true, kind: 'assign', op: '||' },
  '&&=': { prec: 1, rightAssoc: true, kind: 'assign', op: '&&' },
  '**=': { prec: 1, rightAssoc: true, kind: 'assign', op: '**' },
  '??': { prec: 3, rightAssoc: false, kind: 'nullish' },
  '||': { prec: 4, rightAssoc: false, kind: 'logical' },
  '&&': { prec: 5, rightAssoc: false, kind: 'logical' },
  '==': { prec: 6, rightAssoc: false, kind: 'binary' },
  '!=': { prec: 6, rightAssoc: false, kind: 'binary' },
  '<': { prec: 7, rightAssoc: false, kind: 'binary' },
  '<=': { prec: 7, rightAssoc: false, kind: 'binary' },
  '>': { prec: 7, rightAssoc: false, kind: 'binary' },
  '>=': { prec: 7, rightAssoc: false, kind: 'binary' },
  '|': { prec: 8, rightAssoc: false, kind: 'binary' },
  '^': { prec: 9, rightAssoc: false, kind: 'binary' },
  '&': { prec: 10, rightAssoc: false, kind: 'binary' },
  '<<': { prec: 11, rightAssoc: false, kind: 'binary' },
  '>>': { prec: 11, rightAssoc: false, kind: 'binary' },
  '>>>': { prec: 11, rightAssoc: false, kind: 'binary' },
  '**': { prec: 14, rightAssoc: true, kind: 'binary' },
  '+': { prec: 12, rightAssoc: false, kind: 'binary' },
  '-': { prec: 12, rightAssoc: false, kind: 'binary' },
  '*': { prec: 13, rightAssoc: false, kind: 'binary' },
  '/': { prec: 13, rightAssoc: false, kind: 'binary' },
  '%': { prec: 13, rightAssoc: false, kind: 'binary' },
};

// The conditional operator sits between assignment (1) and `??` (3).
const CONDITIONAL_PREC = 2;

// Comparison operators and their precedence; chains only merge operators from
// the same precedence level (`a < b == c` keeps its old `(a < b) == c` shape).
const COMPARISON_PREC = {
  '==': 6,
  '!=': 6,
  '<': 7,
  '<=': 7,
  '>': 7,
  '>=': 7,
};

function infixInfo(tok) {
  if (tok.type === 'op') return INFIX[tok.value] || null;
  if (tok.type === 'keyword') {
    if (tok.value === 'or') return { prec: 4, rightAssoc: false, kind: 'logical' };
    if (tok.value === 'and') return { prec: 5, rightAssoc: false, kind: 'logical' };
    if (tok.value === 'in') return { prec: 7, rightAssoc: false, kind: 'binary' };
  }
  return null;
}

function describe(tok) {
  if (tok.type === 'eof') return 'end of input';
  if (tok.type === 'number') return `number ${tok.value}`;
  if (tok.type === 'string') return `string ${JSON.stringify(tok.value)}`;
  return `'${tok.value}'`;
}

export function parse(tokens) {
  return new Parser(tokens).parseProgram();
}

export function parseSource(source) {
  return parse(lex(source));
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    const i = this.pos + offset;
    return this.tokens[i < this.tokens.length ? i : this.tokens.length - 1];
  }

  advance() {
    return this.tokens[this.pos++];
  }

  at(type, value) {
    const t = this.peek();
    return t.type === type && (value === undefined || t.value === value);
  }

  match(type, value) {
    if (this.at(type, value)) return this.advance();
    return null;
  }

  expect(type, value, what) {
    const t = this.peek();
    if (t.type === type && (value === undefined || t.value === value)) {
      return this.advance();
    }
    this.error(`expected ${what || value || type} but found ${describe(t)}`, t);
  }

  error(message, tok = this.peek()) {
    throw new LoomSyntaxError(message, tok.line, tok.col, tok.type === 'eof');
  }

  // A semicolon is required between statements, but may be omitted at the very
  // end of the input (which is what makes one-line REPL input ergonomic).
  expectSemi() {
    if (this.match('op', ';')) return;
    if (this.at('eof')) return;
    this.error(`expected ';' but found ${describe(this.peek())}`);
  }

  // ---------------------------------------------------------------- program

  parseProgram() {
    const body = [];
    while (!this.at('eof')) body.push(this.parseStatement());
    return { type: 'Program', body, line: 1 };
  }

  parseStatement() {
    const t = this.peek();

    // Labeled statement: `name: for (...) ...` or `name: { ... }`.
    if (t.type === 'ident') {
      const next = this.peek(1);
      if (next.type === 'op' && next.value === ':') {
        const label = this.advance();
        this.advance(); // ':'
        const stmt = this.parseStatement();
        if (
          stmt.type !== 'While' &&
          stmt.type !== 'DoWhile' &&
          stmt.type !== 'ForIn' &&
          stmt.type !== 'For' &&
          stmt.type !== 'Block'
        ) {
          this.error('labels can only be used on loops or blocks', label);
        }
        return { type: 'Labeled', label: label.value, stmt, line: label.line };
      }
    }

    if (t.type === 'keyword') {
      switch (t.value) {
        case 'let':
        case 'const':
          return this.parseLet();
        case 'fn':
          return this.parseFnDecl();
        case 'class':
          return this.parseClass();
        case 'import':
          return this.parseImport();
        case 'export':
          return this.parseExport();
        case 'if':
          return this.parseIf();
        case 'while':
          return this.parseWhile();
        case 'do':
          return this.parseDo();
        case 'switch':
          return this.parseSwitch();
        case 'for':
          return this.parseFor();
        case 'return':
          return this.parseReturn();
        case 'break':
        case 'continue': {
          this.advance();
          let label = null;
          if (this.at('ident')) label = this.advance().value;
          this.expectSemi();
          return { type: t.value === 'break' ? 'Break' : 'Continue', label, line: t.line };
        }
        case 'try':
          return this.parseTry();
        case 'defer': {
          this.advance();
          // `defer { ... }` runs a block at function exit; `defer expr;` wraps an
          // expression. Both are compiled into a thunk that runs LIFO.
          if (this.at('op', '{')) {
            const body = this.parseBlock();
            return { type: 'Defer', expr: null, body, line: t.line };
          }
          const expr = this.parseExpression();
          this.expectSemi();
          return { type: 'Defer', expr, line: t.line };
        }
        case 'throw': {
          this.advance();
          const value = this.parseExpression();
          this.expectSemi();
          return { type: 'Throw', value, line: t.line };
        }
      }
    }

    if (t.type === 'op' && t.value === ';') {
      this.advance();
      return { type: 'Empty', line: t.line };
    }

    if (t.type === 'op' && t.value === '{') {
      return this.parseBlock();
    }

    const expr = this.parseExpression();
    this.expectSemi();
    return { type: 'ExprStmt', expr, line: t.line };
  }

  parseLet() {
    const kw = this.advance();
    const isConst = kw.value === 'const';
    const decls = [];
    for (;;) {
      const pattern = this.parsePattern();
      const name = pattern.kind === 'ident' ? pattern.name : null;
      let init;
      if (this.match('op', '=')) {
        init = this.parseExpression();
      } else {
        // `let x;` is allowed and starts out as nil; `const` and patterns
        // need an initializer.
        if (isConst) this.error("'const' declarations must be initialized", kw);
        if (name === null) this.error('destructuring declarations require an initializer', kw);
        init = { type: 'NilLit', line: kw.line };
      }
      decls.push({ type: 'Let', name, pattern, init, isConst, line: kw.line });
      if (!this.match('op', ',')) break;
    }
    this.expectSemi();
    if (decls.length === 1) return decls[0];
    return { type: 'DeclList', decls, line: kw.line };
  }

  // A binding pattern: IDENT, [pattern, ...], or { key: pattern | IDENT }.
  // `name` on a Let node is only set for the simple `let x = ...` form.
  parsePattern() {
    if (this.at('op', '[')) return this.parseListPattern();
    if (this.at('op', '{')) return this.parseMapPattern();
    const ident = this.expect('ident', undefined, 'variable name');
    return { kind: 'ident', name: ident.value, line: ident.line };
  }

  parsePatternBinding() {
    const pattern = this.parsePattern();
    let defaultValue = null;
    if (this.match('op', '=')) defaultValue = this.parseExpression();
    return { pattern, default: defaultValue };
  }

  parseListPattern() {
    const open = this.expect('op', '[', "'['");
    const elements = [];
    if (!this.at('op', ']')) {
      for (;;) {
        if (this.at('op', '...')) {
          this.advance();
          const name = this.expect('ident', undefined, 'rest binding name');
          elements.push({
            rest: true,
            pattern: { kind: 'ident', name: name.value, line: name.line },
            default: null,
          });
          this.match('op', ',');
          if (!this.at('op', ']')) this.error('a rest element must be the last pattern element', name);
          break;
        }
        elements.push(this.parsePatternBinding());
        if (this.match('op', ',')) {
          if (this.at('op', ']')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', ']', "']'");
    return { kind: 'list', elements, line: open.line };
  }

  parseMapPattern() {
    const open = this.expect('op', '{', "'{'");
    const pairs = [];
    if (!this.at('op', '}')) {
      for (;;) {
        if (this.at('op', '...')) {
          this.advance();
          const name = this.expect('ident', undefined, 'rest binding name');
          pairs.push({
            rest: true,
            binding: { pattern: { kind: 'ident', name: name.value, line: name.line }, default: null },
          });
          this.match('op', ',');
          if (!this.at('op', '}')) this.error('a rest element must be the last pattern element', name);
          break;
        }
        const keyTok = this.expect('ident', undefined, 'pattern property');
        const key = typeof keyTok.value === 'string' ? keyTok.value : String(keyTok.value);
        let binding;
        if (this.match('op', ':')) {
          binding = this.parsePatternBinding();
        } else {
          binding = {
            pattern: { kind: 'ident', name: key, line: keyTok.line },
            default: null,
          };
          if (this.match('op', '=')) binding.default = this.parseExpression();
        }
        pairs.push({ key, binding });
        if (this.match('op', ',')) {
          if (this.at('op', '}')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', '}', "'}'");
    return { kind: 'map', pairs, line: open.line };
  }

  parseFnDecl() {
    const kw = this.advance();
    const name = this.expect('ident', undefined, 'function name');
    const params = this.parseParams();
    const body = this.parseBlock();
    return { type: 'FnDecl', name: name.value, params, body, line: kw.line };
  }

  parseClass() {
    const kw = this.advance();
    const name = this.expect('ident', undefined, 'class name');
    const tail = this.parseClassTail();
    return { type: 'ClassDecl', name: name.value, superclass: tail.superclass, methods: tail.methods, line: kw.line };
  }

  // Class expression: `class { ... }`, `class Named { ... }`, optionally with
  // `extends`. The name is only used as the class's display name (it is not
  // bound anywhere); `Class.name` returns it.
  parseClassExpression() {
    const kw = this.advance();
    let name = null;
    if (this.at('ident')) name = this.advance().value;
    const tail = this.parseClassTail();
    return { type: 'ClassExpr', name, superclass: tail.superclass, methods: tail.methods, line: kw.line };
  }

  parseClassTail() {
    let superclass = null;
    if (this.match('keyword', 'extends')) {
      superclass = this.parseExpression();
    }
    this.expect('op', '{', "'{'");
    const methods = [];
    while (!this.at('op', '}')) {
      if (this.at('eof')) this.error("expected '}' but found end of input");
      const isStatic = this.match('keyword', 'static') !== null;
      let kind = 'method';
      if (this.at('ident', 'get') || this.at('ident', 'set')) {
        const next = this.peek(1);
        if (next.type === 'ident') kind = this.advance().value;
      }
      const m = this.expect('ident', undefined, 'method name');
      // Field initializer: `name = expr;` inside a class body (optionally static).
      if (this.at('op', '=')) {
        if (kind !== 'method') this.error('accessors cannot have initializers', m);
        this.advance();
        const init = this.parseExpression();
        this.expectSemi();
        methods.push({ name: m.value, field: true, init, line: m.line, isStatic, kind: 'field' });
        continue;
      }
      const params = this.parseParams();
      if (kind === 'get' && params.length !== 0) {
        this.error('a getter must have no parameters', m);
      }
      if (kind === 'set' && params.length !== 1) {
        this.error('a setter must have exactly one parameter', m);
      }
      const body = this.parseBlock();
      methods.push({ name: m.value, params, body, line: m.line, isStatic, kind });
    }
    this.expect('op', '}', "'}'");
    return { superclass, methods };
  }

  parseImport() {
    const kw = this.advance();
    if (this.at('string')) {
      const pathTok = this.advance();
      const asTok = this.peek();
      if (!(asTok.type === 'ident' && asTok.value === 'as')) {
        // `import "./mod.loom";` — evaluate the module for its side effects.
        this.expectSemi();
        return { type: 'ImportSideEffect', specifier: pathTok.value, line: kw.line };
      }
      // `import "./mod.loom" as name;` — the namespace object.
      this.advance();
      const name = this.expect('ident', undefined, 'import binding name');
      this.expectSemi();
      return { type: 'Import', specifier: pathTok.value, name: name.value, line: kw.line };
    }
    if (this.at('op', '*')) {
      // `import * as name from "./mod.loom";` — the namespace object.
      this.advance();
      const asTok = this.expect('ident', undefined, "expected 'as' after '*'");
      if (asTok.value !== 'as') this.error("expected 'as' after '*'", asTok);
      const name = this.expect('ident', undefined, 'import binding name');
      const fromTok = this.peek();
      if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
        this.error("expected 'from' after the namespace import", fromTok);
      }
      this.advance();
      const pathTok = this.expect('string', undefined, 'module path string');
      this.expectSemi();
      return { type: 'ImportNamespace', specifier: pathTok.value, name: name.value, line: kw.line };
    }
    if (this.at('ident')) {
      const nameTok = this.advance();
      // `import name, { a, b } from "./mod.loom"`: default plus named imports.
      if (this.at('op', ',')) {
        this.advance();
        const names = this.parseImportNames();
        const fromTok = this.peek();
        if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
          this.error("expected 'from' after import list", fromTok);
        }
        this.advance();
        const pathTok = this.expect('string', undefined, 'module path string');
        this.expectSemi();
        return {
          type: 'ImportDefaultNamed',
          specifier: pathTok.value,
          name: nameTok.value,
          names,
          line: kw.line,
        };
      }
      const fromTok = this.peek();
      if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
        this.error("expected 'from' after default import name", fromTok);
      }
      this.advance();
      const pathTok = this.expect('string', undefined, 'module path string');
      this.expectSemi();
      return { type: 'ImportDefault', specifier: pathTok.value, name: nameTok.value, line: kw.line };
    }
    if (this.at('op', '{')) {
      const names = this.parseImportNames();
      const fromTok = this.peek();
      if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
        this.error("expected 'from' after import list", fromTok);
      }
      this.advance();
      const pathTok = this.expect('string', undefined, 'module path string');
      this.expectSemi();
      return { type: 'ImportNamed', specifier: pathTok.value, names, line: kw.line };
    }

    const pathTok = this.expect('string', undefined, 'module path string');
    const asTok = this.peek();
    if (!(asTok.type === 'ident' && asTok.value === 'as')) {
      this.error("expected 'as' after module path", asTok);
    }
    this.advance();
    const name = this.expect('ident', undefined, 'import binding name');
    this.expectSemi();
    return { type: 'Import', specifier: pathTok.value, name: name.value, line: kw.line };
  }

  // The `{ a, b as c, default as d }` part of an import statement.
  parseImportNames() {
    this.expect('op', '{', "'{'");
    const names = [];
    if (!this.at('op', '}')) {
      for (;;) {
        const n = this.at('keyword', 'default') ? this.advance() : this.expect('ident', undefined, 'imported name');
        let local = n.value;
        if (this.at('ident', 'as')) {
          this.advance();
          local = this.expect('ident', undefined, 'import binding name').value;
        } else if (n.value === 'default') {
          this.error("the default import needs an alias: 'default as name'", n);
        }
        names.push({ name: n.value, local });
        if (this.match('op', ',')) {
          if (this.at('op', '}')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', '}', "'}'");
    return names;
  }

  parseExport() {
    const kw = this.advance();
    if (this.match('keyword', 'default')) {
      if (this.at('keyword', 'fn') || this.at('keyword', 'class')) {
        const decl = this.at('keyword', 'fn') ? this.parseFnDecl() : this.parseClass();
        return { type: 'ExportDefaultDecl', decl, line: kw.line };
      }
      const expr = this.parseExpression();
      this.expectSemi();
      return { type: 'ExportDefault', expr, line: kw.line };
    }
    if (this.match('op', '*')) {
      if (this.at('ident', 'as')) {
        // `export * as ns from "./mod.loom";` — re-export a namespace object.
        this.advance();
        const nameTok = this.expect('ident', undefined, 'export name');
        const fromTok = this.peek();
        if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
          this.error("expected 'from' after 'export * as name'", fromTok);
        }
        this.advance();
        const pathTok = this.expect('string', undefined, 'module path string');
        this.expectSemi();
        return { type: 'ExportAllAs', specifier: pathTok.value, name: nameTok.value, line: kw.line };
      }
      const fromTok = this.peek();
      if (!(fromTok.type === 'ident' && fromTok.value === 'from')) {
        this.error("expected 'from' after export *", fromTok);
      }
      this.advance();
      const pathTok = this.expect('string', undefined, 'module path string');
      this.expectSemi();
      return { type: 'ExportAll', specifier: pathTok.value, line: kw.line };
    }
    if (this.at('op', '{')) {
      this.advance();
      const names = [];
      if (!this.at('op', '}')) {
        for (;;) {
          const n = this.expect('ident', undefined, 'exported name');
          let exported = n.value;
          if (this.at('ident', 'as')) {
            this.advance();
            exported = this.at('keyword', 'default')
              ? this.advance().value
              : this.expect('ident', undefined, 'export name').value;
          }
          names.push({ name: n.value, exported });
          if (this.match('op', ',')) {
            if (this.at('op', '}')) break;
            continue;
          }
          break;
        }
      }
      this.expect('op', '}', "'}'");
      if (this.at('ident', 'from')) {
        this.advance();
        const pathTok = this.expect('string', undefined, 'module path string');
        this.expectSemi();
        return { type: 'ExportFrom', specifier: pathTok.value, names, line: kw.line };
      }
      this.expectSemi();
      return { type: 'ExportList', names, line: kw.line };
    }

    const t = this.peek();
    if (t.type !== 'keyword') this.error('expected a declaration after export', t);
    let decl;
    if (t.value === 'let' || t.value === 'const') decl = this.parseLet();
    else if (t.value === 'fn') decl = this.parseFnDecl();
    else if (t.value === 'class') decl = this.parseClass();
    else this.error('expected a declaration after export', t);
    return { type: 'Export', decl, line: kw.line };
  }

  parseParams() {
    this.expect('op', '(', "'('");
    const params = [];
    if (!this.at('op', ')')) {
      for (;;) {
        if (this.at('op', '...')) {
          this.advance();
          const rest = this.expect('ident', undefined, 'rest parameter name');
          params.push({
            name: rest.value,
            pattern: { kind: 'ident', name: rest.value, line: rest.line },
            default: null,
            rest: true,
          });
          if (this.match('op', ',')) {
            if (!this.at('op', ')')) this.error('rest parameter must be the last parameter');
          }
          break;
        }
        const pattern = this.parsePattern();
        let defaultValue = null;
        if (this.match('op', '=')) defaultValue = this.parseExpression();
        params.push({
          name: pattern.kind === 'ident' ? pattern.name : null,
          pattern,
          default: defaultValue,
          rest: false,
        });
        if (this.match('op', ',')) {
          if (this.at('op', ')')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', ')', "')'");
    return params;
  }

  parseBlock() {
    const open = this.expect('op', '{', "'{'");
    const body = [];
    while (!this.at('op', '}')) {
      if (this.at('eof')) this.error("expected '}' but found end of input");
      body.push(this.parseStatement());
    }
    this.expect('op', '}', "'}'");
    return { type: 'Block', body, line: open.line };
  }

  // A single statement body is wrapped in an implicit block so that local
  // scoping rules are uniform everywhere.
  parseBody() {
    if (this.at('op', '{')) return this.parseBlock();
    const stmt = this.parseStatement();
    return { type: 'Block', body: [stmt], line: stmt.line, implicit: true };
  }

  parseIf() {
    const kw = this.advance();
    this.expect('op', '(', "'('");
    const cond = this.parseExpression();
    this.expect('op', ')', "')'");
    const then = this.parseBody();
    let elseBranch = null;
    if (this.match('keyword', 'else')) elseBranch = this.parseBody();
    return { type: 'If', cond, then, else: elseBranch, line: kw.line };
  }

  parseWhile() {
    const kw = this.advance();
    this.expect('op', '(', "'('");
    const cond = this.parseExpression();
    this.expect('op', ')', "')'");
    const body = this.parseBody();
    return { type: 'While', cond, body, line: kw.line };
  }

  parseDo() {
    const kw = this.advance();
    const body = this.parseBody();
    this.expect('keyword', 'while', "'while'");
    this.expect('op', '(', "'('");
    const cond = this.parseExpression();
    this.expect('op', ')', "')'");
    this.expectSemi();
    return { type: 'DoWhile', body, cond, line: kw.line };
  }

  parseSwitch() {
    const kw = this.advance();
    this.expect('op', '(', "'('");
    const disc = this.parseExpression();
    this.expect('op', ')', "')'");
    this.expect('op', '{', "'{'");

    const cases = [];
    let current = null;
    let sawDefault = false;

    while (!this.at('op', '}')) {
      if (this.at('eof')) this.error("expected '}' but found end of input");

      if (this.match('keyword', 'case')) {
        // `case a, b, c:` is sugar for several case labels sharing one body;
        // an optional `when <expr>` guard must also be truthy for the match.
        const tests = [this.parseExpression()];
        while (this.match('op', ',')) tests.push(this.parseExpression());
        let guard = null;
        if (this.at('ident', 'when')) {
          this.advance();
          guard = this.parseExpression();
        }
        this.expect('op', ':', "':'");
        if (current === null || current.body.length > 0 || current.isDefault || current.guard || guard) {
          current = { tests: [], body: [], isDefault: false, guard };
          cases.push(current);
        }
        for (const test of tests) current.tests.push(test);
        continue;
      }

      if (this.match('keyword', 'default')) {
        if (sawDefault) this.error('duplicate default clause in switch');
        sawDefault = true;
        this.expect('op', ':', "':'");
        current = { tests: [], body: [], isDefault: true, guard: null };
        cases.push(current);
        continue;
      }

      if (current === null) this.error("expected 'case' or 'default' inside switch");
      current.body.push(this.parseStatement());
    }

    this.expect('op', '}', "'}'");
    return { type: 'Switch', disc, cases, line: kw.line };
  }

  isForInHeader() {
    if (!this.at('ident')) return false;
    const next = this.peek(1);
    if (next.type === 'keyword' && next.value === 'in') return true;
    if (next.type === 'op' && next.value === ',') {
      const third = this.peek(2);
      const fourth = this.peek(3);
      return third.type === 'ident' && fourth.type === 'keyword' && fourth.value === 'in';
    }
    return false;
  }

  // `for (let x in ...)` / `for (const x in ...)` / `for (let [a, b] in ...)`:
  // a declared loop variable (as opposed to the C-style `for (let x = 0; ...)`).
  isDeclaredForIn() {
    let depth = 0;
    for (let i = 1; i < 128; i++) {
      const t = this.peek(i);
      if (t.type === 'eof') return false;
      if (t.type === 'op' && (t.value === '[' || t.value === '{' || t.value === '(')) depth += 1;
      else if (t.type === 'op' && (t.value === ']' || t.value === '}' || t.value === ')')) depth -= 1;
      else if (depth === 0 && t.type === 'op' && (t.value === '=' || t.value === ';')) return false;
      else if (depth === 0 && t.type === 'keyword' && t.value === 'in') return true;
    }
    return false;
  }

  parseFor() {
    const kw = this.advance();
    this.expect('op', '(', "'('");

    // Declared loop variable: `for (let x in items)`, `for (const [a, b] in pairs)`,
    // `for (let i, v in items)`.
    if ((this.at('keyword', 'let') || this.at('keyword', 'const')) && this.isDeclaredForIn()) {
      const declKw = this.advance();
      const isConst = declKw.value === 'const';
      const pattern = this.parsePattern();
      let name = null;
      let valueName = null;
      let loopPattern = pattern;
      if (pattern.kind === 'ident') {
        loopPattern = null;
        name = pattern.name;
        if (this.at('op', ',')) {
          this.advance();
          const second = this.expect('ident', undefined, 'second loop variable');
          valueName = second.value;
        }
      }
      this.expect('keyword', 'in', "'in'");
      const iterable = this.parseExpression();
      this.expect('op', ')', "')'");
      const body = this.parseBody();
      return {
        type: 'ForIn',
        name,
        valueName,
        pattern: loopPattern,
        iterable,
        body,
        isConst,
        line: kw.line,
      };
    }

    // Pattern loop variable: `for ([a, b] in pairs)`, `for ({x} in items)`.
    if (this.at('op', '[') || this.at('op', '{')) {
      const pattern = this.parsePattern();
      this.expect('keyword', 'in', "'in'");
      const iterable = this.parseExpression();
      this.expect('op', ')', "')'");
      const body = this.parseBody();
      return { type: 'ForIn', name: null, valueName: null, pattern, iterable, body, line: kw.line };
    }

    if (this.isForInHeader()) {
      const name = this.expect('ident', undefined, 'loop variable');
      let valueName = null;
      if (this.match('op', ',')) {
        const second = this.expect('ident', undefined, 'second loop variable');
        valueName = second.value;
      }
      this.expect('keyword', 'in', "'in'");
      const iterable = this.parseExpression();
      this.expect('op', ')', "')'");
      const body = this.parseBody();
      return { type: 'ForIn', name: name.value, valueName, iterable, body, line: kw.line };
    }

    // C-style for (init; cond; update)
    let init = null;
    if (this.at('op', ';')) {
      this.advance();
    } else if (this.at('keyword', 'let') || this.at('keyword', 'const')) {
      init = this.parseLet(); // consumes the ';'
    } else {
      const expressions = [this.parseExpression()];
      while (this.match('op', ',')) expressions.push(this.parseExpression());
      const expr = expressions.length === 1 ? expressions[0] : { type: 'Sequence', expressions, line: kw.line };
      this.expect('op', ';');
      init = { type: 'ExprStmt', expr, line: kw.line };
    }

    let cond = null;
    if (!this.at('op', ';')) cond = this.parseExpression();
    this.expect('op', ';');

    // The update may be a comma-separated list (`for (i = 0; i < n; i += 1, j += 1)`).
    let update = null;
    if (!this.at('op', ')')) {
      const expressions = [this.parseExpression()];
      while (this.match('op', ',')) expressions.push(this.parseExpression());
      update = expressions.length === 1 ? expressions[0] : { type: 'Sequence', expressions, line: kw.line };
    }
    this.expect('op', ')', "')'");
    const body = this.parseBody();
    return { type: 'For', init, cond, update, body, line: kw.line };
  }

  parseReturn() {
    const kw = this.advance();
    let value = null;
    if (!this.at('op', ';') && !this.at('eof')) value = this.parseExpression();
    this.expectSemi();
    return { type: 'Return', value, line: kw.line };
  }

  parseTry() {
    const kw = this.advance();
    const tryBlock = this.parseBlock();
    let catchName = null;
    let catchPattern = null;
    let catchBlock = null;
    let finallyBlock = null;

    if (this.match('keyword', 'catch')) {
      if (this.match('op', '(')) {
        // `catch (e)` or a destructuring pattern: `catch ({code})`.
        const pattern = this.parsePattern();
        if (pattern.kind === 'ident') catchName = pattern.name;
        else catchPattern = pattern;
        this.expect('op', ')', "')'");
      }
      catchBlock = this.parseBlock();
    }
    if (this.match('keyword', 'finally')) {
      finallyBlock = this.parseBlock();
    }
    if (!catchBlock && !finallyBlock) {
      this.error("expected 'catch' or 'finally' after try block");
    }
    return { type: 'Try', tryBlock, catchName, catchPattern, catchBlock, finallyBlock, line: kw.line };
  }

  // ------------------------------------------------------------- expressions

  parseExpression(minPrec = 1) {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();

      // Conditional operator: cond ? then : else (right associative).
      if (t.type === 'op' && t.value === '?' && CONDITIONAL_PREC >= minPrec) {
        this.advance();
        const thenExpr = this.parseExpression(1);
        this.expect('op', ':', "':'");
        const elseExpr = this.parseExpression(1);
        left = { type: 'Conditional', cond: left, then: thenExpr, else: elseExpr, line: t.line };
        continue;
      }

      // `x not in y`: a negated membership test at the comparison level.
      if (
        t.type === 'keyword' && t.value === 'not' &&
        this.peek(1).type === 'keyword' && this.peek(1).value === 'in' &&
        7 >= minPrec
      ) {
        this.advance();
        this.advance();
        const right = this.parseExpression(8);
        left = {
          type: 'Unary',
          op: '!',
          operand: { type: 'Binary', op: 'in', left, right, line: t.line },
          line: t.line,
        };
        continue;
      }

      const info = infixInfo(t);
      if (!info || info.prec < minPrec) break;
      this.advance();
      const right = this.parseExpression(info.rightAssoc ? info.prec : info.prec + 1);
      if (info.kind === 'assign') {
        left = { type: 'Assign', target: left, value: right, op: info.op || null, line: t.line };
      } else if (info.kind === 'logical') {
        // `&&` / `||` are spellings of `and` / `or`.
        const op = t.value === '&&' ? 'and' : t.value === '||' ? 'or' : t.value;
        left = { type: 'Logical', op, left, right, line: t.line };
      } else if (info.kind === 'nullish') {
        left = { type: 'Nullish', left, right, line: t.line };
      } else if (info.kind === 'binary' && COMPARISON_PREC[t.value] !== undefined) {
        // Chained comparisons (`a < b < c`, `a == b == c`): operands are
        // evaluated once and the comparisons short-circuit.
        const prec = info.prec;
        if (left.type === 'CompareChain' && left.prec === prec) {
          left.operands.push(right);
          left.ops.push(t.value);
        } else if (
          left.type === 'Binary' &&
          COMPARISON_PREC[left.op] === prec
        ) {
          left = {
            type: 'CompareChain',
            operands: [left.left, left.right, right],
            ops: [left.op, t.value],
            prec,
            line: t.line,
          };
        } else {
          left = { type: 'Binary', op: t.value, left, right, line: t.line };
        }
      } else {
        left = { type: 'Binary', op: t.value, left, right, line: t.line };
      }
    }
    return left;
  }

  parseUnary() {
    const t = this.peek();
    if (t.type === 'op' && (t.value === '++' || t.value === '--')) {
      this.advance();
      return { type: 'Update', op: t.value, prefix: true, target: this.parseUnary(), line: t.line };
    }
    if (t.type === 'op' && (t.value === '-' || t.value === '!' || t.value === '~')) {
      this.advance();
      // `-2 ** 2` binds as `-(2 ** 2)`: the operand of unary minus only picks
      // up operators at the exponentiation level (14) and above.
      const operand = t.value === '-' ? this.parseExpression(14) : this.parseUnary();
      return { type: 'Unary', op: t.value, operand, line: t.line };
    }
    if (t.type === 'keyword' && t.value === 'not') {
      this.advance();
      return { type: 'Unary', op: '!', operand: this.parseUnary(), line: t.line };
    }
    return this.parsePostfix();
  }

  // The `(a, b, ...rest)` part of a call, including the parentheses.
  parseCallArgs() {
    this.expect('op', '(', "'('");
    const args = [];
    if (!this.at('op', ')')) {
      for (;;) {
        if (this.match('op', '...')) {
          const argument = this.parseExpression();
          args.push({ type: 'Spread', argument, line: this.peek().line });
        } else {
          args.push(this.parseExpression());
        }
        if (this.match('op', ',')) {
          if (this.at('op', ')')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', ')', "')'");
    return args;
  }

  // A property name after `.` / `?.`: identifiers and keywords are both
  // allowed (so `ns.default` and `obj.class` work, like in JavaScript).
  parsePropertyName() {
    if (this.at('ident') || this.at('keyword')) return this.advance();
    this.error('expected property name', this.peek());
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.type === 'op' && t.value === '(') {
        const args = this.parseCallArgs();
        expr = { type: 'Call', callee: expr, args, line: t.line };
        continue;
      }

      if (t.type === 'op' && t.value === '[') {
        this.advance();
        const index = this.parseExpression();
        this.expect('op', ']', "']'");
        expr = { type: 'Index', object: expr, index, line: t.line };
        continue;
      }

      if (t.type === 'op' && t.value === '.') {
        this.advance();
        const name = this.parsePropertyName();
        expr = { type: 'Prop', object: expr, name: name.value, line: t.line };
        continue;
      }

      if (t.type === 'op' && t.value === '?.') {
        this.advance();
        if (this.at('op', '(')) {
          // Optional call: `f?.(args)`.
          const args = this.parseCallArgs();
          expr = { type: 'Call', callee: expr, args, optional: true, line: t.line };
          continue;
        }
        if (this.at('op', '[')) {
          this.advance();
          const index = this.parseExpression();
          this.expect('op', ']', "']'");
          expr = { type: 'OptionalIndex', object: expr, index, line: t.line };
          continue;
        }
        const name = this.parsePropertyName();
        expr = { type: 'OptionalProp', object: expr, name: name.value, line: t.line };
        continue;
      }

      if (t.type === 'op' && (t.value === '++' || t.value === '--')) {
        this.advance();
        expr = { type: 'Update', op: t.value, prefix: false, target: expr, line: t.line };
        continue;
      }

      break;
    }
    return expr;
  }

  parsePrimary() {
    const t = this.peek();

    if (t.type === 'number') {
      this.advance();
      return { type: 'NumberLit', value: t.value, line: t.line };
    }
    if (t.type === 'string') {
      this.advance();
      return { type: 'StringLit', value: t.value, line: t.line };
    }
    if (t.type === 'template') {
      this.advance();
      return this.parseTemplate(t);
    }
    if (t.type === 'ident') {
      this.advance();
      return { type: 'Ident', name: t.value, line: t.line };
    }
    if (t.type === 'keyword') {
      if (t.value === 'this') {
        this.advance();
        return { type: 'Ident', name: 'this', line: t.line };
      }
      if (t.value === 'super') {
        this.advance();
        return { type: 'Ident', name: 'super', line: t.line };
      }
      if (t.value === 'true' || t.value === 'false') {
        this.advance();
        return { type: 'BoolLit', value: t.value === 'true', line: t.line };
      }
      if (t.value === 'nil') {
        this.advance();
        return { type: 'NilLit', line: t.line };
      }
      if (t.value === 'fn') {
        this.advance();
        let name = null;
        if (this.at('ident')) name = this.advance().value;
        const params = this.parseParams();
        const body = this.parseBlock();
        return { type: 'FnExpr', name, params, body, line: t.line };
      }
      if (t.value === 'class') {
        return this.parseClassExpression();
      }
    }
    if (t.type === 'op' && t.value === '(') {
      this.advance();
      const expr = this.parseExpression();
      this.expect('op', ')', "')'");
      return expr;
    }
    if (t.type === 'op' && t.value === '[') {
      return this.parseListLit();
    }
    if (t.type === 'op' && t.value === '{') {
      return this.parseMapLit();
    }

    this.error(`unexpected ${describe(t)}`, t);
  }

  // A template token carries alternating literal parts and pre-lexed
  // expression token streams (the lexer splits them so nested templates work).
  parseTemplate(tok) {
    const parts = [];
    for (const part of tok.value) {
      if (part.kind === 'literal') {
        parts.push({ type: 'StringLit', value: part.value, line: tok.line });
      } else {
        const sub = new Parser(part.tokens);
        const expr = sub.parseExpression();
        if (!sub.at('eof')) sub.error('unexpected token in string interpolation');
        parts.push(expr);
      }
    }
    return { type: 'Template', parts, line: tok.line };
  }

  parseListLit() {
    const open = this.advance();
    const elements = [];
    if (!this.at('op', ']')) {
      for (;;) {
        if (this.match('op', '...')) {
          const argument = this.parseExpression();
          elements.push({ type: 'Spread', argument, line: argument.line });
        } else {
          elements.push(this.parseExpression());
        }
        if (this.match('op', ',')) {
          if (this.at('op', ']')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', ']', "']'");
    return { type: 'ListLit', elements, line: open.line };
  }

  parseMapLit() {
    const open = this.advance();
    const pairs = [];
    if (!this.at('op', '}')) {
      for (;;) {
        if (this.match('op', '...')) {
          const argument = this.parseExpression();
          pairs.push({ spread: true, argument, line: argument.line });
          if (this.match('op', ',')) {
            if (this.at('op', '}')) break;
            continue;
          }
          break;
        }
        if (this.at('op', '[')) {
          this.advance();
          const key = this.parseExpression();
          this.expect('op', ']', "']'");
          this.expect('op', ':', "':'");
          const value = this.parseExpression();
          pairs.push({ key, value, computed: true });
          if (this.match('op', ',')) {
            if (this.at('op', '}')) break;
            continue;
          }
          break;
        }
        const keyTok = this.peek();
        let key;
        if (keyTok.type === 'string') {
          this.advance();
          key = { type: 'StringLit', value: keyTok.value, line: keyTok.line };
        } else if (keyTok.type === 'number') {
          this.advance();
          key = { type: 'NumberLit', value: keyTok.value, line: keyTok.line };
        } else if (keyTok.type === 'ident' || keyTok.type === 'keyword') {
          this.advance();
          key = { type: 'StringLit', value: keyTok.value, line: keyTok.line };
          if (keyTok.type === 'ident' && !this.at('op', ':')) {
            // Shorthand property inside a map literal: {a, b} means {a: a, b: b}.
            pairs.push({
              key,
              value: { type: 'Ident', name: keyTok.value, line: keyTok.line },
            });
            if (this.match('op', ',')) {
              if (this.at('op', '}')) break;
              continue;
            }
            break;
          }
        } else {
          this.error('expected map key', keyTok);
        }
        this.expect('op', ':', "':'");
        const value = this.parseExpression();
        pairs.push({ key, value });
        if (this.match('op', ',')) {
          if (this.at('op', '}')) break;
          continue;
        }
        break;
      }
    }
    this.expect('op', '}', "'}'");
    return { type: 'MapLit', pairs, line: open.line };
  }
}
